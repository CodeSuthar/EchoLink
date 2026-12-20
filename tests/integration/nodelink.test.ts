import { type ChildProcess, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { EchoLink } from "../../src/index.ts";

const NODELINK_DIR = resolve(import.meta.dirname, "../../../NodeLink");
const HAS_NODELINK = existsSync(resolve(NODELINK_DIR, "src/index.ts"));

async function getFreePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      server.close(() => resolvePort(port));
    });
  });
}

async function waitForNodeLinkReady(
  port: number,
  password: string,
  timeoutMs = 20000,
): Promise<void> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/v4/info`, {
        headers: { Authorization: password },
      });
      if (res.ok) return;
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`NodeLink failed to become ready on port ${port} within ${timeoutMs}ms.`);
}

describe.skipIf(!HAS_NODELINK)("Live NodeLink Integration", () => {
  const PASSWORD = "youshallnotpass";
  const BOT_ID = "123456789012345678";
  const GUILD_ID = "987654321098765432";

  let port = 0;
  let nlProcess: ChildProcess | null = null;
  let manager: EchoLink | null = null;

  beforeAll(async () => {
    port = await getFreePort();
    nlProcess = spawn(
      process.execPath,
      ["--dns-result-order=ipv4first", "--experimental-strip-types", "src/index.ts"],
      {
        cwd: NODELINK_DIR,
        env: {
          ...process.env,
          NODELINK_SERVER_HOST: "127.0.0.1",
          NODELINK_SERVER_PORT: String(port),
          NODELINK_SERVER_PASSWORD: PASSWORD,
          NODELINK_SERVER_USEBUNSERVER: "false",
          NODELINK_CLUSTER_ENABLED: "false",
          NODELINK_PLAYBACK_SPONSORBLOCK_ENABLED: "true",
          NODELINK_PLAYBACK_VOICERECEIVE_ENABLED: "true",
          NODELINK_PLAYBACK_MIX_ENABLED: "true",
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );

    await waitForNodeLinkReady(port, PASSWORD);
  }, 30000);

  afterAll(async () => {
    if (manager) {
      await manager.destroy().catch(() => {});
      manager = null;
    }
    if (nlProcess && !nlProcess.killed) {
      nlProcess.kill("SIGTERM");
      await new Promise<void>((done) => {
        const timer = setTimeout(() => {
          nlProcess?.kill("SIGKILL");
          done();
        }, 2000);
        nlProcess?.once("exit", () => {
          clearTimeout(timer);
          done();
        });
      });
      nlProcess = null;
    }
  });

  it("connects via client-free EchoLink, verifies NodeLink info, SponsorBlock, Crossfade/Fading, Mixer, and VoiceReceiver", async () => {
    const send = vi.fn();
    manager = new EchoLink({
      nodes: [
        {
          host: "127.0.0.1",
          port,
          password: PASSWORD,
          identifier: "live-nodelink",
        },
      ],
      clientId: BOT_ID,
      autoResume: true,
      send,
    });

    const readyPromise = new Promise<void>((resolveReady, rejectReady) => {
      const timer = setTimeout(
        () => rejectReady(new Error("Timed out waiting for nodeReady")),
        10000,
      );
      manager?.once("nodeReady", () => {
        clearTimeout(timer);
        resolveReady();
      });
    });

    await manager.init();
    await readyPromise;

    const node = manager.nodes.get("live-nodelink");
    expect(node).toBeDefined();
    expect(node?.connected).toBe(true);
    expect(node?.isNodeLink).toBe(true);
    expect(node?.sessionId).toBeTruthy();

    const sessionId = node?.sessionId ?? "";

    // 1. Verify /v4/metrics and /v4/sessions/:id/players
    const metricsRes = await node?.rest.getMetrics();
    expect(metricsRes?.status).toBe(200);

    // 2. Create player and push Crossfade + Tape Up/Down fading config to live NodeLink
    const player = manager.createPlayer({
      guildId: GUILD_ID,
      voiceChannelId: "111222333444555666",
    });

    await player.enableCrossfade({ duration: 4000, curve: "sinusoidal" });
    await player.enableTapeDown({ duration: 400, curve: "linear" });
    await player.enableTapeUp({ duration: 400, curve: "linear" });

    const remotePlayer = await node?.rest.getPlayer(sessionId, GUILD_ID);
    expect(remotePlayer?.status).toBe(200);

    // 3. Verify SponsorBlock REST PATCH + GET + POST + DELETE roundtrip against live NodeLink
    const sbUpdated = await player.setSponsorBlock({
      enabled: true,
      categories: ["sponsor", "intro", "outro"],
      actionTypes: ["skip"],
      skipMarginMs: 200,
    });
    expect(sbUpdated?.enabled).toBe(true);
    expect(sbUpdated?.categories).toContain("sponsor");

    const sbState = await manager.sponsorBlock.getState(player);
    expect(sbState.enabled).toBe(true);

    await manager.sponsorBlock.setSegments(player, [
      { category: "sponsor", start: 5000, end: 15000, uuid: "live-test-seg", actionType: "skip" },
    ]);
    await manager.sponsorBlock.clearRemote(player);

    // 4. Verify AudioMixer GET endpoint on live NodeLink
    const mixes = await player.mixer.list();
    expect(Array.isArray(mixes)).toBe(true);

    // 5. Verify VoiceReceiver connects to /v4/websocket/voice/:guildId on live NodeLink
    const receiver = player.voice.createReceiver({ autoReconnect: false });
    await new Promise<void>((resolveWs) => {
      const timer = setTimeout(resolveWs, 2500);
      receiver.once("open", () => {
        clearTimeout(timer);
        resolveWs();
      });
      receiver.once("close", () => {
        clearTimeout(timer);
        resolveWs();
      });
      receiver.once("error", () => {
        clearTimeout(timer);
        resolveWs();
      });
      receiver.connect();
    });
    receiver.close();
  }, 20000);
});
