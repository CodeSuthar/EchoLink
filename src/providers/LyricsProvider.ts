/**
 * EchoLink - Lyrics Provider
 *
 * Implements bidirectional lyrics support:
 * - Native: Uses NodeLink `/v4/loadlyrics` and `/lyrics/subscribe` WebSocket events.
 * - Client Fallback: Queries LRCLIB API and drives synced line emissions on Lavalink nodes.
 */

import type { IPlayer, ITrack } from "../typings/contracts.ts";

export interface SyncedLyricLine {
  line: string;
  timestamp: number; // in milliseconds
}

export interface LyricsResult {
  title: string;
  artist: string;
  plainLyrics?: string | null;
  syncedLyrics?: SyncedLyricLine[] | null;
}

export interface LyricsSubscribeOptions {
  skipTrackSource?: boolean;
  onLine?: (line: SyncedLyricLine, index: number) => void;
}

export class LyricsProvider {
  private activeSubscriptions = new Map<string, NodeJS.Timeout>();

  /** Fetches lyrics for a track using NodeLink native `/loadlyrics` or LRCLIB fallback. */
  public async getLyrics(
    player: IPlayer,
    track: ITrack,
    lang?: string,
  ): Promise<LyricsResult | null> {
    const node = player.node as unknown as {
      isNodeLink: boolean;
      loadLyrics?: (track: ITrack | string, lang?: string) => Promise<unknown>;
    };

    if (node.isNodeLink && typeof node.loadLyrics === "function") {
      try {
        const nativeData = (await node.loadLyrics(track, lang)) as {
          loadType?: string;
          data?: {
            name?: string;
            track?: { title?: string; author?: string };
            lines?: Array<{ line: string; time?: number; range?: { start: number } }>;
            text?: string;
          };
        };

        const payload =
          nativeData?.data || (nativeData as unknown as { lines?: []; text?: string });
        if (payload) {
          const syncedLines: SyncedLyricLine[] = (payload.lines || []).map((l) => ({
            line: l.line,
            timestamp: l.time ?? l.range?.start ?? 0,
          }));

          return {
            title: track.info.title,
            artist: track.info.author,
            plainLyrics: payload.text || syncedLines.map((l) => l.line).join("\n"),
            syncedLyrics: syncedLines.length > 0 ? syncedLines : null,
          };
        }
      } catch {}
    }

    return this.fetchFromLrcLib(track);
  }

  /**
   * Subscribes to real-time synchronized lyrics updates.
   * Accepts either `(player, track, onLine, options)` or `(player, options)` shorthand.
   */
  public async subscribe(
    player: IPlayer,
    trackOrOptions?: ITrack | LyricsSubscribeOptions | null,
    onLine?: (line: SyncedLyricLine, index: number) => void,
    options?: LyricsSubscribeOptions,
  ): Promise<boolean> {
    await this.unsubscribe(player);

    let track: ITrack | null | undefined;
    let resolvedOptions: LyricsSubscribeOptions = options ?? {};
    let callback = onLine;

    if (trackOrOptions && typeof trackOrOptions === "object" && !("encoded" in trackOrOptions)) {
      resolvedOptions = trackOrOptions as LyricsSubscribeOptions;
      callback = resolvedOptions.onLine ?? onLine;
      track = player.queue.current;
    } else {
      track = (trackOrOptions as ITrack | null | undefined) ?? player.queue.current;
    }

    const node = player.node as unknown as {
      isNodeLink?: boolean;
      sessionId?: string | null;
      rest?: {
        subscribeLyrics?: (s: string, g: string, skip?: boolean) => Promise<unknown>;
        request?: (path: string, init?: RequestInit) => Promise<unknown>;
      };
    };

    // 1. NodeLink native WebSocket subscription
    if (node.isNodeLink && player.node.sessionId) {
      try {
        if (typeof node.rest?.subscribeLyrics === "function") {
          await node.rest.subscribeLyrics(
            player.node.sessionId,
            player.guildId,
            Boolean(resolvedOptions.skipTrackSource),
          );
          return true;
        }
        if (typeof node.rest?.request === "function") {
          const query = resolvedOptions.skipTrackSource ? "?skipTrackSource=true" : "";
          await node.rest.request(
            `/sessions/${player.node.sessionId}/players/${player.guildId}/lyrics/subscribe${query}`,
            { method: "POST" },
          );
          return true;
        }
      } catch {}
    }

    // 2. Client-side LRCLIB ticker fallback
    if (!track) return false;
    const lyrics = await this.getLyrics(player, track);
    if (!lyrics || !lyrics.syncedLyrics || lyrics.syncedLyrics.length === 0) {
      return false;
    }

    const lines = lyrics.syncedLyrics;
    let lastIndex = -1;

    const interval = setInterval(() => {
      if (!player.playing || player.paused) return;

      const pos = player.position;
      let currentIndex = -1;

      for (let i = 0; i < lines.length; i++) {
        const item = lines[i];
        if (item && pos >= item.timestamp) {
          currentIndex = i;
        } else {
          break;
        }
      }

      if (currentIndex !== -1 && currentIndex !== lastIndex) {
        lastIndex = currentIndex;
        const line = lines[currentIndex];
        if (line) {
          if (typeof callback === "function") {
            callback(line, currentIndex);
          } else {
            (player.manager as unknown as { emit?: Function }).emit?.(
              "lyricsLine",
              player,
              line,
              currentIndex,
            );
          }
        }
      }
    }, 200);

    if (typeof interval.unref === "function") {
      interval.unref();
    }

    this.activeSubscriptions.set(player.guildId, interval);
    return true;
  }

