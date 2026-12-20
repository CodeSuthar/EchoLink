import { describe, expect, it, vi } from "vitest";
import { Connectors } from "../../src/connectors/index.ts";
import { EchoLink } from "../../src/index.ts";
import { Player } from "../../src/structures/Player.ts";
import { DEFAULT_PLAYER_LIFECYCLE_OPTIONS } from "../../src/typings/options.ts";
import { buildEventMessage, formatDuration } from "../../src/utils/Time.ts";

function createMockManager(managerOptions: Record<string, unknown> = {}) {
  const listeners: Record<string, Function[]> = {};
  const emitSpy = vi.fn((event: string, ...args: unknown[]) => {
    const arr = listeners[event] ?? [];
    for (const fn of arr) {
      fn(...args);
    }
  });

  return {
    clientId: "bot-123",
    options: {
      send: vi.fn(),
      ...managerOptions,
    },
    players: new Map(),
    emit: emitSpy,
    on: vi.fn((event: string, fn: Function) => {
      listeners[event] = listeners[event] ?? [];
      listeners[event].push(fn);
    }),
  };
}

function createMockNode() {
  return {
    identifier: "test-node",
    connected: true,
    sessionId: "mock-session-123",
    isNodeLink: false,
    rest: {
      updatePlayer: vi.fn().mockResolvedValue({}),
      destroyPlayer: vi.fn().mockResolvedValue({}),
    },
  };
}

function createMockTrack(title = "Test Song") {
  return {
    encoded: "encoded-test-track",
    info: {
      identifier: "track-1",
      isSeekable: true,
      author: "Artist",
      length: 180000,
      isStream: false,
      position: 0,
      title,
      uri: "https://example.com/song",
      artworkUrl: null,
      isrc: null,
      sourceName: "youtube",
    },
    pluginInfo: {},
    userData: {},
  };
}

describe("Time & Duration Utilities", () => {
  it("should format milliseconds into human-readable duration strings", () => {
    expect(formatDuration(180000)).toBe("3 minutes");
    expect(formatDuration(90000)).toBe("1 minute and 30 seconds");
    expect(formatDuration(60000)).toBe("1 minute");
    expect(formatDuration(45000)).toBe("45 seconds");
    expect(formatDuration(1000)).toBe("1 second");
    expect(formatDuration(0)).toBe("0 seconds");
    expect(formatDuration(-500)).toBe("0 seconds");
    expect(formatDuration(3661000)).toBe("1 hour, 1 minute, and 1 second");
  });

  it("should format event messages accurately", () => {
    const idleMsg = buildEventMessage("playerIdle", { timeoutDuration: 180000 });
    expect(idleMsg).toBe(
      "Queue ended. Leaving voice channel in 3 minutes if no new tracks are played.",
    );

    const emptyMsg = buildEventMessage("playerEmpty", { timeoutDuration: 180000 });
    expect(emptyMsg).toBe("Voice channel is empty. Playback paused. Leaving in 3 minutes.");

    const autoPauseMsg = buildEventMessage("playerPause", { automatic: true });
    expect(autoPauseMsg).toBe("Playback paused automatically because the voice channel is empty.");

    const manualPauseMsg = buildEventMessage("playerPause", { automatic: false });
    expect(manualPauseMsg).toBe("Playback paused manually.");

    const extDiscMsg = buildEventMessage("playerDisconnect", { reason: "externalDisconnect" });
    expect(extDiscMsg).toBe("Disconnected from voice channel externally.");
  });
});

