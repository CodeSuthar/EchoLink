import type { ITrack } from "./contracts.ts";

export type LoadType = "track" | "playlist" | "search" | "empty" | "error";

export interface PlaylistInfo {
  name: string;
  selectedTrack?: number;
  identifier?: string | null;
  uri?: string | null;
  artworkUrl?: string | null;
  author?: string | null;
  authorUrl?: string | null;
  sourceName?: string | null;
  totalTracks?: number;
  loadedTracks?: number;
  totalDuration?: number;
  loadedDuration?: number;
  isAlbum?: boolean;
  isPartial?: boolean;
  isExplicit?: boolean | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface PlaylistData {
  info: PlaylistInfo;
  pluginInfo: Record<string, unknown>;
  tracks: ITrack[];
}

export interface SearchResultPayload {
  loadType: LoadType;
  data:
    | ITrack
    | PlaylistData
    | ITrack[]
    | { message: string; severity: string; cause?: string }
    | null;
}

export interface CpuStats {
  cores: number;
  systemLoad: number;
  lavalinkLoad: number;
}

export interface MemoryStats {
  free: number;
  used: number;
  allocated: number;
  reservable: number;
}

export interface FrameStats {
  sent: number;
  nulled: number;
  deficit: number;
}

export interface NodeStats {
  players: number;
  playingPlayers: number;
  uptime: number;
  memory: MemoryStats;
  cpu: CpuStats;
  frameStats?: FrameStats | null;
}

export interface NodeVersion {
  semver: string;
  major: number;
  minor: number;
  patch: number;
  preRelease?: string | null;
  build?: string | null;
}

export interface NodeInfo {
  version: NodeVersion;
  buildTime: number;
  git?: {
    branch: string;
    commit: string;
    commitTime: number;
  };
  jvm?: string;
  lavaplayer?: string;
  sourceManagers: string[];
  filters: string[];
  plugins: Array<{ name: string; version: string }>;
  isNodelink?: boolean;
}

export interface PlayerStatePayload {
  time: number;
  position: number;
  connected: boolean;
  ping: number;
}

export interface MixLayer {
  id: string;
  track: ITrack;
  volume: number;
  position?: number;
  startTime?: number;
}

export interface SponsorBlockSegment {
  category: string;
  actionType: string;
  start: number;
  end: number;
  uuid: string;
}

export interface SponsorBlockConfig {
  enabled?: boolean;
  categories?: string[];
  actionTypes?: string[];
  skipMarginMs?: number;
}

export interface SponsorBlockState {
  enabled: boolean;
  categories: string[];
  actionTypes: string[];
  skipMarginMs: number;
  segments: SponsorBlockSegment[];
  lastSkippedUuid?: string | null;
}

export interface ChapterThumbnail {
  url: string;
  width: number;
  height: number;
}

export interface ChapterItem {
  title: string;
  startTime: number;
  endTime?: number;
  duration?: number;
  thumbnails?: ChapterThumbnail[];
}
