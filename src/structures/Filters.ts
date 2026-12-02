/**
 * EchoLink - Audio Filters & Effects Manager
 *
 * Provides a unified API for standard Lavalink filters, NodeLink-native DSP filters,
 * popular audio presets (Nightcore, Vaporwave, Bassboost, 8D, Chipmunk, etc.), and automatic
 * equalizer-based highpass approximation when running on vanilla Lavalink servers.
 */

import type { IPlayer } from "../typings/contracts.ts";

export interface EqualizerBand {
  band: number;
  gain: number;
}

export interface KaraokeOptions {
  level?: number;
  monoLevel?: number;
  filterBand?: number;
  filterWidth?: number;
}

export interface TimescaleOptions {
  speed?: number;
  pitch?: number;
  rate?: number;
}

export interface TremoloOptions {
  frequency?: number;
  depth?: number;
}

export interface VibratoOptions {
  frequency?: number;
  depth?: number;
}

export interface RotationOptions {
  rotationHz?: number;
}

export interface DistortionOptions {
  sinOffset?: number;
  sinScale?: number;
  cosOffset?: number;
  cosScale?: number;
  tanOffset?: number;
  tanScale?: number;
  offset?: number;
  scale?: number;
}

export interface ChannelMixOptions {
  leftToLeft?: number;
  leftToRight?: number;
  rightToLeft?: number;
  rightToRight?: number;
}

export interface LowPassOptions {
  smoothing?: number;
}

export interface HighPassOptions {
  smoothing?: number;
  cutoffFrequency?: number;
  boostFactor?: number;
  targetAlpha?: number;
}

export interface EchoOptions {
  delay?: number;
  decay?: number;
}

export interface ChorusOptions {
  delay?: number;
  depth?: number;
}

export interface CompressorOptions {
  threshold?: number;
  ratio?: number;
  attack?: number;
  release?: number;
}

export interface ReverbOptions {
  roomSize?: number;
  damping?: number;
  wetLevel?: number;
  dryLevel?: number;
  width?: number;
  mix?: number;
}

export interface PhaserOptions {
  rate?: number;
  depth?: number;
  feedback?: number;
  delay?: number;
  mix?: number;
  stages?: number;
  minFrequency?: number;
  maxFrequency?: number;
}

export interface SpatialOptions {
  x?: number;
  y?: number;
  z?: number;
  depth?: number;
  rate?: number;
}

export interface FilterOptions {
  volume?: number;
  equalizer?: EqualizerBand[];
  karaoke?: KaraokeOptions | null;
  timescale?: TimescaleOptions | null;
  tremolo?: TremoloOptions | null;
  vibrato?: VibratoOptions | null;
  rotation?: RotationOptions | null;
  distortion?: DistortionOptions | null;
  channelMix?: ChannelMixOptions | null;
  lowPass?: LowPassOptions | null;
  highPass?: HighPassOptions | null;
  echo?: EchoOptions | null;
  chorus?: ChorusOptions | null;
  compressor?: CompressorOptions | null;
  reverb?: ReverbOptions | null;
  phaser?: PhaserOptions | null;
  spatial?: SpatialOptions | null;
  pluginFilters?: Record<string, unknown>;
}

