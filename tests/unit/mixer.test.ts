import { afterEach, describe, expect, it, vi } from "vitest";
import { AudioMixer, EchoLink, Track, useEchoLink, useMixer } from "../../src/index.ts";

function makeTrack(id: string): Track {
  return new Track({
    encoded: `encoded-${id}`,
    info: {
      identifier: id,
      isSeekable: true,
      author: "Artist",
      length: 180000,
      isStream: false,
      position: 0,
      title: `Track ${id}`,
      uri: `https://example.com/${id}`,
      artworkUrl: null,
      isrc: null,
      sourceName: "youtube",
    },
    pluginInfo: {},
    userData: {},
  });
}

describe("AudioMixer (NodeLink Native)", () => {
  afterEach(async () => {
    try {
      await useEchoLink().destroy();
    } catch {}
  });

  function setupManager(isNodeLink = true) {
    const manager = new EchoLink({
      nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "nl-1" }],
      clientId: "bot-mix",
      send: vi.fn(),
    });
    const node = manager.nodes.get("nl-1");
    if (!node) throw new Error("node missing");
    node.connected = true;
    node.sessionId = "sess-mix";
    node.capabilities.registerFromInfo({ isNodelink: isNodeLink });

    vi.spyOn(node.rest, "createMix").mockResolvedValue({
      status: 200,
      data: { id: "mix-1", track: makeTrack("overlay").toJSON(), volume: 0.4 } as any,
      headers: new Headers(),
    });
    vi.spyOn(node.rest, "getMixes").mockResolvedValue({
      status: 200,
      data: {
        mixes: [{ id: "mix-1", track: makeTrack("overlay").toJSON(), volume: 0.4 } as any],
      },
      headers: new Headers(),
    });
    vi.spyOn(node.rest, "updateMixVolume").mockResolvedValue({
      status: 204,
      data: null,
      headers: new Headers(),
    });
    vi.spyOn(node.rest, "removeMix").mockResolvedValue({
      status: 204,
      data: null,
      headers: new Headers(),
    });

    const player = manager.createPlayer({ guildId: "guild-mix", voiceChannelId: "vc-1" });
    return { manager, node, player };
  }

  it("exposes AudioMixer on player and via useMixer() hook", () => {
    const { player } = setupManager(true);
    expect(player.mixer).toBeInstanceOf(AudioMixer);
    expect(useMixer("guild-mix")).toBe(player.mixer);
  });

  it("delegates add, list, setVolume, remove, and clear to NodeLink REST endpoints", async () => {
    const { node, player } = setupManager(true);
    const track = makeTrack("overlay");

    const added = await player.mixer.add(track, { volume: 0.4, userData: { tag: "sfx" } });
    expect(added.id).toBe("mix-1");
    expect(node.rest.createMix).toHaveBeenCalledWith("sess-mix", "guild-mix", {
      track: { encoded: "encoded-overlay", userData: { tag: "sfx" } },
      volume: 0.4,
    });

    const list = await player.mixer.list();
    expect(list).toHaveLength(1);
    expect(node.rest.getMixes).toHaveBeenCalledWith("sess-mix", "guild-mix");

    await player.mixer.setVolume("mix-1", 0.75);
    expect(node.rest.updateMixVolume).toHaveBeenCalledWith("sess-mix", "guild-mix", "mix-1", 0.75);

    await player.mixer.remove("mix-1");
    expect(node.rest.removeMix).toHaveBeenCalledWith("sess-mix", "guild-mix", "mix-1");

    const cleared = await player.mixer.clear();
    expect(cleared).toBe(1);
  });

  it("validates [0, 1] mix volumes and throws descriptive error on vanilla Lavalink nodes", async () => {
    const { player } = setupManager(true);
    await expect(player.mixer.add("enc-1", { volume: 1.5 })).rejects.toThrow(RangeError);
    await expect(player.mixer.add("enc-1", { volume: -0.1 })).rejects.toThrow(RangeError);
    await expect(player.mixer.setVolume("mix-1", 2)).rejects.toThrow(RangeError);
    await expect(player.mixer.add("   ")).rejects.toThrow(TypeError);

    const { player: llPlayer } = setupManager(false);
    await expect(llPlayer.mixer.add("enc-1")).rejects.toThrow(/NodeLink-native/i);
  });

  it("forwards MixStartedEvent and MixEndedEvent through EchoLink manager events", () => {
    const { manager, node, player } = setupManager(true);
    const starts: unknown[] = [];
    const ends: unknown[] = [];

    manager.on("mixStart", (p, mixId, track, volume) => {
      starts.push({ p, mixId, encoded: track.encoded, volume });
    });
    manager.on("mixEnd", (p, mixId, reason) => {
      ends.push({ p, mixId, reason });
    });

    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "MixStartedEvent",
      guildId: "guild-mix",
      mixId: "mix-9",
      track: makeTrack("sfx").toJSON(),
      volume: 0.65,
    });
    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "MixEndedEvent",
      guildId: "guild-mix",
      mixId: "mix-9",
      reason: "FINISHED",
    });

    expect(starts).toEqual([{ p: player, mixId: "mix-9", encoded: "encoded-sfx", volume: 0.65 }]);
    expect(ends).toEqual([{ p: player, mixId: "mix-9", reason: "FINISHED" }]);
  });
});