describe("Player Lifecycle & Configuration Hierarchy", () => {
  it("should resolve internal defaults when neither player nor manager options are provided", () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager as any, node as any, { guildId: "guild-1" });

    expect(player.autoDestroyOnIdle).toBe(DEFAULT_PLAYER_LIFECYCLE_OPTIONS.autoDestroyOnIdle);
    expect(player.idleTimeout).toBe(DEFAULT_PLAYER_LIFECYCLE_OPTIONS.idleTimeout);
    expect(player.autoDestroyOnEmpty).toBe(DEFAULT_PLAYER_LIFECYCLE_OPTIONS.autoDestroyOnEmpty);
    expect(player.emptyTimeout).toBe(DEFAULT_PLAYER_LIFECYCLE_OPTIONS.emptyTimeout);
    expect(player.pauseOnEmpty).toBe(DEFAULT_PLAYER_LIFECYCLE_OPTIONS.pauseOnEmpty);
    expect(player.resumeOnJoin).toBe(DEFAULT_PLAYER_LIFECYCLE_OPTIONS.resumeOnJoin);
    expect(player.includeBots).toBe(DEFAULT_PLAYER_LIFECYCLE_OPTIONS.includeBots);
    expect(player.selfMute).toBe(DEFAULT_PLAYER_LIFECYCLE_OPTIONS.selfMute);
    expect(player.selfDeaf).toBe(DEFAULT_PLAYER_LIFECYCLE_OPTIONS.selfDeaf);
  });

  it("should inherit manager options when player options are omitted", () => {
    const manager = createMockManager({
      idleTimeout: 60000,
      autoDestroyOnEmpty: false,
      pauseOnEmpty: false,
    });
    const node = createMockNode();
    const player = new Player(manager as any, node as any, { guildId: "guild-1" });

    expect(player.idleTimeout).toBe(60000);
    expect(player.autoDestroyOnEmpty).toBe(false);
    expect(player.pauseOnEmpty).toBe(false);
    expect(player.autoDestroyOnIdle).toBe(true); // default fallback
  });

  it("should prioritize player options over manager options and internal defaults", () => {
    const manager = createMockManager({
      idleTimeout: 60000,
      emptyTimeout: 60000,
    });
    const node = createMockNode();
    const player = new Player(manager as any, node as any, {
      guildId: "guild-1",
      idleTimeout: 120000,
      autoDestroyOnIdle: false, // Explicit false
    });

    expect(player.idleTimeout).toBe(120000);
    expect(player.autoDestroyOnIdle).toBe(false);
    expect(player.emptyTimeout).toBe(60000); // From manager
  });

  it("should support runtime modification without player recreation", () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager as any, node as any, { guildId: "guild-1" });

    player.setOptions({
      idleTimeout: 45000,
      autoDestroyOnIdle: false,
      pauseOnEmpty: false,
    });

    expect(player.idleTimeout).toBe(45000);
    expect(player.autoDestroyOnIdle).toBe(false);
    expect(player.pauseOnEmpty).toBe(false);

    // Direct property setters
    player.emptyTimeout = 30000;
    player.resumeOnJoin = false;
    expect(player.emptyTimeout).toBe(30000);
    expect(player.resumeOnJoin).toBe(false);
  });
});

