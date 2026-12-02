/**
 * EchoLink - Lyrics Provider
 *
 * Implements bidirectional lyrics support:
 * - Native: Uses NodeLink /loadlyrics and WebSocket lyrics subscription.
 * - Client Fallback: Queries public LRCLIB API and generates synced line events
 *   via an internal player position clock for vanilla Lavalink nodes.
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

export class LyricsProvider {
  private activeSubscriptions = new Map<string, NodeJS.Timeout>();

  /** Fetches lyrics for a track using optimal strategy */
  public async getLyrics(
    player: IPlayer,
    track: ITrack,
    lang?: string,
  ): Promise<LyricsResult | null> {
    const node = player.node as unknown as { isNodeLink: boolean; loadLyrics: Function };

    // 1. Try native NodeLink /loadlyrics if connected to NodeLink
    if (node.isNodeLink) {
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

        const payload = nativeData.data || (nativeData as unknown as { lines?: []; text?: string });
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

    // 2. Client-side fallback via LRCLIB public API (for Lavalink nodes)
    return this.fetchFromLrcLib(track);
  }

  /** Subscribes to real-time synchronized lyrics lines */
  public async subscribe(
    player: IPlayer,
    track: ITrack,
    onLine: (line: SyncedLyricLine, index: number) => void,
  ): Promise<boolean> {
    this.unsubscribe(player);

    const node = player.node as unknown as { isNodeLink: boolean; rest: { request: Function } };

    // 1. NodeLink native subscription over WebSocket
    if (node.isNodeLink && player.node.sessionId) {
      try {
        await node.rest.request(
          `/sessions/${player.node.sessionId}/players/${player.guildId}/lyrics/subscribe`,
          { method: "POST" },
        );
        return true;
      } catch {}
    }

    // 2. Client-side ticker fallback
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
          onLine(line, currentIndex);
        }
      }
    }, 200);

    this.activeSubscriptions.set(player.guildId, interval);
    return true;
  }

  /** Unsubscribes from real-time lyrics */
  public async unsubscribe(player: IPlayer): Promise<void> {
    const ticker = this.activeSubscriptions.get(player.guildId);
    if (ticker) {
      clearInterval(ticker);
      this.activeSubscriptions.delete(player.guildId);
    }

    const node = player.node as unknown as { isNodeLink: boolean; rest: { request: Function } };
    if (node.isNodeLink && player.node.sessionId) {
      try {
        await node.rest.request(
          `/sessions/${player.node.sessionId}/players/${player.guildId}/lyrics/subscribe`,
          { method: "DELETE" },
        );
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
        headers: { "User-Agent": "EchoLink (Discord Audio Client)" },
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
            const timestamp = minutes * 60000 + seconds * 1000 + ms;
            syncedLines.push({
              timestamp,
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
