/**
 * EchoLink - SponsorBlock Provider
 *
 * Implements bidirectional SponsorBlock support:
 * - Native: Configures NodeLink's built-in /sponsorblock routes.
 * - Client Fallback: Queries official SponsorBlock API for YouTube video IDs,
 *   tracks playback position, and performs client-side auto-skipping on Lavalink.
 */

import type { IPlayer, ITrack } from "../typings/contracts.ts";

export interface SponsorBlockSegment {
  category: string;
  actionType: string;
  start: number; // in milliseconds
  end: number; // in milliseconds
  uuid: string;
}

export class SponsorBlockProvider {
  private cachedSegments = new Map<string, SponsorBlockSegment[]>();
  private skippedSegmentUuids = new Map<string, Set<string>>();
  private defaultCategories = ["sponsor", "selfpromo", "interaction", "intro", "outro"];

  /** Configures or updates SponsorBlock categories */
  public async setCategories(
    player: IPlayer,
    categories: string[] = this.defaultCategories,
  ): Promise<void> {
    const node = player.node as unknown as { isNodeLink: boolean; rest: { request: Function } };

    // 1. Native NodeLink endpoint
    if (node.isNodeLink && player.node.sessionId) {
      try {
        await node.rest.request(
          `/sessions/${player.node.sessionId}/players/${player.guildId}/sponsorblock`,
          {
            method: "PATCH",
            body: JSON.stringify({
              enabled: categories.length > 0,
              categories,
            }),
          },
        );
        return;
      } catch {}
    }

    // 2. Client fallback setup: refresh segments if current track is YouTube
    if (player.queue.current) {
      await this.loadSegmentsForTrack(player.guildId, player.queue.current, categories);
    }
  }

  /** Checks player position against active segments and auto-skips */
  public async checkPosition(player: IPlayer, positionMs: number): Promise<boolean> {
    const segments = this.cachedSegments.get(player.guildId);
    if (!segments || segments.length === 0) return false;

    const skipped = this.skippedSegmentUuids.get(player.guildId) ?? new Set<string>();
    const matched = segments.find(
      (s) => !skipped.has(s.uuid) && positionMs >= s.start && positionMs < s.end - 150,
    );

    if (matched) {
      skipped.add(matched.uuid);
      this.skippedSegmentUuids.set(player.guildId, skipped);

      // Seek to segment end
      await player.seek(matched.end);

      // Emit normalized sponsorBlockSkip event
      (player.manager as unknown as { emit: Function }).emit("sponsorBlockSkip", player, {
        category: matched.category,
        start: matched.start,
        end: matched.end,
      });
      return true;
    }

    return false;
  }

  /** Fetches segments for a new track */
  public async loadSegmentsForTrack(
    guildId: string,
    track: ITrack,
    categories: string[] = this.defaultCategories,
  ): Promise<SponsorBlockSegment[]> {
    this.cachedSegments.delete(guildId);
    this.skippedSegmentUuids.delete(guildId);

    if (track.info.sourceName !== "youtube" && track.info.sourceName !== "youtubemusic") {
      return [];
    }

    const videoId = track.info.identifier;
    if (!videoId) return [];

    try {
      const catQuery = categories.map((c) => `category=${encodeURIComponent(c)}`).join("&");
      const url = `https://sponsor.ajay.app/api/skipSegments?videoID=${encodeURIComponent(
        videoId,
      )}&${catQuery}`;

      const res = await fetch(url);
      if (!res.ok) return [];

      const raw = (await res.json()) as Array<{
        category: string;
        actionType: string;
        segment: [number, number];
        UUID: string;
      }>;

      const segments: SponsorBlockSegment[] = raw.map((item) => ({
        category: item.category,
        actionType: item.actionType,
        start: Math.round(item.segment[0] * 1000),
        end: Math.round(item.segment[1] * 1000),
        uuid: item.UUID,
      }));

      this.cachedSegments.set(guildId, segments);
      return segments;
    } catch {
      return [];
    }
  }

  /** Clears cached segments for a guild */
  public clear(guildId: string): void {
    this.cachedSegments.delete(guildId);
    this.skippedSegmentUuids.delete(guildId);
  }
}
