import { afterEach, describe, expect, it, vi } from "vitest";
import { EchoLink, createHooks, useEchoLink } from "../../src/index.ts";

describe("Headless Occupancy Seeding & Scoped Hooks", () => {
  afterEach(async () => {
    try {
      await useEchoLink().destroy();
    } catch {}
  });

  it("seeds player.voiceChannelMembers from GUILD_CREATE voice_states without a Discord client", async () => {
    const manager = new EchoLink({
      nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "n1" }],
      clientId: "bot-self",
      send: vi.fn(),
    });

    const node = manager.nodes.get("n1");
    if (!node) throw new Error("node missing");
    node.connected = true;
    node.sessionId = "sess-seed";

    manager.handleVoiceUpdate({
      t: "GUILD_CREATE",
      d: {
        id: "guild-seed",
        voice_states: [
          { channel_id: "vc-10", user_id: "bot-self", member: { user: { bot: true } } },
          { channel_id: "vc-10", user_id: "human-1", member: { user: { bot: false } } },
          { channel_id: "vc-99", user_id: "human-elsewhere", member: { user: { bot: false } } },
        ],
      },
    });

    const player = manager.createPlayer({
      guildId: "guild-seed",
      voiceChannelId: "vc-10",
    });

    expect(player.voiceChannelMembers.has("human-1")).toBe(true);
    expect(player.voiceChannelMembers.has("bot-self")).toBe(false);
    expect(player.voiceChannelMembers.has("human-elsewhere")).toBe(false);

    await player.updateVoiceChannelOccupancy();
    expect(player.isEmpty).toBe(false);
  });

  it("isolates multiple instances cleanly via createHooks(manager)", async () => {
    const m1 = new EchoLink({
      nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "n1" }],
      clientId: "bot-1",
      send: vi.fn(),
    });
    const m2 = new EchoLink({
      nodes: [{ host: "127.0.0.1", port: 2334, password: "pw", identifier: "n2" }],
      clientId: "bot-2",
      send: vi.fn(),
    });

    const node1 = m1.nodes.get("n1");
    const node2 = m2.nodes.get("n2");
    if (!node1 || !node2) throw new Error("node missing");
    node1.connected = true;
    node2.connected = true;

    const p1 = m1.createPlayer({ guildId: "shared-guild", voiceChannelId: "vc-a" });
    const p2 = m2.createPlayer({ guildId: "shared-guild", voiceChannelId: "vc-b" });

    const h1 = createHooks(m1);
    const h2 = createHooks(m2);

    expect(h1.useEchoLink()).toBe(m1);
    expect(h2.useEchoLink()).toBe(m2);
    expect(h1.usePlayer("shared-guild")).toBe(p1);
    expect(h2.usePlayer("shared-guild")).toBe(p2);
    expect(h1.useMixer("shared-guild")).toBe(p1.mixer);
    expect(h2.useMixer("shared-guild")).toBe(p2.mixer);

    await m1.destroy();
    await m2.destroy();
  });
});
