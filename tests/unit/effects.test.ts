import { afterEach, describe, expect, it, vi } from "vitest";
import { CapabilityRegistry, EchoLink, Track, useEchoLink } from "../../src/index.ts";

function makeTrack(id: string, overrides: Partial<{ length: number; isStream: boolean }> = {}) {
  return new Track({
    encoded: `encoded_${id}`,
    info: {
      identifier: id,
      isSeekable: !(overrides.isStream ?? false),
      author: "Artist",
      length: overrides.length ?? 60000,
      isStream: overrides.isStream ?? false,
      position: 0,
      title: `Track ${id}`,
      uri: `https://example.com/${id}`,
      artworkUrl: null,
      isrc: null,
      sourceName: "youtube",
    },
    pluginInfo: {},
    userData: { id },
  });
}

function createTestManager(isNodeLink: boolean) {
  const send = vi.fn();
  const manager = new EchoLink({
    nodes: [
      {
        host: "127.0.0.1",
        port: 2333,
        password: "pass",
        identifier: isNodeLink ? "nodelink-1" : "lavalink-1",
      },
    ],
    clientId: "bot-1",
    send,
  });

  const node = manager.nodes.get(isNodeLink ? "nodelink-1" : "lavalink-1");
  const updateCalls: Array<{ payload: Record<string, unknown>; noReplace: boolean }> = [];
  if (node) {
    node.connected = true;
    node.sessionId = "sess-1";
    node.capabilities.registerFromInfo(
      {
        version: { semver: "4.0.0", major: 4, minor: 0, patch: 0 },
        buildTime: 0,
        sourceManagers: ["youtube"],
        filters: ["timescale", "equalizer"],
        plugins: [],
        isNodelink: isNodeLink,
      },
      isNodeLink ? new Headers({ IamNodelink: "true" }) : new Headers(),
    );
    vi.spyOn(node.rest, "updatePlayer").mockImplementation(
      async (_sid, _gid, data, noReplace = false) => {
        updateCalls.push({ payload: data as Record<string, unknown>, noReplace });
        return { status: 200, data: {}, headers: new Headers() };
      },
    );
    vi.spyOn(node.rest, "destroyPlayer").mockResolvedValue({
      status: 204,
      data: null,
      headers: new Headers(),
    });
  }

  return { manager, node, updateCalls };
}