export const BUILTIN_FILTERS: Record<string, FilterOptions> = {
  "8d": { rotation: { rotationHz: 0.2 } },
  nightcore: { timescale: { speed: 1.2, pitch: 1.2, rate: 1.0 } },
  vaporwave: { timescale: { speed: 0.8, pitch: 0.8, rate: 1.0 } },
  chipmunk: { timescale: { speed: 1.0, pitch: 1.5, rate: 1.0 } },
  darthvader: { timescale: { speed: 1.0, pitch: 0.5, rate: 1.0 } },
  daycore: { timescale: { speed: 0.8, pitch: 0.8, rate: 1.0 } },
  "double-time": { timescale: { speed: 1.5, pitch: 1.0, rate: 1.0 } },
  doubletime: { timescale: { speed: 1.5, pitch: 1.0, rate: 1.0 } },
  karaoke: { karaoke: { level: 1.0, monoLevel: 1.0, filterBand: 220.0, filterWidth: 100.0 } },
  soft: {
    equalizer: [
      { band: 0, gain: 0 },
      { band: 1, gain: 0 },
      { band: 2, gain: 0 },
      { band: 3, gain: 0 },
      { band: 4, gain: 0 },
      { band: 5, gain: 0 },
      { band: 6, gain: 0 },
      { band: 7, gain: 0 },
      { band: 8, gain: -0.25 },
      { band: 9, gain: -0.25 },
      { band: 10, gain: -0.25 },
      { band: 11, gain: -0.25 },
      { band: 12, gain: -0.25 },
      { band: 13, gain: -0.25 },
      { band: 14, gain: -0.25 },
    ],
  },
  pop: {
    equalizer: [
      { band: 0, gain: 0.65 },
      { band: 1, gain: 0.45 },
      { band: 2, gain: -0.45 },
      { band: 3, gain: -0.65 },
      { band: 4, gain: -0.35 },
      { band: 5, gain: 0.45 },
      { band: 6, gain: 0.55 },
      { band: 7, gain: 0.6 },
      { band: 8, gain: 0.6 },
      { band: 9, gain: 0.6 },
      { band: 10, gain: 0 },
      { band: 11, gain: 0 },
      { band: 12, gain: 0 },
      { band: 13, gain: 0 },
      { band: 14, gain: 0 },
    ],
  },
  treblebass: {
    equalizer: [
      { band: 0, gain: 0.6 },
      { band: 1, gain: 0.67 },
      { band: 2, gain: 0.67 },
      { band: 3, gain: 0 },
      { band: 4, gain: -0.5 },
      { band: 5, gain: 0.15 },
      { band: 6, gain: -0.45 },
      { band: 7, gain: 0.23 },
      { band: 8, gain: 0.35 },
      { band: 9, gain: 0.45 },
      { band: 10, gain: 0.55 },
      { band: 11, gain: 0.6 },
      { band: 12, gain: 0.55 },
      { band: 13, gain: 0 },
      { band: 14, gain: 0 },
    ],
  },
  "bassboost-low": {
    equalizer: [
      { band: 0, gain: 0.2 },
      { band: 1, gain: 0.15 },
      { band: 2, gain: 0.1 },
      { band: 3, gain: 0.05 },
      { band: 4, gain: 0.0 },
      { band: 5, gain: -0.05 },
      { band: 6, gain: -0.1 },
      { band: 7, gain: -0.1 },
      { band: 8, gain: -0.1 },
      { band: 9, gain: -0.1 },
      { band: 10, gain: -0.1 },
      { band: 11, gain: -0.1 },
      { band: 12, gain: -0.1 },
      { band: 13, gain: -0.1 },
      { band: 14, gain: -0.1 },
    ],
  },
  "bassboost-medium": {
    equalizer: [
      { band: 0, gain: 0.4 },
      { band: 1, gain: 0.3 },
      { band: 2, gain: 0.2 },
      { band: 3, gain: 0.1 },
      { band: 4, gain: 0.0 },
      { band: 5, gain: -0.05 },
      { band: 6, gain: -0.1 },
      { band: 7, gain: -0.1 },
      { band: 8, gain: -0.1 },
      { band: 9, gain: -0.1 },
      { band: 10, gain: -0.1 },
      { band: 11, gain: -0.1 },
      { band: 12, gain: -0.1 },
      { band: 13, gain: -0.1 },
      { band: 14, gain: -0.1 },
    ],
  },
  "bassboost-high": {
    equalizer: [
      { band: 0, gain: 0.6 },
      { band: 1, gain: 0.45 },
      { band: 2, gain: 0.3 },
      { band: 3, gain: 0.15 },
      { band: 4, gain: 0.0 },
      { band: 5, gain: -0.05 },
      { band: 6, gain: -0.1 },
      { band: 7, gain: -0.1 },
      { band: 8, gain: -0.1 },
      { band: 9, gain: -0.1 },
      { band: 10, gain: -0.1 },
      { band: 11, gain: -0.1 },
      { band: 12, gain: -0.1 },
      { band: 13, gain: -0.1 },
      { band: 14, gain: -0.1 },
    ],
  },
  bassboost: {
    equalizer: [
      { band: 0, gain: 0.4 },
      { band: 1, gain: 0.3 },
      { band: 2, gain: 0.2 },
      { band: 3, gain: 0.1 },
      { band: 4, gain: 0.0 },
      { band: 5, gain: -0.05 },
      { band: 6, gain: -0.1 },
      { band: 7, gain: -0.1 },
      { band: 8, gain: -0.1 },
      { band: 9, gain: -0.1 },
      { band: 10, gain: -0.1 },
      { band: 11, gain: -0.1 },
      { band: 12, gain: -0.1 },
      { band: 13, gain: -0.1 },
      { band: 14, gain: -0.1 },
    ],
  },
  earrape: {
    equalizer: Array.from({ length: 15 }, (_, i) => ({ band: i, gain: 0.25 })),
  },
};

