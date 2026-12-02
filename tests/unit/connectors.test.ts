import { afterEach, describe, expect, it, vi } from "vitest";
import { Connectors } from "../../src/connectors/index.ts";
import { EchoLink, useEchoLink } from "../../src/index.ts";

describe("Connectors Suite", () => {
  afterEach(async () => {
    try {
      await useEchoLink().destroy();
    } catch {}
  });
  it("DiscordJS Connector handles ready, raw events, and sendToShard", () => {
    const rawListeners: ((p: any) => void)[] = [];
    const onceListeners: Record<string, () => void> = {};

    const mockShard = {
      send: vi.fn(),
    };

    const mockClient = {
      user: null as any,
      isReady: () => false,
      once: (event: string, cb: () => void) => {
        onceListeners[event] = cb;
      },
      on: (event: string, cb: (p: any) => void) => {
        if (event === "raw") rawListeners.push(cb);
      },
      guilds: {
        cache: {
          get: (id: string) => (id === "guild-1" ? { shard: mockShard } : undefined),
        },
      },
    };

    const connector = new Connectors.DiscordJS(mockClient);

    const manager = new EchoLink(mockClient, {
      nodes: [{ host: "localhost", port: 2333, password: "pw" }],
      connector,
    });

    // Verify sendToShard is auto-configured
    expect(typeof manager.options.sendToShard).toBe("function");

    // Trigger ready
    expect(manager.initiated).toBe(false);
    mockClient.user = { id: "1234567890" };
    onceListeners["ready"]?.();
    expect(manager.initiated).toBe(true);
    expect(manager.clientUserId).toBe("1234567890");

    // Trigger raw voice packet
    const handleVoiceUpdateSpy = vi.spyOn(manager, "handleVoiceUpdate");
    rawListeners[0]?.({ t: "VOICE_STATE_UPDATE", d: {} });
    expect(handleVoiceUpdateSpy).toHaveBeenCalledWith({ t: "VOICE_STATE_UPDATE", d: {} });

    // Trigger send
    manager.options.sendToShard?.("guild-1", { op: 4, d: {} as any });
    expect(mockShard.send).toHaveBeenCalledWith({ op: 4, d: {} });
  });

  it("Eris Connector forwards rawWS and sends through shard.sendWS", () => {
    let rawWSHandler: any;
    let readyHandler: any;

    const mockShard = {
      sendWS: vi.fn(),
    };

    const mockClient = {
      ready: false,
      user: { id: "987654321" },
      once: (ev: string, cb: any) => {
        if (ev === "ready") readyHandler = cb;
      },
      on: (ev: string, cb: any) => {
        if (ev === "rawWS") rawWSHandler = cb;
      },
      guilds: {
        get: (id: string) => (id === "guild-eris" ? { shard: mockShard } : undefined),
      },
    };

    const connector = new Connectors.Eris(mockClient);
    const manager = new EchoLink(mockClient, {
      nodes: [{ host: "localhost", port: 2333, password: "pw" }],
      connector,
    });

    readyHandler();
    expect(manager.initiated).toBe(true);
    expect(manager.clientUserId).toBe("987654321");

    const spy = vi.spyOn(manager, "handleVoiceUpdate");
    rawWSHandler({ t: "VOICE_SERVER_UPDATE" });
    expect(spy).toHaveBeenCalledWith({ t: "VOICE_SERVER_UPDATE" });

    manager.options.sendToShard?.("guild-eris", { op: 4, d: { test: true } as any });
    expect(mockShard.sendWS).toHaveBeenCalledWith(4, { test: true });
  });

  it("OceanicJS Connector forwards packet and sends payload", () => {
    let packetHandler: any;
    let readyHandler: any;

    const mockShard = {
      send: vi.fn(),
    };

    const mockClient = {
      ready: true,
      user: { id: "11223344" },
      once: (ev: string, cb: any) => {
        if (ev === "ready") readyHandler = cb;
      },
      on: (ev: string, cb: any) => {
        if (ev === "packet") packetHandler = cb;
      },
      guilds: {
        get: (id: string) => (id === "guild-oceanic" ? { shard: mockShard } : undefined),
      },
    };

    const connector = new Connectors.OceanicJS(mockClient);
    const manager = new EchoLink(mockClient, {
      nodes: [{ host: "localhost", port: 2333, password: "pw" }],
      connector,
    });

    expect(manager.initiated).toBe(true);
    expect(manager.clientUserId).toBe("11223344");

    const spy = vi.spyOn(manager, "handleVoiceUpdate");
    packetHandler({ t: "VOICE_STATE_UPDATE" });
    expect(spy).toHaveBeenCalledWith({ t: "VOICE_STATE_UPDATE" });

    manager.options.sendToShard?.("guild-oceanic", { op: 4, d: { ok: true } as any });
    expect(mockShard.send).toHaveBeenCalledWith(4, { ok: true });
  });

  it("manager.use() dynamically attaches a connector", () => {
    const bareClient = {
      user: { id: "user-use" },
    };

    const manager = new EchoLink(bareClient, {
      nodes: [{ host: "localhost", port: 2333, password: "pw" }],
      sendToShard: vi.fn(),
    });

    expect(manager.connector).toBeUndefined();

    const discordClient = {
      ...bareClient,
      isReady: () => true,
      once: vi.fn(),
      on: vi.fn(),
      guilds: { cache: { get: vi.fn() } },
    };
    const connector = new Connectors.DiscordJS(discordClient);
    manager.use(connector);

    expect(manager.connector).toBe(connector);
    expect(manager.clientUserId).toBe("user-use");
  });

  it("exports single canonical connector names without duplicate aliases", () => {
    expect(Object.keys(Connectors).sort()).toEqual([
      "DiscordJS",
      "Discordeno",
      "Eris",
      "OceanicJS",
      "Seyfert",
    ]);
  });

  it("DiscordJS Connector automatically updates voice channel occupancy on voiceStateUpdate", () => {
    let voiceStateListener: ((oldState: any, newState: any) => void) | undefined;

    const mockClient = {
      user: { id: "bot-123" },
      isReady: () => true,
      on: (event: string, cb: any) => {
        if (event === "voiceStateUpdate") {
          voiceStateListener = cb;
        }
      },
      guilds: { cache: { get: vi.fn() } },
    };

    const connector = new Connectors.DiscordJS(mockClient);
    const manager = new EchoLink(mockClient, {
      nodes: [{ host: "localhost", port: 2333, password: "pw" }],
      connector,
    });

    const mockPlayer = {
      guildId: "guild-1",
      voiceChannelId: "channel-100",
      updateVoiceChannelOccupancy: vi.fn().mockResolvedValue(undefined),
    };
    manager.players.set("guild-1", mockPlayer as any);

    expect(typeof voiceStateListener).toBe("function");

    // Member joins the player's voice channel
    voiceStateListener?.(
      { channelId: null },
      { guild: { id: "guild-1" }, channelId: "channel-100" },
    );
    expect(mockPlayer.updateVoiceChannelOccupancy).toHaveBeenCalledTimes(1);

    // Member leaves the player's voice channel
    voiceStateListener?.(
      { channelId: "channel-100" },
      { guild: { id: "guild-1" }, channelId: null },
    );
    expect(mockPlayer.updateVoiceChannelOccupancy).toHaveBeenCalledTimes(2);

    // Member changes state in an unrelated channel
    voiceStateListener?.(
      { channelId: "other-channel" },
      { guild: { id: "guild-1" }, channelId: "other-channel" },
    );
    expect(mockPlayer.updateVoiceChannelOccupancy).toHaveBeenCalledTimes(2);
  });

  it("automatically detects and attaches DiscordJS connector when client is passed without connector", () => {
    const mockClient = {
      user: { id: "bot-auto-detected" },
      isReady: () => true,
      on: vi.fn(),
      guilds: { cache: { get: vi.fn() } },
    };

    const manager = new EchoLink(mockClient, {
      nodes: [{ host: "localhost", port: 2333, password: "pw" }],
    });

    expect(manager.connector).toBeInstanceOf(Connectors.DiscordJS);
    expect(typeof manager.options.sendToShard).toBe("function");
  });

  it("tracks voiceChannelMembers and evaluates occupancy when running without a connector or client", async () => {
    const manager = new EchoLink(
      {},
      {
        nodes: [{ host: "localhost", port: 2333, password: "pw" }],
        sendToShard: vi.fn(),
      },
    );

    const firstNode = Array.from(manager.nodes.nodes.values())[0];
    (firstNode as any).connected = true;

    const player = manager.players.create({
      guildId: "guild-headless",
      voiceChannelId: "voice-100",
      pauseOnEmpty: true,
    });

    expect(player.voiceChannelMembers.size).toBe(0);

    // User joins voice-100 via raw gateway packet
    manager.handleVoiceUpdate({
      t: "VOICE_STATE_UPDATE",
      d: {
        guild_id: "guild-headless",
        channel_id: "voice-100",
        user_id: "user-alice",
        member: { user: { bot: false } },
      },
    });

    expect(player.voiceChannelMembers.get("user-alice")).toEqual({ isBot: false });

    // Bot connects
    manager.clientUserId = "bot-client";
    manager.handleVoiceUpdate({
      t: "VOICE_STATE_UPDATE",
      d: {
        guild_id: "guild-headless",
        channel_id: "voice-100",
        user_id: "bot-client",
        session_id: "session-bot",
      },
    });

    await player.updateVoiceChannelOccupancy();
    expect(player.isEmpty).toBe(false);

    // User leaves voice-100
    manager.handleVoiceUpdate({
      t: "VOICE_STATE_UPDATE",
      d: {
        guild_id: "guild-headless",
        channel_id: null,
        user_id: "user-alice",
        member: { user: { bot: false } },
      },
    });

    expect(player.voiceChannelMembers.has("user-alice")).toBe(false);

    await player.updateVoiceChannelOccupancy();
    expect(player.isEmpty).toBe(true);
  });

  it("handleVoiceStateUpdate normalizes library voice state objects and updates occupancy", () => {
    const manager = new EchoLink(
      {},
      {
        nodes: [{ host: "localhost", port: 2333, password: "pw" }],
        sendToShard: vi.fn(),
      },
    );

    const mockPlayer = {
      guildId: "guild-vs",
      voiceChannelId: "channel-vs",
      voiceChannelMembers: new Map(),
      updateVoiceChannelOccupancy: vi.fn().mockResolvedValue(undefined),
      voice: { handleVoiceStateUpdate: vi.fn() },
    };
    manager.players.set("guild-vs", mockPlayer as any);

    // Simulate discord.js client.on("voiceStateUpdate", (oldState, newState))
    const oldState = { channelId: null, guild: { id: "guild-vs" } };
    const newState = {
      channelId: "channel-vs",
      id: "user-bob",
      guild: { id: "guild-vs" },
      member: { user: { bot: false } },
    };

    manager.handleVoiceStateUpdate(oldState, newState);

    expect(mockPlayer.updateVoiceChannelOccupancy).toHaveBeenCalled();
  });

  it("DiscordJS Connector binds only clientReady on discord.js >= 14.22 and v15 to avoid ready DeprecationWarning", async () => {
    for (const appendix of ["discord.js/14.28.1 Node.js/22", "discord.js/15.0.0 Node.js/24"]) {
      const onceCalls: string[] = [];
      const onceListeners: Record<string, () => void> = {};

      const mockClient = {
        user: null as any,
        isReady: () => false,
        rest: { options: { userAgentAppendix: appendix } },
        once: (event: string, cb: () => void) => {
          onceCalls.push(event);
          onceListeners[event] = cb;
        },
        on: vi.fn(),
        guilds: { cache: { get: vi.fn() } },
      };

      const connector = new Connectors.DiscordJS(mockClient);
      const manager = new EchoLink(mockClient, {
        nodes: [{ host: "localhost", port: 2333, password: "pw" }],
        connector,
      });

      expect(onceCalls).toEqual(["clientReady"]);

      mockClient.user = { id: "bot-djs-modern" };
      onceListeners["clientReady"]?.();
      expect(manager.initiated).toBe(true);
      expect(manager.clientUserId).toBe("bot-djs-modern");
      await manager.destroy();
    }
  });

  it("DiscordJS Connector binds only clientReady when ws.triggerClientReady matches discord.js 14.22+ deprecation pattern", () => {
    const onceCalls: string[] = [];
    const mockClient = {
      user: null as any,
      isReady: () => false,
      ws: {
        triggerClientReady() {
          // Simulates discord.js >= 14.22 emitting deprecated 'ready' before 'clientReady'
          return this.client.emit("ready", this.client);
        },
      },
      once: (event: string) => {
        onceCalls.push(event);
      },
      on: vi.fn(),
      guilds: { cache: { get: vi.fn() } },
    };

    const connector = new Connectors.DiscordJS(mockClient);
    new EchoLink(mockClient, {
      nodes: [{ host: "localhost", port: 2333, password: "pw" }],
      connector,
    });

    expect(onceCalls).toEqual(["clientReady"]);
  });

  it("DiscordJS Connector binds only ready on legacy discord.js (< 14.22 and v13)", async () => {
    for (const appendix of ["discord.js/14.18.0 Node.js/20", "discord.js/13.17.1 Node.js/20"]) {
      const onceCalls: string[] = [];
      const onceListeners: Record<string, () => void> = {};

      const mockClient = {
        user: null as any,
        isReady: () => false,
        rest: { options: { userAgentAppendix: appendix } },
        once: (event: string, cb: () => void) => {
          onceCalls.push(event);
          onceListeners[event] = cb;
        },
        on: vi.fn(),
        guilds: { cache: { get: vi.fn() } },
      };

      const connector = new Connectors.DiscordJS(mockClient);
      const manager = new EchoLink(mockClient, {
        nodes: [{ host: "localhost", port: 2333, password: "pw" }],
        connector,
      });

      expect(onceCalls).toEqual(["ready"]);

      mockClient.user = { id: "bot-djs-legacy" };
      onceListeners["ready"]?.();
      expect(manager.initiated).toBe(true);
      expect(manager.clientUserId).toBe("bot-djs-legacy");
      await manager.destroy();
    }
  });
});