  /** Unsubscribes from real-time lyrics updates. */
  public async unsubscribe(player: IPlayer): Promise<void> {
    const ticker = this.activeSubscriptions.get(player.guildId);
    if (ticker) {
      clearInterval(ticker);
      this.activeSubscriptions.delete(player.guildId);
    }

    const node = player.node as unknown as {
      isNodeLink?: boolean;
      rest?: {
        unsubscribeLyrics?: (s: string, g: string) => Promise<unknown>;
        request?: (path: string, init?: RequestInit) => Promise<unknown>;
      };
    };

    if (node.isNodeLink && player.node.sessionId) {
      try {
        if (typeof node.rest?.unsubscribeLyrics === "function") {
          await node.rest.unsubscribeLyrics(player.node.sessionId, player.guildId);
        } else if (typeof node.rest?.request === "function") {
          await node.rest.request(
            `/sessions/${player.node.sessionId}/players/${player.guildId}/lyrics/subscribe`,
            { method: "DELETE" },
          );
        }
      } catch {}
    }
  }

  private async fetchFromLrcLib(track: ITrack): Promise<LyricsResult | null> {
    try {
      const cleanTitle = track.info.title.replace(/\(.*?\)|\[.*?\]/g, "").trim();
      const cleanAuthor = track.info.author.replace(/ - Topic/g, "").trim();
      const durationSeconds = Math.round((track.info.length || 0) / 1000);

      const url = `https://lrclib.net/api/get?track_name=${encodeURIComponent(
        cleanTitle,
      )}&artist_name=${encodeURIComponent(cleanAuthor)}${
        durationSeconds > 0 ? `&duration=${durationSeconds}` : ""
      }`;

      const res = await fetch(url, {
        headers: { "User-Agent": "EchoLink (Audio Client)" },
      });

      if (!res.ok) return null;

      const data = (await res.json()) as {
        plainLyrics?: string;
        syncedLyrics?: string;
        trackName?: string;
        artistName?: string;
      };

      const syncedLines: SyncedLyricLine[] = [];
      if (data.syncedLyrics) {
        const lines = data.syncedLyrics.split("\n");
        for (const l of lines) {
          const match = l.match(/^\[(\d{2}):(\d{2})\.(\d{2,3})\](.*)$/);
          if (match?.[1] && match[2] && match[3] && match[4] !== undefined) {
            const minutes = Number.parseInt(match[1], 10);
            const seconds = Number.parseInt(match[2], 10);
            const ms = Number.parseInt(match[3].padEnd(3, "0"), 10);
            syncedLines.push({
              timestamp: minutes * 60000 + seconds * 1000 + ms,
              line: match[4].trim(),
            });
          }
        }
      }

      return {
        title: data.trackName || track.info.title,
        artist: data.artistName || track.info.author,
        plainLyrics: data.plainLyrics || null,
        syncedLyrics: syncedLines.length > 0 ? syncedLines : null,
      };
    } catch {
      return null;
    }
  }
}
