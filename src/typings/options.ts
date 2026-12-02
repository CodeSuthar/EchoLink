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

/**
 * Default internal values for PlayerLifecycleOptions.
 */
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
  autoLeave?: boolean;
  data?: Record<string, unknown>;
  client?: any;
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
  | "youtubemusic"
  | "ytmsearch"
  | "ytm"
  | "soundcloud"
  | "scsearch"
  | "spotify"
  | "spsearch"
  | "applemusic"
  | "amsearch"
  | "deezer"
  | "dzsearch"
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
  | "bilibili"
  | "flowery"
  | "ftts"
  | "google-tts"
  | "gtts"
  | "local"
  | (string & {});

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
