import { describe, expect, it, vi } from "vitest";
import { AutoplayProvider } from "../../src/providers/autoplay/index.ts";
import { Player } from "../../src/structures/Player.ts";
import { Track } from "../../src/structures/Track.ts";
import type { IManager, INode, ITrack } from "../../src/typings/contracts.ts";

describe("AutoplayProvider & Autoplay Lifecycle", () => {
  const createMockNode = (): INode =>
    ({
      identifier: "test-node",
      connected: true,
      sessionId: "test-session",
      isNodeLink: true,
      rest: {
        updatePlayer: vi.fn().mockResolvedValue({ status: 200, data: {} }),
        destroyPlayer: vi.fn().mockResolvedValue({ status: 200, data: {} }),
      },
    }) as unknown as INode;

  const createSampleTrack = (
    title: string,
    author: string,
    source = "youtube",
    identifier = "test_id",
    requester = { username: "Aditya", id: "123" },
  ): ITrack =>
    new Track({
      encoded: `encoded_${identifier}_${title}`,
      info: {
        identifier,
        isSeekable: true,
        author,
        length: 180000,
        isStream: false,
        position: 0,
        title,
        uri: `https://${source}.com/watch?v=${identifier}`,
        artworkUrl: null,
        isrc: null,
        sourceName: source,
      },
      pluginInfo: {},
      userData: { requester },
    });

  it("should query ytrec first for YouTube tracks, attach requester, and emit autoPlayed", async () => {
    const emittedEvents: Array<{ event: string; args: any[] }> = [];
    const searchCalls: string[] = [];

    const manager: any = {
      options: { defaultSearchPlatform: "ytsearch" },
      emit: vi.fn((event, ...args) => emittedEvents.push({ event, args })),
      search: vi.fn(async (query: string) => {
        searchCalls.push(query);
        if (query.startsWith("ytrec:")) {
          return {
            loadType: "playlist",
            tracks: [
              createSampleTrack("Recommended Song", "Recommended Artist", "youtube", "rec_001"),
            ],
          };
        }
        return { loadType: "empty", tracks: [] };
      }),
    };

    const node = createMockNode();
    const player = new Player(manager, node, { guildId: "guild-1" });
    player.autoPlay = true;

    const previousTrack = createSampleTrack(
      "Initial Song",
      "Initial Artist",
      "youtube",
      "init_001",
      { username: "MusicFan", id: "999" },
    );

    const provider = new AutoplayProvider(manager);
    const success = await provider.handleAutoplay(player, previousTrack);

    expect(success).toBe(true);
    expect(searchCalls[0]).toBe("ytrec:init_001");
    expect(player.queue.current?.info.title).toBe("Recommended Song");
    expect(player.queue.current?.userData?.requester).toEqual({ username: "MusicFan", id: "999" });

    // Verify autoPlayed event emission
    const autoPlayedEvent = emittedEvents.find((e) => e.event === "autoPlayed");
    expect(autoPlayedEvent).toBeDefined();
    expect(autoPlayedEvent?.args[1].info.title).toBe("Recommended Song");
    expect(autoPlayedEvent?.args[2].info.title).toBe("Initial Song");
  });

  it("should seamlessly fall back to search queries when primary recommendation fails", async () => {
    const searchCalls: string[] = [];
    const manager: any = {
      options: { defaultSearchPlatform: "ytsearch" },
      emit: vi.fn(),
      search: vi.fn(async (query: string) => {
        searchCalls.push(query);
        // Simulate ytrec and RD playlist failing
        if (query.startsWith("ytrec:") || query.includes("&list=RD")) {
          return { loadType: "empty", tracks: [] };
        }
        // Fallback search returns track
        if (query.startsWith("ytsearch:Never Gonna Give You Up")) {
          return {
            loadType: "search",
            tracks: [createSampleTrack("Together Forever", "Rick Astley", "youtube", "rick_002")],
          };
        }
        return { loadType: "empty", tracks: [] };
      }),
    };

    const node = createMockNode();
    const player = new Player(manager, node, { guildId: "guild-2" });
    player.autoPlay = true;

    const previousTrack = createSampleTrack(
      "Never Gonna Give You Up (Official Video)",
      "Rick Astley",
      "youtube",
      "rick_001",
    );

    const provider = new AutoplayProvider(manager);
    const success = await provider.handleAutoplay(player, previousTrack);

    expect(success).toBe(true);
    expect(searchCalls).toContain("ytrec:rick_001");
    expect(searchCalls).toContain("https://www.youtube.com/watch?v=rick_001&list=RDrick_001");
    expect(searchCalls).toContain("ytsearch:Never Gonna Give You Up Rick Astley");
    expect(player.queue.current?.info.title).toBe("Together Forever");
  });

  it("should filter out recent history and duplicate tracks from recommendation results", async () => {
    const manager: any = {
      options: { defaultSearchPlatform: "ytsearch" },
      emit: vi.fn(),
      search: vi.fn(async () => ({
        loadType: "playlist",
        tracks: [
          createSampleTrack("Song A", "Artist 1", "youtube", "id_a"), // in history
          createSampleTrack("Song B", "Artist 2", "youtube", "id_b"), // currently queued
          createSampleTrack("Song C", "Artist 3", "youtube", "id_c"), // fresh candidate!
        ],
      })),
    };

    const node = createMockNode();
    const player = new Player(manager, node, { guildId: "guild-3" });
    player.autoPlay = true;

    // Put Song A in previous history
    player.queue.previous.push(createSampleTrack("Song A", "Artist 1", "youtube", "id_a"));
    // Put Song B in upcoming queue
    player.queue.tracks.push(createSampleTrack("Song B", "Artist 2", "youtube", "id_b"));

    const previousTrack = createSampleTrack("Song Previous", "Artist 0", "youtube", "id_prev");

    const provider = new AutoplayProvider(manager);
    const success = await provider.handleAutoplay(player, previousTrack);

    expect(success).toBe(true);
    expect(player.queue.current?.info.identifier).toBe("id_c");
    expect(player.queue.current?.info.title).toBe("Song C");
  });

  it("should handle Spotify source and fall back to cross-source search if sprec fails", async () => {
    const searchCalls: string[] = [];
    const manager: any = {
      options: { defaultSearchPlatform: "ytsearch" },
      emit: vi.fn(),
      search: vi.fn(async (query: string) => {
        searchCalls.push(query);
        // sprec fails (e.g. Lavalink without LavaSrc)
        if (query.startsWith("sprec:")) {
          throw new Error("Source or search alias not found for: sprec");
        }
        return {
          loadType: "search",
          tracks: [createSampleTrack("Blinding Lights", "The Weeknd", "youtube", "yt_weeknd")],
        };
      }),
    };

    const node = createMockNode();
    const player = new Player(manager, node, { guildId: "guild-4" });
    player.autoPlay = true;

    const previousTrack = createSampleTrack("Starboy", "The Weeknd", "spotify", "spotify_starboy");

    const provider = new AutoplayProvider(manager);
    const success = await provider.handleAutoplay(player, previousTrack);

    expect(success).toBe(true);
    expect(searchCalls).toContain("sprec:seed_tracks=spotify_starboy");
    expect(searchCalls).toContain("ytsearch:Starboy The Weeknd");
    expect(player.queue.current?.info.title).toBe("Blinding Lights");
  });

  it("Player.skip should trigger autoplay when queue is exhausted and autoPlay is true", async () => {
    const manager: any = {
      options: { defaultSearchPlatform: "ytsearch" },
      emit: vi.fn(),
      search: vi.fn(async () => ({
        loadType: "playlist",
        tracks: [createSampleTrack("Autoplay Next", "Artist", "youtube", "id_next")],
      })),
    };
    manager.autoplay = new AutoplayProvider(manager);

    const node = createMockNode();
    const player = new Player(manager, node, { guildId: "guild-5" });
    player.autoPlay = true;

    // Set current track with empty upcoming queue
    const currentTrack = createSampleTrack("Playing Track", "Artist", "youtube", "id_curr");
    player.queue.current = currentTrack;

    const skippedResult = await player.skip();

    expect(skippedResult).not.toBeNull();
    expect(player.queue.current?.info.title).toBe("Autoplay Next");
    expect(player.queue.previous[0].info.title).toBe("Playing Track");
  });
});