describe("Crossfade, Tape Up & Tape Down", () => {
  afterEach(async () => {
    vi.useRealTimers();
    try {
      await useEchoLink().destroy();
    } catch {}
  });

  it("detects NodeLink vs standard Lavalink capabilities reliably", () => {
    const nl = new CapabilityRegistry();
    nl.registerFromInfo({ isNodelink: true, filters: ["timescale"], sourceManagers: [] });
    expect(nl.isNodeLink).toBe(true);
    expect(nl.getStrategy("crossfade")).toBe("native");
    expect(nl.getStrategy("tape")).toBe("native");
    expect(nl.has("crossfade:native")).toBe(true);
    expect(nl.has("tape:native")).toBe(true);

    const nlByHeader = new CapabilityRegistry();
    nlByHeader.registerFromInfo(
      { filters: ["timescale"], sourceManagers: [] },
      new Headers({ IamNodelink: "true" }),
    );
    expect(nlByHeader.isNodeLink).toBe(true);
    expect(nlByHeader.getStrategy("crossfade")).toBe("native");

    const ll = new CapabilityRegistry();
    ll.registerFromInfo({ isNodelink: false, filters: ["timescale"], sourceManagers: [] });
    expect(ll.isNodeLink).toBe(false);
    expect(ll.getStrategy("crossfade")).toBe("client");
    expect(ll.getStrategy("tape")).toBe("client");
  });

  it("uses native NodeLink crossfade, preloads nextTrack, and promotes crossfading/gapless without duplicate play()", async () => {
    const { manager, node, updateCalls } = createTestManager(true);
    const player = manager.createPlayer({ guildId: "g-nl-cf", voiceChannelId: "vc-1" });

    await player.enableCrossfade({ duration: 6000, curve: "scurve", mode: "preload" });
    expect(player.crossfade.enabled).toBe(true);
    expect(player.crossfade.supportedNatively).toBe(true);
    expect(player.crossfade.executionMode).toBe("native");
    expect(updateCalls[0]?.payload.crossfade).toEqual({
      enabled: true,
      duration: 6000,
      curve: "sinusoidal",
      mode: "preload",
      minBufferMs: 250,
      bufferMs: 0,
    });

    const t1 = makeTrack("1");
    const t2 = makeTrack("2");
    const t3 = makeTrack("3");
    player.queue.add([t1, t2, t3]);

    updateCalls.length = 0;
    await player.play();
    expect(updateCalls.some((c) => (c.payload.track as any)?.encoded === "encoded_1")).toBe(true);

    // Simulate NodeLink TrackStartEvent for track 1 -> EchoLink preloads track 2 via nextTrack
    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "TrackStartEvent",
      guildId: "g-nl-cf",
      track: t1,
    });
    await new Promise((r) => setTimeout(r, 10));

    expect(updateCalls.some((c) => (c.payload.nextTrack as any)?.encoded === "encoded_2")).toBe(
      true,
    );
    expect(player.crossfade.preloadedTrack?.encoded).toBe("encoded_2");

    // Mutate queue (move t3 ahead of t2) -> nextTrack automatically updates to t3
    updateCalls.length = 0;
    player.queue.move(1, 0);
    await new Promise((r) => setTimeout(r, 10));

    expect(updateCalls.some((c) => (c.payload.nextTrack as any)?.encoded === "encoded_3")).toBe(
      true,
    );
    expect(player.crossfade.preloadedTrack?.encoded).toBe("encoded_3");

    // Simulate NodeLink TrackEndEvent with reason: "crossfading"
    updateCalls.length = 0;
    const endedReasons: string[] = [];
    manager.on("trackEnd", (_p, _t, reason) => endedReasons.push(reason));

    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "TrackEndEvent",
      guildId: "g-nl-cf",
      track: t1,
      reason: "crossfading",
    });

    // Must promote queue to t3 WITHOUT issuing a duplicate `track` play request
    expect(endedReasons).toEqual(["crossfading"]);
    expect(player.queue.current?.encoded).toBe("encoded_3");
    expect(player.queue.tracks.map((t) => t.encoded)).toEqual(["encoded_2"]);
    expect(updateCalls.some((c) => c.payload.track !== undefined)).toBe(false);

    // Simulate subsequent TrackStartEvent for t3 -> preloads t2
    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "TrackStartEvent",
      guildId: "g-nl-cf",
      track: t3,
    });
    await new Promise((r) => setTimeout(r, 10));
    expect(updateCalls.some((c) => (c.payload.nextTrack as any)?.encoded === "encoded_2")).toBe(
      true,
    );

    // Clearing queue clears nextTrack on NodeLink
    updateCalls.length = 0;
    player.queue.clear();
    await new Promise((r) => setTimeout(r, 10));
    expect(updateCalls.some((c) => c.payload.nextTrack === null)).toBe(true);
    expect(player.crossfade.preloadedTrack).toBeNull();
  });

  it("handles manual skip and gapless TrackEndEvent cleanly on NodeLink", async () => {
    const { manager, node, updateCalls } = createTestManager(true);
    const player = manager.createPlayer({ guildId: "g-nl-skip", voiceChannelId: "vc-1" });
    await player.enableCrossfade({ duration: 4000 });

    const t1 = makeTrack("1");
    const t2 = makeTrack("2");
    const t3 = makeTrack("3");
    player.queue.add([t1, t2, t3]);
    await player.play();

    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "TrackStartEvent",
      guildId: "g-nl-skip",
      track: t1,
    });
    await new Promise((r) => setTimeout(r, 10));

    // Manual skip jumps to t2
    updateCalls.length = 0;
    const skippedTo = await player.skip();
    expect(skippedTo?.encoded).toBe("encoded_2");
    expect(player.queue.current?.encoded).toBe("encoded_2");
    expect(updateCalls.some((c) => (c.payload.track as any)?.encoded === "encoded_2")).toBe(true);

    // Gapless promotion to t3
    updateCalls.length = 0;
    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "TrackEndEvent",
      guildId: "g-nl-skip",
      track: t2,
      reason: "gapless",
    });
    expect(player.queue.current?.encoded).toBe("encoded_3");
    expect(updateCalls.some((c) => c.payload.track !== undefined)).toBe(false);
  });

  it("configures NodeLink native Tape Up & Tape Down fading payloads without client timers", async () => {
    const { manager, updateCalls } = createTestManager(true);
    const player = manager.createPlayer({ guildId: "g-nl-tape", voiceChannelId: "vc-1" });

    // Enable only Tape Down first -> resume gets 1ms safety reset so NodeLink doesn't stick at 0.01x
    await player.enableTapeDown({ duration: 600, curve: "exponential" });
    let lastFading = updateCalls.at(-1)?.payload.fading as Record<string, any>;
    expect(lastFading.enabled).toBe(true);
    expect(lastFading.pause).toEqual({ duration: 600, curve: "exponential", type: "tape" });
    expect(lastFading.resume).toEqual({ duration: 1, curve: "linear", type: "tape" });

    // Enable Tape Up as well
    await player.enableTapeUp({ duration: 800, curve: "scurve", onTrackStart: true });
    lastFading = updateCalls.at(-1)?.payload.fading as Record<string, any>;
    expect(lastFading.resume).toEqual({ duration: 800, curve: "sinusoidal", type: "tape" });
    expect(lastFading.trackStart).toEqual({ duration: 800, curve: "sinusoidal", type: "tape" });

    // Pause / resume on NodeLink sends only `{ paused }` without client timescale loops
    const t1 = makeTrack("1");
    await player.play(t1);
    updateCalls.length = 0;

    await player.pause(true);
    await player.resume();
    expect(updateCalls).toHaveLength(2);
    expect(updateCalls[0]?.payload).toEqual({ paused: true });
    expect(updateCalls[1]?.payload).toEqual({ paused: false });

    // Disable both -> sends `{ enabled: false }`
    await player.setTape(false);
    lastFading = updateCalls.at(-1)?.payload.fading as Record<string, any>;
    expect(lastFading).toEqual({ enabled: false });
  });

  it("runs sequential Crossfade fallback on standard Lavalink, preserves volume, and skips streams", async () => {
    vi.useFakeTimers();
    const { manager, node, updateCalls } = createTestManager(false);
    const player = manager.createPlayer({
      guildId: "g-ll-cf",
      voiceChannelId: "vc-1",
      volume: 80,
    });

    await player.enableCrossfade({ duration: 4000, curve: "scurve" });
    expect(player.crossfade.supportedNatively).toBe(false);
    expect(player.crossfade.executionMode).toBe("fallback");
    expect(player.getEffectsState().limitations.length).toBeGreaterThan(0);

    const t1 = makeTrack("1", { length: 20000 });
    const t2 = makeTrack("2", { length: 20000 });
    player.queue.add([t1, t2]);
    await player.play();

    // First track starts at base volume (does not fade in from silence)
    updateCalls.length = 0;
    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "TrackStartEvent",
      guildId: "g-ll-cf",
      track: t1,
    });
    expect(updateCalls.some((c) => c.payload.volume !== undefined)).toBe(false);

    // Trigger pre-end fade-out near end of track 1
    (manager as any).handleNodeRaw(node, {
      op: "playerUpdate",
      guildId: "g-ll-cf",
      state: { time: Date.now(), position: 17000, connected: true, ping: 10 },
    });
    await vi.advanceTimersByTimeAsync(200);
    expect(
      updateCalls.some(
        (c) => typeof c.payload.volume === "number" && (c.payload.volume as number) < 80,
      ),
    ).toBe(true);
    // Public player.volume remains preserved at user's base volume
    expect(player.volume).toBe(80);

    // When track 1 finishes, track 2 fades in up to baseVolume (80)
    updateCalls.length = 0;
    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "TrackEndEvent",
      guildId: "g-ll-cf",
      track: t1,
      reason: "finished",
    });
    await Promise.resolve();
    (manager as any).handleNodeRaw(node, {
      op: "event",
      type: "TrackStartEvent",
      guildId: "g-ll-cf",
      track: t2,
    });
    await vi.advanceTimersByTimeAsync(4500);
    const vols = updateCalls
      .map((c) => c.payload.volume)
      .filter((v): v is number => typeof v === "number");
    expect(vols.length).toBeGreaterThan(1);
    expect(vols.at(-1)).toBe(80);

    // Disabling crossfade or stopping cleans up and restores volume
    const streamTrack = makeTrack("live", { length: 0, isStream: true });
    player.queue.current = streamTrack;
    (manager as any).handleNodeRaw(node, {
      op: "playerUpdate",
      guildId: "g-ll-cf",
      state: { time: Date.now(), position: 5000, connected: true, ping: 10 },
    });
    expect(player.getEffectsState().lastWarning).toMatch(/live stream/i);
  });

  it("runs Tape Up & Tape Down timescale fallback on Lavalink while preserving unrelated filters", async () => {
    vi.useFakeTimers();
    const { manager, updateCalls } = createTestManager(false);
    const player = manager.createPlayer({ guildId: "g-ll-tape", voiceChannelId: "vc-1" });

    // User has 8D rotation + Nightcore timescale active
    player.filters.enable("8d");
    player.filters.enable("nightcore");
    await player.filters.apply();

    await player.setTape({ enabled: true, duration: 200, curve: "linear" });
    const t1 = makeTrack("1");
    await player.play(t1);

    updateCalls.length = 0;
    const pausePromise = player.pause(true);
    await vi.advanceTimersByTimeAsync(500);
    await pausePromise;

    // Rotation filter preserved while timescale ramped down below Nightcore's 1.25x
    const downStep = updateCalls.find((c) => (c.payload.filters as any)?.timescale?.speed < 1.25);
    expect(downStep).toBeDefined();
    expect((downStep?.payload.filters as any)?.rotation).toEqual({ rotationHz: 0.2 });
    expect(updateCalls.at(-1)?.payload).toEqual({ paused: true });

    // Resume ramps back up and restores Nightcore's exact baseline timescale + 8D rotation
    updateCalls.length = 0;
    await player.resume();
    await vi.advanceTimersByTimeAsync(500);
    const finalFilterUpdate = updateCalls.filter((c) => c.payload.filters !== undefined).at(-1)
      ?.payload.filters as Record<string, any>;
    expect(finalFilterUpdate.rotation).toEqual({ rotationHz: 0.2 });
    expect(finalFilterUpdate.timescale).toEqual({ speed: 1.25, pitch: 1.3, rate: 1.0 });
  });

  it("restores effect configuration on node reconnect and node migration", async () => {
    const { manager, node, updateCalls } = createTestManager(true);
    const player = manager.createPlayer({ guildId: "g-migrate", voiceChannelId: "vc-1" });
    await player.enableCrossfade({ duration: 5000 });
    await player.enableTapeDown({ duration: 400 });

    const t1 = makeTrack("1");
    const t2 = makeTrack("2");
    player.queue.add([t1, t2]);
    await player.play();

    // Simulate node disconnect then reconnect
    manager.emit("nodeDisconnect", node as any, 1006, "lost");
    expect(player.crossfade.preloadedTrack).toBeNull();

    updateCalls.length = 0;
    if (node) node.sessionId = "sess-2";
    manager.emit("nodeConnect", node as any);
    await new Promise((r) => setTimeout(r, 15));

    expect(
      updateCalls.some(
        (c) =>
          (c.payload.crossfade as any)?.enabled === true &&
          (c.payload.fading as any)?.enabled === true,
      ),
    ).toBe(true);
    expect(updateCalls.some((c) => (c.payload.nextTrack as any)?.encoded === "encoded_2")).toBe(
      true,
    );

    // Migrate to a new NodeLink node
    const targetNode = manager.nodes.addNode({
      host: "127.0.0.1",
      port: 2334,
      password: "pass",
      identifier: "nodelink-2",
    });
    targetNode.connected = true;
    targetNode.sessionId = "sess-target";
    targetNode.capabilities.registerFromInfo({
      version: { semver: "4.0.0", major: 4, minor: 0, patch: 0 },
      buildTime: 0,
      sourceManagers: ["youtube"],
      filters: ["timescale"],
      plugins: [],
      isNodelink: true,
    });
    const targetCalls: Array<Record<string, unknown>> = [];
    vi.spyOn(targetNode.rest, "updatePlayer").mockImplementation(async (_sid, _gid, data) => {
      targetCalls.push(data as Record<string, unknown>);
      return { status: 200, data: {}, headers: new Headers() };
    });

    player.voice.handleVoiceStateUpdate({ session_id: "vs-1", channel_id: "vc-1" });
    player.voice.handleVoiceServerUpdate({ token: "tok", endpoint: "ep" });

    await player.changeNode(targetNode);
    expect(targetCalls.some((c) => (c.crossfade as any)?.enabled === true)).toBe(true);
    expect(targetCalls.some((c) => (c.fading as any)?.enabled === true)).toBe(true);
    expect(targetCalls.some((c) => (c.nextTrack as any)?.encoded === "encoded_2")).toBe(true);
  });
});
