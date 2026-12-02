import { afterEach, describe, expect, it, vi } from "vitest";
import { EchoLink, useEchoLink } from "../../src/index.ts";
import { Filters } from "../../src/structures/Filters.ts";

describe("Manager Core", () => {
  afterEach(async () => {
    try {
      await useEchoLink().destroy();
    } catch {}
  });
  const dummySendToShard = vi.fn();

  it("should initialize manager and configure nodes", () => {
    const mockClient = { user: { id: "bot-init-1" } };
    const manager = new EchoLink(mockClient, {
      nodes: [
        { host: "127.0.0.1", port: 2333, password: "youshallnotpass", identifier: "node-1" },
        { host: "127.0.0.1", port: 2334, password: "youshallnotpass", identifier: "node-2" },
      ],
      sendToShard: dummySendToShard,
    });

    expect(manager.client).toBe(mockClient);
    expect(manager.clientUserId).toBe("bot-init-1");
    expect(manager.nodes.nodes.size).toBe(2);
    expect(manager.nodes.get("node-1")).toBeDefined();
    expect(manager.nodes.get("node-2")).toBeDefined();
    expect(manager.initiated).toBe(false);
  });

  it("should require client as the first constructor argument and resolve user id on init()", async () => {
    expect(() => new EchoLink(null as any, { nodes: [], sendToShard: dummySendToShard })).toThrow(
      TypeError,
    );
    expect(
      () => new EchoLink({ nodes: [] } as any, { nodes: [], sendToShard: dummySendToShard }),
    ).toThrow(TypeError);

    const deferredClient: any = { user: null };
    const manager = new EchoLink(deferredClient, {
      nodes: [{ host: "127.0.0.1", port: 2333, password: "youshallnotpass", identifier: "node-1" }],
      sendToShard: dummySendToShard,
    });

    expect(manager.clientUserId).toBeNull();
    const node1 = manager.nodes.get("node-1");
    const connectSpy = node1 ? vi.spyOn(node1, "connect").mockResolvedValue() : null;

    deferredClient.user = { id: "ready-bot-999" };
    await manager.init();

    expect(manager.clientUserId).toBe("ready-bot-999");
    expect(manager.initiated).toBe(true);
    expect(connectSpy).toHaveBeenCalledTimes(1);

    // Calling init() again is idempotent
    await manager.init();
    expect(connectSpy).toHaveBeenCalledTimes(1);
  });

  it("should create, retrieve, and track players", () => {
    const manager = new EchoLink(
      {},
      {
        nodes: [
          { host: "127.0.0.1", port: 2333, password: "youshallnotpass", identifier: "node-1" },
        ],
        sendToShard: dummySendToShard,
      },
    );

    // Mock connected state on node-1
    const node1 = manager.nodes.get("node-1");
    if (node1) {
      node1.connected = true;
      node1.sessionId = "session-1";
    }

    const player = manager.createPlayer({
      guildId: "guild-999",
      voiceChannelId: "voice-111",
      textChannelId: "text-222",
    });

    expect(player).toBeDefined();
    expect(player.guildId).toBe("guild-999");
    expect(manager.getPlayer("guild-999")).toBe(player);
    expect(manager.players.size).toBe(1);
  });

  it("should route voice gateway updates to appropriate player", () => {
    const manager = new EchoLink(
      { user: { id: "bot-user-123" } },
      {
        nodes: [
          { host: "127.0.0.1", port: 2333, password: "youshallnotpass", identifier: "node-1" },
        ],
        sendToShard: dummySendToShard,
      },
    );

    const node1 = manager.nodes.get("node-1");
    if (node1) {
      node1.connected = true;
      node1.sessionId = "session-1";
    }

    const player = manager.createPlayer({
      guildId: "guild-888",
      voiceChannelId: "voice-original",
    });

    // Dispatch VOICE_STATE_UPDATE
    manager.handleVoiceUpdate({
      t: "VOICE_STATE_UPDATE",
      d: {
        guild_id: "guild-888",
        channel_id: "voice-updated",
        session_id: "discord_session_xyz",
        user_id: "bot-user-123",
      },
    });

    expect(player.voice.sessionId).toBe("discord_session_xyz");
    expect(player.voice.channelId).toBe("voice-updated");
  });

  it("should ignore VOICE_STATE_UPDATE of non-bot users when client user id is set", () => {
    const manager = new EchoLink(
      { user: { id: "bot-user-123" } },
      {
        nodes: [
          { host: "127.0.0.1", port: 2333, password: "youshallnotpass", identifier: "node-1" },
        ],
        sendToShard: dummySendToShard,
      },
    );

    const node1 = manager.nodes.get("node-1");
    if (node1) {
      node1.connected = true;
      node1.sessionId = "session-1";
    }

    const player = manager.createPlayer({
      guildId: "guild-888",
      voiceChannelId: "voice-original",
    });

    // Dispatch update from another user in the guild
    manager.handleVoiceUpdate({
      t: "VOICE_STATE_UPDATE",
      d: {
        guild_id: "guild-888",
        channel_id: "voice-other",
        session_id: "foreign_session",
        user_id: "random_user_999",
      },
    });

    expect(player.voice.sessionId).toBeNull();
  });

  it("should not advance queue when TrackEndEvent reason is stopped", async () => {
    const manager = new EchoLink(
      {},
      {
        nodes: [
          { host: "127.0.0.1", port: 2333, password: "youshallnotpass", identifier: "node-1" },
        ],
        sendToShard: dummySendToShard,
      },
    );

    const node1 = manager.nodes.get("node-1");
    if (node1) {
      node1.connected = true;
      node1.sessionId = "session-1";
      (node1 as any).rest = {
        updatePlayer: vi.fn().mockResolvedValue({ status: 200, data: {} }),
      };
    }

    const player = manager.createPlayer({
      guildId: "guild-stop-test",
    });

    const track1 = {
      encoded: "encoded_1",
      info: {
        title: "Track 1",
        author: "Artist",
        length: 100000,
        identifier: "1",
        isSeekable: true,
        isStream: false,
        position: 0,
        uri: "",
        artworkUrl: null,
        isrc: null,
        sourceName: "test",
      },
      pluginInfo: {},
      userData: {},
    };
    const track2 = {
      encoded: "encoded_2",
      info: {
        title: "Track 2",
        author: "Artist",
        length: 100000,
        identifier: "2",
        isSeekable: true,
        isStream: false,
        position: 0,
        uri: "",
        artworkUrl: null,
        isrc: null,
        sourceName: "test",
      },
      pluginInfo: {},
      userData: {},
    };

    player.queue.current = track1 as any;
    player.queue.add(track2 as any);
    player.playing = true;

    const trackEndEvents: string[] = [];
    manager.on("trackEnd", (_p, _t, reason) => {
      trackEndEvents.push(reason);
    });

    // Simulate Lavalink dispatching TrackEndEvent with reason: "stopped"
    (manager as any).handleNodeRaw(node1, {
      op: "event",
      type: "TrackEndEvent",
      guildId: "guild-stop-test",
      track: track1,
      reason: "stopped",
    });

    // Must halt, emit trackEnd with stopped, and NOT play track2
    expect(trackEndEvents).toEqual(["stopped"]);
    expect(player.playing).toBe(false);
    expect(player.queue.size).toBe(1);
    expect(player.queue.tracks[0].encoded).toBe("encoded_2");
    expect(player.queue.current).toBeNull();
  });

  it("should provide native PlayerManager helpers (.all, playingPlayers, idlePlayers, clear)", async () => {
    const manager = new EchoLink(
      {},
      {
        nodes: [
          { host: "127.0.0.1", port: 2333, password: "youshallnotpass", identifier: "node-1" },
        ],
        sendToShard: dummySendToShard,
      },
    );

    const node1 = manager.nodes.get("node-1");
    if (node1) {
      node1.connected = true;
      node1.sessionId = "session-1";
    }

    const p1 = manager.createPlayer({ guildId: "guild-100", voiceChannelId: "voice-1" });
    const p2 = manager.createPlayer({ guildId: "guild-200", voiceChannelId: "voice-2" });

    p1.playing = true;
    p2.playing = false;

    expect(manager.players.all.length).toBe(2);
    expect(manager.players.toArray.length).toBe(2);
    expect(manager.players.players).toBe(manager.players);
    expect(manager.players.playingPlayers).toEqual([p1]);
    expect(manager.players.idlePlayers).toEqual([p2]);

    expect(manager.nodes.onlineNodes.length).toBe(1);
    expect(manager.nodes.all.length).toBe(1);

    const destroyed = await manager.players.destroy("guild-100");
    expect(destroyed).toBe(true);
    expect(manager.players.has("guild-100")).toBe(false);

    await manager.players.clear();
    expect(manager.players.size).toBe(0);
    expect(manager.players.all.length).toBe(0);
  });

  it("should instantiate custom Filters when provided in structures option", () => {
    class CustomPlayerFilters extends Filters {
      public isCustomStructure(): boolean {
        return true;
      }
    }

    const manager = new EchoLink<{ Filters: typeof CustomPlayerFilters }>(
      {},
      {
        nodes: [
          { host: "127.0.0.1", port: 2333, password: "youshallnotpass", identifier: "node-1" },
        ],
        sendToShard: dummySendToShard,
        structures: {
          Filters: CustomPlayerFilters,
        },
      },
    );

    const node1 = manager.nodes.get("node-1");
    if (node1) {
      node1.connected = true;
      node1.sessionId = "session-1";
    }

    const player = manager.createPlayer({ guildId: "guild-custom-filter", voiceChannelId: "v-1" });
    expect(player.filters instanceof CustomPlayerFilters).toBe(true);
    expect((player.filters as CustomPlayerFilters).isCustomStructure()).toBe(true);
  });
});
