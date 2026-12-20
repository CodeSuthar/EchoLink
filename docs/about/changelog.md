---
title: Release Changelog
description: Official version release history and release notes for EchoLink.
outline: deep
---

# Changelog

All notable changes to **EchoLink** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.1.0] - 2026-12-21

### Added

- **Strictly Client-Free Core**: `new EchoLink({ nodes, clientId, send, connector })` removes `this.client` and all mandatory Discord.js coupling from the core library. Gateway adapters attach optionally via `connector` or `manager.use(connector)` (available both from `"echolink.js/connectors"` and `Connectors` on `"echolink.js"`), letting applications assign `client.manager = manager` without circular references.
- **NodeLink Audio Mixer (`AudioMixer` & `useMixer`)**: Native `/v4/sessions/:id/players/:guildId/mix` lifecycle (`add`, `list`, `setVolume`, `remove`, `clear`) with `MixStartedEvent` / `MixEndedEvent` (`mixStart` / `mixEnd`).
- **NodeLink Voice Receive (`VoiceReceiver` & `useVoiceReceiver`)**: Binary WebSocket client for `/v4/websocket/voice/:guildId` parsing `opus`, `ogg`, and `pcm_s16le` voice frames into typed events and per-user `Readable` streams.
- **Full NodeLink SponsorBlock Integration**: Native `GET` / `PATCH` / `POST` / `DELETE` endpoints on `.../sponsorblock`, supporting `actionTypes`, `skipMarginMs`, and `SponsorBlockSegmentsLoadedEvent`, while restricting `sponsor.ajay.app` polling to non-NodeLink nodes.
- **Extended NodeLink Playback, Filter & Resumption APIs**: Added chapters loading (`loadChapters`), song meaning (`loadMeaning`), `loudnessNormalizer`, `ducking`, `audioTrackId`, `flanger`/`phonograph`/`tesseract` filters, lowercase `highpass` payloads, 23+ search source prefixes + `:playlist:` modifier, session resumption (`autoResume`), `WorkerFailedEvent`, and `GUILD_CREATE` headless voice occupancy seeding.
- **Multi-Instance & Clean-Room Apache-2.0 Architecture**: Relaxed the single-instance lock to support multiple concurrent `EchoLink` instances + `createHooks(manager)` while preserving zero-argument primary hooks, alongside clean-room reimplementations of `Codec` (`BinaryTrackReader`/`BinaryTrackWriter`) and mathematical `FILTER_PRESETS`.

---

## [1.0.0] - 2026-12-02

### Added

- **Built-in Access & Action Hooks**: Added framework-independent hooks (`useEchoLink`, `usePlayer`, `createPlayer`, `destroyPlayer`, `search`, `useQueue`, `useTrack`, `useFilters`, `usePlayerManager`, `useNodeManager`, `useNode`, `useLyrics`, `useSponsorBlock`) with zero selector parameters for convenient usage without mutating the Discord client.
- **Single Active Instance Lifecycle**: EchoLink enforces a single active `EchoLink` manager instance per process and unregisters cleanly on `manager.destroy()`, preventing stale references and ambiguous hook resolution.
- **Global TypeScript Registry (`EchoLinkCustomTypes`)**: Added optional module augmentation and hook generic/manager inference so extended `EchoLink`, `Player`, `Queue`, `Filters`, `Node`, `NodeManager`, and `PlayerManager` subclasses retain full cross-class typing (`player.manager`, `player.queue`, `usePlayer()`, `useEchoLink()`).
- **Zero-Argument `init()` & Client-First `EchoLink` Constructor**: `new EchoLink(client, options)` serves as the primary exported class taking the Discord client as its required first argument, and `manager.init()` resolves the bot user ID automatically without parameters.
- **Dedicated API & Feature Documentation**: Added **[PlayerManager API](/api/PlayerManager.md)** (`manager.players`, `usePlayerManager()`, `useEchoLink().players`), **[AutoplayProvider API](/api/AutoplayProvider.md)**, **[GroupProvider API](/api/GroupProvider.md)**, **[Groups Feature Guide](/features/groups.md)**, and **[Access Hooks](/api/hooks.md)** documenting all access patterns alongside exporting/importing the initialized `EchoLink` instance.
- **Core Orchestration**:
  - `EchoLink`: Master audio client handling node clustering, shard dispatches, and event normalization.
  - `PlayerManager`: Functional collection managing guild player lifecycles and custom class instantiation.
  - `NodeManager`: Cluster management with least-load routing and penalty calculations based on CPU, playing players, and frame deficit.
  - `ThrottledQueue`: Concurrency-controlled player migration pool (max 5 simultaneous migrations, 50ms backpressure delay) for seamless node failover.
  - **Connectors**: Native support for Discord.js (v13, v14 including `clientReady` >= 14.22 without `ready` deprecation warnings, and v15), Eris, OceanicJS, and custom connectors.

