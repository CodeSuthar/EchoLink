---
title: Classes Reference
description: Comprehensive index and technical reference for all exported classes in EchoLink.
---

# 🏛️ Classes Reference

This page provides an exhaustive directory of all classes exported by `echolink`. All classes are accessible directly via package imports without requiring wrapper getters or dynamic lookups.

---

## 📋 Classes Quick Directory

| Class | Category | Role | Extends |
| :--- | :--- | :--- | :--- |
| [`EchoLink`](#echolink) | Core | Root orchestrator for nodes, players, voice states, and events | `TypedEmitter<ManagerEvents>` |
| [`Player`](#player) | Audio | Guild audio controller managing playback, filters, and timers | `TypedEmitter<PlayerEvents>` |
| [`Queue`](#queue) | Audio | FairPlay-enabled track queue with repeat modes and history | — |
| [`Filters`](#filters) | Audio | Real-time DSP audio filter engine (16 effects & presets) | — |
| [`Node`](#node) | Protocol | WebSocket and REST client for a single audio server instance | `TypedEmitter` |
| [`NodeManager`](#nodemanager) | Core | Cluster balancer, health checker, and failover manager | — |
| [`PlayerManager`](#playermanager) | Core | Registry and lifecycle coordinator for active guild players | `MiniMap<string, Player>` |
| [`Track`](#track) | Data | Resolved audio track model with metadata and requester info | — |
| [`UnresolvedTrack`](#unresolvedtrack) | Data | Lazy track placeholder for Spotify, Apple Music, and Deezer | — |
| [`SearchResult`](#searchresult) | Data | Query response container for tracks, playlists, and searches | — |
| [`Rest`](#rest) | Protocol | HTTP REST client for Lavalink/NodeLink v4 endpoints | — |
| [`WebSocket`](#websocket) | Protocol | Resilient WebSocket transport with automatic reconnection | `TypedEmitter` |
| [`LyricsProvider`](#lyricsprovider) | Feature | Synchronized line-by-line lyrics engine with timestamp matcher | — |
| [`SponsorBlockProvider`](#sponsorblockprovider) | Feature | Automated segment skipper for sponsorships, intros, and music breaks | — |
| [`AutoplayProvider`](#autoplayprovider) | Feature | Intelligent recommendation generator for empty queue transitions | — |
| [`GroupProvider`](#groupprovider) | Feature | Multi-guild listening rooms and synchronized group playback | — |
| [`Connectors.DiscordJS`](#connectors-discordjs) | Gateway | Connector for Discord.js v14 client event dispatching | `Connector` |
| [`Connectors.OceanicJS`](#connectors-oceanicjs) | Gateway | Connector for Oceanic.js client event dispatching | `Connector` |
| [`Connectors.Discordeno`](#connectors-discordeno) | Gateway | Connector for Discordeno client event dispatching | `Connector` |
| [`Connectors.Eris`](#connectors-eris) | Gateway | Connector for Eris client event dispatching | `Connector` |
| [`Connectors.Seyfert`](#connectors-seyfert) | Gateway | Connector for Seyfert client event dispatching | `Connector` |
| [`MiniMap`](#minimap) | Utility | High-performance Map subclass with functional collection helpers | `Map<K, V>` |
| [`ThrottledQueue`](#throttledqueue) | Utility | Token-bucket rate-limiting queue for burst protection | — |
| [`TypedEmitter`](#typedemitter) | Utility | Strictly-typed EventEmitter underpinning all reactive classes | `EventEmitter` |

---

## `EchoLink`

The primary entry point of the library. It coordinates server connections ([`Node`](#node)), creates and routes audio players ([`Player`](#player)), exposes active players via [`PlayerManager`](/api/PlayerManager.md) (`manager.players`), intercepts Discord gateway voice packets via [Connectors](#connectors-discordjs), and broadcasts library-wide events.

### Constructor

::: code-group

```javascript [JavaScript]
const { EchoLink, Connectors } = require("echolink");

const manager = new EchoLink(client, {
  nodes: [
    { host: "127.0.0.1", port: 2333, password: "youshallnotpass" }
  ],
  connector: new Connectors.DiscordJS(client),
  autoDestroyOnIdle: true,
  idleTimeout: 180000,
  autoDestroyOnEmpty: true,
  emptyTimeout: 180000,
  pauseOnEmpty: true,
  resumeOnJoin: true,
  includeBots: false,
  defaultSearchPlatform: "ytmsearch"
});
```

```typescript [TypeScript]
import { EchoLink, Connectors, type ManagerOptions } from "echolink";

const options: ManagerOptions = {
  nodes: [
    { host: "127.0.0.1", port: 2333, password: "youshallnotpass" }
  ],
  connector: new Connectors.DiscordJS(client),
  autoDestroyOnIdle: true,
  idleTimeout: 180000,
  autoDestroyOnEmpty: true,
  emptyTimeout: 180000,
  pauseOnEmpty: true,
  resumeOnJoin: true,
  includeBots: false,
  defaultSearchPlatform: "ytmsearch"
};

const manager = new EchoLink(client, options);
```

:::

### Properties

| Property | Type | Description |
| :--- | :--- | :--- |
| `nodes` | [`NodeManager`](#nodemanager) | Internal registry and load balancer for audio server nodes. |
| `players` | [`PlayerManager`](#playermanager) | Active guild players indexed by Discord guild ID. |
| `options` | `ManagerOptions` | Normalized configuration options passed to the manager. |
| `connector` | `Connector \| undefined` | Bound Discord library gateway connector. |
| `lyrics` | [`LyricsProvider`](#lyricsprovider) | Global lyrics fetching and synchronization engine. |
| `sponsorBlock` | [`SponsorBlockProvider`](#sponsorblockprovider) | Global SponsorBlock skip segment provider. |
| `autoplay` | [`AutoplayProvider`](#autoplayprovider) | Autoplay recommendation engine. |
| `groups` | [`GroupProvider`](#groupprovider) | Group listening and multi-guild synchronizer. |

### Key Methods

| Method | Return Type | Description |
| :--- | :--- | :--- |
| `init()` | `Promise<this>` | Initializes the manager, resolves the bot ID from `client`, and connects nodes. |
| `use(connector, client?)` | `this` | Attaches a gateway connector dynamically at runtime. |
| `search(query, requester?)` | `Promise<SearchResult>` | Searches for tracks, playlists, or direct URLs across configured platforms. |
| `createPlayer(options: PlayerCreateOptions)` | `Player` | Creates or retrieves an existing audio player for a guild. |
| `getPlayer(guildId: string)` | `Player \| undefined` | Retrieves an active player by guild ID. |
| `destroyPlayer(guildId: string, reason?: string)` | `Promise<void>` | Gracefully stops, disconnects, and destroys a guild player. |
| `handleVoiceUpdate(packet: unknown)` | `void` | Ingests raw `VOICE_STATE_UPDATE` and `VOICE_SERVER_UPDATE` packets (`packetUpdate` alias). |
| `handleVoiceStateUpdate(oldState, newState?)` | `void` | Forwards library `voiceStateUpdate` events when no connector is attached. |
| `sendToShard(guildId, payload)` | `void` | Sends an OP 4 voice payload to the configured shard sender or connector. |
| `destroy()` | `Promise<void>` | Destroys all players, disconnects nodes, cleans up connector, and unregisters from hooks. |

---

## `Player`

Controls playback for an individual Discord guild. Manages voice gateway connections, volume, 16 real-time DSP audio filters, repeat modes, and automatic idle/empty channel timeouts.

### Properties

| Property | Type | Description |
| :--- | :--- | :--- |
| `guildId` | `string` | The Discord guild ID bound to this player. |
| `voiceChannelId` | `string \| null` | The currently connected voice channel ID. |
| `textChannelId` | `string \| null` | The bound text channel ID for notifications. |
| `playing` | `boolean` | Whether a track is actively playing. |
| `paused` | `boolean` | Whether playback is paused. |
| `volume` | `number` | The current output volume (0–1000, default: 100). |
| `position` | `number` | The playback position in milliseconds. |
| `queue` | [`Queue`](#queue) | The audio queue holding tracks, history, and FairPlay state. |
| `filters` | [`Filters`](#filters) | The real-time DSP audio filter manager. |
| `node` | [`Node`](#node) | The Lavalink or NodeLink server handling audio decoding and streaming. |
| `current` | [`Track`](#track) `\| null` | The currently playing track. |
| `autoDestroyOnIdle` | `boolean` | Whether this player automatically destroys itself when idle. |
| `idleTimeout` | `number` | Idle timeout duration in milliseconds. |
| `autoDestroyOnEmpty` | `boolean` | Whether this player automatically destroys itself when the voice channel is empty. |
| `emptyTimeout` | `number` | Empty channel timeout duration in milliseconds. |
| `pauseOnEmpty` | `boolean` | Whether playback automatically pauses when all listeners leave. |
| `resumeOnJoin` | `boolean` | Whether playback automatically resumes when a listener rejoins. |
| `includeBots` | `boolean` | Whether other bot accounts (excluding self) count toward voice channel occupancy. |

### Key Methods

| Method | Return Type | Description |
| :--- | :--- | :--- |
| `connect()` | `Promise<this>` | Dispatches voice state request to connect to the voice channel. |
| `play(track?: Track, options?: PlayOptions)` | `Promise<this>` | Begins playback of a specific track or the next track in queue. |
| `pause(paused?: boolean, reason?: PlayerPauseReason)` | `Promise<this>` | Pauses or resumes playback. |
| `resume(reason?: PlayerResumeReason)` | `Promise<this>` | Resumes paused playback. |
| `stop()` | `Promise<this>` | Stops playback and resets player state without disconnecting. |
| `seek(positionMs: number)` | `Promise<this>` | Seeks to a position in milliseconds within the current track. |
| `setVolume(volume: number)` | `Promise<this>` | Sets playback volume (0–1000). |
| `setLoop(mode: "off" \| "track" \| "queue")` | `this` | Configures track or queue repeat mode. |
| `setAutoPlay(enabled: boolean)` | `this` | Toggles automatic recommendation playback when queue ends. |
| `setFairPlay(enabled: boolean)` | `this` | Toggles FairPlay fair queueing for multi-user requests. |
| `disconnect(reason?: PlayerDisconnectReason)` | `this` | Disconnects from the voice channel without destroying player instance. |
| `destroy(reason?: PlayerDestroyReason)` | `void` | Stops playback, disconnects from voice, cancels timers, and deregisters player. |

---

## `Queue`

High-performance track queue supporting standard FIFO ordering, FairPlay round-robin queueing, repeat modes, deduplication, shuffle, and history tracking.

### Properties

| Property | Type | Description |
| :--- | :--- | :--- |
| `player` | [`Player`](#player) | Reference to the owning player. |
| `tracks` | `Track[]` | Array of pending tracks in the queue. |
| `current` | `Track \| null` | The currently playing track. |
| `previous` | `Track[]` | Array of previously played tracks. |
| `repeatMode` | `"off" \| "track" \| "queue"` | Active repeat mode. |
| `size` | `number` | Number of tracks currently waiting in queue. |
| `duration` | `number` | Combined duration of all queued tracks in milliseconds. |
| `remainingDuration` | `number` | Duration of upcoming tracks plus remaining time on current track. |
| `isEmpty` | `boolean` | Whether the queue has 0 pending tracks. |
| `first` | `Track \| undefined` | The next track to be played. |
| `last` | `Track \| undefined` | The last track currently scheduled in the queue. |

### Key Methods

| Method | Return Type | Description |
| :--- | :--- | :--- |
| `add(track: Track \| Track[], index?: number)` | `void` | Appends or inserts tracks into the queue (applies FairPlay if enabled). |
| `insert(index: number, track: Track \| Track[])` | `void` | Inserts one or more tracks at a specific zero-based index. |
| `unshift(...tracks: Track[])` | `void` | Prepends tracks to the front of the queue. |
| `shift()` | `Track \| undefined` | Removes and returns the next track from the queue. |
| `remove(indexOrTrack: number \| Track)` | `Track \| undefined` | Removes a track by index or object reference. |
| `clear()` | `void` | Clears all pending tracks from the queue. |
| `shuffle()` | `void` | Randomizes the order of all pending tracks using Fisher-Yates. |
| `shuffleRange(start: number, end: number)` | `void` | Randomizes a specific range of tracks within the queue. |
| `move(from: number, to: number)` | `boolean` | Moves a track from one index position to another. |
| `removeDuplicates()` | `boolean` | Removes duplicate tracks sharing identical identifiers or URIs. |
| `setRepeatMode(mode: "off" \| "track" \| "queue")` | `void` | Sets the repeat behavior. |

---

## `Filters`

Provides real-time DSP (Digital Signal Processing) audio manipulation. Supports 16 effects, customizable 15-band equalizers, and 15 built-in presets. Automatically falls back to an equalizer approximation for high-pass filters on vanilla Lavalink.

### Key Methods

| Method | Return Type | Description |
| :--- | :--- | :--- |
| `setEqualizer(bands: EqualizerBand[])` | `this` | Configures 15-band graphic equalizer gains (-0.25 to 1.0). |
| `setTimescale(options: TimescaleOptions \| null)` | `this` | Adjusts playback speed, pitch, and rate. |
| `setKaraoke(options: KaraokeOptions \| null)` | `this` | Applies vocal attenuation filtering. |
| `setTremolo(options: TremoloOptions \| null)` | `this` | Applies amplitude modulation (tremolo). |
| `setVibrato(options: VibratoOptions \| null)` | `this` | Applies frequency modulation (vibrato). |
| `setRotation(options: RotationOptions \| null)` | `this` | Applies 8D panning rotation (`rotationHz`). |
| `setDistortion(options: DistortionOptions \| null)` | `this` | Configures harmonic distortion. |
| `setChannelMix(options: ChannelMixOptions \| null)` | `this` | Configures stereo channel panning and cross-mixing. |
| `setLowPass(options: LowPassOptions \| null)` | `this` | Filters frequencies above cutoff threshold. |
| `setHighPass(options: HighPassOptions \| null)` | `this` | Filters frequencies below cutoff threshold. |
| `setEcho(options: EchoOptions \| null)` | `this` | Applies delay and decay echo effect. |
| `setChorus(options: ChorusOptions \| null)` | `this` | Applies multi-voice chorus modulation. |
| `setCompressor(options: CompressorOptions \| null)` | `this` | Applies dynamic range compression. |
| `setReverb(options: ReverbOptions \| null)` | `this` | Simulates room acoustics and reflections. |
| `setPhaser(options: PhaserOptions \| null)` | `this` | Applies sweeping comb filter phase shifting. |
| `setSpatial(options: SpatialOptions \| null)` | `this` | 3D audio positioning (X, Y, Z space). |
| `enable(name: string)` / `disable(name: string)` / `toggle(name: string)` | `this` | Enables, disables, or toggles a named preset or custom filter. |
| `apply()` / `commit()` | `Promise<this>` | Sends active filter state to the connected audio node. |
| `clear()` / `reset()` | `this` | Clears all active filters and resets DSP state. |

---

## `Node`

Represents a live connection to an audio server (NodeLink or Lavalink v4). Maintains WebSocket sessions, REST clients, and real-time performance statistics.

### Properties

| Property | Type | Description |
| :--- | :--- | :--- |
| `identifier` | `string` | Unique identifier assigned to the node. |
| `host` | `string` | Hostname or IP address of the server. |
| `port` | `number` | Listening port (e.g., 2333). |
| `secure` | `boolean` | Whether SSL/TLS (HTTPS/WSS) is enabled. |
| `connected` | `boolean` | Whether the WebSocket session is currently active. |
| `isNodeLink` | `boolean` | True if the connected server is NodeLink; false for Lavalink. |
| `sessionId` | `string \| null` | Lavalink/NodeLink v4 session identifier. |
| `stats` | `NodeStats \| null` | Real-time CPU, memory, frame, and player metrics. |
| `info` | `NodeInfo \| null` | Server version, plugins, and source manager capabilities. |
| `rest` | [`Rest`](#rest) | HTTP REST client bound to this node. |

---

## `Track` & `UnresolvedTrack`

### `Track`
Represents a resolved, playable audio track containing full metadata, the base64-encoded binary string, and requester info.

```typescript
interface ITrackInfo {
  identifier: string;
  isSeekable: boolean;
  author: string;
  length: number;
  isStream: boolean;
  position: number;
  title: string;
  uri: string | null;
  artworkUrl: string | null;
  isrc: string | null;
  sourceName: string;
}
```

### `UnresolvedTrack`
A lightweight track object created when loading tracks from third-party metadata services (such as Spotify, Apple Music, or Deezer). It resolves lazily to a concrete playable audio stream when played, reducing memory overhead and API rate limits.

---

## `SearchResult`

The unified result object returned by `manager.search()`.

### Properties

| Property | Type | Description |
| :--- | :--- | :--- |
| `loadType` | `"track" \| "playlist" \| "search" \| "empty" \| "error"` | The resolution type returned by the audio server. |
| `tracks` | `Track[]` | Array of resolved or unresolved tracks. |
| `playlistInfo` | `PlaylistInfo \| null` | Metadata if the result is a playlist or album. |
| `exception` | `TrackException \| undefined` | Error details if `loadType === "error"`. |

### Helper Getters

- `searchResult.isEmpty`: Returns `true` if `loadType === "empty"` or `tracks.length === 0`.
- `searchResult.isTrack`: Returns `true` if `loadType === "track"`.
- `searchResult.isPlaylist`: Returns `true` if `loadType === "playlist"`.
- `searchResult.isSearch`: Returns `true` if `loadType === "search"`.
- `searchResult.isError`: Returns `true` if `loadType === "error"`.
- `searchResult.firstTrack`: Returns `tracks[0] ?? null`.
- `searchResult.selectedTrack`: Returns the playlist-selected track or `firstTrack`.
- `searchResult.playlist`: Alias for `playlistInfo`.

---

## Access Hooks

See the full **[Access Hooks API](/api/hooks.md)** for `useEchoLink`, `usePlayer`, `createPlayer`, `destroyPlayer`, `search`, `useQueue`, `useTrack`, `useFilters`, `usePlayerManager`, `useNodeManager`, `useNode`, `useLyrics`, and `useSponsorBlock`.

---

## `Connectors`

Prebuilt framework connectors that handle Discord library event interception and shard voice updates without boilerplate.

::: code-group

```javascript [JavaScript]
const { EchoLink, Connectors } = require("echolink");

// Discord.js v14
new EchoLink(client, { connector: new Connectors.DiscordJS(client), ...options });

// Oceanic.js
new EchoLink(client, { connector: new Connectors.OceanicJS(client), ...options });

// Discordeno
new EchoLink(client, { connector: new Connectors.Discordeno(client), ...options });

// Eris
new EchoLink(client, { connector: new Connectors.Eris(client), ...options });

// Seyfert
new EchoLink(client, { connector: new Connectors.Seyfert(client), ...options });
```

```typescript [TypeScript]
import { EchoLink, Connectors, type ManagerOptions } from "echolink";

// Discord.js v14
new EchoLink(client, { connector: new Connectors.DiscordJS(client), ...options });

// Oceanic.js
new EchoLink(client, { connector: new Connectors.OceanicJS(client), ...options });

// Discordeno
new EchoLink(client, { connector: new Connectors.Discordeno(client), ...options });

// Eris
new EchoLink(client, { connector: new Connectors.Eris(client), ...options });

// Seyfert
new EchoLink(client, { connector: new Connectors.Seyfert(client), ...options });
```

:::

---

## `MiniMap`

Extends JavaScript's native `Map<K, V>` with functional collection utilities inspired by Discord.js `Collection`:

- `first(amount?: number)`: Returns the first item or items.
- `last(amount?: number)`: Returns the last item or items.
- `filter(fn: (val: V, key: K) => boolean)`: Returns a new filtered MiniMap.
- `map<R>(fn: (val: V, key: K) => R)`: Maps values to an array.
- `find(fn: (val: V, key: K) => boolean)`: Finds the first matching value.
- `some(fn: (val: V, key: K) => boolean)`: Checks if any item satisfies the predicate.
- `every(fn: (val: V, key: K) => boolean)`: Checks if all items satisfy the predicate.

---

## Direct Class Extension

EchoLink encourages standard JavaScript and TypeScript class extension. You can extend any core class and pass it into `managerOptions.structures`:

::: code-group

```javascript [JavaScript]
const { EchoLink, Player, Connectors } = require("echolink");

class CustomPlayer extends Player {
  constructor(manager, options) {
    super(manager, options);
    this.customTag = "VIP Player";
  }

  logStatus() {
    console.log(`[${this.customTag}] Playing: ${this.current?.info.title || "Nothing"}`);
  }
}

const manager = new EchoLink(client, {
  nodes: [{ host: "127.0.0.1", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.DiscordJS(client),
  structures: {
    Player: CustomPlayer
  }
});
```

```typescript [TypeScript]
import { EchoLink, Player, Connectors, type ManagerOptions, type PlayerCreateOptions } from "echolink";

class CustomPlayer extends Player {
  public customTag: string;

  constructor(manager: any, options: PlayerCreateOptions) {
    super(manager, options);
    this.customTag = "VIP Player";
  }

  public logStatus(): void {
    console.log(`[${this.customTag}] Playing: ${this.current?.info.title || "Nothing"}`);
  }
}

const manager = new EchoLink(client, {
  nodes: [{ host: "127.0.0.1", port: 2333, password: "youshallnotpass" }],
  connector: new Connectors.DiscordJS(client),
  structures: {
    Player: CustomPlayer
  }
});
```

:::
