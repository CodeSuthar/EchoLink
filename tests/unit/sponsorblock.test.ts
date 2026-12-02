import { beforeEach, describe, expect, it, vi } from "vitest";
import { SponsorBlockProvider } from "../../src/providers/SponsorBlockProvider.ts";
import { Track } from "../../src/structures/Track.ts";

describe("SponsorBlockProvider", () => {
  let provider: SponsorBlockProvider;
  let mockPlayer: any;
  let mockManager: any;

  beforeEach(() => {
    provider = new SponsorBlockProvider();
    mockManager = {
      emit: vi.fn(),
    };
    mockPlayer = {
      guildId: "1234567890",
      manager: mockManager,
      node: {
        isNodeLink: false,
        sessionId: "mock-session",
        rest: {
          request: vi.fn(),
        },
      },
      queue: {
        current: null,
      },
      seek: vi.fn(),
    };
  });

  it("sends PATCH request to NodeLink native sponsorblock route when on NodeLink", async () => {
    mockPlayer.node.isNodeLink = true;
    await provider.setCategories(mockPlayer, ["sponsor", "intro"]);

    expect(mockPlayer.node.rest.request).toHaveBeenCalledWith(
      "/sessions/mock-session/players/1234567890/sponsorblock",
      {
        method: "PATCH",
        body: JSON.stringify({
          enabled: true,
          categories: ["sponsor", "intro"],
        }),
      },
    );
  });

  it("ignores non-YouTube tracks for client-side segment fetching", async () => {
    const spotifyTrack = new Track({
      encoded: "mock-encoded",
      info: {
        title: "Song",
        author: "Artist",
        length: 180000,
        identifier: "12345",
        isSeekable: true,
        isStream: false,
        uri: "https://open.spotify.com/track/12345",
        sourceName: "spotify",
      },
    });

    const segments = await provider.loadSegmentsForTrack(mockPlayer.guildId, spotifyTrack);
    expect(segments).toEqual([]);
  });

  it("fetches segments from SponsorBlock API for YouTube tracks", async () => {
    const ytTrack = new Track({
      encoded: "mock-encoded",
      info: {
        title: "Video Song",
        author: "Creator",
        length: 240000,
        identifier: "dQw4w9WgXcQ",
        isSeekable: true,
        isStream: false,
        uri: "https://youtube.com/watch?v=dQw4w9WgXcQ",
        sourceName: "youtube",
      },
    });

    // Mock global fetch
    const mockApiResponse = [
      {
        category: "sponsor",
        actionType: "skip",
        segment: [15.5, 45.2],
        UUID: "uuid-1234",
      },
    ];

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      json: async () => mockApiResponse,
    } as any);

    const segments = await provider.loadSegmentsForTrack(mockPlayer.guildId, ytTrack, ["sponsor"]);

    expect(fetchSpy).toHaveBeenCalled();
    expect(segments).toHaveLength(1);
    expect(segments[0]).toEqual({
      category: "sponsor",
      actionType: "skip",
      start: 15500, // in ms
      end: 45200, // in ms
      uuid: "uuid-1234",
    });

    fetchSpy.mockRestore();
  });

  it("checks player position and auto-skips matched segment without infinite loop", async () => {
    const ytTrack = new Track({
      encoded: "mock-encoded",
      info: {
        title: "Video Song",
        author: "Creator",
        length: 240000,
        identifier: "dQw4w9WgXcQ",
        isSeekable: true,
        isStream: false,
        uri: "https://youtube.com/watch?v=dQw4w9WgXcQ",
        sourceName: "youtube",
      },
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      json: async () => [
        {
          category: "sponsor",
          actionType: "skip",
          segment: [10, 30],
          UUID: "uuid-skip-test",
        },
      ],
    } as any);

    await provider.loadSegmentsForTrack(mockPlayer.guildId, ytTrack, ["sponsor"]);

    // Position before segment
    const skippedBefore = await provider.checkPosition(mockPlayer, 5000);
    expect(skippedBefore).toBe(false);
    expect(mockPlayer.seek).not.toHaveBeenCalled();

    // Position inside segment (15s = 15000ms)
    const skippedInside = await provider.checkPosition(mockPlayer, 15000);
    expect(skippedInside).toBe(true);
    expect(mockPlayer.seek).toHaveBeenCalledWith(30000);
    expect(mockManager.emit).toHaveBeenCalledWith("sponsorBlockSkip", mockPlayer, {
      category: "sponsor",
      start: 10000,
      end: 30000,
    });

    // Check again at same position: should not skip twice for the same segment UUID
    mockPlayer.seek.mockClear();
    mockManager.emit.mockClear();
    const skippedDuplicate = await provider.checkPosition(mockPlayer, 15000);
    expect(skippedDuplicate).toBe(false);
    expect(mockPlayer.seek).not.toHaveBeenCalled();
  });

  it("clears cached segments when clear() is called", async () => {
    const ytTrack = new Track({
      encoded: "mock-encoded",
      info: {
        title: "Video Song",
        author: "Creator",
        length: 240000,
        identifier: "dQw4w9WgXcQ",
        isSeekable: true,
        isStream: false,
        uri: "https://youtube.com/watch?v=dQw4w9WgXcQ",
        sourceName: "youtube",
      },
    });

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce({
      ok: true,
      json: async () => [
        {
          category: "sponsor",
          actionType: "skip",
          segment: [10, 30],
          UUID: "uuid-clear-test",
        },
      ],
    } as any);

    await provider.loadSegmentsForTrack(mockPlayer.guildId, ytTrack, ["sponsor"]);
    provider.clear(mockPlayer.guildId);

    const skipped = await provider.checkPosition(mockPlayer, 15000);
    expect(skipped).toBe(false);
  });
});