describe("Player Lifecycle State Transitions & Events", () => {
  it("should emit playerIdle when playback ends and queue is empty", () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager as any, node as any, {
      guildId: "guild-1",
      idleTimeout: 180000,
    });

    expect(player.isIdle).toBe(false);
    player.checkIdleState();

    expect(player.isIdle).toBe(true);
    expect(player.idleTimerRemaining).toBeGreaterThan(0);
    expect(manager.emit as any).toHaveBeenCalledWith(
      "playerIdle",
      player,
      expect.objectContaining({
        reason: "idle",
        timeout: 180000,
        automatic: true,
      }),
    );
  });

  it("should emit playerActive and cancel idle timer when track starts playing", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager as any, node as any, { guildId: "guild-1" });

    player.checkIdleState();
    expect(player.isIdle).toBe(true);

    const track = createMockTrack();
    await player.play(track);

    expect(player.isIdle).toBe(false);
    expect(player.idleTimerRemaining).toBeNull();
    expect(manager.emit as any).toHaveBeenCalledWith(
      "playerActive",
      player,
      expect.objectContaining({
        reason: "playbackResumed",
        automatic: false,
      }),
    );
  });

  it("should emit playerEmpty, pause playback and start emptyTimer when voice occupancy is 0", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager as any, node as any, {
      guildId: "guild-1",
      pauseOnEmpty: true,
      autoDestroyOnEmpty: true,
      emptyTimeout: 180000,
    });

    const track = createMockTrack();
    await player.play(track);
    expect(player.playing).toBe(true);

    await player.updateVoiceChannelOccupancy(0);

    expect(player.isEmpty).toBe(true);
    expect(player.paused).toBe(true);
    expect(player.pausedByEmpty).toBe(true);
    expect(player.emptyTimerRemaining).toBeGreaterThan(0);

    expect(manager.emit as any).toHaveBeenCalledWith(
      "playerEmpty",
      player,
      expect.objectContaining({
        reason: "emptyChannel",
        paused: true,
        timeout: 180000,
      }),
    );
    expect(manager.emit as any).toHaveBeenCalledWith(
      "playerPause",
      player,
      expect.objectContaining({
        reason: "emptyChannel",
        automatic: true,
      }),
    );
  });

  it("should emit playerNotEmpty and resume playback when listeners rejoin", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager as any, node as any, {
      guildId: "guild-1",
      pauseOnEmpty: true,
      resumeOnJoin: true,
    });

    const track = createMockTrack();
    await player.play(track);

    // Empty channel triggers auto-pause
    await player.updateVoiceChannelOccupancy(0);
    expect(player.paused).toBe(true);

    // Listener joins triggers auto-resume
    await player.updateVoiceChannelOccupancy(1);
    expect(player.isEmpty).toBe(false);
    expect(player.paused).toBe(false);
    expect(player.pausedByEmpty).toBe(false);
    expect(player.emptyTimerRemaining).toBeNull();

    expect(manager.emit as any).toHaveBeenCalledWith(
      "playerNotEmpty",
      player,
      expect.objectContaining({
        reason: "memberJoined",
        resumed: true,
      }),
    );
    expect(manager.emit as any).toHaveBeenCalledWith(
      "playerResume",
      player,
      expect.objectContaining({
        reason: "memberJoined",
        automatic: true,
      }),
    );
  });

  it("should NOT auto-resume if player was manually paused", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager as any, node as any, {
      guildId: "guild-1",
      resumeOnJoin: true,
    });

    const track = createMockTrack();
    await player.play(track);

    // User manually paused playback
    await player.pause(true);
    expect(player.manuallyPaused).toBe(true);

    // Channel becomes empty and then someone rejoins
    await player.updateVoiceChannelOccupancy(0);
    await player.updateVoiceChannelOccupancy(1);

    // Should remain paused because pause was manual
    expect(player.paused).toBe(true);
  });

  it("should preserve destruction reason across disconnect and destroy", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager as any, node as any, { guildId: "guild-1" });

    await player.destroy("idleTimeout");

    expect(manager.emit as any).toHaveBeenCalledWith(
      "playerDisconnect",
      player,
      expect.objectContaining({
        reason: "idleTimeout",
      }),
    );

    expect(manager.emit as any).toHaveBeenCalledWith(
      "playerDestroy",
      player,
      "idleTimeout",
      expect.objectContaining({
        reason: "idleTimeout",
        message: expect.stringContaining("idle timeout"),
      }),
    );
  });

  it("should emit playerReconnect when reconnect() is invoked", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager as any, node as any, {
      guildId: "guild-1",
      voiceChannelId: "channel-abc",
    });

    await player.connect();
    expect(player.lastVoiceChannelId).toBe("channel-abc");

    await player.reconnect();

    expect(manager.emit as any).toHaveBeenCalledWith(
      "playerReconnect",
      player,
      expect.objectContaining({
        reason: "reconnected",
        success: true,
      }),
    );
  });

  it("should automatically resolve occupancy from connector channel.members excluding bots", async () => {
    const mockMembers = new Map([
      ["bot-123", { id: "bot-123", user: { bot: true } }],
      ["bot-456", { id: "bot-456", user: { bot: true } }],
      ["user-789", { id: "user-789", user: { bot: false } }],
    ]);

    const mockClient = {
      user: { id: "bot-123" },
      isReady: () => true,
      on: vi.fn(),
      channels: { cache: new Map([["channel-1", { id: "channel-1", members: mockMembers }]]) },
      guilds: { cache: new Map() },
    };

    const connector = new Connectors.DiscordJS(mockClient);
    const manager = new EchoLink({
      nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "node-occ-1" }],
      connector,
    });
    const node = manager.nodes.get("node-occ-1");
    if (!node) throw new Error("node missing");
    node.connected = true;
    node.sessionId = "s-occ-1";

    const player = manager.createPlayer({
      guildId: "guild-1",
      voiceChannelId: "channel-1",
      pauseOnEmpty: true,
    });

    // 1 human listener present -> isEmpty should be false
    await player.updateVoiceChannelOccupancy();
    expect(player.isEmpty).toBe(false);

    // Human listener leaves -> only bots remain -> isEmpty should be true
    mockMembers.delete("user-789");
    await player.updateVoiceChannelOccupancy();
    expect(player.isEmpty).toBe(true);
    await manager.destroy();
  });

  it("should automatically resolve occupancy from connector guild.voiceStates.cache fallback", async () => {
    const voiceStatesCache = new Map([
      ["bot-123", { channelId: "channel-1", id: "bot-123", member: { user: { bot: true } } }],
      ["human-1", { channelId: "channel-1", id: "human-1", member: { user: { bot: false } } }],
      [
        "other-user",
        { channelId: "channel-2", id: "other-user", member: { user: { bot: false } } },
      ],
    ]);

    const mockClient = {
      user: { id: "bot-123" },
      isReady: () => true,
      on: vi.fn(),
      channels: { cache: new Map() },
      guilds: {
        cache: new Map([["guild-1", { id: "guild-1", voiceStates: { cache: voiceStatesCache } }]]),
      },
    };

    const connector = new Connectors.DiscordJS(mockClient);
    const manager = new EchoLink({
      nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "node-occ-2" }],
      connector,
    });
    const node = manager.nodes.get("node-occ-2");
    if (!node) throw new Error("node missing");
    node.connected = true;
    node.sessionId = "s-occ-2";

    const player = manager.createPlayer({
      guildId: "guild-1",
      voiceChannelId: "channel-1",
    });

    await player.updateVoiceChannelOccupancy();
    expect(player.isEmpty).toBe(false);

    // Remove the human from channel-1
    voiceStatesCache.delete("human-1");
    await player.updateVoiceChannelOccupancy();
    expect(player.isEmpty).toBe(true);
    await manager.destroy();
  });

  it("should respect includeBots at Manager level and allow Player overrides across all resolution paths", async () => {
    const members = new Map([
      ["bot-123", { id: "bot-123", user: { bot: true } }], // self (always ignored)
      ["other-bot", { id: "other-bot", user: { bot: true } }],
    ]);

    const mockClient = {
      user: { id: "bot-123" },
      isReady: () => true,
      on: vi.fn(),
      channels: { cache: new Map([["channel-1", { id: "channel-1", members }]]) },
      guilds: { cache: new Map() },
    };

    const connector = new Connectors.DiscordJS(mockClient);
    const manager = new EchoLink({
      nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "node-occ-3" }],
      includeBots: true,
      connector,
    });
    const node = manager.nodes.get("node-occ-3");
    if (!node) throw new Error("node missing");
    node.connected = true;
    node.sessionId = "s-occ-3";

    // 1. Inherits includeBots: true from manager
    const inheritedPlayer = manager.createPlayer({
      guildId: "guild-1",
      voiceChannelId: "channel-1",
    });
    expect(inheritedPlayer.includeBots).toBe(true);

    // Other bot keeps channel occupied when includeBots: true
    await inheritedPlayer.updateVoiceChannelOccupancy();
    expect(inheritedPlayer.isEmpty).toBe(false);

    // If only self remains, channel is empty even when includeBots: true
    members.delete("other-bot");
    await inheritedPlayer.updateVoiceChannelOccupancy();
    expect(inheritedPlayer.isEmpty).toBe(true);

    // Re-add other-bot, then override at player level to exclude bots
    members.set("other-bot", { id: "other-bot", user: { bot: true } });
    inheritedPlayer.connected = true;
    inheritedPlayer.setOptions({ includeBots: false });
    expect(inheritedPlayer.includeBots).toBe(false);
    await inheritedPlayer.updateVoiceChannelOccupancy();
    expect(inheritedPlayer.isEmpty).toBe(true);

    // Per-call override { includeBots: true } temporarily counts other bots
    await inheritedPlayer.updateVoiceChannelOccupancy({ includeBots: true });
    expect(inheritedPlayer.isEmpty).toBe(false);

    // 2. Player creation override takes precedence over manager includeBots: true
    const explicitExcludePlayer = manager.createPlayer({
      guildId: "guild-2",
      voiceChannelId: "channel-2",
      includeBots: false,
    });
    expect(explicitExcludePlayer.includeBots).toBe(false);
    explicitExcludePlayer.voiceChannelMembers.set("other-bot", { isBot: true });
    await explicitExcludePlayer.updateVoiceChannelOccupancy();
    expect(explicitExcludePlayer.isEmpty).toBe(true);

    explicitExcludePlayer.includeBots = true;
    await explicitExcludePlayer.updateVoiceChannelOccupancy();
    expect(explicitExcludePlayer.isEmpty).toBe(false);
    await manager.destroy();
  });

  it("clears stale voiceChannelMembers and re-evaluates occupancy on channel move", async () => {
    const homeMembers = new Map<string, any>([["bot-1", { id: "bot-1", user: { bot: true } }]]);
    const destMembers = new Map<string, any>([
      ["bot-1", { id: "bot-1", user: { bot: true } }],
      ["human-1", { id: "human-1", user: { bot: false } }],
    ]);

    const vcHome = { id: "vc-home", members: homeMembers };
    const vcDest = { id: "vc-dest", members: destMembers };

    const client = {
      user: { id: "bot-1" },
      isReady: () => true,
      on: vi.fn(),
      guilds: {
        cache: new Map([
          [
            "guild-move",
            {
              id: "guild-move",
              channels: {
                cache: new Map([
                  ["vc-home", vcHome],
                  ["vc-dest", vcDest],
                ]),
              },
            },
          ],
        ]),
      },
      channels: {
        cache: new Map([
          ["vc-home", vcHome],
          ["vc-dest", vcDest],
        ]),
      },
    };

    const manager = new EchoLink({
      nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "node-1" }],
      clientId: "bot-1",
      send: vi.fn(),
      connector: new Connectors.DiscordJS(client),
    });

    try {
      const node = manager.nodes.get("node-1");
      if (!node) throw new Error("node-1 missing");
      node.connected = true;
      node.sessionId = "sess-move";
      (node as any).rest = {
        updatePlayer: vi.fn().mockResolvedValue({ status: 200, data: {} }),
        destroyPlayer: vi.fn().mockResolvedValue({ status: 204, data: {} }),
      };

      const moveEvents: any[] = [];
      manager.on("playerMove", (_player, payload) => {
        moveEvents.push(payload);
      });

      const player = manager.createPlayer({
        guildId: "guild-move",
        voiceChannelId: "vc-home",
        textChannelId: "tc-1",
      });
      player.connected = true;
      player.playing = true;

      // Simulate empty home channel
      await player.updateVoiceChannelOccupancy();
      expect(player.isEmpty).toBe(true);

      // Simulate Discord manual Move Members packet from vc-home -> vc-dest
      manager.handleVoiceUpdate({
        t: "VOICE_STATE_UPDATE",
        d: {
          guild_id: "guild-move",
          channel_id: "vc-dest",
          user_id: "bot-1",
          session_id: "vs-1",
        },
      });

      expect(player.voiceChannelId).toBe("vc-dest");
      expect(moveEvents.length).toBe(1);
      expect(moveEvents[0].oldVoiceChannelId).toBe("vc-home");
      expect(moveEvents[0].newVoiceChannelId).toBe("vc-dest");

      // If destination channel becomes empty, updateVoiceChannelOccupancy evaluates vcDest (NOT vcHome)
      destMembers.delete("human-1");
      await player.updateVoiceChannelOccupancy();
      expect(player.isEmpty).toBe(true);
      expect(player.paused).toBe(true);
      expect(player.pausedByEmpty).toBe(true);

      // If bot is then moved to another channel containing a listener via connect/setVoiceChannelId,
      // stale voiceChannel cache clears and pausedByEmpty playback resumes on join
      const thirdMembers = new Map<string, any>([
        ["bot-1", { id: "bot-1", user: { bot: true } }],
        ["human-2", { id: "human-2", user: { bot: false } }],
      ]);
      const vcThird = { id: "vc-third", members: thirdMembers };
      client.channels.cache.set("vc-third", vcThird as any);

      player.setVoiceChannelId("vc-third");
      expect(player.voiceChannelId).toBe("vc-third");
      await player.updateVoiceChannelOccupancy();
      expect(player.isEmpty).toBe(false);
      expect(player.paused).toBe(false);
      expect(player.pausedByEmpty).toBe(false);
    } finally {
      await manager.destroy();
    }
  });
});