export class Filters {
  public equalizer: EqualizerBand[] = [];
  public karaoke: KaraokeOptions | null = null;
  public timescale: TimescaleOptions | null = null;
  public tremolo: TremoloOptions | null = null;
  public vibrato: VibratoOptions | null = null;
  public rotation: RotationOptions | null = null;
  public distortion: DistortionOptions | null = null;
  public channelMix: ChannelMixOptions | null = null;
  public lowPass: LowPassOptions | null = null;
  public highPass: HighPassOptions | null = null;
  public echo: EchoOptions | null = null;
  public chorus: ChorusOptions | null = null;
  public compressor: CompressorOptions | null = null;
  public reverb: ReverbOptions | null = null;
  public phaser: PhaserOptions | null = null;
  public spatial: SpatialOptions | null = null;
  public pluginFilters: Record<string, unknown> = {};

  public activeFilters: Set<string> = new Set<string>();
  public customDefinitions: Map<string, FilterOptions> = new Map<string, FilterOptions>();

  private readonly player: IPlayer;

  public static get BUILTIN_FILTERS(): Record<string, FilterOptions> {
    return BUILTIN_FILTERS;
  }

  constructor(player: IPlayer) {
    this.player = player;
  }

  private resolveFilterName(name: string): string | undefined {
    if (!name || typeof name !== "string") return undefined;
    const lower = name.toLowerCase();
    for (const key of Object.keys(BUILTIN_FILTERS)) {
      if (key.toLowerCase() === lower) return key;
    }
    for (const key of this.customDefinitions.keys()) {
      if (key.toLowerCase() === lower) return key;
    }
    return undefined;
  }

  public getFilter(name: string): FilterOptions | undefined {
    const resolved = this.resolveFilterName(name);
    if (!resolved) return undefined;
    return BUILTIN_FILTERS[resolved] ?? this.customDefinitions.get(resolved);
  }

  public get available(): string[] {
    return [...Object.keys(BUILTIN_FILTERS), ...this.customDefinitions.keys()];
  }

  public get enabled(): string[] {
    return [...this.activeFilters];
  }

  public get active(): Set<string> {
    return new Set(this.activeFilters);
  }

  public list(): string[] {
    return this.available;
  }

  public has(name: string): boolean {
    const resolved = this.resolveFilterName(name);
    return resolved ? this.activeFilters.has(resolved) : false;
  }

  public isActive(name: string): boolean {
    return this.has(name);
  }

  public exists(name: string): boolean {
    return this.resolveFilterName(name) !== undefined;
  }

  public enable(name: string): this {
    const resolved = this.resolveFilterName(name);
    if (!resolved) {
      throw new Error(
        `Filter "${name}" does not exist. Available filters: ${this.available.join(", ")}`,
      );
    }
    this.activeFilters.add(resolved);
    return this;
  }

  public disable(name: string): this {
    const resolved = this.resolveFilterName(name) ?? name.toLowerCase();
    this.activeFilters.delete(resolved);
    return this;
  }

