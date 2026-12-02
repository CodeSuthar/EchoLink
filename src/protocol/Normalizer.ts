/**
 * EchoLink - Playlist & Collection Normalizer
 *
 * Normalizes playlist and album payloads across Lavalink and NodeLink to ensure
 * consistent presence of enriched metadata (tracks count, loaded duration, artwork, author).
 */

import type { ITrack } from "../typings/contracts.ts";
import type { PlaylistData, PlaylistInfo } from "../typings/protocol.ts";

export function normalizePlaylistData(
  raw: Partial<PlaylistData> & { info?: Partial<PlaylistInfo> },
  queryUrl?: string,
): PlaylistData {
  const tracks: ITrack[] = Array.isArray(raw.tracks) ? raw.tracks : [];
  const rawInfo: Partial<PlaylistInfo> = (raw.info ?? {}) as Partial<PlaylistInfo>;
  const pluginInfo = raw.pluginInfo ?? {};

  const loadedTracks = tracks.length;
  const loadedDuration = tracks.reduce((sum, t) => sum + (t.info?.length || 0), 0);
  const firstTrack = tracks[0];

  const name = rawInfo.name || "Unknown Playlist";
  const selectedTrack = typeof rawInfo.selectedTrack === "number" ? rawInfo.selectedTrack : -1;
  const identifier = rawInfo.identifier || (queryUrl ? extractIdentifierFromUrl(queryUrl) : null);
  const uri = rawInfo.uri || queryUrl || null;
  const artworkUrl = rawInfo.artworkUrl || firstTrack?.info?.artworkUrl || null;
  const author = rawInfo.author || firstTrack?.info?.author || null;
  const authorUrl = rawInfo.authorUrl || null;
  const sourceName = rawInfo.sourceName || firstTrack?.info?.sourceName || "unknown";

  const totalTracks = typeof rawInfo.totalTracks === "number" ? rawInfo.totalTracks : loadedTracks;
  const totalDuration =
    typeof rawInfo.totalDuration === "number" ? rawInfo.totalDuration : loadedDuration;
  const isAlbum = Boolean(rawInfo.isAlbum || uri?.includes("album"));
  const isPartial = Boolean(rawInfo.isPartial || (totalTracks > 0 && loadedTracks < totalTracks));

  const info: PlaylistInfo = {
    name,
    selectedTrack,
    identifier,
    uri,
    artworkUrl,
    author,
    authorUrl,
    sourceName,
    totalTracks,
    loadedTracks,
    totalDuration,
    loadedDuration,
    isAlbum,
    isPartial,
    isExplicit: rawInfo.isExplicit ?? null,
    createdAt: rawInfo.createdAt ?? null,
    updatedAt: rawInfo.updatedAt ?? null,
  };

  return {
    info,
    pluginInfo,
    tracks,
  };
}

function extractIdentifierFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const listParam = parsed.searchParams.get("list");
    if (listParam) return listParam;

    const parts = parsed.pathname.split("/").filter(Boolean);
    const last = parts[parts.length - 1];
    return last ?? null;
  } catch {
    return null;
  }
}
