import { afterEach, describe, expect, it, vi } from "vitest";
import { EchoLink, useEchoLink } from "../../src/index.ts";
import type { Node } from "../../src/structures/Node.ts";
import type { NodeStats } from "../../src/typings/protocol.ts";

function makeStats(overrides: {
  players?: number;
  playingPlayers?: number;
  uptime?: number;
  usedMem?: number;
  allocatedMem?: number;
  systemLoad?: number;
  lavalinkLoad?: number;
  deficit?: number;
}): NodeStats {
  return {
    players: overrides.players ?? 0,
    playingPlayers: overrides.playingPlayers ?? 0,
    uptime: overrides.uptime ?? 1000,
    memory: {
      free: 1000,
      used: overrides.usedMem ?? 100,
      allocated: overrides.allocatedMem ?? 1000,
      reservable: 2000,
    },
    cpu: {
      cores: 4,
      systemLoad: overrides.systemLoad ?? 0.1,
      lavalinkLoad: overrides.lavalinkLoad ?? 0.1,
    },
    frameStats: {
      sent: 100,
      nulled: 0,
      deficit: overrides.deficit ?? 0,
    },
  };
}

function setupCluster(managerOptions: Record<string, unknown> = {}) {
  const manager = new EchoLink(
    { user: { id: "bot-strat-1" } },
    {
      nodes: [
        {
          identifier: "node-a",
          host: "127.0.0.1",
          port: 2333,
          password: "pw",
          regions: ["us-east", "us-central"],
          priority: 1,
        },
        {
          identifier: "node-b",
          host: "127.0.0.1",
          port: 2334,
          password: "pw",
          regions: ["eu-west"],
          priority: 10,
        },
        {
          identifier: "node-c",
          host: "127.0.0.1",
          port: 2335,
          password: "pw",
          regions: ["ap-south"],
          priority: 5,
        },
      ],
      sendToShard: vi.fn(),
      ...managerOptions,
    },
  );

  const a = manager.nodes.get("node-a") as Node;
  const b = manager.nodes.get("node-b") as Node;
  const c = manager.nodes.get("node-c") as Node;

  for (const [node, sessionId] of [
    [a, "s-a"],
    [b, "s-b"],
    [c, "s-c"],
  ] as const) {
    node.connected = true;
    node.sessionId = sessionId;
  }

  a.stats = makeStats({
    players: 10,
    playingPlayers: 8,
    systemLoad: 0.75,
    lavalinkLoad: 0.5,
    usedMem: 850,
    uptime: 5000,
    deficit: 20,
  });
  vi.spyOn(a, "latency", "get").mockReturnValue(80);

  b.stats = makeStats({
    players: 4,
    playingPlayers: 3,
    systemLoad: 0.2,
    lavalinkLoad: 0.4,
    usedMem: 400,
    uptime: 90000,
    deficit: 0,
  });
  vi.spyOn(b, "latency", "get").mockReturnValue(120);

  c.stats = makeStats({
    players: 6,
    playingPlayers: 1,
    systemLoad: 0.4,
    lavalinkLoad: 0.1,
    usedMem: 200,
    uptime: 30000,
    deficit: 0,
  });
  vi.spyOn(c, "latency", "get").mockReturnValue(25);

  return { manager, a, b, c };
}