  public toggle(name: string): this {
    if (this.has(name)) {
      return this.disable(name);
    }
    return this.enable(name);
  }

  public enableMultiple(names: string[]): this {
    for (const name of names) {
      this.enable(name);
    }
    return this;
  }

  public disableMultiple(names: string[]): this {
    for (const name of names) {
      this.disable(name);
    }
    return this;
  }

  public addCustomFilter(name: string, definition: FilterOptions): this {
    if (!name || typeof name !== "string") {
      throw new Error("Filter name must be a non-empty string.");
    }
    this.customDefinitions.set(name.toLowerCase(), definition);
    return this;
  }

  public define(name: string, definition: FilterOptions): this {
    return this.addCustomFilter(name, definition);
  }

  public set(name: string, definition: FilterOptions): this {
    return this.addCustomFilter(name, definition);
  }

  /** Sets 15-band equalizer gains (frequencies 25Hz to 16kHz, gain -0.25 to 1.0) */
  public setEqualizer(bands: EqualizerBand[]): this {
    this.equalizer = bands;
    return this;
  }

  /** Sets timescale audio properties (speed, pitch, rate) */
  public setTimescale(options: TimescaleOptions | null): this {
    this.timescale = options;
    return this;
  }

  /** Sets karaoke filter (voice cancellation) */
  public setKaraoke(options: KaraokeOptions | null): this {
    this.karaoke = options;
    return this;
  }

  /** Sets tremolo filter (volume modulation) */
  public setTremolo(options: TremoloOptions | null): this {
    this.tremolo = options;
    return this;
  }

  /** Sets vibrato filter (pitch modulation) */
  public setVibrato(options: VibratoOptions | null): this {
    this.vibrato = options;
    return this;
  }

  /** Sets rotation filter (panning effect) */
  public setRotation(options: RotationOptions | null): this {
    this.rotation = options;
    return this;
  }

  /** Sets distortion filter */
  public setDistortion(options: DistortionOptions | null): this {
    this.distortion = options;
    return this;
  }

  /** Sets stereo channel mixing properties */
  public setChannelMix(options: ChannelMixOptions | null): this {
    this.channelMix = options;
    return this;
  }

  /** Sets low-pass filter (high frequency attenuation) */
  public setLowPass(options: LowPassOptions | null): this {
    this.lowPass = options;
    return this;
  }

  /** Sets high-pass filter (low frequency attenuation; native on NodeLink, approximated on Lavalink) */
  public setHighPass(options: HighPassOptions | null): this {
    this.highPass = options;
    return this;
  }

  /** Sets echo filter (NodeLink native / plugin) */
  public setEcho(options: EchoOptions | null): this {
    this.echo = options;
    return this;
  }

  /** Sets chorus filter (NodeLink native / plugin) */
  public setChorus(options: ChorusOptions | null): this {
    this.chorus = options;
    return this;
  }

  /** Sets compressor filter (NodeLink native / plugin) */
  public setCompressor(options: CompressorOptions | null): this {
    this.compressor = options;
    return this;
  }

  /** Sets reverb filter (NodeLink native) */
  public setReverb(options: ReverbOptions | null): this {
    this.reverb = options;
    return this;
  }

  /** Sets phaser filter (NodeLink native) */
  public setPhaser(options: PhaserOptions | null): this {
    this.phaser = options;
    return this;
  }

  /** Sets spatial 3D audio filter (NodeLink native) */
  public setSpatial(options: SpatialOptions | null): this {
    this.spatial = options;
    return this;
  }

  // ==========================================
  // POPULAR AUDIO PRESETS
  // ==========================================

  /** Applies or clears Nightcore effect (speed 1.25, pitch 1.3) */
  public setNightcore(enabled = true): this {
    if (enabled) {
      this.timescale = { speed: 1.25, pitch: 1.3, rate: 1.0 };
      this.activeFilters.add("nightcore");
    } else {
      this.activeFilters.delete("nightcore");
      if (this.timescale?.speed === 1.25 && this.timescale?.pitch === 1.3) {
        this.timescale = null;
      }
    }
    return this;
  }

