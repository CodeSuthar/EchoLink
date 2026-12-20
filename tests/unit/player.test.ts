import { describe, expect, it, vi } from "vitest";
import { Player } from "../../src/structures/Player.ts";
import { Track } from "../../src/structures/Track.ts";
import type { IManager, INode } from "../../src/typings/contracts.ts";

describe("Player Structure", () => {
  const createMockNode = (): INode =>
    ({
      identifier: "test-node-1",
      connected: true,
      sessionId: "session-abc-123",
      isNodeLink: false,
      rest: {
        updatePlayer: vi.fn().mockResolvedValue({ status: 200, data: {} }),
        destroyPlayer: vi.fn().mockResolvedValue({ status: 200, data: {} }),
      },
    }) as unknown as INode;

  const createMockManager = (): IManager =>
    ({
      options: {
        send: vi.fn(),
      },
      emit: vi.fn(),
      players: new Map(),
    }) as unknown as IManager;

  const createSampleTrack = (title: string): Track =>
    new Track({
      encoded: `encoded_${title}`,
      info: {
        identifier: `id_${title}`,
        isSeekable: true,
        author: "Artist",
        length: 120000,
        isStream: false,
        position: 0,
        title,
        uri: "https://example.com",
        artworkUrl: null,
        isrc: null,
        sourceName: "test",
      },
      pluginInfo: {},
    });

  it("should initialize with default states and options", () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager, node, {
      guildId: "guild-123",
      voiceChannelId: "voice-456",
      volume: 80,
    });

    expect(player.guildId).toBe("guild-123");
    expect(player.voiceChannelId).toBe("voice-456");
    expect(player.volume).toBe(80);
    expect(player.playing).toBe(false);
    expect(player.paused).toBe(false);
    expect(player.state).toBe("DISCONNECTED");
  });

  it("should send OP 4 gateway payload on connect()", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager, node, {
      guildId: "guild-123",
      voiceChannelId: "voice-456",
    });

    await player.connect();

    expect(player.state).toBe("CONNECTING");
    expect((manager as any).options.send).toHaveBeenCalledWith("guild-123", {
      op: 4,
      d: {
        guild_id: "guild-123",
        channel_id: "voice-456",
        self_mute: false,
        self_deaf: true,
      },
    });
  });

  it("should clamp volume between 0 and 1000", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager, node, { guildId: "guild-123" });

    await player.setVolume(1200);
    expect(player.volume).toBe(1000);

    await player.setVolume(-50);
    expect(player.volume).toBe(0);

    await player.setVolume(150);
    expect(player.volume).toBe(150);
  });

  it("should play a track and update player state", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager, node, { guildId: "guild-123" });
    const track = createSampleTrack("Song A");

    await player.play(track, { startTime: 15000 });

    expect(player.playing).toBe(true);
    expect(player.paused).toBe(false);
    expect(player.position).toBe(15000);
    expect(player.current?.encoded).toBe("encoded_Song A");
    expect(player.current?.position).toBe(15000);
    expect(player.queue.current?.encoded).toBe("encoded_Song A");
    expect((node as any).rest.updatePlayer).toHaveBeenCalled();

    await player.seek(45000);
    expect(player.position).toBe(45000);
    expect(player.current?.position).toBe(45000);

    await player.stop();
    expect(player.playing).toBe(false);
    expect(player.position).toBe(0);
    expect(player.current).toBeNull();
  });

  it("should clear queue by default on stop, but preserve if clearQueue is false", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager, node, { guildId: "guild-123" });
    const track1 = createSampleTrack("Song 1");
    const track2 = createSampleTrack("Song 2");

    await player.play(track1);
    player.queue.add(track2);
    expect(player.queue.size).toBe(1);

    // stop(false) preserves queue
    await player.stop(false);
    expect(player.playing).toBe(false);
    expect(player.current).toBeNull();
    expect(player.queue.size).toBe(1);

    // stop() clears queue
    await player.stop();
    expect(player.queue.size).toBe(0);
  });

  it("should skip to next track or stop if queue empty", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager, node, { guildId: "guild-123" });
    const track1 = createSampleTrack("Song 1");
    const track2 = createSampleTrack("Song 2");

    await player.play(track1);
    player.queue.add(track2);

    expect(player.current?.encoded).toBe("encoded_Song 1");
    expect(player.queue.size).toBe(1);

    const skippedTo = await player.skip();
    expect(skippedTo?.encoded).toBe("encoded_Song 2");
    expect(player.current?.encoded).toBe("encoded_Song 2");
    expect(player.queue.size).toBe(0);

    const stoppedOnEmpty = await player.skip();
    expect(stoppedOnEmpty).toBeNull();
    expect(player.playing).toBe(false);
    expect(player.current).toBeNull();
  });

  it("should pause and resume playback and emit triggered events", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager, node, { guildId: "guild-123" });

    await player.pause(true);
    expect(player.paused).toBe(true);
    expect(player.playing).toBe(false);
    expect((manager as any).emit).toHaveBeenCalledWith(
      "playerPause",
      player,
      expect.objectContaining({ paused: true, reason: "manual" }),
    );

    await player.resume();
    expect(player.paused).toBe(false);
    expect(player.playing).toBe(true);
    expect((manager as any).emit).toHaveBeenCalledWith(
      "playerResume",
      player,
      expect.objectContaining({ paused: false, reason: "manual" }),
    );
  });

  it("should support forward, rewind, replay, and restart", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager, node, { guildId: "guild-123" });
    const track = createSampleTrack("Song 1");
    await player.play(track);

    player.position = 10000;
    await player.forward(5000);
    expect(player.position).toBe(15000);

    await player.rewind(10000);
    expect(player.position).toBe(5000);

    await player.replay();
    expect(player.position).toBe(0);

    player.position = 20000;
    await player.restart();
    expect(player.position).toBe(0);
  });

  it("should support back() to return to previous track", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager, node, { guildId: "guild-123" });
    const track1 = createSampleTrack("Song 1");
    const track2 = createSampleTrack("Song 2");

    await player.play(track1);
    await player.play(track2);
    expect(player.current?.info.title).toBe("Song 2");

    player.queue.previous.push(track1);
    const wentBack = await player.back();
    expect(wentBack).toBe(true);
    expect(player.current?.info.title).toBe("Song 1");
    expect(player.queue.tracks[0].info.title).toBe("Song 2");
  });

  it("should support custom key-value storage via set/get/delete without Discord channel coupling", () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager, node, { guildId: "guild-123" });

    player.set("myKey", 123);
    expect(player.get("myKey")).toBe(123);
    expect(player.data.myKey).toBe(123);

    player.set("anotherKey", "value");
    expect(player.get("anotherKey")).toBe("value");

    expect(player.delete("myKey")).toBe(true);
    expect(player.get("myKey")).toBeUndefined();
    expect(player.delete("missing")).toBe(false);
  });

  it("should support shuffle, setRepeatMode, autoDestroyOnIdle, and flexible play arguments", async () => {
    const manager = createMockManager();
    const node = createMockNode();
    const player = new Player(manager, node, { guildId: "guild-123" });

    player.setRepeatMode("queue");
    expect(player.repeatMode).toBe("queue");
    expect(player.loop).toBe("queue");
    expect((manager as any).emit).toHaveBeenCalledWith("queueRepeatChange", player, "off", "queue");

    player.autoDestroyOnIdle = false;
    expect(player.autoDestroyOnIdle).toBe(false);

    player.queue.add(createSampleTrack("Song A"));
    player.queue.add(createSampleTrack("Song B"));
    player.queue.add(createSampleTrack("Song C"));
    player.shuffle();
    expect((manager as any).emit).toHaveBeenCalledWith(
      "playerShuffle",
      player,
      expect.any(Array),
      expect.any(Array),
    );

    // Flexible play({ track })
    const trackObj = createSampleTrack("Obj Track");
    await player.play({ track: trackObj, volume: 50 });
    expect(player.current?.info.title).toBe("Obj Track");
    expect(player.volume).toBe(50);
  });

  it("should expose strictly ID-based guild and channel identifiers without client references", () => {
    const manager = createMockManager();
    const node = createMockNode();

    const player = new Player(manager, node, {
      guildId: "guild-123",
      textChannelId: "text-456",
      voiceChannelId: "voice-789",
    });

    expect(player.guildId).toBe("guild-123");
    expect(player.textChannelId).toBe("text-456");
    expect(player.voiceChannelId).toBe("voice-789");
    expect((player as any).guild).toBeUndefined();
    expect((player as any).textChannel).toBeUndefined();
    expect((player as any).voiceChannel).toBeUndefined();
    expect((player as any).resolveChannels).toBeUndefined();
  });
});
