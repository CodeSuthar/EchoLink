import { describe, expect, it, vi } from "vitest";
import { BUILTIN_FILTERS, Filters } from "../../src/structures/Filters.ts";
import type { IPlayer } from "../../src/typings/contracts.ts";
import { Structure } from "../../src/utils/Structure.ts";

describe("Filters & Equalizer", () => {
  const createMockPlayer = (isNodeLink = true, sessionId = "mock-session"): IPlayer => {
    const emittedEvents: Array<{ event: string; args: unknown[] }> = [];
    return {
      guildId: "1234567890",
      node: {
        isNodeLink,
        sessionId,
        rest: {
          updatePlayer: vi.fn().mockResolvedValue({}),
        },
      },
      manager: {
        emit: vi.fn((event: string, ...args: unknown[]) => {
          emittedEvents.push({ event, args });
        }),
      },
    } as unknown as IPlayer;
  };

  it("should configure equalizer bands", () => {
    const player = createMockPlayer(true);
    const filters = new Filters(player);

    filters.setEqualizer([
      { band: 0, gain: 0.2 },
      { band: 1, gain: 0.15 },
    ]);

    const payload = filters.buildPayload();
    expect(payload.equalizer).toEqual([
      { band: 0, gain: 0.2 },
      { band: 1, gain: 0.15 },
    ]);
  });

  it("should apply Nightcore preset with timescale", () => {
    const player = createMockPlayer(true);
    const filters = new Filters(player);

    filters.setNightcore(true);
    const payload = filters.buildPayload();

    expect(payload.timescale).toEqual({
      speed: 1.25,
      pitch: 1.3,
      rate: 1.0,
    });
    expect(filters.isActive("nightcore")).toBe(true);
  });

  it("should apply Vaporwave preset with timescale", () => {
    const player = createMockPlayer(true);
    const filters = new Filters(player);

    filters.setVaporwave(true);
    const payload = filters.buildPayload();

    expect(payload.timescale).toEqual({
      speed: 0.85,
      pitch: 0.8,
      rate: 1.0,
    });
    expect(filters.isActive("vaporwave")).toBe(true);
  });

  it("should apply Bassboost preset with low bands elevated", () => {
    const player = createMockPlayer(true);
    const filters = new Filters(player);

    filters.setBassBoost("medium");
    const payload = filters.buildPayload();

    expect(Array.isArray(payload.equalizer)).toBe(true);
    const bands = payload.equalizer as Array<{ band: number; gain: number }>;
    expect(bands[0]?.gain).toBe(0.3);
    expect(bands[1]?.gain).toBeCloseTo(0.24);
    expect(filters.isActive("bassboost-medium")).toBe(true);
  });

  it("should approximate Highpass filter on Lavalink using EQ band attenuation", () => {
    const lavalinkPlayer = createMockPlayer(false);
    const filters = new Filters(lavalinkPlayer);

    filters.setHighPass({ cutoffFrequency: 200, boostFactor: 1.0 });
    const payload = filters.buildPayload();

    // Highpass should not be passed to Lavalink directly
    expect(payload.highPass).toBeUndefined();

    // Instead, lowest EQ bands should be attenuated
    expect(Array.isArray(payload.equalizer)).toBe(true);
    const bands = payload.equalizer as Array<{ band: number; gain: number }>;
    expect(bands.some((b) => b.band === 0 && b.gain === -0.25)).toBe(true);
  });

  it("should pass Highpass, Echo, Chorus, Compressor, Reverb, Phaser, Spatial directly to NodeLink", () => {
    const nodelinkPlayer = createMockPlayer(true);
    const filters = new Filters(nodelinkPlayer);

    filters.setHighPass({ cutoffFrequency: 200, boostFactor: 1.0 });
    filters.setEcho({ delay: 1.5, decay: 0.5 });
    filters.setChorus({ delay: 2.0, depth: 0.7 });
    filters.setCompressor({ threshold: -20, ratio: 4 });
    filters.setReverb({ roomSize: 0.8, damping: 0.5 });
    filters.setPhaser({ rate: 1.2, depth: 0.6 });
    filters.setSpatial({ x: 1, y: 0, z: 0 });

    const payload = filters.buildPayload();
    expect(payload.highPass).toBeDefined();
    expect(payload.echo).toBeDefined();
    expect(payload.chorus).toBeDefined();
    expect(payload.compressor).toBeDefined();
    expect(payload.reverb).toBeDefined();
    expect(payload.phaser).toBeDefined();
    expect(payload.spatial).toBeDefined();
  });

  it("should manage filter presets (enable, disable, toggle, enableMultiple, disableMultiple)", () => {
    const player = createMockPlayer(true);
    const filters = new Filters(player);

    expect(filters.available).toContain("8d");
    expect(filters.available).toContain("nightcore");
    expect(filters.available).toContain("vaporwave");
    expect(filters.available).toContain("chipmunk");
    expect(filters.available).toContain("darthvader");
    expect(filters.available).toContain("pop");
    expect(filters.available).toContain("soft");
    expect(filters.available).toContain("bassboost-low");
    expect(filters.available).toContain("earrape");

    // Enable
    filters.enable("8d");
    expect(filters.has("8d")).toBe(true);
    expect(filters.isActive("8d")).toBe(true);
    expect(filters.enabled).toEqual(["8d"]);
    expect(filters.active.has("8d")).toBe(true);

    // Toggle
    filters.toggle("8d");
    expect(filters.has("8d")).toBe(false);

    filters.toggle("8d");
    expect(filters.has("8d")).toBe(true);

    // Enable multiple
    filters.enableMultiple(["nightcore", "pop"]);
    expect(filters.has("8d")).toBe(true);
    expect(filters.has("nightcore")).toBe(true);
    expect(filters.has("pop")).toBe(true);

    // Disable multiple
    filters.disableMultiple(["8d", "pop"]);
    expect(filters.has("8d")).toBe(false);
    expect(filters.has("nightcore")).toBe(true);
    expect(filters.has("pop")).toBe(false);

    // Error on non-existent filter
    expect(() => filters.enable("unknown-filter")).toThrowError(/does not exist/);
  });

  it("should support custom filter definitions", () => {
    const player = createMockPlayer(true);
    const filters = new Filters(player);

    filters.addCustomFilter("slowed", {
      timescale: { speed: 0.75, pitch: 0.85, rate: 1.0 },
    });

    expect(filters.exists("slowed")).toBe(true);
    expect(filters.available).toContain("slowed");

    filters.enable("slowed");
    expect(filters.isActive("slowed")).toBe(true);
  });

  it("should compile presets, commit to node, and emit filtersUpdate on apply()", async () => {
    const player = createMockPlayer(true);
    const filters = new Filters(player);

    filters.enable("8d");
    filters.enable("nightcore");

    await filters.apply();

    expect(filters.rotation).toEqual({ rotationHz: 0.2 });
    expect(filters.timescale).toEqual({ speed: 1.2, pitch: 1.2, rate: 1.0 });

    const updateMock = (player.node as any).rest.updatePlayer;
    expect(updateMock).toHaveBeenCalledWith(
      "mock-session",
      "1234567890",
      expect.objectContaining({
        filters: expect.objectContaining({
          rotation: { rotationHz: 0.2 },
          timescale: { speed: 1.2, pitch: 1.2, rate: 1.0 },
        }),
      }),
    );

    const emitMock = (player.manager as any).emit;
    expect(emitMock).toHaveBeenCalledWith("filtersUpdate", player, filters);
    expect(emitMock).toHaveBeenCalledWith("playerTriggeredFilter", player, filters);
  });

  it("should clear all filters and reset state on clear()", async () => {
    const player = createMockPlayer(true);
    const filters = new Filters(player);

    filters.enable("8d");
    filters.setEqualizer([{ band: 0, gain: 0.5 }]);
    expect(filters.has("8d")).toBe(true);

    filters.clear();
    expect(filters.has("8d")).toBe(false);
    expect(filters.enabled).toHaveLength(0);
    expect(filters.equalizer).toHaveLength(0);
    expect(filters.rotation).toBeNull();

    await filters.apply();
    const updateMock = (player.node as any).rest.updatePlayer;
    expect(updateMock).toHaveBeenCalledWith("mock-session", "1234567890", { filters: {} });
  });

  it("should serialize to JSON with toJSON()", () => {
    const player = createMockPlayer(true);
    const filters = new Filters(player);

    filters.enable("8d");
    const json = filters.toJSON();
    expect(json.activeFilters).toEqual(["8d"]);
    expect(json.rotation).toBeNull();
  });

  it("should allow extending Filters via subclass and passing to Player", () => {
    class CustomFilters extends Filters {
      public customPreset(): this {
        this.setTimescale({ speed: 1.1, pitch: 1.1, rate: 1.0 });
        return this;
      }
    }

    const player = createMockPlayer(true);
    const custom = new CustomFilters(player);
    expect(custom instanceof Filters).toBe(true);
    expect(custom instanceof CustomFilters).toBe(true);

    custom.customPreset();
    expect(custom.timescale).toEqual({ speed: 1.1, pitch: 1.1, rate: 1.0 });
  });

  it("should support extending Filters globally via Structure.extend", () => {
    class ExtraFilters extends Filters {
      public isCustom(): boolean {
        return true;
      }
    }

    Structure.set("Filters", ExtraFilters);
    const retrieved = Structure.get("Filters");
    expect(retrieved).toBe(ExtraFilters);

    const player = createMockPlayer(true);
    const instance = new retrieved(player);
    expect(instance.isCustom()).toBe(true);

    Structure.reset();
    expect(Structure.get("Filters")).toBe(Filters);
  });
});
