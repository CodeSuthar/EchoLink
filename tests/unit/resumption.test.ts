import { afterEach, describe, expect, it, vi } from "vitest";
import { EchoLink, useEchoLink } from "../../src/index.ts";

describe("NodeLink Session Resumption & Worker Recovery", () => {
  afterEach(async () => {
    try {
      await useEchoLink().destroy();
    } catch {}
  });

  it("sends updateSession with resuming=true & timeout on node ready when autoResume is enabled", async () => {
    const manager = new EchoLink({
      nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "n1" }],
      clientId: "bot-resume",
      autoResume: true,
      resumeTimeout: 45000,
      send: vi.fn(),
    });

    const node = manager.nodes.get("n1");
    if (!node) throw new Error("node missing");
    vi.spyOn(node.rest, "getInfo").mockResolvedValue({
      status: 200,
      data: { isNodelink: true } as any,
      headers: new Headers(),
    });
    const updateSessionSpy = vi.spyOn(node.rest, "updateSession").mockResolvedValue({
      status: 200,
      data: { resuming: true, timeout: 45 },
      headers: new Headers(),
    });

    (node as any).socket.emit("ready", "sess-resume-1", false);
    await new Promise((r) => setTimeout(r, 15));

    expect(updateSessionSpy).toHaveBeenCalledWith("sess-resume-1", true, 45);
  });

  it("ignores WebSocketClosedEvent 4014/4022 right after a deliberate move and recovers on unexpected 4022 / NodeLink 5001", async () => {
    const manager = new EchoLink({
      nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "n1" }],
      clientId: "bot-ws",
      send: vi.fn(),
    });

    const node = manager.nodes.get("n1");
    if (!node) throw new Error("node missing");
    node.connected = true;
    node.sessionId = "sess-1";
    node.capabilities.registerFromInfo({ isNodelink: true });

    const player = manager.createPlayer({ guildId: "g-ws", voiceChannelId: "vc-1" });
    const recoverSpy = vi.spyOn(manager as any, "recoverGuildPlayer").mockResolvedValue(undefined);
    const closedEvents: number[] = [];
    manager.on("socketClosed", (_p, code) => closedEvents.push(code));

    // Recent move suppresses 4014 disconnect churn
    (player.voice as any).lastMoveAt = Date.now();
    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "WebSocketClosedEvent",
      guildId: "g-ws",
      code: 4014,
      reason: "Disconnected.",
      byRemote: true,
    });
    expect(closedEvents).toEqual([]);
    expect(recoverSpy).not.toHaveBeenCalled();

    // Outside move window, NodeLink code 5001 triggers automatic recovery
    (player.voice as any).lastMoveAt = 0;
    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "WebSocketClosedEvent",
      guildId: "g-ws",
      code: 5001,
      reason: "Voice relay closed",
      byRemote: true,
    });
    expect(closedEvents).toEqual([5001]);
    expect(recoverSpy).toHaveBeenCalledWith(player, "Voice WS closed (5001)");
  });

  it("emits workerFailed and triggers recovery for every affected guild on NodeLink WorkerFailedEvent", () => {
    const manager = new EchoLink({
      nodes: [{ host: "127.0.0.1", port: 2333, password: "pw", identifier: "n1" }],
      clientId: "bot-worker",
      send: vi.fn(),
    });

    const node = manager.nodes.get("n1");
    if (!node) throw new Error("node missing");
    node.connected = true;
    node.sessionId = "sess-1";
    node.capabilities.registerFromInfo({ isNodelink: true });

    const p1 = manager.createPlayer({ guildId: "g-1", voiceChannelId: "vc-1" });
    const p2 = manager.createPlayer({ guildId: "g-2", voiceChannelId: "vc-2" });

    const recoverSpy = vi.spyOn(manager as any, "recoverGuildPlayer").mockResolvedValue(undefined);
    const workerFailedSpy = vi.fn();
    manager.on("workerFailed", workerFailedSpy);

    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "WorkerFailedEvent",
      affectedGuilds: ["g-1", "g-2", "g-untracked"],
      message: "Worker crashed",
    });

    expect(workerFailedSpy).toHaveBeenCalledWith(
      node,
      ["g-1", "g-2", "g-untracked"],
      "Worker crashed",
    );
    expect(recoverSpy).toHaveBeenCalledWith(p1, "WorkerFailed: Worker crashed");
    expect(recoverSpy).toHaveBeenCalledWith(p2, "WorkerFailed: Worker crashed");
    expect(recoverSpy).toHaveBeenCalledTimes(2);
  });
});
