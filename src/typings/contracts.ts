/**
 * EchoLink - Core Interface Contracts
 *
 * Decoupled base interfaces that prevent circular generic constraints while
 * providing a foundation for cross-class type propagation.
 */

import type {
  PlayerDestroyReason,
  PlayerDisconnectReason,
  PlayerPauseReason,
  PlayerResumeReason,
} from "./events.ts";
import type { PlayerLifecycleOptions } from "./options.ts";
import type { NodeInfo, NodeStats } from "./protocol.ts";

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

export interface ITrack {
  encoded: string;
  info: ITrackInfo;
  pluginInfo: Record<string, unknown>;
  userData: Record<string, unknown>;
  requester?: unknown;
  toJSON?(): Record<string, unknown>;
}

export interface IVoiceState {
  sessionId?: string | null;
  token?: string | null;
  endpoint?: string | null;
  channelId?: string | null;
}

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

export interface INode {
  readonly manager: IManager;
  readonly identifier: string;
  readonly host: string;
  readonly port: number;
  readonly secure: boolean;
  readonly connected: boolean;
  readonly isNodeLink: boolean;
  sessionId: string | null;
  stats: NodeStats | null;
  info: NodeInfo | null;
  connect(): Promise<void>;
  disconnect(code?: number, reason?: string): void;
}

export interface IPlayer {
  readonly manager: IManager;
  client?: any;
  node: INode;
  readonly queue: IQueue;
  readonly current: ITrack | null;
  readonly previous: ITrack[];
  readonly loop: string;
  readonly data: Record<string, unknown>;
  customData: Record<string, unknown>;
  readonly guildId: string;
  guild?: any;
  voiceChannelId: string | null;
  textChannelId: string | null;
  voiceChannel?: any;
  textChannel?: any;
  resolveChannels(): Promise<{ guild?: any; textChannel?: any; voiceChannel?: any }>;
  filters: any;
  setFilters(filters?: any): Promise<any>;
  playing: boolean;
  paused: boolean;
  volume: number;
  position: number;
  connected: boolean;
  autoPlay: boolean;
  autoplay: boolean;
  setAutoPlay(enable?: boolean): any;
  autoLeave: boolean;
  setAutoLeave(enable?: boolean): any;
  // Lifecycle options & states
  autoDestroyOnIdle: boolean;
  idleTimeout: number;
  autoDestroyOnEmpty: boolean;
  emptyTimeout: number;
  pauseOnEmpty: boolean;
  resumeOnJoin: boolean;
  includeBots: boolean;
  selfMute: boolean;
  selfDeaf: boolean;
  readonly isIdle: boolean;
  readonly isEmpty: boolean;
  readonly pausedByEmpty: boolean;
  readonly manuallyPaused: boolean;
  readonly lastDisconnectReason: PlayerDisconnectReason;
  readonly idleTimerRemaining: number | null;
  readonly emptyTimerRemaining: number | null;
  readonly earliestDestructionDeadline: number | null;
  voiceChannelMembers?: Map<string, { isBot: boolean }>;
  setOptions(options: Partial<PlayerLifecycleOptions>): this;
  checkIdleState(): boolean;
  cancelIdleTimer(): void;
  cancelEmptyTimer(): void;
  updateVoiceChannelOccupancy(
    humanCountOrOptions?: number | { includeBots?: boolean },
    options?: { includeBots?: boolean },
  ): Promise<void> | void;
  fairPlay: boolean;
  setFairPlay(enabled?: boolean, options?: any): any;
  reorganizeFairPlay?(options?: any): any;
  onTrackTransitionFairPlay?(currentTrack: ITrack | null): void;
  connect(options?: {
    voiceChannelId?: string;
    selfDeaf?: boolean;
    selfMute?: boolean;
  }): Promise<any>;
  reconnect(): Promise<any>;
  disconnect(reason?: PlayerDisconnectReason): Promise<any>;
  play(track?: ITrack | any, options?: any): Promise<any>;
  pause(pause?: boolean, reason?: PlayerPauseReason): Promise<any>;
  resume(reason?: PlayerResumeReason): Promise<any>;
  stop(clearQueue?: boolean): Promise<any>;
  skip(position?: number): Promise<any>;
  seek(position: number): Promise<any>;
  forward(ms: number): Promise<any>;
  rewind(ms: number): Promise<any>;
  replay(): Promise<any>;
  back(): Promise<any>;
  restart(): Promise<any>;
  shuffle(): this;
  setVolume(volume: number): Promise<any>;
  setRepeatMode(mode: any): this;
  setLoop(mode: any): this;
  set(key: string, value: unknown): this;
  get<T = unknown>(key: string): T | undefined;
  setData(key: string, value: unknown): this;
  getData<T = unknown>(key: string): T | undefined;
  clearData(key: string): this;
  setTrackMessage?(options: { guildId?: string; messageId: string }): Promise<void>;
  getTrackMessage?(guildId?: string): Promise<string | undefined>;
  clearTrackMessage?(guildId?: string): Promise<void>;
  toggleMute(): Promise<this>;
  toggleDeaf(): Promise<this>;
  setVoiceChannelId(channelId: string): this;
  setTextChannelId(channelId: string): this;
  search(query: string | { query: string; source?: string }, requester?: unknown): Promise<any>;
  destroy(reason?: PlayerDestroyReason): Promise<any>;
}

export interface IPlayerManager<P extends IPlayer = IPlayer> {
  readonly manager: IManager;
  readonly size: number;
  readonly all: P[];
  readonly toArray: P[];
  readonly playingPlayers: P[];
  readonly idlePlayers: P[];
  readonly pausedPlayers: P[];
  readonly players: this;
  get(guildId: string): P | undefined;
  has(guildId: string): boolean;
  set(guildId: string, player: P): this;
  delete(guildId: string): boolean;
  create(options: any): P;
  destroy(guildId: string, reason?: string): Promise<boolean>;
  clear(): Promise<void>;
  destroyAll(): Promise<void>;
  filterByNode(nodeIdentifier: string): P[];
}

export interface IManager {
  client: any;
  readonly players: IPlayerManager;
  readonly nodes: any;
  createPlayer(options: any): any;
  getPlayer(guildId: string): any;
  destroyPlayer(guildId: string, reason?: string): Promise<any>;
}
