import { afterEach, describe, expect, it, vi } from "vitest";
import * as EchoLinkPackage from "../../src/index.ts";
import {
  EchoLink,
  Filters,
  LyricsProvider,
  Node,
  NodeManager,
  Player,
  PlayerManager,
  Queue,
  SponsorBlockProvider,
  Track,
  createPlayer,
  destroyPlayer,
  search,
  useEchoLink,
  useFilters,
  useLyrics,
  useNode,
  useNodeManager,
  usePlayer,
  usePlayerManager,
  useQueue,
  useSponsorBlock,
  useTrack,
} from "../../src/index.ts";

function makeTrack(id: string, title = "Track"): Track {
  return new Track({
    encoded: `encoded-${id}`,
    info: {
      identifier: id,
      isSeekable: true,
      author: "Artist",
      length: 180000,
      isStream: false,
      position: 0,
      title,
      uri: `https://example.com/${id}`,
      artworkUrl: null,
      isrc: null,
      sourceName: "youtube",
    },
    pluginInfo: {},
    userData: {},
  });
}

describe("EchoLink Access Hooks", () => {
  const createdManagers: EchoLink[] = [];

  const trackManager = <T extends EchoLink>(manager: T): T => {
    createdManagers.push(manager);
    return manager;
  };

  afterEach(async () => {
    while (createdManagers.length > 0) {
      const m = createdManagers.pop();
      await m?.destroy();
    }
  });

  it("exports EchoLink as the primary class without a duplicate Manager class export", () => {
    expect(EchoLinkPackage.EchoLink).toBe(EchoLink);
    expect(EchoLinkPackage.default).toBe(EchoLink);
    expect("Manager" in EchoLinkPackage).toBe(false);
    expect("useManager" in EchoLinkPackage).toBe(false);
    expect("useGroups" in EchoLinkPackage).toBe(false);
    expect("useAutoplay" in EchoLinkPackage).toBe(false);
  });

  it("throws descriptive errors when no active Manager is registered", () => {
    expect(() => useEchoLink()).toThrow(/No active Manager/i);
    expect(() => useNodeManager()).toThrow(/No active Manager/i);
    expect(() => usePlayerManager()).toThrow(/No active Manager/i);
    expect(() => usePlayer("guild-1")).toThrow(/No active Manager/i);
    expect(() => useQueue("guild-1")).toThrow(/No active Manager/i);
    expect(() => useFilters("guild-1")).toThrow(/No active Manager/i);
    expect(() => useNode("node-1")).toThrow(/No active Manager/i);
  });

  it("works safely when Manager is constructed but uninitialized (init() not yet called)", () => {
    const client = { user: { id: "bot-uninit" } };
    const manager = trackManager(
      new EchoLink(client, {
        nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "primary" }],
        sendToShard: vi.fn(),
      }),
    );

    expect(manager.initiated).toBe(false);
    expect(useEchoLink()).toBe(manager);
    expect(useNodeManager()).toBe(manager.nodes);
    expect(useNodeManager()).toBeInstanceOf(NodeManager);
    expect(usePlayerManager()).toBe(manager.players);
    expect(useEchoLink().players).toBe(manager.players);
    expect(usePlayerManager()).toBeInstanceOf(PlayerManager);
    expect(useNode("primary")).toBe(manager.nodes.get("primary"));
    expect(useNode("primary")).toBeInstanceOf(Node);
    expect(useNode("nonexistent")).toBeUndefined();
    expect(usePlayer("guild-missing")).toBeUndefined();
    expect(useQueue("guild-missing")).toBeUndefined();
    expect(useFilters("guild-missing")).toBeUndefined();
  });

  it("returns the exact same underlying instances and reflects mutations across hooks and class APIs", () => {
    const client = { user: { id: "bot-1" } };
    const manager = trackManager(
      new EchoLink(client, {
        nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "main-node" }],
        sendToShard: vi.fn(),
      }),
    );

    const node = manager.nodes.get("main-node");
    if (node) {
      node.connected = true;
      node.sessionId = "sess-1";
    }

    const player = manager.createPlayer({
      guildId: "999888777",
      voiceChannelId: "vc-1",
      textChannelId: "tc-1",
    });

    // Identity parity across all supported lookup inputs
    expect(usePlayer("999888777")).toBe(player);
    expect(usePlayer({ id: "999888777" })).toBe(player);
    expect(usePlayer({ id: 999888777n })).toBe(player);
    expect(usePlayer({ guildId: "999888777" })).toBe(player);
    expect(usePlayer({ guild: { id: "999888777" } })).toBe(player);

    expect(useQueue("999888777")).toBe(player.queue);
    expect(useQueue({ id: "999888777" })).toBe(player.queue);
    expect(useQueue("999888777")?.player).toBe(player);

    expect(useFilters("999888777")).toBe(player.filters);
    expect(useFilters({ id: "999888777" })).toBe(player.filters);

    expect(useNode("main-node")).toBe(node);
    expect(useNode("main-node")?.manager).toBe(manager);

    // Mutations via hooks reflect in class API and vice-versa
    const track1 = makeTrack("t1", "First Song");
    const track2 = makeTrack("t2", "Second Song");

    useQueue("999888777")?.add(track1);
    expect(player.queue.size).toBe(1);
    expect(player.queue.first).toBe(track1);

    player.queue.add(track2);
    expect(useQueue("999888777")?.size).toBe(2);
    expect(useQueue("999888777")?.last).toBe(track2);

    useFilters("999888777")?.setNightcore(true);
    expect(player.filters.has("nightcore")).toBe(true);

    useNodeManager().setStrategy("roundRobin");
    expect(manager.nodes.strategy).toBe("roundRobin");

    // Empty / invalid guild inputs return undefined gracefully
    expect(usePlayer("")).toBeUndefined();
    expect(useQueue({} as any)).toBeUndefined();
  });

  it("enforces a single active EchoLink instance and releases cleanly on destroy()", async () => {
    const clientA = { user: { id: "bot-A" } };
    const clientB = { user: { id: "bot-B" } };

    const managerA = trackManager(
      new EchoLink(clientA, {
        nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "node-a" }],
        sendToShard: vi.fn(),
      }),
    );

    // Attempting to construct a second active EchoLink instance must throw
    expect(
      () =>
        new EchoLink(clientB, {
          nodes: [{ host: "127.0.0.1", port: 2334, password: "pw", identifier: "node-b" }],
          sendToShard: vi.fn(),
        }),
    ).toThrow(/Only one active EchoLink instance/i);

    // Hooks continue returning the active single manager
    expect(useEchoLink()).toBe(managerA);

    // After destroying managerA, a fresh Manager can be created cleanly
    await managerA.destroy();
    expect(() => useEchoLink()).toThrow(/No active Manager/i);

    const managerB = trackManager(
      new EchoLink(clientB, {
        nodes: [{ host: "127.0.0.1", port: 2334, password: "pw", identifier: "node-b" }],
        sendToShard: vi.fn(),
      }),
    );

    expect(useEchoLink()).toBe(managerB);
    expect(useNode("node-b")).toBe(managerB.nodes.get("node-b"));
  });

  it("does not lock the single-instance slot when constructor validation fails", () => {
    expect(
      () =>
        new EchoLink({} as any, {
          nodes: [{ host: "127.0.0.1", port: 2333, password: "pw" }],
          // Missing sendToShard and non-connector client -> fails at end of constructor
        }),
    ).toThrow(/sendToShard/i);

    const validManager = trackManager(
      new EchoLink(
        { user: { id: "bot-valid" } },
        {
          nodes: [{ host: "127.0.0.1", port: 2333, password: "pw" }],
          sendToShard: vi.fn(),
        },
      ),
    );
    expect(useEchoLink()).toBe(validManager);
  });

  it("clears references cleanly when players, nodes, or managers are destroyed", async () => {
    const client = { user: { id: "bot-clean" } };
    const manager = trackManager(
      new EchoLink(client, {
        nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "temp-node" }],
        sendToShard: vi.fn(),
      }),
    );

    const node = manager.nodes.get("temp-node");
    if (node) {
      node.connected = true;
      node.sessionId = "sess-clean";
    }

    const player = manager.createPlayer({ guildId: "clean-guild" });
    expect(usePlayer("clean-guild")).toBe(player);
    expect(useQueue("clean-guild")).toBe(player.queue);
    expect(useFilters("clean-guild")).toBe(player.filters);

    // Destroy player directly or via manager
    await manager.destroyPlayer("clean-guild");
    expect(usePlayer("clean-guild")).toBeUndefined();
    expect(useQueue("clean-guild")).toBeUndefined();
    expect(useFilters("clean-guild")).toBeUndefined();

    // Remove node
    manager.nodes.removeNode("temp-node");
    expect(useNode("temp-node")).toBeUndefined();

    // Destroy manager -> hooks must not hold or return stale destroyed manager
    await manager.destroy();
    expect(() => useEchoLink()).toThrow(/No active Manager/i);
    expect(() => usePlayer("clean-guild")).toThrow(/No active Manager/i);
  });

  it("supports extended custom Manager, Player, Queue, Filters, and Node classes", () => {
    class CustomQueue extends Queue {
      public customTag(): string {
        return `queue:${this.size}`;
      }
    }

    class CustomFilters extends Filters {
      public applyCustomPreset(): this {
        return this.setNightcore(true);
      }
    }

    class CustomPlayer extends Player<CustomManager, CustomQueue, CustomFilters> {
      public playBadge(): string {
        return `guild:${this.guildId}:mgr:${this.manager.label}`;
      }
    }

    class CustomManager extends EchoLink<{
      Player: typeof CustomPlayer;
      Queue: typeof CustomQueue;
      Filters: typeof CustomFilters;
    }> {
      public readonly label = "custom-mgr";
    }

    const manager = trackManager(
      new CustomManager(
        { user: { id: "custom-bot" } },
        {
          nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "n1" }],
          sendToShard: vi.fn(),
          structures: {
            Player: CustomPlayer,
            Queue: CustomQueue,
            Filters: CustomFilters,
          },
        },
      ),
    );

    const node = manager.nodes.get("n1");
    if (node) {
      node.connected = true;
      node.sessionId = "custom-sess";
    }

    const created = manager.createPlayer({ guildId: "custom-guild" });

    const hookedMgr = useEchoLink<CustomManager>();
    const hookedPlayer = usePlayer<CustomPlayer>("custom-guild");
    const hookedQueue = useQueue<CustomQueue>("custom-guild");
    const hookedFilters = useFilters<CustomFilters>("custom-guild");

    expect(hookedMgr).toBe(manager);
    expect(hookedMgr.label).toBe("custom-mgr");

    expect(hookedPlayer).toBe(created);
    expect(hookedPlayer).toBeInstanceOf(CustomPlayer);
    expect(hookedPlayer?.playBadge()).toBe("guild:custom-guild:mgr:custom-mgr");
    expect(hookedPlayer?.manager).toBe(manager);

    expect(hookedQueue).toBe(created.queue);
    expect(hookedQueue).toBeInstanceOf(CustomQueue);
    expect(hookedQueue?.customTag()).toBe("queue:0");

    expect(hookedFilters).toBe(created.filters);
    expect(hookedFilters).toBeInstanceOf(CustomFilters);
    hookedFilters?.applyCustomPreset();
    expect(created.filters.has("nightcore")).toBe(true);
  });

  it("supports createPlayer, destroyPlayer, search, useTrack, and provider hooks", async () => {
    // Uninitialized error parity for action/provider hooks
    expect(() => createPlayer({ guildId: "g1" })).toThrow(/No active Manager/i);
    await expect(destroyPlayer("g1")).rejects.toThrow(/No active Manager/i);
    await expect(search("test query")).rejects.toThrow(/No active Manager/i);
    expect(() => useLyrics()).toThrow(/No active Manager/i);
    expect(() => useSponsorBlock()).toThrow(/No active Manager/i);
    expect(() => useTrack("g1")).toThrow(/No active Manager/i);

    const manager = trackManager(
      new EchoLink(
        { user: { id: "bot-actions" } },
        {
          nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "main" }],
          sendToShard: vi.fn(),
        },
      ),
    );

    const node = manager.nodes.get("main");
    if (node) {
      node.connected = true;
      node.sessionId = "sess-actions";
      (node as any).rest = {
        loadTracks: vi.fn().mockResolvedValue({
          status: 200,
          data: {
            loadType: "search",
            data: [makeTrack("search-1", "Search Song").toJSON()],
          },
        }),
        destroyPlayer: vi.fn().mockResolvedValue({ status: 204, data: null }),
      };
    }

    // Provider hooks return exact manager providers
    expect(useLyrics()).toBe(manager.lyrics);
    expect(useLyrics()).toBeInstanceOf(LyricsProvider);
    expect(useSponsorBlock()).toBe(manager.sponsorBlock);
    expect(useSponsorBlock()).toBeInstanceOf(SponsorBlockProvider);

    // Before player exists
    expect(useTrack("guild-action")).toBeUndefined();

    // search() delegates through active Manager
    const result = await search("Search Song", { id: "user-1" });
    expect(result.tracks.length).toBe(1);
    expect(result.firstTrack?.title).toBe("Search Song");

    // createPlayer() creates exact same player returned by usePlayer / manager.getPlayer
    const player = createPlayer({
      guildId: "guild-action",
      voiceChannelId: "vc-action",
      textChannelId: "tc-action",
    });
    expect(usePlayer("guild-action")).toBe(player);
    expect(manager.getPlayer("guild-action")).toBe(player);
    expect(useTrack("guild-action")).toBeNull();

    // Active track reflected by useTrack()
    const track = makeTrack("now-1", "Now Playing");
    player.queue.current = track;
    expect(useTrack("guild-action")).toBe(track);
    expect(useTrack({ id: "guild-action" })).toBe(track);

    // destroyPlayer() works with Guild object or ID and clears stale references
    const destroyed = await destroyPlayer({ id: "guild-action" });
    expect(destroyed).toBe(true);
    expect(usePlayer("guild-action")).toBeUndefined();
    expect(useQueue("guild-action")).toBeUndefined();
    expect(useTrack("guild-action")).toBeUndefined();
    expect(await destroyPlayer("guild-action")).toBe(false);
    expect(await destroyPlayer("")).toBe(false);
  });
});
