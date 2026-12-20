import type { Connector } from "../connectors/Connector.ts";
import type { INode, ITrack } from "./contracts.ts";
import type { ExtractNode, StructureConfig } from "./structures.ts";

export interface NodeOptions {
  identifier?: string;
  host: string;
  port: number;
  password?: string;
  secure?: boolean;
  regions?: string[];
  priority?: number;
  retryAmount?: number;
  retryDelay?: number;
  requestTimeout?: number;
}

/**
 * Supported built-in node selection and load-balancing strategies.
 * Default strategy is `"leastLoad"`.
 */
export type NodeSelectionStrategyName =
  | "leastLoad"
  | "penalty"
  | "leastPlayers"
  | "playingPlayers"
  | "cpu"
  | "cpuSystem"
  | "cpuLavalink"
  | "memory"
  | "latency"
  | "uptime"
  | "roundRobin"
  | "random"
  | "priority"
  | "region";

export interface NodeSelectionContext {
  guildId?: string;
  region?: string;
  exclude?: string[];
}

export type NodeSelectionStrategyFn<TNode = INode> = (
  nodes: TNode[],
  context?: NodeSelectionContext,
) => TNode | undefined;

export type NodeSelectionStrategy<TNode = INode> =
  | NodeSelectionStrategyName
  | NodeSelectionStrategyFn<TNode>;

export interface NodeManagerOptions<TNode = INode> {
  /** Strategy used to select the optimal node (default: "leastLoad") */
  selectionStrategy?: NodeSelectionStrategy<TNode>;
  /** Exclude nodes exceeding CPU/memory thresholds when healthy nodes exist (default: false) */
  avoidUnhealthyNodes?: boolean;
  /** Maximum CPU usage percentage (0-100) before marking a node unhealthy (default: 80) */
  maxCpuLoad?: number;
  /** Maximum memory usage percentage (0-100) before marking a node unhealthy (default: 90) */
  maxMemoryUsage?: number;
}

export interface QueueOptions {
  maxSize?: number;
  allowDuplicates?: boolean;
}

export interface FairPlayOptions {
  /** Custom function to extract requester identifier from a track */
  getRequesterId?: (track: ITrack) => string | undefined | null;
  /** Fallback requester identifier for tracks without requester info (default: "anonymous") */
  fallbackRequesterId?: string;
}

/**
 * Player lifecycle, playback automation, and voice channel occupancy configuration.
 */
export interface PlayerLifecycleOptions {
  /** Automatically destroy player and disconnect from voice when playback queue is idle (default: true) */
  autoDestroyOnIdle?: boolean;
  /** Milliseconds of idle inactivity before automatic destruction (default: 180000 / 3 minutes) */
  idleTimeout?: number;
  /** Automatically destroy player and disconnect when voice channel is empty (default: true) */
  autoDestroyOnEmpty?: boolean;
  /** Milliseconds before destruction when the voice channel has no human listeners (default: 180000 / 3 minutes) */
  emptyTimeout?: number;
  /** Automatically pause playback when no human listeners remain in the voice channel (default: true) */
  pauseOnEmpty?: boolean;
  /** Automatically resume playback when a listener rejoins an empty channel if paused by emptyChannel (default: true) */
  resumeOnJoin?: boolean;
  /** Include other bot accounts (excluding self) when evaluating voice channel occupancy (default: false) */
  includeBots?: boolean;
  /** Default Discord self-mute state on connection (default: false) */
  selfMute?: boolean;
  /** Default Discord self-deafen state on connection (default: true) */
  selfDeaf?: boolean;
}

export const DEFAULT_PLAYER_LIFECYCLE_OPTIONS: Required<PlayerLifecycleOptions> = {
  autoDestroyOnIdle: true,
  idleTimeout: 180000,
  autoDestroyOnEmpty: true,
  emptyTimeout: 180000,
  pauseOnEmpty: true,
  resumeOnJoin: true,
  includeBots: false,
  selfMute: false,
  selfDeaf: true,
};

export type CrossfadeCurve =
  | "linear"
  | "sine"
  | "sinusoidal"
  | "scurve"
  | "s-curve"
  | "exponential"
  | "logarithmic";

export type CrossfadeMode = "preload" | "stream" | "smart";

export interface CrossfadeOptions {
  enabled?: boolean;
  duration?: number;
  curve?: CrossfadeCurve;
  mode?: CrossfadeMode;
  minBufferMs?: number;
  bufferMs?: number;
}

export type TapeCurve =
  | "linear"
  | "exponential"
  | "sinusoidal"
  | "scurve"
  | "s-curve"
  | "quadratic";

export type TapeEffectType = "tape" | "volume" | "both" | "scratch";

export interface TapeTriggers {
  pause?: boolean;
  resume?: boolean;
  trackStart?: boolean;
  trackEnd?: boolean;
  trackStop?: boolean;
  seek?: boolean;
}

