# Changelog

## [1.5.0](https://github.com/kickinrad/ob/compare/v1.4.0...v1.5.0) (2026-12-30)


### Features

* **mcp:** advertise read-only vault tools to clients ([#3](https://github.com/kickinrad/ob/issues/3)) ([9be39a4](https://github.com/kickinrad/ob/commit/9be39a4ccf74785a7429c91b63b8a55a8d43a67d))
* **sync:** retry sync forever by default and fail /healthz while sync stays down ([#28](https://github.com/kickinrad/ob/issues/28)) ([4066035](https://github.com/kickinrad/ob/commit/40660358cb39385aa1b4c60031157eb184b94753))


### Bug Fixes

* bound embedder memory and cut indexing CPU ([96dedc7](https://github.com/kickinrad/ob/commit/96dedc7bf21b5bf93658be75b880d5b02d22bea4))
* **deps:** ⬆️ move obsidian-headless to 0.0.14 ([9005619](https://github.com/kickinrad/ob/commit/9005619aa6d90b76b669233681038522fb083c3c))
* **deps:** pin @huggingface/transformers to 4.3.1 ([0752cc2](https://github.com/kickinrad/ob/commit/0752cc2acadd499cbf3798cd12f7359aaa788296))
* **embeddings:** bound ONNX memory across vault edits ([5bf6f51](https://github.com/kickinrad/ob/commit/5bf6f51033be8b77beb17111aaf8381561c3afb5))
* **embeddings:** cap inference batches for large notes ([f437475](https://github.com/kickinrad/ob/commit/f4374753de5bb61df562479e9e13218932e3eb42))
* **embeddings:** close child recycle shutdown races ([c4773a8](https://github.com/kickinrad/ob/commit/c4773a8ee3598107eb667aee468b6615fe75cd90))
* **embeddings:** recycle ONNX child to bound retained memory ([5efc2dc](https://github.com/kickinrad/ob/commit/5efc2dc460193afc508c6f588ae9dc17e516604b))
* **indexer:** 🐛 keep vector search exact after compaction ([ef5894a](https://github.com/kickinrad/ob/commit/ef5894a66b82dcfcf0018ecfd42356ce40423921))
* **indexer:** 🐛 skip unchanged notes and compact the store ([7368d36](https://github.com/kickinrad/ob/commit/7368d3635f19927fc02131ba51f2ddd5a0f5ee38))
* **mcp:** 🐛 answer sessionless probes without a server or a warning ([eec631a](https://github.com/kickinrad/ob/commit/eec631aad4867ebc46f6875afe3e751d665e27fe))
* **mcp:** 🐛 close open MCP sessions when shutdown starts ([e7dc298](https://github.com/kickinrad/ob/commit/e7dc29884ee02bb89f2aace85be22554aab92fe9))
* **mcp:** 🐛 drop the session before closing its server ([953d4d8](https://github.com/kickinrad/ob/commit/953d4d863e831040a8bdc387bd26fe344b844e70))
* **mcp:** 🐛 flush and keep open the GET event stream under Bun ([37088c7](https://github.com/kickinrad/ob/commit/37088c780a8200c7606a148df79773d93aa3cc3c))
* **mcp:** 🐛 let in-flight requests drain before closing sessions on shutdown ([4aa77eb](https://github.com/kickinrad/ob/commit/4aa77eb9b46a3f0a5db0b3fd78315678e7929990))
* native directory watches stop the fd leak and the hang it triggers ([#1](https://github.com/kickinrad/ob/issues/1)) ([1febb13](https://github.com/kickinrad/ob/commit/1febb13357161393e57f9566f9a93284466ebb57))
* track the latest Bun, whose fs.watch doesn't hold notes open ([#2](https://github.com/kickinrad/ob/issues/2)) ([4f00a16](https://github.com/kickinrad/ob/commit/4f00a16d085c0d206ca5ca77321036b0f04fdae1))


### Performance Improvements

* **embeddings:** ⚡ run ONNX on 2 threads ([95c0cd9](https://github.com/kickinrad/ob/commit/95c0cd95c779d5ecc290b171170c45743e007af0))

## [1.4.0](https://github.com/fx/ob/compare/v1.3.0...v1.4.0) (2026-09-15)


### Features

* **sync:** kill and restart a sync child that has stopped making progress ([#25](https://github.com/fx/ob/issues/25)) ([7d96b46](https://github.com/fx/ob/commit/7d96b46f161b858f428e3d20a05783cbc5201cab))
* **sync:** resolve and tail the upstream sync log, report it on /readyz ([#23](https://github.com/fx/ob/issues/23)) ([5834641](https://github.com/fx/ob/commit/58346415dbeaace1c56fdaed8eb47fccc6cf9a17))

## [1.3.0](https://github.com/fx/ob/compare/v1.2.0...v1.3.0) (2026-08-10)


### Features

* **mcp:** add scope resolution and scoped service deps ([#17](https://github.com/fx/ob/issues/17)) ([5b0a7f7](https://github.com/fx/ob/commit/5b0a7f7b4c4541d4e26df4d29064760cb408f93e))
* **mcp:** add scoped tool-surface helpers ([#16](https://github.com/fx/ob/issues/16)) ([20e86db](https://github.com/fx/ob/commit/20e86db9cd313c737ada634740a8b707d3b2f3f7))
* **mcp:** scope MCP sessions to a vault folder by URL ([#20](https://github.com/fx/ob/issues/20)) ([d4d8f36](https://github.com/fx/ob/commit/d4d8f36641a66a020f34c866aa63211e669f4d68))


### Bug Fixes

* **docker:** drop exact apt version pins that break on point releases ([#18](https://github.com/fx/ob/issues/18)) ([9b2dc9a](https://github.com/fx/ob/commit/9b2dc9a6b68a9bd07fce2585aa8d01a4f4d45dc6))

## [1.2.0](https://github.com/fx/ob/compare/v1.1.0...v1.2.0) (2026-07-02)


### Features

* **folders:** folder list/create/delete on REST and MCP ([#11](https://github.com/fx/ob/issues/11)) ([071d5ba](https://github.com/fx/ob/commit/071d5ba497a3c3a72c3de560b6ce1042d2198084))
* **read:** return extracted PDF text by default from read_file and REST JSON reads ([#8](https://github.com/fx/ob/issues/8)) ([b161236](https://github.com/fx/ob/commit/b161236cd1d863372539c04f08d16d3f9b39c977))


### Bug Fixes

* **indexer:** rank hybrid arms by relevance, not storage order ([#13](https://github.com/fx/ob/issues/13)) ([ae0a2c4](https://github.com/fx/ob/commit/ae0a2c46540da18054c906b31bcc99165dae49d6))

## [1.1.0](https://github.com/fx/ob/compare/v1.0.0...v1.1.0) (2026-05-06)


### Features

* env-driven ob sync-config bootstrap (change 0011) ([#4](https://github.com/fx/ob/issues/4)) ([09a9f21](https://github.com/fx/ob/commit/09a9f21059168f6cbc816c061c63b9ecaa1fdd2f))

## 1.0.0 (2026-05-04)


### Features

* initial public release ([d16fa74](https://github.com/fx/ob2/commit/d16fa744ddebf16a452b2e2fc4129cf43d4c04d3))

## Changelog
