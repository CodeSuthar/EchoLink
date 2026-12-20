/**
 * EchoLink - SponsorBlock Provider
 *
 * Implements full NodeLink native SponsorBlock integration
 * (`GET / PATCH / POST / DELETE /sessions/:id/players/:guildId/sponsorblock`)
 * and automatic client-side fallback via `sponsor.ajay.app` strictly for
 * non-NodeLink (Lavalink) servers.
 */

import type { IPlayer, ITrack } from "../typings/contracts.ts";
import type {
  SponsorBlockConfig,
  SponsorBlockSegment,
  SponsorBlockState,
} from "../typings/protocol.ts";

export type { SponsorBlockConfig, SponsorBlockSegment, SponsorBlockState };

export class SponsorBlockProvider {
  private cachedSegments = new Map<string, SponsorBlockSegment[]>();
  private skippedSegmentUuids = new Map<string, Set<string>>();
  private defaultCategories = ["sponsor", "selfpromo", "interaction", "intro", "outro"];

  private getRest(player: IPlayer): {
    isNodeLink: boolean;
    sessionId: string | null;
    rest?: {
      getSponsorBlock?: (s: string, g: string) => Promise<{ data: SponsorBlockState }>;
      updateSponsorBlock?: (
        s: string,
        g: string,
        c: SponsorBlockConfig,
      ) => Promise<{ data: SponsorBlockState }>;
      setSponsorBlockSegments?: (
        s: string,
        g: string,
        seg: SponsorBlockSegment[],
      ) => Promise<{ data: SponsorBlockState }>;
      clearSponsorBlock?: (s: string, g: string) => Promise<unknown>;
      request?: (path: string, init?: RequestInit) => Promise<{ data: unknown }>;
    };
  } {
    const node = player.node as unknown as {
      isNodeLink?: boolean;
      sessionId?: string | null;
      rest?: Record<string, any>;
    };
    return {
      isNodeLink: Boolean(node?.isNodeLink),
      sessionId: node?.sessionId ?? null,
      rest: node?.rest,
    };
  }

  /**
   * Configures or updates SponsorBlock categories and options (`actionTypes`, `skipMarginMs`).
   */
  public async setCategories(
    player: IPlayer,
    categoriesOrConfig: string[] | SponsorBlockConfig = this.defaultCategories,
  ): Promise<SponsorBlockState | null> {
    const config: SponsorBlockConfig = Array.isArray(categoriesOrConfig)
      ? {
          enabled: categoriesOrConfig.length > 0,
          categories: categoriesOrConfig,
        }
      : {
          enabled: categoriesOrConfig.enabled ?? true,
          ...categoriesOrConfig,
        };

    const { isNodeLink, sessionId, rest } = this.getRest(player);

    // 1. Native NodeLink endpoint: skip client-side polling to prevent duplicate seeks
    if (isNodeLink && sessionId && rest) {
      this.clear(player.guildId);
      if (typeof rest.updateSponsorBlock === "function") {
        const res = await rest.updateSponsorBlock(sessionId, player.guildId, config);
        return res?.data ?? null;
      }
      if (typeof rest.request === "function") {
        const res = await rest.request(
          `/sessions/${sessionId}/players/${player.guildId}/sponsorblock`,
          {
            method: "PATCH",
            body: JSON.stringify(config),
          },
        );
        return (res?.data as SponsorBlockState | undefined) ?? null;
      }
    }

    // 2. Client fallback for non-NodeLink nodes (Lavalink)
    if (config.enabled === false) {
      this.clear(player.guildId);
      return null;
    }

    if (player.queue.current) {
      await this.loadSegmentsForTrack(
        player.guildId,
        player.queue.current,
        config.categories ?? this.defaultCategories,
      );
    }

    return null;
  }

  /** Fetches active SponsorBlock state from NodeLink (`GET .../sponsorblock`). */
  public async getState(player: IPlayer): Promise<SponsorBlockState> {
    const { isNodeLink, sessionId, rest } = this.getRest(player);
    if (!isNodeLink || !sessionId || !rest?.getSponsorBlock) {
      const segments = this.cachedSegments.get(player.guildId) ?? [];
      return {
        enabled: segments.length > 0,
        categories: [...this.defaultCategories],
        actionTypes: ["skip"],
        skipMarginMs: 0,
        segments,
        lastSkippedUuid: null,
      };
    }

    const res = await rest.getSponsorBlock(sessionId, player.guildId);
    return res.data;
  }

  /** Overrides SponsorBlock segments (`POST .../sponsorblock` on NodeLink or local cache on Lavalink). */
  public async setSegments(
    player: IPlayer,
    segments: SponsorBlockSegment[],
  ): Promise<SponsorBlockState | null> {
    const { isNodeLink, sessionId, rest } = this.getRest(player);
    if (isNodeLink && sessionId && rest?.setSponsorBlockSegments) {
      const res = await rest.setSponsorBlockSegments(sessionId, player.guildId, segments);
      return res.data;
    }

    this.cachedSegments.set(player.guildId, [...segments]);
    this.skippedSegmentUuids.delete(player.guildId);
    return null;
  }

  /** Clears SponsorBlock segments remotely on NodeLink (`DELETE .../sponsorblock`) and locally. */
  public async clearRemote(player: IPlayer): Promise<void> {
    this.clear(player.guildId);
    const { isNodeLink, sessionId, rest } = this.getRest(player);
    if (isNodeLink && sessionId && rest?.clearSponsorBlock) {
      await rest.clearSponsorBlock(sessionId, player.guildId);
    }
  }

  /** Checks player position against client fallback segments (never runs for NodeLink native nodes). */
  public async checkPosition(player: IPlayer, positionMs: number): Promise<boolean> {
    if ((player.node as { isNodeLink?: boolean })?.isNodeLink) {
      return false;
    }

    const segments = this.cachedSegments.get(player.guildId);
    if (!segments || segments.length === 0) return false;

    const skipped = this.skippedSegmentUuids.get(player.guildId) ?? new Set<string>();
    const matched = segments.find(
      (s) => !skipped.has(s.uuid) && positionMs >= s.start && positionMs < s.end - 150,
    );

    if (matched) {
      skipped.add(matched.uuid);
      this.skippedSegmentUuids.set(player.guildId, skipped);

      await player.seek(matched.end);

      (player.manager as unknown as { emit?: Function }).emit?.("sponsorBlockSkip", player, {
        category: matched.category,
        start: matched.start,
        end: matched.end,
        uuid: matched.uuid,
        actionType: matched.actionType,
      });
      return true;
    }

    return false;
  }

  /** Fetches segments from sponsor.ajay.app (used only on non-NodeLink servers). */
  public async loadSegmentsForTrack(
    guildId: string,
    track: ITrack,
    categories: string[] = this.defaultCategories,
  ): Promise<SponsorBlockSegment[]> {
    this.cachedSegments.delete(guildId);
    this.skippedSegmentUuids.delete(guildId);

    const source = (track.info.sourceName || "").toLowerCase();
    if (source !== "youtube" && source !== "youtubemusic" && source !== "ytmusic") {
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

  /** Clears client fallback cached segments for a guild. */
  public clear(guildId: string): void {
    this.cachedSegments.delete(guildId);
    this.skippedSegmentUuids.delete(guildId);
  }
}
