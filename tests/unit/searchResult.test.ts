import { describe, expect, it } from "vitest";
import { SearchResult } from "../../src/structures/SearchResult.ts";
import { Track } from "../../src/structures/Track.ts";
import type { SearchResultPayload } from "../../src/typings/protocol.ts";

describe("SearchResult Structure", () => {
  const sampleTrackData = {
    encoded: "sample_base64_encoded_track",
    info: {
      identifier: "track_123",
      isSeekable: true,
      author: "Test Artist",
      length: 180000,
      isStream: false,
      position: 0,
      title: "Test Track",
      uri: "https://youtube.com/watch?v=track_123",
      artworkUrl: "https://img.youtube.com/vi/track_123/default.jpg",
      isrc: null,
      sourceName: "youtube",
    },
    pluginInfo: {},
  };

  it("should parse single track loadType", () => {
    const payload: SearchResultPayload = {
      loadType: "track",
      data: sampleTrackData,
    };

    const result = SearchResult.from(payload, { id: "user_456" });

    expect(result.isTrack).toBe(true);
    expect(result.tracks.length).toBe(1);
    expect(result.firstTrack?.title).toBe("Test Track");
    expect(result.firstTrack?.userData?.requester).toEqual({ id: "user_456" });
  });

  it("should parse search results array", () => {
    const payload: SearchResultPayload = {
      loadType: "search",
      data: [
        sampleTrackData,
        { ...sampleTrackData, info: { ...sampleTrackData.info, title: "Track 2" } },
      ],
    };

    const result = SearchResult.from(payload);

    expect(result.isSearch).toBe(true);
    expect(result.tracks.length).toBe(2);
    expect(result.tracks[0]?.title).toBe("Test Track");
    expect(result.tracks[1]?.title).toBe("Track 2");
  });

  it("should normalize playlist and album metadata", () => {
    const payload: SearchResultPayload = {
      loadType: "playlist",
      data: {
        info: {
          name: "Epic Playlist",
          selectedTrack: 1,
        },
        pluginInfo: {},
        tracks: [
          sampleTrackData,
          { ...sampleTrackData, info: { ...sampleTrackData.info, title: "Selected Second Track" } },
        ],
      },
    };

    const result = SearchResult.from(payload, "Aditya", "https://youtube.com/playlist?list=PL123");

    expect(result.isPlaylist).toBe(true);
    expect(result.playlistInfo?.name).toBe("Epic Playlist");
    expect(result.playlistInfo?.loadedTracks).toBe(2);
    expect(result.playlistInfo?.totalDuration).toBe(360000);
    expect(result.selectedTrack?.title).toBe("Selected Second Track");
    expect(result.tracks[0]?.userData?.requester).toBe("Aditya");
  });

  it("should handle error loadType", () => {
    const payload: SearchResultPayload = {
      loadType: "error",
      data: {
        message: "Video unavailable in this region",
        severity: "fault",
        cause: "Geo-block",
      },
    };

    const result = SearchResult.from(payload);

    expect(result.isError).toBe(true);
    expect(result.exception?.message).toBe("Video unavailable in this region");
  });

  it("should handle empty or null loadType", () => {
    const resultEmpty = SearchResult.from({ loadType: "empty", data: null });
    expect(resultEmpty.isEmpty).toBe(true);
    expect(resultEmpty.tracks.length).toBe(0);

    const resultNull = SearchResult.from(null);
    expect(resultNull.isEmpty).toBe(true);
  });
});
