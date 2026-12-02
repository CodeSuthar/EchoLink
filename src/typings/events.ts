import type { INode, IPlayer, ITrack } from "./contracts.ts";
import type { PlayerLifecycleOptions } from "./options.ts";
import type { NodeStats, PlayerStatePayload } from "./protocol.ts";

export type TrackEndReason = "finished" | "loadFailed" | "stopped" | "replaced" | "cleanup";

export interface TrackException {
  message: string;
  severity: "common" | "suspicious" | "fault";
  cause?: string;
}

/**
 * Strongly typed reasons for player lifecycle transitions, timeouts, and disconnections.
 */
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

/**
 * Base contextual payload shared by all player lifecycle events.
 */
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
    position?: number,
  ) => void;
  playerTriggeredShuffle: (player: P, oldQueue: ITrack[], newQueue: ITrack[]) => void;
  playerChangedLoop: (player: P, oldLoop: string, newLoop: string) => void;
  playerAutoPlaySet: (player: P, enabled: boolean) => void;
  playerAutoLeaveSet: (player: P, enabled: boolean) => void;
  playerVoiceChannelIdSet: (
    player: P,
    oldChannel: string | null,
    newChannel: string | null,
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