export interface TapeEffectOptions {
  enabled?: boolean;
  duration?: number;
  curve?: TapeCurve;
  type?: TapeEffectType;
  onPause?: boolean;
  onResume?: boolean;
  onTrackStart?: boolean;
  onTrackEnd?: boolean;
  onTrackStop?: boolean;
  onSeek?: boolean;
}

export interface TapeOptions {
  enabled?: boolean;
  duration?: number;
  curve?: TapeCurve;
  type?: TapeEffectType;
  tapeUp?: TapeEffectOptions | boolean;
  tapeDown?: TapeEffectOptions | boolean;
}

export type EffectExecutionMode = "native" | "fallback" | "disabled";
export type EffectRuntimePhase =
  | "idle"
  | "crossfading"
  | "fading-in"
  | "fading-out"
  | "tape-down"
  | "tape-up";

export interface CrossfadeState {
  enabled: boolean;
  duration: number;
  curve: CrossfadeCurve;
  mode: CrossfadeMode;
  minBufferMs: number;
  bufferMs: number;
  supportedNatively: boolean;
  executionMode: EffectExecutionMode;
  preloadedTrack: ITrack | null;
}

export interface TapeDirectionState {
  enabled: boolean;
  duration: number;
  curve: TapeCurve;
  type: TapeEffectType;
  triggers: Required<TapeTriggers>;
  supportedNatively: boolean;
  executionMode: EffectExecutionMode;
}

export interface PlayerEffectsState {
  backend: "nodelink" | "lavalink";
  phase: EffectRuntimePhase;
  crossfade: CrossfadeState;
  tapeUp: TapeDirectionState;
  tapeDown: TapeDirectionState;
  limitations: string[];
  lastError: string | null;
  lastWarning: string | null;
}

export interface PlayerCreateOptions extends PlayerLifecycleOptions {
  guildId: string;
  voiceChannelId?: string | null;
  textChannelId?: string | null;
  volume?: number;
  node?: string;
  region?: string;
  nodeStrategy?: NodeSelectionStrategy;
  fairPlay?: boolean;
  fairPlayOptions?: FairPlayOptions;
  crossfade?: CrossfadeOptions | boolean;
  tapeUp?: TapeEffectOptions | boolean;
  tapeDown?: TapeEffectOptions | boolean;
  tape?: TapeOptions | boolean;
  loudnessNormalizer?: boolean;
  ducking?: boolean;
  data?: Record<string, unknown>;
}

export interface GuildShardPayload {
  op: number;
  d: {
    guild_id: string;
    channel_id: string | null;
    self_mute: boolean;
    self_deaf: boolean;
  };
}

export type SearchPlatform =
  | "youtube"
  | "ytsearch"
  | "ytrec"
  | "youtubemusic"
  | "ytmsearch"
  | "ytm"
  | "soundcloud"
  | "scsearch"
  | "spotify"
  | "spsearch"
  | "sprec"
  | "applemusic"
  | "amsearch"
  | "amrec"
  | "amazonmusic"
  | "azsearch"
  | "deezer"
  | "dzsearch"
  | "dzrec"
  | "yandexmusic"
  | "ymsearch"
  | "jiosaavn"
  | "jssearch"
  | "bandcamp"
  | "bcsearch"
  | "audiomack"
  | "admsearch"
  | "tidal"
  | "tdsearch"
  | "vkmusic"
  | "vksearch"
  | "pandora"
  | "pdsearch"
  | "qobuz"
  | "qbsearch"
  | "anghami"
  | "agsearch"
  | "gaana"
  | "gaanasearch"
  | "googledrive"
  | "gdsearch"
  | "lastfm"
  | "lfsearch"
  | "mixcloud"
  | "mcsearch"
  | "ncsearch"
  | "nicovideo"
  | "shazam"
  | "shsearch"
  | "szsearch"
  | "bilibili"
  | "flowery"
  | "ftts"
  | "google-tts"
  | "gtts"
  | "speak"
  | "search"
  | "local"
  | (string & {});

export interface EchoLinkOptions<S extends StructureConfig = StructureConfig>
  extends PlayerLifecycleOptions {
  /** Audio server nodes to manage. */
  nodes: NodeOptions[];
  /** Bot Discord user ID (17-20 digit snowflake). Required unless supplied to init(clientId) or via a connector. */
  clientId?: string;
  /** Sends gateway OP 4 payloads to Discord shards for the target guild. */
  send?: (guildId: string, payload: GuildShardPayload) => void;
  /** Optional gateway connector/adapter for Discord client libraries. */
  connector?: Connector;
  /** Custom Player/Queue/Filters/Node subclasses. */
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
  crossfade?: CrossfadeOptions | boolean;
  tapeUp?: TapeEffectOptions | boolean;
  tapeDown?: TapeEffectOptions | boolean;
  tape?: TapeOptions | boolean;
  /** Automatically set as default instance for zero-argument hooks (default: true when primary). */
  isDefaultInstance?: boolean;
}

/** Alias for `EchoLinkOptions`. */
export type ManagerOptions<S extends StructureConfig = StructureConfig> = EchoLinkOptions<S>;