describe("Node Selection & Load-Balancing Strategies", () => {
  afterEach(async () => {
    try {
      await useEchoLink().destroy();
    } catch {}
  });
  it("defaults to leastLoad strategy when no strategy is specified", () => {
    const { manager } = setupCluster();
    expect(manager.nodes.strategy).toBe("leastLoad");
    // b has systemLoad 0.2 (20 + 3 = 23), c has 0.4 (40 + 1 = 41), a has >0.7 spike
    expect(manager.nodes.getOptimalNode()?.identifier).toBe("node-b");
  });

  it("supports nodeSelectionStrategy in ManagerOptions and runtime setStrategy()", () => {
    const { manager } = setupCluster({ nodeSelectionStrategy: "cpuLavalink" });
    expect(manager.nodes.strategy).toBe("cpuLavalink");
    expect(manager.nodes.getOptimalNode()?.identifier).toBe("node-c");

    manager.nodes.setStrategy("memory");
    expect(manager.nodes.strategy).toBe("memory");
    expect(manager.nodes.getOptimalNode()?.identifier).toBe("node-c");

    manager.nodes.setStrategy("uptime");
    expect(manager.nodes.getOptimalNode()?.identifier).toBe("node-b");
  });

  it("supports leastPlayers, playingPlayers, cpu, cpuSystem, and latency strategies", () => {
    const { manager } = setupCluster();

    expect(manager.nodes.getOptimalNode("leastPlayers")?.identifier).toBe("node-b");
    expect(manager.nodes.getOptimalNode("playingPlayers")?.identifier).toBe("node-c");
    expect(manager.nodes.getOptimalNode("cpu")?.identifier).toBe("node-b");
    expect(manager.nodes.getOptimalNode("cpuSystem")?.identifier).toBe("node-b");
    expect(manager.nodes.getOptimalNode("latency")?.identifier).toBe("node-c");
    expect(manager.nodes.getOptimalNode("priority")?.identifier).toBe("node-b");
    expect(manager.nodes.getOptimalNode("penalty")?.identifier).toBe("node-b");
  });

  it("supports roundRobin and random strategies", () => {
    const { manager } = setupCluster({ nodeSelectionStrategy: "roundRobin" });
    const picks = [
      manager.nodes.getOptimalNode()?.identifier,
      manager.nodes.getOptimalNode()?.identifier,
      manager.nodes.getOptimalNode()?.identifier,
      manager.nodes.getOptimalNode()?.identifier,
    ];
    expect(picks).toEqual(["node-a", "node-b", "node-c", "node-a"]);

    const randomPick = manager.nodes.getOptimalNode("random");
    expect(["node-a", "node-b", "node-c"]).toContain(randomPick?.identifier);
  });

  it("supports region strategy, region filtering, exclude, and unhealthy avoidance", () => {
    const { manager } = setupCluster({
      nodeSelectionStrategy: "region",
      nodeOptions: {
        avoidUnhealthyNodes: true,
        maxCpuLoad: 70,
        maxMemoryUsage: 80,
      },
    });

    // Request ap-south -> picks node-c
    expect(manager.nodes.getOptimalNode({ region: "AP-SOUTH" })?.identifier).toBe("node-c");

    // Request us-east where node-a is unhealthy -> avoids node-a and falls back to healthy leastLoad node-b
    expect(manager.nodes.getOptimalNode({ region: "us-east" })?.identifier).toBe("node-b");

    // Exclude node-b -> picks node-c
    expect(manager.nodes.getOptimalNode({ exclude: ["node-b"] })?.identifier).toBe("node-c");
  });

  it("supports custom strategy function via ManagerOptions and per-player overrides", () => {
    const customFn = vi.fn((nodes: Node[], ctx?: { guildId?: string }) =>
      ctx?.guildId === "vip-guild" ? nodes.find((n) => n.identifier === "node-a") : nodes[0],
    );

    const { manager } = setupCluster({ nodeSelectionStrategy: customFn });
    const vipPlayer = manager.createPlayer({ guildId: "vip-guild" });
    expect(vipPlayer.node.identifier).toBe("node-a");
    expect(customFn).toHaveBeenCalled();

    // Per-player strategy override
    const latencyPlayer = manager.createPlayer({
      guildId: "low-latency-guild",
      nodeStrategy: "latency",
    });
    expect(latencyPlayer.node.identifier).toBe("node-c");

    // Per-player region override
    const euPlayer = manager.createPlayer({
      guildId: "eu-guild",
      region: "eu-west",
    });
    expect(euPlayer.node.identifier).toBe("node-b");
  });

  it("routes Manager.search() using nodeStrategy and region options", async () => {
    const { manager, c } = setupCluster({ nodeSelectionStrategy: "leastLoad" });
    const spyC = vi.spyOn(c.rest, "loadTracks").mockResolvedValue({
      status: 200,
      data: { loadType: "empty", data: {} },
    } as any);

    await manager.search({ query: "hello", region: "ap-south", nodeStrategy: "region" });
    expect(spyC).toHaveBeenCalledTimes(1);
  });
});
