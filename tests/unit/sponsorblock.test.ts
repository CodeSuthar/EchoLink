import { beforeEach, describe, expect, it, vi } from "vitest";
import { EchoLink } from "../../src/index.ts";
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
    expect(mockManager.emit).toHaveBeenCalledWith(
      "sponsorBlockSkip",
      mockPlayer,
      expect.objectContaining({
        category: "sponsor",
        start: 10000,
        end: 30000,
      }),
    );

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

  it("supports NodeLink GET/PATCH(config)/POST(segments)/DELETE routes and skips client sponsor.ajay.app polling", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    mockPlayer.node.isNodeLink = true;
    mockPlayer.node.rest.updateSponsorBlock = vi.fn().mockResolvedValue({
      data: {
        enabled: true,
        categories: ["sponsor", "outro"],
        actionTypes: ["skip", "mute"],
        skipMarginMs: 250,
        segments: [],
        lastSkippedUuid: null,
      },
    });
    mockPlayer.node.rest.getSponsorBlock = vi.fn().mockResolvedValue({
      data: {
        enabled: true,
        categories: ["sponsor"],
        actionTypes: ["skip"],
        skipMarginMs: 250,
        segments: [],
        lastSkippedUuid: null,
      },
    });
    mockPlayer.node.rest.setSponsorBlockSegments = vi.fn().mockResolvedValue({
      data: {
        enabled: true,
        categories: ["sponsor"],
        actionTypes: ["skip"],
        skipMarginMs: 0,
        segments: [
          { category: "sponsor", start: 1000, end: 5000, uuid: "seg-1", actionType: "skip" },
        ],
        lastSkippedUuid: null,
      },
    });
    mockPlayer.node.rest.clearSponsorBlock = vi.fn().mockResolvedValue({});

    const updated = await provider.setCategories(mockPlayer, {
      enabled: true,
      categories: ["sponsor", "outro"],
      actionTypes: ["skip", "mute"],
      skipMarginMs: 250,
    });
    expect(updated?.skipMarginMs).toBe(250);
    expect(mockPlayer.node.rest.updateSponsorBlock).toHaveBeenCalledWith(
      "mock-session",
      "1234567890",
      {
        enabled: true,
        categories: ["sponsor", "outro"],
        actionTypes: ["skip", "mute"],
        skipMarginMs: 250,
      },
    );

    const state = await provider.getState(mockPlayer);
    expect(state.enabled).toBe(true);
    expect(mockPlayer.node.rest.getSponsorBlock).toHaveBeenCalledWith("mock-session", "1234567890");

    const manualSegs = [
      { category: "sponsor", start: 1000, end: 5000, uuid: "seg-1", actionType: "skip" },
    ];
    await provider.setSegments(mockPlayer, manualSegs);
    expect(mockPlayer.node.rest.setSponsorBlockSegments).toHaveBeenCalledWith(
      "mock-session",
      "1234567890",
      manualSegs,
    );

    await provider.clearRemote(mockPlayer);
    expect(mockPlayer.node.rest.clearSponsorBlock).toHaveBeenCalledWith(
      "mock-session",
      "1234567890",
    );

    // Client-side position polling must never fire for NodeLink nodes
    expect(await provider.checkPosition(mockPlayer, 2000)).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();

    // Emits SponsorBlockSegmentsLoadedEvent from NodeLink gateway packet
    const manager = new EchoLink({
      nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "nl-sb" }],
      clientId: "bot-sb",
      send: vi.fn(),
    });
    const node = manager.nodes.get("nl-sb");
    if (!node) throw new Error("node missing");
    node.connected = true;
    node.sessionId = "sess-sb";
    node.capabilities.registerFromInfo({ isNodelink: true });

    const player = manager.createPlayer({ guildId: "1234567890" });
    (player as any).sponsorBlockCategories = ["sponsor"];

    const loadedSpy = vi.fn();
    manager.on("sponsorBlockSegmentsLoaded", loadedSpy);

    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "TrackStartEvent",
      guildId: "1234567890",
      track: new Track({
        encoded: "enc-yt",
        info: {
          title: "YT Video",
          author: "Creator",
          length: 200000,
          identifier: "dQw4w9WgXcQ",
          isSeekable: true,
          isStream: false,
          uri: "https://youtube.com/watch?v=dQw4w9WgXcQ",
          sourceName: "youtube",
        },
      }).toJSON(),
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "SponsorBlockSegmentsLoadedEvent",
      guildId: "1234567890",
      segments: manualSegs,
    });
    expect(loadedSpy).toHaveBeenCalledWith(player, manualSegs);
    await manager.destroy();
  });
});
