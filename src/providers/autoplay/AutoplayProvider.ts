/**
 * EchoLink - Autoplay Provider
 *
 * Provides a resilient, multi-tiered recommendation engine across YouTube, Spotify,
 * Deezer, Apple Music, and SoundCloud with seamless fallback searches and deduplication.
 */

import type { IManager, IPlayer, ITrack } from "../../typings/contracts.ts";

/** Generates a unique deduplication key for a track */
function getTrackKey(track: ITrack | null | undefined): string | null {
  if (!track) return null;
  const id = track.info?.identifier || (track as any).identifier;
  const source = (track.info?.sourceName || (track as any).sourceName || "unknown").toLowerCase();
  if (id) return `${source}:${id}`;
  if (track.encoded) return track.encoded;
  if (track.info?.uri) return track.info.uri;
  const title = (track.info?.title || (track as any).title || "").trim().toLowerCase();
  const author = (track.info?.author || (track as any).author || "").trim().toLowerCase();
  if (title) return `${title}:${author}`;
  return null;
}

export class AutoplayProvider {
  private readonly manager: IManager;

  constructor(manager: IManager) {
    this.manager = manager;
  }

  /**
   * Resolves and plays a recommended track based on the previous track.
   * Employs multi-tiered queries: native recommendation terms -> mix playlists -> title/author search -> author search.
   */
  public async handleAutoplay(player: IPlayer, previousTrack: ITrack): Promise<boolean> {
    if (!previousTrack?.info) return false;

    const source = (previousTrack.info.sourceName || "").toLowerCase();
    const identifier = previousTrack.info.identifier || "";
    const rawTitle = previousTrack.info.title || "";
    // Clean title of video decorations like (Official Video), [MV], etc. for search queries
    const cleanTitle = rawTitle.replace(/[[({][^)}\]]*[)\]}]/g, "").trim() || rawTitle;
    const author = previousTrack.info.author || "";

    const defaultPlatform = (this.manager as any).options?.defaultSearchPlatform || "ytsearch";
    const cleanDefault = defaultPlatform.endsWith(":")
      ? defaultPlatform.slice(0, -1)
      : defaultPlatform;

    const queries: string[] = [];

    if (source === "youtube" || source === "youtubemusic" || source === "ytmusic") {
      if (identifier) {
        queries.push(`ytrec:${identifier}`);
        queries.push(`https://www.youtube.com/watch?v=${identifier}&list=RD${identifier}`);
      }
      if (cleanTitle && author) {
        queries.push(`${cleanDefault}:${cleanTitle} ${author}`);
      }
      if (rawTitle && rawTitle !== cleanTitle && author) {
        queries.push(`${cleanDefault}:${rawTitle} ${author}`);
      }
      if (author) {
        queries.push(`${cleanDefault}:${author}`);
      }
    } else if (source === "spotify") {
      if (identifier) {
        queries.push(`sprec:seed_tracks=${identifier}`);
        queries.push(`sprec:${identifier}`);
      }
      if (cleanTitle && author) {
        queries.push(`${cleanDefault}:${cleanTitle} ${author}`);
      }
      if (author) {
        queries.push(`${cleanDefault}:${author}`);
      }
    } else if (source === "deezer") {
      if (identifier) {
        queries.push(`dzrec:${identifier}`);
      }
      if (cleanTitle && author) {
        queries.push(`${cleanDefault}:${cleanTitle} ${author}`);
      }
      if (author) {
        queries.push(`${cleanDefault}:${author}`);
      }
    } else if (source === "applemusic" || source === "apple_music") {
      if (identifier) {
        queries.push(`amrec:${identifier}`);
      }
      if (cleanTitle && author) {
        queries.push(`${cleanDefault}:${cleanTitle} ${author}`);
      }
      if (author) {
        queries.push(`${cleanDefault}:${author}`);
      }
    } else if (source === "soundcloud") {
      if (author) {
        queries.push(`scsearch:${author}`);
      }
      if (cleanTitle && author) {
        queries.push(`${cleanDefault}:${cleanTitle} ${author}`);
      }
    } else {
      if (cleanTitle && author) {
        queries.push(`${cleanDefault}:${cleanTitle} ${author}`);
      }
      if (author) {
        queries.push(`${cleanDefault}:${author}`);
      }
    }

    if (queries.length === 0) return false;

    const requester = (previousTrack as any).requester ??
      previousTrack.userData?.requester ?? { username: "Autoplay", id: "autoplay" };

    // Build set of blocked tracks (current song, queue, and recent playback history)
    const blockedKeys = new Set<string>();
    const addBlocked = (t: ITrack | null | undefined) => {
      const key = getTrackKey(t);
      if (key) blockedKeys.add(key);
    };

    addBlocked(previousTrack);
    if (player.queue?.tracks && Array.isArray(player.queue.tracks)) {
      for (const t of player.queue.tracks) addBlocked(t);
    }
    if (player.queue?.previous && Array.isArray(player.queue.previous)) {
      const recent = player.queue.previous.slice(-25);
      for (const t of recent) addBlocked(t);
    }

    let trackToPlay: ITrack | null = null;
    let fallbackCandidate: ITrack | null = null;
    const searchFn = (this.manager as unknown as { search: Function }).search;

    for (const query of queries) {
      try {
        const res = await searchFn.call(this.manager, query, requester);
        if (!res || !res.tracks || res.tracks.length === 0) {
          continue;
        }

        const prevKey = getTrackKey(previousTrack);
        const viableTracks: ITrack[] = [];

        for (const track of res.tracks) {
          const key = getTrackKey(track);
          if (!key) continue;

          if (!fallbackCandidate && key !== prevKey) {
            fallbackCandidate = track;
          }

          if (!blockedKeys.has(key)) {
            viableTracks.push(track);
          }
        }

        if (viableTracks.length > 0) {
          // Select from top candidates (randomize top 5 for natural variety)
          const pool = viableTracks.slice(0, 5);
          trackToPlay = pool[Math.floor(Math.random() * pool.length)] ?? viableTracks[0] ?? null;
          break;
        }
      } catch (err) {
        (this.manager as any).emit?.(
          "debug",
          `EchoLink > Autoplay query "${query}" failed: ${(err as Error).message}`,
        );
      }
    }

    if (!trackToPlay && fallbackCandidate) {
      trackToPlay = fallbackCandidate;
    }

    if (!trackToPlay) {
      (this.manager as any).emit?.(
        "debug",
        `EchoLink > Autoplay: No viable recommendation found for player ${player.guildId}.`,
      );
      return false;
    }

    // Preserve requester metadata
    if (!trackToPlay.userData) trackToPlay.userData = {};
    trackToPlay.userData.requester = requester;
    (trackToPlay as any).requester = requester;

    await player.play(trackToPlay);

    (this.manager as any).emit?.(
      "debug",
      `EchoLink > Autoplay: Playing "${trackToPlay.info.title}" by ${trackToPlay.info.author} in guild ${player.guildId}.`,
    );
    (this.manager as any).emit?.("autoPlayed", player, trackToPlay, previousTrack);

    return true;
  }
}
