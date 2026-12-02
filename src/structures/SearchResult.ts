/**
 * EchoLink - Search Result Structure
 *
 * Unified wrapper for track and playlist search responses from Lavalink and NodeLink nodes.
 * Provides intuitive type guards, convenience accessors, and normalized playlist metadata.
 */

import { normalizePlaylistData } from "../protocol/Normalizer.ts";
import type { ITrack } from "../typings/contracts.ts";
import type { LoadType, PlaylistInfo, SearchResultPayload } from "../typings/protocol.ts";
import { Track } from "./Track.ts";

export interface SearchResultException {
  message: string;
  severity: string;
  cause?: string;
}

export class SearchResult {
  public loadType: LoadType;
  public tracks: Track[];
  public playlistInfo: PlaylistInfo | null;
  public pluginInfo: Record<string, unknown>;
  public exception: SearchResultException | null;

  constructor(options: {
    loadType: LoadType;
    tracks?: Track[];
    playlistInfo?: PlaylistInfo | null;
    pluginInfo?: Record<string, unknown>;
    exception?: SearchResultException | null;
  }) {
    this.loadType = options.loadType;
    this.tracks = options.tracks ?? [];
    this.playlistInfo = options.playlistInfo ?? null;
    this.pluginInfo = options.pluginInfo ?? {};
    this.exception = options.exception ?? null;
  }

  /** Whether the search returned no tracks or was marked empty */
  public get isEmpty(): boolean {
    return this.loadType === "empty" || this.tracks.length === 0;
  }

  /** Whether the search result is an album or playlist */
  public get isPlaylist(): boolean {
    return this.loadType === "playlist";
  }

  /** Whether the search result loaded a single specific track */
  public get isTrack(): boolean {
    return this.loadType === "track";
  }

  /** Whether the search result loaded a collection of search query matches */
  public get isSearch(): boolean {
    return this.loadType === "search";
  }

  /** Whether an error or exception occurred during resolution */
  public get isError(): boolean {
    return this.loadType === "error";
  }

  /** Returns the first track in the results, or null if empty */
  public get firstTrack(): Track | null {
    return this.tracks[0] ?? null;
  }

  /** Alias for playlistInfo matching common developer conventions */
  public get playlist(): PlaylistInfo | null {
    return this.playlistInfo;
  }

  /** Returns the author/curator's selected track index in a playlist, or the first track */
  public get selectedTrack(): Track | null {
    if (this.playlistInfo && typeof this.playlistInfo.selectedTrack === "number") {
      const idx = this.playlistInfo.selectedTrack;
      if (idx >= 0 && idx < this.tracks.length) {
        return this.tracks[idx] ?? null;
      }
    }
    return this.firstTrack;
  }

  /**
   * Factory method to build a normalized SearchResult from a raw server response payload.
   */
  public static from(
    payload: SearchResultPayload | null | undefined,
    requester?: unknown,
    queryUrl?: string,
  ): SearchResult {
    if (!payload || !payload.loadType) {
      return new SearchResult({ loadType: "empty" });
    }

    const loadType = payload.loadType;
    let tracks: Track[] = [];
    let playlistInfo: PlaylistInfo | null = null;
    let pluginInfo: Record<string, unknown> = {};
    let exception: SearchResultException | null = null;

    switch (loadType) {
      case "track": {
        if (payload.data && typeof payload.data === "object" && "encoded" in payload.data) {
          const track = new Track(payload.data as ITrack);
          if (requester !== undefined) {
            track.setUserData({ requester });
          }
          tracks = [track];
        }
        break;
      }

      case "playlist": {
        if (payload.data && typeof payload.data === "object") {
          const rawPlaylist = payload.data as any;
          const normalized = normalizePlaylistData(rawPlaylist, queryUrl);
          playlistInfo = normalized.info;
          pluginInfo = normalized.pluginInfo;

          if (Array.isArray(normalized.tracks)) {
            tracks = normalized.tracks.map((t) => {
              const track = t instanceof Track ? t : new Track(t);
              if (requester !== undefined) {
                track.setUserData({ requester });
              }
              return track;
            });
          }
        }
        break;
      }

      case "search": {
        if (Array.isArray(payload.data)) {
          tracks = (payload.data as ITrack[]).map((t) => {
            const track = t instanceof Track ? t : new Track(t);
            if (requester !== undefined) {
              track.setUserData({ requester });
            }
            return track;
          });
        }
        break;
      }

      case "error": {
        if (payload.data && typeof payload.data === "object") {
          exception = payload.data as SearchResultException;
        }
        break;
      }

      default:
        break;
    }

    return new SearchResult({
      loadType,
      tracks,
      playlistInfo,
      pluginInfo,
      exception,
    });
  }
}
