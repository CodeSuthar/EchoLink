---
title: Types & Interfaces Reference
description: Complete TypeScript type dictionary, interface contracts, options, and event payloads for EchoLink.
---

# 📐 Types & Interfaces Reference

EchoLink is built from the ground up in modern TypeScript with strict type definitions. This reference catalogs all exported interfaces, type aliases, union types, and event signatures.

---

## 📋 Types Quick Directory

| Type / Interface | Category | Description |
| :--- | :--- | :--- |
| [`ManagerOptions`](#manageroptions) | Options | Complete configuration schema for `Manager` initialization. |
| [`PlayerCreateOptions`](#playercreateoptions) | Options | Creation options for guild players (`manager.create()`). |
| [`PlayerLifecycleOptions`](#playerlifecycleoptions) | Options | Automation and lifecycle timers (`idleTimeout`, `emptyTimeout`). |
| [`NodeOptions`](#nodeoptions) | Options | Connection settings for Lavalink/NodeLink server nodes. |
| [`QueueOptions`](#queueoptions) | Options | Capacity limits and deduplication rules for audio queues. |
| [`FairPlayOptions`](#fairplayoptions) | Options | Custom requester identification rules for fair queueing. |
| [`SearchPlatform`](#searchplatform) | Options | Union type of supported search platforms and protocol prefixes. |
| [`FilterOptions`](#filteroptions) | Audio | Comprehensive settings container for all 16 DSP filters. |
| [`EqualizerBand`](#equalizerband) | Audio | Frequency band gain configuration for 15-band equalizers. |
| [`TimescaleOptions`](#timescaleoptions) | Audio | Speed, pitch, and playback rate parameters. |
| [`PlayerEventReason`](#playereventreason) | Events | Strongly typed machine-readable reason union for lifecycle events. |
| [`PlayerContextPayload`](#playercontextpayload) | Events | Base state payload attached to all player lifecycle event emissions. |
| [`ManagerEvents`](#managerevents) | Events | Exhaustive event-listener mapping interface for `Manager`. |
| [`ITrackInfo`](#itrackinfo) | Contracts | Core metadata schema for audio tracks. |
| [`ITrack`](#itrack) | Contracts | Decoupled audio track interface contract. |
| [`IPlayer`](#iplayer) | Contracts | Decoupled audio player interface contract. |
| [`IQueue`](#iqueue) | Contracts | Decoupled queue interface contract. |
| [`INode`](#inode) | Contracts | Decoupled server node interface contract. |
| [`LoadType`](#loadtype) | Protocol | Protocol search resolution status string union. |
| [`NodeStats`](#nodestats) | Protocol | Real-time CPU, RAM, and player metrics from audio servers. |

---

## ⚙️ Options & Configurations

### `ManagerOptions`

```typescript
export interface ManagerOptions<S extends StructureConfig = StructureConfig>
  extends PlayerLifecycleOptions {
  nodes: NodeOptions[];
  sendToShard?: (guildId: string, payload: GuildShardPayload) => void;
  connector?: Connector;
  structures?: S;
  queueOptions?: QueueOptions;
  defaultSearchPlatform?: SearchPlatform;
  defaultFairPlay?: boolean;
  searchPlatforms?: Record<string, string>;
  autoResume?: boolean;
  resumeTimeout?: number;
  autoSkip?: boolean;
  nodeSelectionStrategy?: NodeSelectionStrategy<ExtractNode<S>>;
  nodeOptions?: NodeManagerOptions<ExtractNode<S>>;
  playerOptions?: PlayerLifecycleOptions;
}
```

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `nodes` | `NodeOptions[]` | *(Required)* | Array of audio server node connection options. |
| `connector` | `Connector` | Auto-detected | Framework gateway connector (e.g., `new Connectors.DiscordJS(client)`). Auto-detected from `client` when omitted. |
| `sendToShard` | `(guildId, payload) => void` | `*Required if no connector*` | Custom gateway dispatch callback (required when no `connector` is used or auto-detected from `client`). |
| `structures` | `StructureConfig` | `{}` | Custom subclasses to replace default `Player`, `Queue`, `Filters`, or `Node`. |
| `queueOptions` | `QueueOptions` | `{}` | Global default queue options. |
| `defaultSearchPlatform` | `SearchPlatform` | `"ytsearch"` | Default search engine prefix when queries lack explicit prefixes. |
| `defaultFairPlay` | `boolean` | `false` | Whether to enable FairPlay round-robin queueing by default. |
| `searchPlatforms` | `Record<string, string>` | `{}` | Custom search prefix alias mappings. |
| `autoResume` | `boolean` | `false` | Whether to request session resumption on audio server reconnect. |
| `resumeTimeout` | `number` | `60000` | Session timeout on node disconnect in milliseconds. |
| `autoSkip` | `boolean` | `true` | Automatically play next track on unhandled error or stuck track. |
| `nodeSelectionStrategy` | `NodeSelectionStrategy` | `"leastLoad"` | Strategy for selecting optimal audio nodes (presets or custom callback). |
| `nodeOptions` | `NodeManagerOptions` | `undefined` | Node cluster strategy and unhealthy-node avoidance settings. |

---

### `PlayerLifecycleOptions`

Configures the intelligent automation and voice channel state monitoring engine:

```typescript
export interface PlayerLifecycleOptions {
  autoDestroyOnIdle?: boolean;
  idleTimeout?: number;
  autoDestroyOnEmpty?: boolean;
  emptyTimeout?: number;
  pauseOnEmpty?: boolean;
  resumeOnJoin?: boolean;
  includeBots?: boolean;
  selfMute?: boolean;
  selfDeaf?: boolean;
}
```

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `autoDestroyOnIdle` | `boolean` | `true` | Automatically destroy player when playback queue becomes idle. |
| `idleTimeout` | `number` | `180000` | Inactivity timer (ms) before idle destruction (3 minutes). |
| `autoDestroyOnEmpty` | `boolean` | `true` | Automatically destroy player when voice channel has no human listeners. |
| `emptyTimeout` | `number` | `180000` | Channel empty timer (ms) before destruction (3 minutes). |
| `pauseOnEmpty` | `boolean` | `true` | Automatically pause playback when all listeners leave voice channel. |
| `resumeOnJoin` | `boolean` | `true` | Automatically resume playback when a listener rejoins if paused by empty channel. |
| `includeBots` | `boolean` | `false` | Include other bot accounts (excluding self) when evaluating voice channel occupancy. |
| `selfMute` | `boolean` | `false` | Initial bot self-mute state on voice channel connection. |
| `selfDeaf` | `boolean` | `true` | Initial bot self-deafen state on voice channel connection. |

---

### `PlayerCreateOptions`

Passed to `manager.create(options)`:

```typescript
export interface PlayerCreateOptions extends PlayerLifecycleOptions {
  guildId: string;
  voiceChannelId?: string | null;
  textChannelId?: string | null;
  volume?: number;
  node?: string;
  fairPlay?: boolean;
  fairPlayOptions?: FairPlayOptions;
  autoLeave?: boolean;
  data?: Record<string, unknown>;
  client?: any;
}
```

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `guildId` | `string` | *(Required)* | Target Discord guild ID. |
| `voiceChannelId` | `string \| null` | `null` | Target voice channel ID to join. |
| `textChannelId` | `string \| null` | `null` | Text channel ID for sending notifications. |
| `volume` | `number` | `100` | Initial volume percentage (0–1000). |
| `node` | `string` | `undefined` | Specific node identifier to bind (auto-selected if omitted). |
| `fairPlay` | `boolean` | `false` | Enable FairPlay multi-user queue interleaving. |
| `data` | `Record<string, unknown>` | `{}` | Custom metadata bag attached to the player instance. |

---

### `NodeOptions`

```typescript
export interface NodeOptions {
  identifier?: string;
  host: string;
  port: number;
  password?: string;
  secure?: boolean;
  regions?: string[];
  retryAmount?: number;
  retryDelay?: number;
  requestTimeout?: number;
}
```

---

### `SearchPlatform`

```typescript
export type SearchPlatform =
  | "youtube" | "ytsearch"
  | "youtubemusic" | "ytmsearch" | "ytm"
  | "soundcloud" | "scsearch"
  | "spotify" | "spsearch"
  | "applemusic" | "amsearch"
  | "deezer" | "dzsearch"
  | "yandexmusic" | "ymsearch"
  | "jiosaavn" | "jssearch"
  | "bandcamp" | "bcsearch"
  | "audiomack" | "admsearch"
  | "tidal" | "tdsearch"
  | "vkmusic" | "vksearch"
  | "pandora" | "pdsearch"
  | "qobuz" | "qbsearch"
  | "anghami" | "agsearch"
  | "bilibili"
  | "flowery" | "ftts"
  | "google-tts" | "gtts"
  | "local"
  | (string & {});
```

---

## 🎛️ Audio Filter Interfaces

### `FilterOptions`

Container passed to `player.filters.setFilters()`:

```typescript
export interface FilterOptions {
  volume?: number;
  equalizer?: EqualizerBand[];
  karaoke?: KaraokeOptions | null;
  timescale?: TimescaleOptions | null;
  tremolo?: TremoloOptions | null;
  vibrato?: VibratoOptions | null;
  rotation?: RotationOptions | null;
  distortion?: DistortionOptions | null;
  channelMix?: ChannelMixOptions | null;
  lowPass?: LowPassOptions | null;
  highPass?: HighPassOptions | null;
  echo?: EchoOptions | null;
  chorus?: ChorusOptions | null;
  compressor?: CompressorOptions | null;
  reverb?: ReverbOptions | null;
  phaser?: PhaserOptions | null;
  spatial?: SpatialOptions | null;
  pluginFilters?: Record<string, unknown>;
}
```

### Specific Filter Parameter Schemas

```typescript
export interface EqualizerBand {
  band: number; // 0 to 14
  gain: number; // -0.25 to 1.0
}

export interface TimescaleOptions {
  speed?: number; // > 0.0
  pitch?: number; // > 0.0
  rate?: number;  // > 0.0
}

export interface KaraokeOptions {
  level?: number;
  monoLevel?: number;
  filterBand?: number;
  filterWidth?: number;
}

export interface TremoloOptions {
  frequency?: number; // > 0.0
  depth?: number;     // 0.0 to 1.0
}

export interface VibratoOptions {
  frequency?: number; // 0.0 to 14.0
  depth?: number;     // 0.0 to 1.0
}

export interface RotationOptions {
  rotationHz?: number; // Panning frequency in Hertz (e.g. 0.2 for 8D)
}

export interface DistortionOptions {
  sinOffset?: number;
  sinScale?: number;
  cosOffset?: number;
  cosScale?: number;
  tanOffset?: number;
  tanScale?: number;
  offset?: number;
  scale?: number;
}

export interface ChannelMixOptions {
  leftToLeft?: number;
  leftToRight?: number;
  rightToLeft?: number;
  rightToRight?: number;
}

export interface LowPassOptions {
  smoothing?: number;
}

export interface HighPassOptions {
  smoothing?: number;
  cutoffFrequency?: number;
  boostFactor?: number;
  targetAlpha?: number;
}

export interface EchoOptions {
  delay?: number; // Delay in seconds
  decay?: number; // Decay multiplier (0.0 to 1.0)
}

export interface ChorusOptions {
  delay?: number;
  depth?: number;
}

export interface CompressorOptions {
  threshold?: number;
  ratio?: number;
  attack?: number;
  release?: number;
}

export interface ReverbOptions {
  roomSize?: number;
  damping?: number;
  wetLevel?: number;
  dryLevel?: number;
  width?: number;
  mix?: number;
}

export interface PhaserOptions {
  rate?: number;
  depth?: number;
  feedback?: number;
  delay?: number;
  mix?: number;
  stages?: number;
  minFrequency?: number;
  maxFrequency?: number;
}

export interface SpatialOptions {
  x?: number;
  y?: number;
  z?: number;
  depth?: number;
  rate?: number;
}
```

---

## 🔔 Event Payloads & Lifecycle Types

### Structured Event Reasons

```typescript
export type PlayerEventReason =
  | "manual"
  | "idle"
  | "idleTimeout"
  | "emptyChannel"
  | "emptyTimeout"
  | "memberJoined"
  | "playbackResumed"
  | "externalDisconnect"
  | "channelDeleted"
  | "guildUnavailable"
  | "nodeDisconnected"
  | "connectionFailed"
  | "shutdown"
  | "unknown";

export type PlayerDisconnectReason =
  | "manual"
  | "idleTimeout"
  | "emptyTimeout"
  | "externalDisconnect"
  | "channelDeleted"
  | "guildUnavailable"
  | "nodeDisconnected"
  | "connectionFailed"
  | "shutdown"
  | "unknown";

export type PlayerDestroyReason =
  | "manual"
  | "idleTimeout"
  | "emptyTimeout"
  | "externalDisconnect"
  | "channelDeleted"
  | "guildUnavailable"
  | "nodeDisconnected"
  | "connectionFailed"
  | "shutdown"
  | "manager_destroyed"
  | "unknown"
  | (string & {});

export type PlayerPauseReason = "manual" | "emptyChannel" | "idle" | "unknown";
export type PlayerResumeReason = "manual" | "memberJoined" | "playbackResumed" | "unknown";
export type TrackEndReason = "finished" | "loadFailed" | "stopped" | "replaced" | "cleanup";
```

---

### Contextual Payloads

Every lifecycle event delivers a complete snapshot of the player state:

```typescript
export interface PlayerContextPayload {
  guildId: string;
  voiceChannelId: string | null;
  textChannelId: string | null;
  automatic: boolean;
  playing: boolean;
  paused: boolean;
  position: number;
  currentTrack: ITrack | null;
  idleTimerRemaining: number | null;
  emptyTimerRemaining: number | null;
  options: Required<PlayerLifecycleOptions>;
}

export interface PlayerIdlePayload extends PlayerContextPayload {
  reason: "idle" | "manual" | "unknown";
  message: string;
  timeout: number;
}

export interface PlayerActivePayload extends PlayerContextPayload {
  reason: "playbackResumed" | "manual" | "unknown";
  message: string;
}

export interface PlayerEmptyPayload extends PlayerContextPayload {
  reason: "emptyChannel" | "manual" | "unknown";
  message: string;
  timeout: number;
  paused: boolean;
}

export interface PlayerNotEmptyPayload extends PlayerContextPayload {
  reason: "memberJoined" | "manual" | "unknown";
  message: string;
  resumed: boolean;
}

export interface PlayerPausePayload extends PlayerContextPayload {
  reason: PlayerPauseReason;
  message: string;
  paused: boolean;
}

export interface PlayerResumePayload extends PlayerContextPayload {
  reason: PlayerResumeReason;
  message: string;
  paused: boolean;
}

export interface PlayerTimeoutPayload extends PlayerContextPayload {
  reason: "idleTimeout" | "emptyTimeout";
  message: string;
  timeoutDuration: number;
}

export interface PlayerDisconnectPayload extends PlayerContextPayload {
  reason: PlayerDisconnectReason;
  message: string;
}

export interface PlayerDestroyPayload extends PlayerContextPayload {
  reason: PlayerDestroyReason;
  message: string;
}

export interface PlayerReconnectPayload extends PlayerContextPayload {
  reason: "reconnected" | "externalDisconnect" | "manual" | "unknown";
  message: string;
  success: boolean;
}

export interface PlayerMovePayload extends PlayerContextPayload {
  oldVoiceChannelId: string | null;
  newVoiceChannelId: string | null;
  reason: "manual" | "externalMove" | "unknown";
  message: string;
}
```

---

## 📡 `ManagerEvents` Interface

```typescript
export interface ManagerEvents<P extends IPlayer = IPlayer, N extends INode = INode> {
  // Node lifecycle
  nodeConnect: (node: N) => void;
  nodeDisconnect: (node: N, code?: number, reason?: string) => void;
  nodeError: (node: N, error: Error) => void;
  nodeRaw: (node: N, payload: unknown) => void;

  // Player lifecycle & automation
  playerCreate: (player: P) => void;
  playerDestroy: (player: P, reason?: string, payload?: PlayerDestroyPayload) => void;
  playerUpdate: (player: P, state: PlayerStatePayload) => void;
  playerIdle: (player: P, payload: PlayerIdlePayload) => void;
  playerActive: (player: P, payload: PlayerActivePayload) => void;
  playerEmpty: (player: P, payload: PlayerEmptyPayload) => void;
  playerNotEmpty: (player: P, payload: PlayerNotEmptyPayload) => void;
  playerPause: (player: P, payload: PlayerPausePayload | boolean) => void;
  playerResume: (player: P, payload: PlayerResumePayload) => void;
  playerIdleTimeout: (player: P, payload: PlayerTimeoutPayload) => void;
  playerEmptyTimeout: (player: P, payload: PlayerTimeoutPayload) => void;
  playerDisconnect: (player: P, payload: PlayerDisconnectPayload) => void;
  playerDisconnected: (player: P, payload?: PlayerDisconnectPayload) => void;
  playerReconnect: (player: P, payload: PlayerReconnectPayload) => void;
  playerMove: (player: P, payload: PlayerMovePayload) => void;

  // Track playback
  trackStart: (player: P, track: ITrack) => void;
  trackEnd: (player: P, track: ITrack | null, reason: TrackEndReason) => void;
  trackError: (player: P, track: ITrack | null, error: TrackException) => void;
  trackStuck: (player: P, track: ITrack | null, thresholdMs: number) => void;
  queueEnd: (player: P, track?: ITrack | null) => void;
  queueAdd: (player: P, track: ITrack | ITrack[]) => void;
  queueRemove: (player: P, track: ITrack | ITrack[]) => void;
  autoPlayed: (player: P, track: ITrack, previousTrack?: ITrack | null) => void;
  playerStop: (player: P) => void;
  playerTriggeredStop: (player: P) => void;

  // Normalized controls & features
  volumeChange: (player: P, oldVolume: number, newVolume: number) => void;
  playerChangedVolume: (player: P, oldVolume: number, newVolume: number) => void;
  playerTriggeredPause: (player: P) => void;
  playerTriggeredResume: (player: P) => void;
  playerSeek: (player: P, position: number) => void;
  playerTriggeredSeek: (player: P, position: number) => void;
  playerTriggeredSkip: (
    player: P,
    oldTrack?: ITrack | null,
    newTrack?: ITrack | null,
    position?: number
  ) => void;
  playerTriggeredShuffle: (player: P, oldQueue: ITrack[], newQueue: ITrack[]) => void;
  playerChangedLoop: (player: P, oldLoop: string, newLoop: string) => void;
  playerAutoPlaySet: (player: P, enabled: boolean) => void;
  playerAutoLeaveSet: (player: P, enabled: boolean) => void;
  playerVoiceChannelIdSet: (
    player: P,
    oldChannel: string | null,
    newChannel: string | null
  ) => void;
  playerTextChannelIdSet: (player: P, oldChannel: string | null, newChannel: string | null) => void;
  filtersUpdate: (player: P, filters: any) => void;
  playerTriggeredFilter: (player: P, filters: any) => void;

  // Unified feature events
  lyricsFound: (player: P, lyrics: unknown) => void;
  lyricsLine: (player: P, line: { line: string; timestamp?: number }, index: number) => void;
  sponsorBlockSkip: (player: P, segment: { category: string; start: number; end: number }) => void;

  // Diagnostics
  debug: (message: string) => void;
}
```

---

## 🏛️ Decoupled Interface Contracts

EchoLink defines decoupled interfaces for all major primitives to prevent circular dependency constraints while empowering custom class extensions.

### `ITrackInfo`

```typescript
export interface ITrackInfo {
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

### `ITrack`

```typescript
export interface ITrack {
  encoded: string;
  info: ITrackInfo;
  pluginInfo: Record<string, unknown>;
  userData: Record<string, unknown>;
  requester?: unknown;
  toJSON?(): Record<string, unknown>;
}
```

### `IVoiceState`

```typescript
export interface IVoiceState {
  sessionId?: string | null;
  token?: string | null;
  endpoint?: string | null;
  channelId?: string | null;
}
```

### `IQueue`

```typescript
export interface IQueue {
  readonly player: IPlayer;
  tracks: ITrack[];
  readonly all: ITrack[];
  current: ITrack | null;
  previous: ITrack[];
  repeatMode: any;
  readonly size: number;
  readonly isEmpty: boolean;
  readonly duration: number;
  readonly remainingDuration: number;
  readonly first: ITrack | undefined;
  readonly last: ITrack | undefined;
  add(track: ITrack | ITrack[], index?: number): void;
  insert(indexOrTrack: number | ITrack | ITrack[], trackOrIndex?: ITrack | ITrack[] | number): void;
  unshift(...tracks: (ITrack | ITrack[])[]): void;
  shift(): ITrack | undefined;
  pop(): ITrack | undefined;
  get(index: number): ITrack | undefined;
  has(track: ITrack): boolean;
  remove(indexOrTrack: number | ITrack): ITrack | undefined;
  clear(): void;
  shuffle(): void;
  shuffleRange(start: number, end: number): void;
  move(from: number, to: number): boolean;
  removeDuplicates(): boolean;
  find(predicateOrQuery: string | ((track: ITrack) => boolean)): ITrack | undefined;
  sortByTitle(): this;
  sortByAuthor(): this;
  sortByDuration(): this;
  next(): ITrack | null;
  setRepeatMode(mode: any): void;
}
```

---

## 🪝 Access Hook Types & Augmentation

```typescript
// Global custom class registry (augmentable via declare module "echolink.js")
export interface EchoLinkCustomTypes {}

export interface GuildObjectLike {
  readonly id?: string | number | bigint;
  readonly guildId?: string | number | bigint;
  readonly guild?: { readonly id?: string | number | bigint } | null;
}

/** Accepts either a guild ID string or a framework guild/interaction/voice-state object. */
export type GuildResolvable = string | GuildObjectLike;

export interface SearchQueryOptions<TNode extends INode = INode> {
  query: string;
  source?: string;
  engine?: string;
  requester?: unknown;
  region?: string;
  nodeStrategy?: NodeSelectionStrategy<TNode>;
}
```

---

## 🌐 Protocol & Server Models

### `LoadType`

```typescript
export type LoadType = "track" | "playlist" | "search" | "empty" | "error";
```

### `NodeStats`

```typescript
export interface NodeStats {
  players: number;
  playingPlayers: number;
  uptime: number;
  memory: {
    free: number;
    used: number;
    allocated: number;
    reservable: number;
  };
  cpu: {
    cores: number;
    systemLoad: number;
    lavalinkLoad: number;
  };
  frameStats?: {
    sent: number;
    nulled: number;
    deficit: number;
  };
}
```