  /** Applies or clears Vaporwave effect (speed 0.85, pitch 0.8) */
  public setVaporwave(enabled = true): this {
    if (enabled) {
      this.timescale = { speed: 0.85, pitch: 0.8, rate: 1.0 };
      this.activeFilters.add("vaporwave");
    } else {
      this.activeFilters.delete("vaporwave");
      if (this.timescale?.speed === 0.85 && this.timescale?.pitch === 0.8) {
        this.timescale = null;
      }
    }
    return this;
  }

  /** Applies 8D audio rotation effect (0.2 Hz) */
  public set8D(enabled = true): this {
    if (enabled) {
      this.rotation = { rotationHz: 0.2 };
      this.activeFilters.add("8d");
    } else {
      this.activeFilters.delete("8d");
      this.rotation = null;
    }
    return this;
  }

  /** Applies Bass Boost using lowest equalizer bands */
  public setBassBoost(level: "none" | "low" | "medium" | "high"): this {
    this.activeFilters.delete("bassboost-low");
    this.activeFilters.delete("bassboost-medium");
    this.activeFilters.delete("bassboost-high");
    this.activeFilters.delete("bassboost");

    if (level !== "none") {
      this.activeFilters.add(`bassboost-${level}`);
    }

    const gainMap: Record<string, number> = {
      none: 0.0,
      low: 0.15,
      medium: 0.3,
      high: 0.5,
    };
    const gain = gainMap[level] ?? 0.0;
    this.equalizer = [
      { band: 0, gain },
      { band: 1, gain: gain * 0.8 },
      { band: 2, gain: gain * 0.6 },
      { band: 3, gain: gain * 0.4 },
    ];
    return this;
  }

  /** Resets all active filters and presets */
  public clear(): this {
    this.activeFilters.clear();
    this.equalizer = [];
    this.karaoke = null;
    this.timescale = null;
    this.tremolo = null;
    this.vibrato = null;
    this.rotation = null;
    this.distortion = null;
    this.channelMix = null;
    this.lowPass = null;
    this.highPass = null;
    this.echo = null;
    this.chorus = null;
    this.compressor = null;
    this.reverb = null;
    this.phaser = null;
    this.spatial = null;
    this.pluginFilters = {};
    return this;
  }

  /** Alias for clear() */
  public reset(): this {
    return this.clear();
  }

  /**
   * Compiles all active presets, commits them to the audio node, and emits `filtersUpdate`.
   */
  public async apply(): Promise<this> {
    // Reset local properties before layering active presets
    this.equalizer = [];
    this.karaoke = null;
    this.timescale = null;
    this.tremolo = null;
    this.vibrato = null;
    this.rotation = null;
    this.distortion = null;
    this.channelMix = null;
    this.lowPass = null;
    this.highPass = null;
    this.echo = null;
    this.chorus = null;
    this.compressor = null;
    this.reverb = null;
    this.phaser = null;
    this.spatial = null;
    this.pluginFilters = {};

    for (const name of this.activeFilters) {
      const def = this.getFilter(name);
      if (!def) continue;

      if (def.rotation) this.rotation = { ...(this.rotation ?? {}), ...def.rotation };
      if (def.timescale) this.timescale = { ...(this.timescale ?? {}), ...def.timescale };
      if (def.karaoke) this.karaoke = { ...(this.karaoke ?? {}), ...def.karaoke };
      if (def.tremolo) this.tremolo = { ...(this.tremolo ?? {}), ...def.tremolo };
      if (def.vibrato) this.vibrato = { ...(this.vibrato ?? {}), ...def.vibrato };
      if (def.distortion) this.distortion = { ...(this.distortion ?? {}), ...def.distortion };
      if (def.channelMix) this.channelMix = { ...(this.channelMix ?? {}), ...def.channelMix };
      if (def.lowPass) this.lowPass = { ...(this.lowPass ?? {}), ...def.lowPass };
      if (def.highPass) this.highPass = { ...(this.highPass ?? {}), ...def.highPass };
      if (def.echo) this.echo = { ...(this.echo ?? {}), ...def.echo };
      if (def.chorus) this.chorus = { ...(this.chorus ?? {}), ...def.chorus };
      if (def.compressor) this.compressor = { ...(this.compressor ?? {}), ...def.compressor };
      if (def.reverb) this.reverb = { ...(this.reverb ?? {}), ...def.reverb };
      if (def.phaser) this.phaser = { ...(this.phaser ?? {}), ...def.phaser };
      if (def.spatial) this.spatial = { ...(this.spatial ?? {}), ...def.spatial };
      if (def.equalizer) {
        this.equalizer = [...def.equalizer];
      }
      if (def.pluginFilters) {
        this.pluginFilters = { ...this.pluginFilters, ...def.pluginFilters };
      }
    }

    const res = await this.commit();
    const manager = this.player?.manager as any;
    manager?.emit?.("filtersUpdate", this.player, this);
    manager?.emit?.("playerTriggeredFilter", this.player, this);
    return res;
  }