- **FairPlay Persistent Queue Engine**:
  - `player.setFairPlay(enabled, options)`: First-class Player method that activates persistent, automatic fair queue management, preventing queue monopolization while preserving individual requester track order and currently playing tracks.
  - `player.reorganizeFairPlay(options)`: One-time queue reorganization method.
  - `player.fairPlay`: Boolean state indicating active FairPlay distribution.
  - **Stateful Continuous Rotation**: Tracks active requester rotation across playback transitions (`queue.next()`) and dynamically integrates new requesters mid-queue without resetting rotation for previously waiting users.
  - **Automated Lifecycle Integration**: Automatically maintains fair queue distribution across individual track additions, playlist/album additions, track removals, repeat mode queue repetitions, and autoplay recommendations.
  - **Clean Mode Toggling**: Calling `player.setFairPlay(false)` halts automatic reordering and restores normal FIFO behavior without modifying the existing queue.
  - Requester extraction supporting Discord User objects, GuildMember objects, string IDs, numbers, and custom resolver functions.
  - Fallback assignment for unassigned tracks without requester metadata.

- **Protocol & Codec**:
  - `Codec`: Clean-room binary Lavaplayer v1–v3 track decoder and encoder.
  - `Rest`: High-performance HTTP client with timeout aborts and server header inspection (`IamNodelink`).
  - `WebSocket`: Real-time WebSocket connection manager with heartbeat ping/pong, reconnect backoff, and latency tracking.
  - `CapabilityRegistry`: Dynamic server capability discovery (filters, plugins, sources).
  - `Normalizer`: Server-agnostic metadata enrichment for playlists and albums.

- **Audio Structures**:
  - `Player`: Full playback controls (`play`, `pause`, `resume`, `stop`, `seek`, `setVolume`, `changeNode`, `destroy`).
  - `Queue`: Advanced queue with repeat modes (`off`, `track`, `queue`), pluggable store interface (`QueueStore`), and duplicate prevention.
  - `Track` & `UnresolvedTrack`: Track wrappers with metadata accessors, cloning, and deferred resolution.
  - `SearchResult`: Universal response wrapper with type guards (`isTrack`, `isPlaylist`, `isSearch`, `isError`, `isEmpty`).
  - `Filters`: 15-band EQ, timescale, tremolo, vibrato, rotation, distortion, lowpass, highpass, echo, chorus, compressor, and popular audio presets (Nightcore, Vaporwave, Bassboost, 8D).
  - Intelligent Highpass fallback: Automatically approximates highpass filtering via equalizer attenuation on vanilla Lavalink nodes.

- **Feature Compatibility Providers**:
  - `LyricsProvider`: Native NodeLink `/loadlyrics` with automated fallback to LRCLIB.
  - `SponsorBlockProvider`: Native server segmentation with automated fallback to Ajay Harker's SponsorBlock API.
  - `GroupProvider`: Native NodeLink `/sessions/:id/groups` with client-side multi-player synchronization fallback.
  - `AutoplayProvider`: Algorithmic track recommendation resolution across YouTube Mix, Spotify, Deezer, and SoundCloud.

- **Developer Experience**:
  - Deep TypeScript cross-class type inference for custom Player, Queue, and Node classes.
  - Dual ESM (`.mjs`) and CommonJS (`.js`) distribution bundles with full TypeScript declaration maps (`.d.ts` and `.d.cts`).
