# Changelog

All notable changes to this project will be documented in this file.

## [1.16.1](https://github.com/rakuzan-knu/Eternal/compare/v1.16.0...v1.16.1) (2026-12-01)

### 🐛 Bug Fixes

* **security:** bump tar to >=8.0.0 ([9faae11](https://github.com/rakuzan-knu/Eternal/commit/9faae11971bbc4fd191c0d0c04f91da91b7b8e0e))
* **security:** patch dependabot vulnerabilities and code scanning alerts ([f5b51a0](https://github.com/rakuzan-knu/Eternal/commit/f5b51a0f7f40f34d3e5d0665181dc5fde6cf2c11))
* **security:** patch terser and e2ee prototype pollution ([ebff6fe](https://github.com/rakuzan-knu/Eternal/commit/ebff6fe1b46dd82f12982c8a70cd01f28443c492))

### 🔧 Tooling & Dependencies

* **deps:** bump the dev-dependencies group across 1 directory with 11 updates ([#173](https://github.com/rakuzan-knu/Eternal/issues/173)) ([1460376](https://github.com/rakuzan-knu/Eternal/commit/1460376b95fb92139ad6d5fd02f2f71a1332550b))
* **infra:** bump the github-actions group across 1 directory with 10 updates ([#172](https://github.com/rakuzan-knu/Eternal/issues/172)) ([7384f79](https://github.com/rakuzan-knu/Eternal/commit/7384f79a838b14758ff759451e2aafdc10985109))

## [1.16.0](https://github.com/rakuzan-knu/Eternal/compare/v1.15.3...v1.16.0) (2026-12-01)

### ✨ Features

* search, moderation, events, reels HLS/pool, gateway and docs updates ([4ddfd60](https://github.com/rakuzan-knu/Eternal/commit/4ddfd60e0beca8680a6383a2e5def34c9a5c69f1))

## [1.15.3](https://github.com/rakuzan-knu/Eternal/compare/v1.15.2...v1.15.3) (2026-12-01)

### 🐛 Bug Fixes

* **security:** wire presence visibility filter and harden poll, mobile CSP and docker prod ([2adead8](https://github.com/rakuzan-knu/Eternal/commit/2adead89fcbb6cb7500ca9e46a05d05a27586661))

## [1.15.2](https://github.com/rakuzan-knu/Eternal/compare/v1.15.1...v1.15.2) (2026-11-30)

### 🐛 Bug Fixes

* **security:** remediate auth, CORS, privacy, XSS, races and infra ([30e654e](https://github.com/rakuzan-knu/Eternal/commit/30e654e119167de0d65ce4a1a2d6eff8380ac266))

### 🔧 Tooling & Dependencies

* **ci:** update pinned GitHub Actions ([#152](https://github.com/rakuzan-knu/Eternal/issues/152)) ([150fe35](https://github.com/rakuzan-knu/Eternal/commit/150fe355049756ed97715f08c85be8fef9ebcde2))
* **deps:** update verified development dependencies ([#163](https://github.com/rakuzan-knu/Eternal/issues/163)) ([9a80e7a](https://github.com/rakuzan-knu/Eternal/commit/9a80e7ac29f263f32f40d1766c8d2e97e3835e73))
* **deps:** update verified production dependencies ([#164](https://github.com/rakuzan-knu/Eternal/issues/164)) ([2bbf654](https://github.com/rakuzan-knu/Eternal/commit/2bbf65414ce7f51f01d9324676460056a204aadc))

### 📝 Documentation

* remove private detail from public release guides ([#167](https://github.com/rakuzan-knu/Eternal/issues/167)) ([e1fbe21](https://github.com/rakuzan-knu/Eternal/commit/e1fbe21c0d9f2b80b52f7e71fe1ca4e8c08939f0))

## [1.15.1](https://github.com/rakuzan-knu/Eternal/compare/v1.15.0...v1.15.1) (2026-11-22)

### 🐛 Bug Fixes

* restore secret scanning and patch Effect ([#166](https://github.com/rakuzan-knu/Eternal/issues/166)) ([9966674](https://github.com/rakuzan-knu/Eternal/commit/99666747c195526547bad62e23550f94d1aa2464))

### 📝 Documentation

* record November 9 deployment and store status ([#165](https://github.com/rakuzan-knu/Eternal/issues/165)) ([83d4bec](https://github.com/rakuzan-knu/Eternal/commit/83d4bec0199138c82399182fd5e4b26d1f2f9b74))

## [1.15.0](https://github.com/rakuzan-knu/Eternal/compare/v1.14.1...v1.15.0) (2026-11-22)

### ✨ Features

* **frontend:** prepare opt-in client diagnostics ([#161](https://github.com/rakuzan-knu/Eternal/issues/161)) ([733f8ac](https://github.com/rakuzan-knu/Eternal/commit/733f8ac3d8d36aed32b2eb2fffd34755670f9041))

### 🐛 Bug Fixes

* **backend:** minimize HTTP telemetry data ([#160](https://github.com/rakuzan-knu/Eternal/issues/160)) ([e71f7fc](https://github.com/rakuzan-knu/Eternal/commit/e71f7fcf7bffb5521e5ec438cf2fb4ec7dd06c2a))
* **backend:** persist family controls and clarify operator delivery ([#159](https://github.com/rakuzan-knu/Eternal/issues/159)) ([ffecc2c](https://github.com/rakuzan-knu/Eternal/commit/ffecc2c9a55037dfad8f6177f41c8ad971711b1e))
* **frontend:** restore Expo builds and Android startup ([#162](https://github.com/rakuzan-knu/Eternal/issues/162)) ([323aaf4](https://github.com/rakuzan-knu/Eternal/commit/323aaf4f00b333896b24d99c4e04a9f151fe567f))

## [1.14.1](https://github.com/rakuzan-knu/Eternal/compare/v1.14.0...v1.14.1) (2026-11-10)

### 🐛 Bug Fixes

* enforce retention and minimize completed service data ([#156](https://github.com/rakuzan-knu/Eternal/issues/156)) ([f293a05](https://github.com/rakuzan-knu/Eternal/commit/f293a05a18c24c530fb2b5c2d4b6546f8ed70838))

## [1.14.0](https://github.com/rakuzan-knu/Eternal/compare/v1.13.4...v1.14.0) (2026-11-08)

### ✨ Features

* self-service registration for Ukraine with teen privacy ([#155](https://github.com/rakuzan-knu/Eternal/issues/155)) ([d689236](https://github.com/rakuzan-knu/Eternal/commit/d68923699d24b2082484c1ef3168d949ccaf3ece))

## [1.13.4](https://github.com/rakuzan-knu/Eternal/compare/v1.13.3...v1.13.4) (2026-11-08)

### 🐛 Bug Fixes

* restrict location-based recommendations ([#154](https://github.com/rakuzan-knu/Eternal/issues/154)) ([cc6f771](https://github.com/rakuzan-knu/Eternal/commit/cc6f7719dc3a4101cd16e1bfd9353124d947dd1a))

## [1.13.3](https://github.com/rakuzan-knu/Eternal/compare/v1.13.2...v1.13.3) (2026-11-08)

### 🐛 Bug Fixes

* protect teen profiles and family safeguards ([#153](https://github.com/rakuzan-knu/Eternal/issues/153)) ([2eec6ee](https://github.com/rakuzan-knu/Eternal/commit/2eec6eeb9f659f63b6041eca4261c5d34e5aa42c))

### 🔧 Tooling & Dependencies

* **deps:** backport glob and minimatch security fixes ([8f2da0e](https://github.com/rakuzan-knu/Eternal/commit/8f2da0e455d23fa90e513f8c6bff422b1939c292))
* **deps:** migrate direct validation schemas to patched Zod 4 ([1cc90bb](https://github.com/rakuzan-knu/Eternal/commit/1cc90bbcb273e93cebaf43a44e5aa09e035af21a))
* **desktop:** bundle native library sources and verify rebuilds ([8a5687d](https://github.com/rakuzan-knu/Eternal/commit/8a5687dd01a1a092a73466ec0870f34e60397c23))
* **frontend:** align legal metadata and record store candidate acceptance ([5b95107](https://github.com/rakuzan-knu/Eternal/commit/5b9510770ad62b47741c68bc1af4126780a0d6d3))
* **frontend:** align privacy notices and diagnostics consent ([b7a883f](https://github.com/rakuzan-knu/Eternal/commit/b7a883fd8ceefc55065bc075ea7cfea3ef104f42))

### 📝 Documentation

* **frontend:** describe the actual diagnostics preference ([0340505](https://github.com/rakuzan-knu/Eternal/commit/034050541415ed3dde6c098309b89e2288e6a3c0))
* **infra:** record Microsoft certification submission and publication hold ([bafce54](https://github.com/rakuzan-knu/Eternal/commit/bafce54be4cb99f7ccbb896332613a14f9020d02))
* **infra:** record native licensing verification [skip ci] ([8150a9a](https://github.com/rakuzan-knu/Eternal/commit/8150a9a751c274c55d19ed2be7039aea01590464))

### ✅ Tests

* **backend:** verify data rights through isolated authenticated routes ([1116661](https://github.com/rakuzan-knu/Eternal/commit/1116661801876259182e53b2fa762a2965a07b86))
* **frontend:** verify bootstrap diagnostics consent and record final candidates ([c3a2469](https://github.com/rakuzan-knu/Eternal/commit/c3a2469dac2ec3a466b83ebf4922ec1884646f4d))

### 👷 CI/CD & Automation

* **desktop:** validate installed store candidates on disposable runners ([16a0044](https://github.com/rakuzan-knu/Eternal/commit/16a0044ccb4f67d2b0fb2e5da97f9abedbf91f5a))
* **infra:** give frontend coverage shards a fifteen minute budget ([1d6a253](https://github.com/rakuzan-knu/Eternal/commit/1d6a2535abb2553113a5599c5e73134a228c4c87))
* **infra:** install missing Microsoft certification toolkit on runners ([5fdc720](https://github.com/rakuzan-knu/Eternal/commit/5fdc720a42ff6bd2c2117bd5b2edff64500bb7be))
* **infra:** launch strict Snap checks in a systemd user scope ([9849a2d](https://github.com/rakuzan-knu/Eternal/commit/9849a2d911848cbdef2b7c41135e032fc92c6aca))
* **infra:** provide a display for native source checks ([cb2a4bb](https://github.com/rakuzan-knu/Eternal/commit/cb2a4bb9b55878266bb5a99175e2e8b4196187a4))
* **infra:** retry official Electron download before smoke tests ([c5804bb](https://github.com/rakuzan-knu/Eternal/commit/c5804bb062ed6c2b05805e7ee672e11b5f9b54bb))
* **infra:** verify desktop candidates before publication ([a65563f](https://github.com/rakuzan-knu/Eternal/commit/a65563fdab41ad6255700f2db75cb37e085215a9))

## [1.13.2](https://github.com/rakuzan-knu/Eternal/compare/v1.13.1...v1.13.2) (2026-11-07)

### 🐛 Bug Fixes

* **desktop:** ship supplemental dependency license notices ([3da1c9d](https://github.com/rakuzan-knu/Eternal/commit/3da1c9db2997dc709e4930593700e61e7021a3ba))

## [1.13.1](https://github.com/rakuzan-knu/Eternal/compare/v1.13.0...v1.13.1) (2026-11-07)

### 🐛 Bug Fixes

* **desktop:** preserve Snapcraft desktop asset discovery ([4b1b658](https://github.com/rakuzan-knu/Eternal/commit/4b1b658ee128eb5fc07f927bfb9019ee8b86da63))
* **desktop:** read MSIX policies without launching PowerShell ([78bc5d5](https://github.com/rakuzan-knu/Eternal/commit/78bc5d51206c8671e759306244150f78794a32b6))

### 👷 CI/CD & Automation

* **desktop:** allow LXD build egress through Docker forwarding ([721e094](https://github.com/rakuzan-knu/Eternal/commit/721e094f3998aad85df2232e6d9a589dc83316bc))
* **desktop:** normalize blank optional macOS certificate input ([c171225](https://github.com/rakuzan-knu/Eternal/commit/c17122586ce48b498b4efb110794bb91b4bdffc9))
* **desktop:** use host SDK for cross-architecture MSIX packaging ([df1a8cf](https://github.com/rakuzan-knu/Eternal/commit/df1a8cfbd16add85ede06235ce7f3ff37ccd0908))

## [1.13.0](https://github.com/rakuzan-knu/Eternal/compare/v1.12.3...v1.13.0) (2026-11-07)

### ✨ Features

* **frontend:** add desktop clients and store release pipeline ([#145](https://github.com/rakuzan-knu/Eternal/issues/145)) ([2b98bd3](https://github.com/rakuzan-knu/Eternal/commit/2b98bd3530704c6e3e4cc37d0ea7053911a790ed))

## [1.12.3](https://github.com/rakuzan-knu/Eternal/compare/v1.12.2...v1.12.3) (2026-11-07)

### 🐛 Bug Fixes

* remove unavailable two-factor authentication guidance ([608463c](https://github.com/rakuzan-knu/Eternal/commit/608463c981d7e9c7f651419f17a899d3cb9a15f2))

## [1.12.2](https://github.com/rakuzan-knu/Eternal/compare/v1.12.1...v1.12.2) (2026-11-07)

### 🐛 Bug Fixes

* **security:** gate registrations and replace simulated data export ([#147](https://github.com/rakuzan-knu/Eternal/issues/147)) ([4209fd3](https://github.com/rakuzan-knu/Eternal/commit/4209fd3bf78cf122a77ec254c654376c31eb245f))

## [1.12.1](https://github.com/rakuzan-knu/Eternal/compare/v1.12.0...v1.12.1) (2026-11-05)

### 🐛 Bug Fixes

* **frontend:** remove personal email and unsupported legal contacts ([#146](https://github.com/rakuzan-knu/Eternal/issues/146)) ([a06a85f](https://github.com/rakuzan-knu/Eternal/commit/a06a85f21899e01c1065ef4da2765c4fde249e3e))

## [1.12.0](https://github.com/rakuzan-knu/Eternal/compare/v1.11.0...v1.12.0) (2026-10-28)

### ✨ Features

* **mobile:** complete mobile parity with chat, settings, localization and push ([e663fb4](https://github.com/rakuzan-knu/Eternal/commit/e663fb405cc543815a6f236893d248eebcf5bd93))

## [1.11.0](https://github.com/rakuzan-knu/Eternal/compare/v1.10.8...v1.11.0) (2026-10-27)

### ✨ Features

* **chat:** add private community channels and inherited notifications ([#135](https://github.com/rakuzan-knu/Eternal/issues/135)) ([b818212](https://github.com/rakuzan-knu/Eternal/commit/b818212b7881809bf6ff1f9b7fbd9be354e898a8))

### 📝 Documentation

* **frontend:** add reviewer overview and correct source paths ([#140](https://github.com/rakuzan-knu/Eternal/issues/140)) ([5b8d792](https://github.com/rakuzan-knu/Eternal/commit/5b8d7929a649568c5ff6abca527c2965eac56245))

## [1.10.8](https://github.com/rakuzan-knu/Eternal/compare/v1.10.7...v1.10.8) (2026-10-21)

### 🐛 Bug Fixes

* **frontend:** improve accessibility and preserve local feature fixes ([f2d6642](https://github.com/rakuzan-knu/Eternal/commit/f2d66423ed17bf9ba5ff8449b37723a1d975c894))

## [1.10.7](https://github.com/rakuzan-knu/Eternal/compare/v1.10.6...v1.10.7) (2026-10-20)

### 🐛 Bug Fixes

* **auth:** repair OAuth callbacks and Roblox ownership verification ([#134](https://github.com/rakuzan-knu/Eternal/issues/134)) ([14a58c0](https://github.com/rakuzan-knu/Eternal/commit/14a58c0963a31b9cde2429d63defbc773fa103bd))

## [1.10.6](https://github.com/rakuzan-knu/Eternal/compare/v1.10.5...v1.10.6) (2026-10-20)

### 🐛 Bug Fixes

* **auth:** restore account lookup and match mobile password validation ([#133](https://github.com/rakuzan-knu/Eternal/issues/133)) ([354acaf](https://github.com/rakuzan-knu/Eternal/commit/354acaf08826a8c7bcead140cd0285ab992f9022))

## [1.10.5](https://github.com/rakuzan-knu/Eternal/compare/v1.10.4...v1.10.5) (2026-10-19)

### 🐛 Bug Fixes

* improve post interactions, skeleton motion and GIF search ([#132](https://github.com/rakuzan-knu/Eternal/issues/132)) ([44070b7](https://github.com/rakuzan-knu/Eternal/commit/44070b73a820751bd117cbae251005fd3a982432))

## [1.10.4](https://github.com/rakuzan-knu/Eternal/compare/v1.10.3...v1.10.4) (2026-10-17)

### 🐛 Bug Fixes

* correct post interactions, loading states and SoundCloud playback ([#128](https://github.com/rakuzan-knu/Eternal/issues/128)) ([1deb3b0](https://github.com/rakuzan-knu/Eternal/commit/1deb3b0382f2ebdd67969a93ec58ffe700dc8474))

## [1.10.3](https://github.com/rakuzan-knu/Eternal/compare/v1.10.2...v1.10.3) (2026-10-17)

### 🐛 Bug Fixes

* **frontend:** remove search provider branding ([#127](https://github.com/rakuzan-knu/Eternal/issues/127)) ([5415019](https://github.com/rakuzan-knu/Eternal/commit/541501951befa20156e03b0340ef51090ea1725b))

## [1.10.2](https://github.com/rakuzan-knu/Eternal/compare/v1.10.1...v1.10.2) (2026-10-17)

### 🐛 Bug Fixes

* **infra:** prepare free Algolia activation ([#126](https://github.com/rakuzan-knu/Eternal/issues/126)) ([75bd4b3](https://github.com/rakuzan-knu/Eternal/commit/75bd4b39500aeccda6acf53b8ddf438d5444a084))

## [1.10.1](https://github.com/rakuzan-knu/Eternal/compare/v1.10.0...v1.10.1) (2026-10-17)

### 🐛 Bug Fixes

* **infra:** prepare Astra Secure Connect Bundle at runtime ([#125](https://github.com/rakuzan-knu/Eternal/issues/125)) ([35b3149](https://github.com/rakuzan-knu/Eternal/commit/35b314909ac558f8332c9d16a38ff558b5916f80))

## [1.10.0](https://github.com/rakuzan-knu/Eternal/compare/v1.9.1...v1.10.0) (2026-10-17)

### ✨ Features

* **backend:** add Cassandra message body archive and optional identity search ([#124](https://github.com/rakuzan-knu/Eternal/issues/124)) ([6f1b3a9](https://github.com/rakuzan-knu/Eternal/commit/6f1b3a996a6191e02fc36239dc7c7fac226cb44f))

## [1.9.1](https://github.com/rakuzan-knu/Eternal/compare/v1.9.0...v1.9.1) (2026-10-16)

### 🐛 Bug Fixes

* **infra:** bound media retention and free-tier resource usage ([#123](https://github.com/rakuzan-knu/Eternal/issues/123)) ([7664955](https://github.com/rakuzan-knu/Eternal/commit/76649558e21880c43b950957603df661455b4812))

## [1.9.0](https://github.com/rakuzan-knu/Eternal/compare/v1.8.0...v1.9.0) (2026-10-16)

### ✨ Features

* **infra:** split services and bound free-tier media traffic ([#115](https://github.com/rakuzan-knu/Eternal/issues/115)) ([e56a868](https://github.com/rakuzan-knu/Eternal/commit/e56a868afc3253a018ccf4a01639f81aa837ee6d))

## [1.8.0](https://github.com/rakuzan-knu/Eternal/compare/v1.7.1...v1.8.0) (2026-10-15)

### ✨ Features

* **frontend:** add themes settings, shop system. alot improvements ([#94](https://github.com/rakuzan-knu/Eternal/issues/94)) ([f2e87a4](https://github.com/rakuzan-knu/Eternal/commit/f2e87a4032862e24d74f456c4380a673b8531375))

## [1.7.1](https://github.com/rakuzan-knu/Eternal/compare/v1.7.0...v1.7.1) (2026-10-13)

### 🐛 Bug Fixes

* **security:** resolve Dependabot vulnerabilities and CodeQL/Trivy alerts ([#120](https://github.com/rakuzan-knu/Eternal/issues/120)) ([4f2331f](https://github.com/rakuzan-knu/Eternal/commit/4f2331f0b6e889d50d5fea6a178b9aba2bcdc101)), closes [#184](https://github.com/rakuzan-knu/Eternal/issues/184) [#186](https://github.com/rakuzan-knu/Eternal/issues/186) [#178](https://github.com/rakuzan-knu/Eternal/issues/178) [#183](https://github.com/rakuzan-knu/Eternal/issues/183)

### 🔧 Tooling & Dependencies

* **deps:** bump the dev-dependencies group across 1 directory with 12 updates ([#113](https://github.com/rakuzan-knu/Eternal/issues/113)) ([53d9b72](https://github.com/rakuzan-knu/Eternal/commit/53d9b726e378a68d0c2194c723fb2003244256ed))
* **infra:** bump the github-actions group across 2 directories with 9 updates ([#111](https://github.com/rakuzan-knu/Eternal/issues/111)) ([adc5681](https://github.com/rakuzan-knu/Eternal/commit/adc56817195a62f267f60fe4814ef24318ec6d3a))
* **infra:** ignore mobile/expo native packages and align commit scopes in dependabot config ([#117](https://github.com/rakuzan-knu/Eternal/issues/117)) ([6e2a33e](https://github.com/rakuzan-knu/Eternal/commit/6e2a33e03689a274f1a38a9f0dc0e7d7f6d7d326))

## [1.7.0](https://github.com/rakuzan-knu/Eternal/compare/v1.6.0...v1.7.0) (2026-10-13)

### ✨ Features

* **frontend:** add mobile feed, stories, search and music hub ([#91](https://github.com/rakuzan-knu/Eternal/issues/91)) ([1697b3d](https://github.com/rakuzan-knu/Eternal/commit/1697b3d1083c605ae43ba2a0a1def008f20e4789)), closes [#1159](https://github.com/rakuzan-knu/Eternal/issues/1159)

## [1.6.0](https://github.com/rakuzan-knu/Eternal/compare/v1.5.0...v1.6.0) (2026-10-05)

### ✨ Features

* **security:** harden storage isolation, websocket auth refresh, and CORS policy ([#109](https://github.com/rakuzan-knu/Eternal/issues/109)) ([0cc9f23](https://github.com/rakuzan-knu/Eternal/commit/0cc9f236a02d3aa749a3165e3cc57f266b69142c))

## [1.5.0](https://github.com/rakuzan-knu/Eternal/compare/v1.4.0...v1.5.0) (2026-10-05)

### ✨ Features

* **auth:** harden token cookies, add safeSessionStorage, and mirror preferences ([#108](https://github.com/rakuzan-knu/Eternal/issues/108)) ([e379fee](https://github.com/rakuzan-knu/Eternal/commit/e379fee3fdec889ceca490a2f06477ba2bf805e9))

## [1.4.0](https://github.com/rakuzan-knu/Eternal/compare/v1.3.6...v1.4.0) (2026-10-05)

### ✨ Features

* **frontend:** document reusable design and preserve interaction continuity ([#106](https://github.com/rakuzan-knu/Eternal/issues/106)) ([3efae12](https://github.com/rakuzan-knu/Eternal/commit/3efae12456896f8efb3c28c4c697d9e152b76309))

## [1.3.6](https://github.com/rakuzan-knu/Eternal/compare/v1.3.5...v1.3.6) (2026-10-05)

### 🐛 Bug Fixes

* **infra:** resolve pipeline failures across docker, storybook, sentry, and chaos suite ([#107](https://github.com/rakuzan-knu/Eternal/issues/107)) ([5afe1d7](https://github.com/rakuzan-knu/Eternal/commit/5afe1d72fb100dd90682582f1327e57f85f5492e))

### 🔧 Tooling & Dependencies

* **deps:** bump github-actions group (docker/login-action, sbom-action) ([#105](https://github.com/rakuzan-knu/Eternal/issues/105)) ([1e26b72](https://github.com/rakuzan-knu/Eternal/commit/1e26b72efc0b41f6b8d0e8970beed2968b168f70))
* **deps:** bump production-dependencies (aws-sdk, framer-motion, katex) ([#104](https://github.com/rakuzan-knu/Eternal/issues/104)) ([87f3652](https://github.com/rakuzan-knu/Eternal/commit/87f3652926ff6b22cbb0857e4291fd4560749ef4))

## [1.3.5](https://github.com/rakuzan-knu/social-network/compare/v1.3.4...v1.3.5) (2026-10-04)

### 🐛 Bug Fixes

* **security:** resolve all dependabot and code scanning vulnerabilities ([#102](https://github.com/rakuzan-knu/social-network/issues/102)) ([d5a2a11](https://github.com/rakuzan-knu/social-network/commit/d5a2a11c20fb88593d9ea4a43c43dbc6f8405922))

## [1.3.4](https://github.com/rakuzan-knu/social-network/compare/v1.3.3...v1.3.4) (2026-10-04)

### 🐛 Bug Fixes

* **security:** resolve dependabot lockfile indexing and code scanning sarif pipelines ([#99](https://github.com/rakuzan-knu/social-network/issues/99)) ([3f19263](https://github.com/rakuzan-knu/social-network/commit/3f1926379027c3e872cffb60e484f500d72b128f))

## [1.3.3](https://github.com/rakuzan-knu/social-network/compare/v1.3.2...v1.3.3) (2026-10-04)

### 🐛 Bug Fixes

* **security:** resolve dependabot and code scanning vulnerabilities ([#98](https://github.com/rakuzan-knu/social-network/issues/98)) ([440c94a](https://github.com/rakuzan-knu/social-network/commit/440c94a6e9190cd1291d4fa52a36a82f0fa3763c))

## [1.3.2](https://github.com/rakuzan-knu/social-network/compare/v1.3.1...v1.3.2) (2026-10-04)

### 🐛 Bug Fixes

* **backend:** align RedisIoAdapter logger visibility with IoAdapter ([516bf74](https://github.com/rakuzan-knu/social-network/commit/516bf74b6c988faade15ba3a04ad34c63ece918b))

### 🔧 Tooling & Dependencies

* **ci)(deps:** bump the github-actions group across 1 directory with 4 updates ([f66b5b6](https://github.com/rakuzan-knu/social-network/commit/f66b5b6279d9e61c61ffdf284ae6a4a39ec47f1d))
* **ci:** merge PR [#95](https://github.com/rakuzan-knu/social-network/issues/95) github-actions updates ([2650bc5](https://github.com/rakuzan-knu/social-network/commit/2650bc5c4e89d0789fe4edde5783761d4d0c81d2))
* **deps)(deps-dev:** bump the dev-dependencies group with 23 updates ([075c9e7](https://github.com/rakuzan-knu/social-network/commit/075c9e7523949b3d6c80765eb06cb3754025e4fd))
* **deps)(deps:** bump the production-dependencies group with 24 updates ([fdc5ed2](https://github.com/rakuzan-knu/social-network/commit/fdc5ed23afaa02ba32d86b9b3a3b30a4cfb1afcb))
* **deps:** bump production-dependencies group with 24 updates (PR [#96](https://github.com/rakuzan-knu/social-network/issues/96)) ([6ab1eed](https://github.com/rakuzan-knu/social-network/commit/6ab1eed6dc6683efd95fcd3e302f74893b1af96a))
* **deps:** merge PR [#97](https://github.com/rakuzan-knu/social-network/issues/97) dev-dependencies updates with types resilience fix ([bd68a85](https://github.com/rakuzan-knu/social-network/commit/bd68a854bd6798c0c53447e1feaca939bfc43a51))

## [1.3.1](https://github.com/rakuzan-knu/social-network/compare/v1.3.0...v1.3.1) (2026-10-03)

### 🐛 Bug Fixes

* **deps:** align react with react-dom 19.3.0 and pin react-native to expo 52 ([17f9a63](https://github.com/rakuzan-knu/social-network/commit/17f9a6314705743113cbf7c1368d50f6c7673e38))

### 🔧 Tooling & Dependencies

* **ci)(deps:** bump the github-actions group across 2 directories with 28 updates ([6619cb3](https://github.com/rakuzan-knu/social-network/commit/6619cb3cd3a62ef95b02366a420294e7474d5dbc))
* **ci:** merge PR [#88](https://github.com/rakuzan-knu/social-network/issues/88) github-actions updates ([a5a9e97](https://github.com/rakuzan-knu/social-network/commit/a5a9e97b3bb17d2a2ef6d1a45eb190e3616ac04a))
* **deps)(deps:** bump the production-dependencies group across 1 directory with 18 updates ([feaccb6](https://github.com/rakuzan-knu/social-network/commit/feaccb6274e446c8f30445fbc85d99f0b855cac3))
* **deps:** ignore major updates and expo-managed dependencies in dependabot ([1cbbad0](https://github.com/rakuzan-knu/social-network/commit/1cbbad060f6f0f07bb0bfe75bcfa2c0f54736937))

## [1.3.0](https://github.com/rakuzan-knu/social-network/compare/v1.2.0...v1.3.0) (2026-09-17)

### ✨ Features

* **backend:** complete system hardening, resilience and performance optimization [SOC-57] ([#79](https://github.com/rakuzan-knu/social-network/issues/79)) ([a29bc22](https://github.com/rakuzan-knu/social-network/commit/a29bc22daa2790bd62eae9669933b0694fd247e4))
* **frontend:** add comprehensive legal, privacy, safety and seo pages ([#78](https://github.com/rakuzan-knu/social-network/issues/78)) ([e090828](https://github.com/rakuzan-knu/social-network/commit/e090828ef50994c9ea7563eea5a1dae025f060d5))
* **infra:** resolved all security errors ([#69](https://github.com/rakuzan-knu/social-network/issues/69)) ([1ef3d0c](https://github.com/rakuzan-knu/social-network/commit/1ef3d0c709e265e4f8f41e0673bc2d2c1185e451))

### 🐛 Bug Fixes

* **chat:** fix contextual menus, notifications system, dnd and tab ba… ([#70](https://github.com/rakuzan-knu/social-network/issues/70)) ([fb65ad8](https://github.com/rakuzan-knu/social-network/commit/fb65ad83b8881a12a41963b50950f1316bd005bc))
* **chat:** improve group avatar, toasts and sidebar badge [SOC-89] ([#74](https://github.com/rakuzan-knu/social-network/issues/74)) ([df71dd7](https://github.com/rakuzan-knu/social-network/commit/df71dd73e4ce14be518a635b611c79e9aeb5199a))
* **chat:** site design improvements, voice and video notes, and ui fixes ([#67](https://github.com/rakuzan-knu/social-network/issues/67)) ([8c69478](https://github.com/rakuzan-knu/social-network/commit/8c694786a8cc1f230a8dbc882d487d0fc10f4e32))
* **frontend:** fix voice note uploads, comment modal ([#68](https://github.com/rakuzan-knu/social-network/issues/68)) ([e6f7c1a](https://github.com/rakuzan-knu/social-network/commit/e6f7c1a577253bafcbd1eb2782e05a51bfd0edc4))

## [1.2.0](https://github.com/rakuzan-knu/social-network/compare/v1.1.0...v1.2.0) (2026-08-18)

## [1.1.0](https://github.com/rakuzan-knu/social-network/compare/v1.0.4...v1.1.0) (2026-08-17)

## [1.0.4](https://github.com/rakuzan-knu/social-network/compare/v1.0.3...v1.0.4) (2026-08-15)

## [1.0.3](https://github.com/rakuzan-knu/social-network/compare/v1.0.2...v1.0.3) (2026-08-14)

## [1.0.2](https://github.com/rakuzan-knu/social-network/compare/v1.0.1...v1.0.2) (2026-08-14)

## [1.0.1](https://github.com/rakuzan-knu/social-network/compare/v1.0.0...v1.0.1) (2026-08-14)

## [1.0.0] - 2026-08-14

### ✨ Features
- **User & Profile:**
  - Added user badges system, verification checkmarks, and GitHub OAuth/profile integration (`#43`)
  - Added public/private profiles, avatar & banner upload, follow/unfollow system, and followers list (`[SOC-5]`, `[SOC-29]`)
  - Added settings for privacy, active user sessions, and follow request approvals
- **Feed & Posts:**
  - Implemented core Feed API: posts CRUD, likes, comments, and share counter (`[SOC-4]`, `[SOC-27]`, `#41`)
  - Added Polls model with interactive voting API and post attachments (`[SOC-38]`, `#40`)
  - Formatted post timestamps with explicit ISO serialization (`#26`)
- **Real-Time Chat & WebSockets:**
  - Designed database schema for conversations, participants, and direct messages (`#12`, `[SOC-12]`, `[SOC-18]`)
  - Initialized Socket.IO Gateway with JWT handshake authentication (`[SOC-15]`, `[SOC-16]`)
  - Added conversation rooms, active presence, typing indicators, and user join/leave events (`[SOC-13]`, `#20`)
  - Added `send_message` event with database persistence, room broadcast, and per-user Redis rate limiting (`[SOC-14]`, `[SOC-19]`, `#21`, `#22`)
  - Added `mark_as_read` event and real-time read receipt broadcasts (`[SOC-20]`, `#23`)
  - Built complete interactive chat UI on frontend connected to real-time WebSocket events (`#31`)
- **Authentication & Security:**
  - Implemented JWT access and refresh token authentication with Argon2 password hashing and AuthGuards (`[SOC-6]`, `[SOC-23]`)
  - Built frontend authentication pages: Login, Register, Forgot Password, Reset Password (`[SOC-7]`)
  - Integrated Throttler rate limiting and security headers

### ⚡ Performance & Caching
- Added Redis cache-aside layer for read-heavy endpoints (`[SOC-22]`)
- Optimized Docker multistage builds with Alpine Linux, Tini process manager, and layer caching (`[SOC-26]`)

### 👷 CI/CD & Infrastructure
- Set up automated GitOps Terraform infrastructure for Vercel (frontend), Render (backend), Cloudflare Load Balancers, and AWS Budgets (`#42`)
- Automated CI pipeline with E2E tests, Unit tests, Linting, Prettier, TypeScript validation, Lighthouse, and Commitlint (`[SOC-8]`, `[SOC-25]`)
- Added container security scanning with Trivy and cryptographic image signing with Sigstore Cosign
- Configured automated versioning, changelog generation, and GitHub releases with Semantic Release (`[SOC-42]`)
- Configured auto-migration deployment on container startup for Supabase PostgreSQL

### 🐛 Bug Fixes
- Fixed Render Node.js startup crash by sanitizing `--optimize-for-size` from `NODE_OPTIONS`
- Fixed Prisma schema syntax errors and aligned relation fields (`[SOC-0]`)
- Fixed Docker tag metadata synchronization for GitHub Container Registry (`main` tag)
- Fixed Semantic Release push permissions with `RELEASE_PAT` support for branch protection

### 📝 Documentation
- Added comprehensive Architecture, Runbooks, Disaster Recovery failover, Observability, and Contributing guides (`[SOC-45]`, `#32`)