  /** Builds the payload object compatible with the connected audio node */
  public buildPayload(): Record<string, unknown> {
    const payload: Record<string, unknown> = {};

    const eqBands = [...this.equalizer];

    // Intelligent Highpass Fallback for Lavalink
    if (this.highPass && !this.player.node.isNodeLink) {
      // Server is Lavalink without native highpass: approximate by attenuating low frequencies on EQ
      const fallbackCut = -0.25;
      const existingBands = new Map(eqBands.map((b) => [b.band, b.gain]));
      for (let band = 0; band <= 3; band++) {
        if (!existingBands.has(band)) {
          eqBands.push({ band, gain: fallbackCut });
        }
      }
    } else if (this.highPass) {
      payload.highPass = this.highPass;
    }

    if (eqBands.length > 0) payload.equalizer = eqBands;
    if (this.karaoke) payload.karaoke = this.karaoke;
    if (this.timescale) payload.timescale = this.timescale;
    if (this.tremolo) payload.tremolo = this.tremolo;
    if (this.vibrato) payload.vibrato = this.vibrato;
    if (this.rotation) payload.rotation = this.rotation;
    if (this.distortion) payload.distortion = this.distortion;
    if (this.channelMix) payload.channelMix = this.channelMix;
    if (this.lowPass) payload.lowPass = this.lowPass;

    // NodeLink-native filters
    if (this.player.node.isNodeLink) {
      if (this.echo) payload.echo = this.echo;
      if (this.chorus) payload.chorus = this.chorus;
      if (this.compressor) payload.compressor = this.compressor;
      if (this.reverb) payload.reverb = this.reverb;
      if (this.phaser) payload.phaser = this.phaser;
      if (this.spatial) payload.spatial = this.spatial;
    }

    if (Object.keys(this.pluginFilters).length > 0) {
      payload.pluginFilters = this.pluginFilters;
    }

    return payload;
  }

  /** Commits the current filter state to the audio node */
  public async commit(): Promise<this> {
    if (!this.player.node?.sessionId) return this;

    const payload = this.buildPayload();
    const rest = (this.player.node as unknown as { rest: { updatePlayer: Function } }).rest;

    if (rest?.updatePlayer) {
      await rest.updatePlayer(this.player.node.sessionId, this.player.guildId, {
        filters: payload,
      });
    }

    return this;
  }

  /** Serializes current filters into a JSON object */
  public toJSON(): Record<string, unknown> {
    return {
      equalizer: this.equalizer,
      karaoke: this.karaoke,
      timescale: this.timescale,
      tremolo: this.tremolo,
      vibrato: this.vibrato,
      rotation: this.rotation,
      distortion: this.distortion,
      channelMix: this.channelMix,
      lowPass: this.lowPass,
      highPass: this.highPass,
      echo: this.echo,
      chorus: this.chorus,
      compressor: this.compressor,
      reverb: this.reverb,
      phaser: this.phaser,
      spatial: this.spatial,
      pluginFilters: this.pluginFilters,
      activeFilters: [...this.activeFilters],
    };
  }
}
