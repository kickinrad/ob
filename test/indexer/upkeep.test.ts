import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as lancedb from "@lancedb/lancedb";
import { buildHashEmbedder } from "../../src/embeddings/fake.ts";
import { COMPACT_EVERY_WRITES, buildPipeline } from "../../src/indexer/pipeline.ts";
import { type VaultStore, openVaultStore } from "../../src/indexer/store.ts";
import { type Logger, createLogger } from "../../src/log.ts";

const root = mkdtempSync(join(tmpdir(), "ob-upkeep-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const silent = (): Logger => createLogger({ level: "error", write: () => undefined });

async function setup(label: string, override: Partial<VaultStore> = {}, logger = silent()) {
  const dataDir = join(root, label);
  const store = await openVaultStore({ dataDir, slug: "v", dim: 8 });
  const inner = buildHashEmbedder(8);
  const notes = new Map<string, string>();
  const seen = { embeds: 0 };
  const pipe = buildPipeline(
    {
      slug: "v",
      store: { ...store, ...override },
      embedder: {
        dim: 8,
        embed: (texts) => {
          seen.embeds++;
          return inner.embed(texts);
        },
      },
      logger,
      readFile: async (p) => notes.get(p) ?? "",
      statMtimeMs: async () => 1,
    },
    { batchWindowMs: 0 },
  );
  const write = (path: string, body: string): Promise<void> => {
    notes.set(path, `# H\n\n${body}`);
    return pipe.upsert(path, path);
  };
  const fragments = async (): Promise<number> => {
    const table = await (await lancedb.connect(join(dataDir, "lancedb"))).openTable("v");
    return (await table.stats()).fragmentStats.numFragments;
  };
  return { store, pipe, seen, write, fragments };
}

describe("indexer upkeep", () => {
  test("a second upsert of the same content does not embed again", async () => {
    const { store, seen, write } = await setup("unchanged");
    await write("a.md", "one");
    await write("a.md", "one");
    expect(seen.embeds).toBe(1);
    await write("a.md", "two");
    expect(seen.embeds).toBe(2);
    store.close();
  });

  test("the store is compacted after every COMPACT_EVERY_WRITES writes and keeps its rows", async () => {
    const { store, pipe, write, fragments } = await setup("interval");
    const all = Array.from({ length: COMPACT_EVERY_WRITES }, (_, i) => i);
    for (const i of all.slice(1)) await write(`n${i}.md`, `body ${i}`);
    expect(await fragments()).toBeGreaterThan(50);
    await write("n0.md", "body 0");
    expect(await fragments()).toBeLessThan(5);
    expect(await store.documentCount()).toBe(COMPACT_EVERY_WRITES);
    expect(pipe.counters.errors).toBe(0);
    store.close();
  }, 30_000);

  test("writes that run while the store compacts all land", async () => {
    const { store, pipe, write } = await setup("overlap");
    for (let i = 0; i < 30; i++) await write(`n${i}.md`, `body ${i}`);
    await Promise.all([
      pipe.compact(),
      ...Array.from({ length: 10 }, (_, i) => write(`n${i}.md`, `changed ${i}`)),
      pipe.remove("n29.md"),
    ]);
    expect(pipe.counters.errors).toBe(0);
    expect(await store.documentCount()).toBe(29);
    store.close();
  }, 30_000);

  test("vector search stays exact after the store compacts", async () => {
    const dim = 64;
    const store = await openVaultStore({ dataDir: join(root, "exact"), slug: "v", dim });
    let seed = 1;
    const rand = (): number => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647 - 0.5;
    };
    const vector = (): Float32Array => Float32Array.from({ length: dim }, rand);
    const rows = (path: string, n: number) =>
      Array.from({ length: n }, (_, i) => ({
        path,
        chunkIndex: i,
        headingPath: [],
        text: `t${i}`,
        embedText: `t${i}`,
        frontmatter: {},
        links: [],
        tags: [],
        mtimeMs: 1,
        sha256: path,
        vector: vector(),
      }));
    const all = [...rows("a.md", 300), ...rows("b.md", 1200)];
    await store.upsert("a.md", all.slice(0, 300));
    await store.upsert("b.md", all.slice(300));
    await store.compact?.();
    const distance = (a: Float32Array, b: Float32Array): number =>
      a.reduce((sum, x, i) => sum + (x - (b[i] ?? 0)) ** 2, 0);
    for (let n = 0; n < 5; n++) {
      const query = vector();
      const exact = [...all]
        .sort((x, y) => distance(x.vector, query) - distance(y.vector, query))
        .slice(0, 10)
        .map((r) => `${r.path}#${r.chunkIndex}`);
      const ids = (hits: readonly { path: string; chunkIndex: number }[]): string[] =>
        hits.map((h) => `${h.path}#${h.chunkIndex}`);
      expect(ids(await store.search(query, { limit: 10 }))).toEqual(exact);
      const vectorArm = await store.searchHybrid(query, "", { mode: "vector", limit: 10 });
      expect(ids(vectorArm).slice(0, 10)).toEqual(exact);
    }
    store.close();
  }, 30_000);

  test("a failed compaction is logged and does not fail the write path", async () => {
    const lines: string[] = [];
    const logger = createLogger({ level: "warn", write: (l) => void lines.push(l) });
    for (const thrown of [new Error("disk full"), "disk full"]) {
      const { store, pipe } = await setup(
        `fail-${typeof thrown}`,
        { compact: () => Promise.reject(thrown) },
        logger,
      );
      await pipe.compact();
      expect(pipe.counters.errors).toBe(0);
      store.close();
    }
    expect(lines.filter((l) => l.includes("disk full"))).toHaveLength(2);
  });
});
