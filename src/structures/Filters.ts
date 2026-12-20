/**
 * EchoLink - Audio Filters & DSP Preset Engine
 *
 * Provides typed configuration for standard Lavalink v4 filters, NodeLink-native
 * DSP processors (highpass, echo, chorus, compressor, reverb, phaser, spatial,
 * flanger, phonograph, tesseract), mathematically derived 15-band equalizer presets,
 * and automatic equalizer approximation for highpass filtering on Lavalink servers.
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
  feedback?: number;
  mix?: number;
  decay?: number;
}

export interface ChorusOptions {
  rate?: number;
  delay?: number;
  depth?: number;
  mix?: number;
  feedback?: number;
}

export interface CompressorOptions {
  threshold?: number;
  ratio?: number;
  attack?: number;
  release?: number;
  gain?: number;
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

export interface FlangerOptions {
  rate?: number;
  depth?: number;
  feedback?: number;
  delay?: number;
  mix?: number;
}

export interface PhonographOptions {
  frequency?: number;
  depth?: number;
  crackle?: number;
  noise?: number;
}

export interface TesseractOptions {
  rate?: number;
  depth?: number;
  phase?: number;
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
  highpass?: HighPassOptions | null;
  /** @deprecated Prefer lowercase `highpass`. Accepted as input alias. */
  highPass?: HighPassOptions | null;
  echo?: EchoOptions | null;
  chorus?: ChorusOptions | null;
  compressor?: CompressorOptions | null;
  reverb?: ReverbOptions | null;
  phaser?: PhaserOptions | null;
  spatial?: SpatialOptions | null;
  flanger?: FlangerOptions | null;
  phonograph?: PhonographOptions | null;
  tesseract?: TesseractOptions | null;
  pluginFilters?: Record<string, unknown>;
}

const LAVALINK_BAND_COUNT = 15;

function clampGain(gain: number): number {
  return Number(Math.max(-0.25, Math.min(1.0, gain)).toFixed(3));
}

/**
 * Generates an exponential low-shelf equalizer curve anchored from band 0 upward.
 */
function buildLowShelfBands(peakGain: number, rolloffBands = 5, tailCut = -0.05): EqualizerBand[] {
  return Array.from({ length: LAVALINK_BAND_COUNT }, (_, band) => {
    if (band < rolloffBands) {
      const t = 1 - band / rolloffBands;
      return { band, gain: clampGain(peakGain * t * t + tailCut * (1 - t)) };
    }
    return { band, gain: clampGain(tailCut) };
  });
}

/**
 * Generates a dual-shelf contour (sub/low boost + upper-mid/treble contour) across 15 ISO bands.
 */
function buildContourBands(lowPeak: number, midDip: number, highPeak: number): EqualizerBand[] {
  return Array.from({ length: LAVALINK_BAND_COUNT }, (_, band) => {
    const pos = band / (LAVALINK_BAND_COUNT - 1); // 0.0 -> 1.0
    const lowWeight = Math.exp(-((pos / 0.22) ** 2));
    const midWeight = Math.exp(-(((pos - 0.48) / 0.2) ** 2));
    const highWeight = Math.exp(-(((pos - 0.85) / 0.24) ** 2));
    const gain = lowPeak * lowWeight + midDip * midWeight + highPeak * highWeight;
    return { band, gain: clampGain(gain) };
  });
}

/**
 * Generates a linear high-frequency attenuation tilt starting above midrange bands.
 */
function buildWarmSoftBands(attenuationStartBand = 7, maxCut = -0.22): EqualizerBand[] {
  const span = Math.max(1, LAVALINK_BAND_COUNT - 1 - attenuationStartBand);
  return Array.from({ length: LAVALINK_BAND_COUNT }, (_, band) => {
    if (band < attenuationStartBand) {
      const gentleWarmth = band <= 2 ? 0.08 * (1 - band / 3) : 0;
      return { band, gain: clampGain(gentleWarmth) };
    }
    const factor = (band - attenuationStartBand) / span;
    return { band, gain: clampGain(maxCut * Math.sin((factor * Math.PI) / 2)) };
  });
}

/**
 * Generates a centered vocal presence boost curve across 400Hz-4kHz (bands 6-11).
 */
function buildVocalBands(presenceGain = 0.28): EqualizerBand[] {
  return Array.from({ length: LAVALINK_BAND_COUNT }, (_, band) => {
    const center = 8.5;
    const width = 2.6;
    const bell = Math.exp(-(((band - center) / width) ** 2));
    return { band, gain: clampGain(bell * presenceGain) };
  });
}

/**
 * Clean-room mathematical DSP filter presets shipped by EchoLink.
 */
export const FILTER_PRESETS: Record<string, FilterOptions> = {
  "8d": { rotation: { rotationHz: 0.2 } },
  nightcore: { timescale: { speed: 1.25, pitch: 1.3, rate: 1.0 } },
  vaporwave: { timescale: { speed: 0.85, pitch: 0.8, rate: 1.0 } },
  daycore: { timescale: { speed: 0.82, pitch: 0.78, rate: 1.0 } },
  slowed: { timescale: { speed: 0.8, pitch: 0.85, rate: 1.0 } },
  chipmunk: { timescale: { speed: 1.0, pitch: 1.5, rate: 1.0 } },
  darthvader: { timescale: { speed: 1.0, pitch: 0.55, rate: 1.0 } },
  deep: { timescale: { speed: 0.95, pitch: 0.7, rate: 1.0 } },
  "double-time": { timescale: { speed: 1.5, pitch: 1.0, rate: 1.0 } },
  doubletime: { timescale: { speed: 1.5, pitch: 1.0, rate: 1.0 } },
  karaoke: { karaoke: { level: 1.0, monoLevel: 1.0, filterBand: 220.0, filterWidth: 100.0 } },
  soft: { equalizer: buildWarmSoftBands(7, -0.22) },
  warm: { equalizer: buildWarmSoftBands(6, -0.15) },
  pop: { equalizer: buildContourBands(0.2, 0.12, 0.28) },
  vocal: { equalizer: buildVocalBands(0.28) },
  electronic: { equalizer: buildContourBands(0.42, -0.18, 0.36) },
  treblebass: { equalizer: buildContourBands(0.5, -0.22, 0.52) },
  "bassboost-low": { equalizer: buildLowShelfBands(0.22, 4, -0.02) },
  "bassboost-medium": { equalizer: buildLowShelfBands(0.4, 5, -0.05) },
  "bassboost-high": { equalizer: buildLowShelfBands(0.62, 5, -0.08) },
  bassboost: { equalizer: buildLowShelfBands(0.4, 5, -0.05) },
  earrape: {
    equalizer: Array.from({ length: LAVALINK_BAND_COUNT }, (_, band) => ({
      band,
      gain: 0.45,
    })),
  },
};

export class Filters {
  public volume?: number;
  public equalizer: EqualizerBand[] = [];
  public karaoke: KaraokeOptions | null = null;
  public timescale: TimescaleOptions | null = null;
  public tremolo: TremoloOptions | null = null;
  public vibrato: VibratoOptions | null = null;
  public rotation: RotationOptions | null = null;
  public distortion: DistortionOptions | null = null;
  public channelMix: ChannelMixOptions | null = null;
  public lowPass: LowPassOptions | null = null;
  public highpass: HighPassOptions | null = null;
  public echo: EchoOptions | null = null;
  public chorus: ChorusOptions | null = null;
  public compressor: CompressorOptions | null = null;
  public reverb: ReverbOptions | null = null;
  public phaser: PhaserOptions | null = null;
  public spatial: SpatialOptions | null = null;
  public flanger: FlangerOptions | null = null;
  public phonograph: PhonographOptions | null = null;
  public tesseract: TesseractOptions | null = null;
  public pluginFilters: Record<string, unknown> = {};

  public activeFilters: Set<string> = new Set<string>();
  public customDefinitions: Map<string, FilterOptions> = new Map<string, FilterOptions>();

  private readonly player: IPlayer;

  public static get PRESETS(): Record<string, FilterOptions> {
    return FILTER_PRESETS;
  }

  constructor(player: IPlayer) {
    this.player = player;
  }

  /** Backward-friendly getter alias for `highpass`. */
  public get highPass(): HighPassOptions | null {
    return this.highpass;
  }

  public set highPass(options: HighPassOptions | null) {
    this.highpass = options;
  }

  private resolvePresetName(name: string): string | undefined {
    if (!name || typeof name !== "string") return undefined;
    const lower = name.toLowerCase();
    for (const key of Object.keys(FILTER_PRESETS)) {
      if (key.toLowerCase() === lower) return key;
    }
    for (const key of this.customDefinitions.keys()) {
      if (key.toLowerCase() === lower) return key;
    }
    return undefined;
  }

  public getFilter(name: string): FilterOptions | undefined {
    const resolved = this.resolvePresetName(name);
    if (!resolved) return undefined;
    return FILTER_PRESETS[resolved] ?? this.customDefinitions.get(resolved);
  }

  public get available(): string[] {
    return [...Object.keys(FILTER_PRESETS), ...this.customDefinitions.keys()];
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
    const resolved = this.resolvePresetName(name);
    return resolved ? this.activeFilters.has(resolved) : false;
  }

  public isActive(name: string): boolean {
    return this.has(name);
  }

  public exists(name: string): boolean {
    return this.resolvePresetName(name) !== undefined;
  }

  public enable(name: string): this {
    const resolved = this.resolvePresetName(name);
    if (!resolved) {
      throw new Error(
        `EchoLink Filters: Filter "${name}" does not exist. Available filters: ${this.available.join(", ")}`,
      );
    }
    this.activeFilters.add(resolved);
    return this;
  }

  public disable(name: string): this {
    const resolved = this.resolvePresetName(name) ?? name.toLowerCase();
    this.activeFilters.delete(resolved);
    return this;
  }

  public toggle(name: string): this {
    return this.has(name) ? this.disable(name) : this.enable(name);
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
      throw new TypeError("EchoLink Filters: Filter name must be a non-empty string.");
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

  /** Sets the filter output volume multiplier (0.0 - 5.0). */
  public setVolume(volume?: number): this {
    this.volume = volume;
    return this;
  }

  /** Sets 15-band equalizer gains (frequencies 25Hz to 16kHz, gain -0.25 to 1.0). */
  public setEqualizer(bands: EqualizerBand[]): this {
    this.equalizer = bands;
    return this;
  }

  /** Sets timescale audio properties (speed, pitch, rate). */
  public setTimescale(options: TimescaleOptions | null): this {
    this.timescale = options;
    return this;
  }

  /** Sets karaoke filter (vocal attenuation). */
  public setKaraoke(options: KaraokeOptions | null): this {
    this.karaoke = options;
    return this;
  }

  /** Sets tremolo filter (amplitude LFO modulation). */
  public setTremolo(options: TremoloOptions | null): this {
    this.tremolo = options;
    return this;
  }

  /** Sets vibrato filter (pitch LFO modulation). */
  public setVibrato(options: VibratoOptions | null): this {
    this.vibrato = options;
    return this;
  }

  /** Sets rotation filter (stereo 8D panning effect). */
  public setRotation(options: RotationOptions | null): this {
    this.rotation = options;
    return this;
  }

  /** Sets distortion filter. */
  public setDistortion(options: DistortionOptions | null): this {
    this.distortion = options;
    return this;
  }

  /** Sets stereo channel mixing matrix. */
  public setChannelMix(options: ChannelMixOptions | null): this {
    this.channelMix = options;
    return this;
  }

  /** Sets low-pass filter (high frequency attenuation). */
  public setLowPass(options: LowPassOptions | null): this {
    this.lowPass = options;
    return this;
  }

  /** Sets high-pass filter (native `highpass` on NodeLink, EQ approximation fallback on Lavalink). */
  public setHighPass(options: HighPassOptions | null): this {
    this.highpass = options;
    return this;
  }

  /** Sets echo filter (NodeLink native / plugin). */
  public setEcho(options: EchoOptions | null): this {
    this.echo = options;
    return this;
  }

  /** Sets chorus filter (NodeLink native / plugin). */
  public setChorus(options: ChorusOptions | null): this {
    this.chorus = options;
    return this;
  }

  /** Sets compressor filter (NodeLink native / plugin). */
  public setCompressor(options: CompressorOptions | null): this {
    this.compressor = options;
    return this;
  }

  /** Sets reverb filter (NodeLink native). */
  public setReverb(options: ReverbOptions | null): this {
    this.reverb = options;
    return this;
  }

  /** Sets phaser filter (NodeLink native). */
  public setPhaser(options: PhaserOptions | null): this {
    this.phaser = options;
    return this;
  }

  /** Sets spatial 3D audio filter (NodeLink native). */
  public setSpatial(options: SpatialOptions | null): this {
    this.spatial = options;
    return this;
  }

  /** Sets flanger modulation filter (NodeLink native). */
  public setFlanger(options: FlangerOptions | null): this {
    this.flanger = options;
    return this;
  }

  /** Sets vintage phonograph emulation filter (NodeLink native). */
  public setPhonograph(options: PhonographOptions | null): this {
    this.phonograph = options;
    return this;
  }

  /** Sets tesseract spatial phase filter (NodeLink native). */
  public setTesseract(options: TesseractOptions | null): this {
    this.tesseract = options;
    return this;
  }

  /** Applies or clears Nightcore preset. */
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

  /** Applies or clears Vaporwave preset. */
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

  /** Applies 8D audio rotation effect (0.2 Hz). */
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

  /** Applies Bass Boost using low-shelf equalizer attenuation across bands 0-4. */
  public setBassBoost(level: "none" | "low" | "medium" | "high"): this {
    this.activeFilters.delete("bassboost-low");
    this.activeFilters.delete("bassboost-medium");
    this.activeFilters.delete("bassboost-high");
    this.activeFilters.delete("bassboost");

    if (level === "none") {
      this.equalizer = buildLowShelfBands(0, 4, 0);
      return this;
    }

    const presetName = `bassboost-${level}`;
    this.activeFilters.add(presetName);
    this.equalizer = [...(FILTER_PRESETS[presetName]?.equalizer ?? [])];
    return this;
  }

  /** Resets all active presets and filter parameters. */
  public clear(): this {
    this.activeFilters.clear();
    this.volume = undefined;
    this.equalizer = [];
    this.karaoke = null;
    this.timescale = null;
    this.tremolo = null;
    this.vibrato = null;
    this.rotation = null;
    this.distortion = null;
    this.channelMix = null;
    this.lowPass = null;
    this.highpass = null;
    this.echo = null;
    this.chorus = null;
    this.compressor = null;
    this.reverb = null;
    this.phaser = null;
    this.spatial = null;
    this.flanger = null;
    this.phonograph = null;
    this.tesseract = null;
    this.pluginFilters = {};
    return this;
  }

  /** Alias for clear(). */
  public reset(): this {
    return this.clear();
  }

  /**
   * Compiles all active presets, commits them to the audio node, and emits canonical `filtersUpdate`.
   */
  public async apply(): Promise<this> {
    this.equalizer = [];
    this.volume = undefined;
    this.karaoke = null;
    this.timescale = null;
    this.tremolo = null;
    this.vibrato = null;
    this.rotation = null;
    this.distortion = null;
    this.channelMix = null;
    this.lowPass = null;
    this.highpass = null;
    this.echo = null;
    this.chorus = null;
    this.compressor = null;
    this.reverb = null;
    this.phaser = null;
    this.spatial = null;
    this.flanger = null;
    this.phonograph = null;
    this.tesseract = null;
    this.pluginFilters = {};

    for (const name of this.activeFilters) {
      const def = this.getFilter(name);
      if (!def) continue;

      if (def.volume !== undefined) this.volume = def.volume;
      if (def.rotation) this.rotation = { ...(this.rotation ?? {}), ...def.rotation };
      if (def.timescale) this.timescale = { ...(this.timescale ?? {}), ...def.timescale };
      if (def.karaoke) this.karaoke = { ...(this.karaoke ?? {}), ...def.karaoke };
      if (def.tremolo) this.tremolo = { ...(this.tremolo ?? {}), ...def.tremolo };
      if (def.vibrato) this.vibrato = { ...(this.vibrato ?? {}), ...def.vibrato };
      if (def.distortion) this.distortion = { ...(this.distortion ?? {}), ...def.distortion };
      if (def.channelMix) this.channelMix = { ...(this.channelMix ?? {}), ...def.channelMix };
      if (def.lowPass) this.lowPass = { ...(this.lowPass ?? {}), ...def.lowPass };
      if (def.highpass ?? def.highPass) {
        this.highpass = { ...(this.highpass ?? {}), ...(def.highpass ?? def.highPass) };
      }
      if (def.echo) this.echo = { ...(this.echo ?? {}), ...def.echo };
      if (def.chorus) this.chorus = { ...(this.chorus ?? {}), ...def.chorus };
      if (def.compressor) this.compressor = { ...(this.compressor ?? {}), ...def.compressor };
      if (def.reverb) this.reverb = { ...(this.reverb ?? {}), ...def.reverb };
      if (def.phaser) this.phaser = { ...(this.phaser ?? {}), ...def.phaser };
      if (def.spatial) this.spatial = { ...(this.spatial ?? {}), ...def.spatial };
      if (def.flanger) this.flanger = { ...(this.flanger ?? {}), ...def.flanger };
      if (def.phonograph) this.phonograph = { ...(this.phonograph ?? {}), ...def.phonograph };
      if (def.tesseract) this.tesseract = { ...(this.tesseract ?? {}), ...def.tesseract };
      if (def.equalizer) {
        this.equalizer = [...def.equalizer];
      }
      if (def.pluginFilters) {
        this.pluginFilters = { ...this.pluginFilters, ...def.pluginFilters };
      }
    }

    await this.commit();
    const manager = this.player?.manager as { emit?: (event: string, ...args: unknown[]) => void };
    manager?.emit?.("filtersUpdate", this.player, this);
    return this;
  }

  /** Builds the server-compatible filter payload for NodeLink or Lavalink v4. */
  public buildPayload(): Record<string, unknown> {
    const payload: Record<string, unknown> = {};
    const eqBands = [...this.equalizer];

    if (this.highpass && !this.player.node.isNodeLink) {
      // Standard Lavalink servers lack a native highpass filter: approximate sub-bass roll-off on EQ bands 0-3
      const existingBands = new Map(eqBands.map((b) => [b.band, b.gain]));
      for (let band = 0; band <= 3; band++) {
        if (!existingBands.has(band)) {
          eqBands.push({ band, gain: -0.25 });
        }
      }
    } else if (this.highpass) {
      payload.highpass = this.highpass;
    }

    if (this.volume !== undefined) payload.volume = this.volume;
    if (eqBands.length > 0) payload.equalizer = eqBands;
    if (this.karaoke) payload.karaoke = this.karaoke;
    if (this.timescale) payload.timescale = this.timescale;
    if (this.tremolo) payload.tremolo = this.tremolo;
    if (this.vibrato) payload.vibrato = this.vibrato;
    if (this.rotation) payload.rotation = this.rotation;
    if (this.distortion) payload.distortion = this.distortion;
    if (this.channelMix) payload.channelMix = this.channelMix;
    if (this.lowPass) payload.lowPass = this.lowPass;

    if (this.player.node.isNodeLink) {
      if (this.echo) payload.echo = this.echo;
      if (this.chorus) payload.chorus = this.chorus;
      if (this.compressor) payload.compressor = this.compressor;
      if (this.reverb) payload.reverb = this.reverb;
      if (this.phaser) payload.phaser = this.phaser;
      if (this.spatial) payload.spatial = this.spatial;
      if (this.flanger) payload.flanger = this.flanger;
      if (this.phonograph) payload.phonograph = this.phonograph;
      if (this.tesseract) payload.tesseract = this.tesseract;
    }

    if (Object.keys(this.pluginFilters).length > 0) {
      payload.pluginFilters = this.pluginFilters;
    }

    return payload;
  }

  /** Commits the current filter state to the audio node without altering preset selection. */
  public async commit(): Promise<this> {
    (this.player as { _onFiltersCommitted?: () => void })?._onFiltersCommitted?.();
    if (!this.player.node?.sessionId) return this;

    const payload = this.buildPayload();
    const rest = (
      this.player.node as unknown as {
        rest?: { updatePlayer?: (s: string, g: string, data: unknown) => Promise<unknown> };
      }
    ).rest;

    if (rest?.updatePlayer) {
      await rest.updatePlayer(this.player.node.sessionId, this.player.guildId, {
        filters: payload,
      });
    }

    return this;
  }

  /** Applies server-synced filters payload into local filter state (on FiltersChangedEvent). */
  public applyServerSync(rawFilters: Record<string, unknown>): void {
    if (!rawFilters || typeof rawFilters !== "object") return;
    if (Array.isArray(rawFilters.equalizer)) {
      this.equalizer = rawFilters.equalizer as EqualizerBand[];
    }
    if ("karaoke" in rawFilters) this.karaoke = (rawFilters.karaoke as KaraokeOptions) ?? null;
    if ("timescale" in rawFilters)
      this.timescale = (rawFilters.timescale as TimescaleOptions) ?? null;
    if ("tremolo" in rawFilters) this.tremolo = (rawFilters.tremolo as TremoloOptions) ?? null;
    if ("vibrato" in rawFilters) this.vibrato = (rawFilters.vibrato as VibratoOptions) ?? null;
    if ("rotation" in rawFilters) this.rotation = (rawFilters.rotation as RotationOptions) ?? null;
    if ("distortion" in rawFilters)
      this.distortion = (rawFilters.distortion as DistortionOptions) ?? null;
    if ("channelMix" in rawFilters)
      this.channelMix = (rawFilters.channelMix as ChannelMixOptions) ?? null;
    if ("lowPass" in rawFilters) this.lowPass = (rawFilters.lowPass as LowPassOptions) ?? null;
    if ("highpass" in rawFilters || "highPass" in rawFilters) {
      this.highpass = ((rawFilters.highpass ?? rawFilters.highPass) as HighPassOptions) ?? null;
    }
    if ("echo" in rawFilters) this.echo = (rawFilters.echo as EchoOptions) ?? null;
    if ("chorus" in rawFilters) this.chorus = (rawFilters.chorus as ChorusOptions) ?? null;
    if ("compressor" in rawFilters)
      this.compressor = (rawFilters.compressor as CompressorOptions) ?? null;
    if ("reverb" in rawFilters) this.reverb = (rawFilters.reverb as ReverbOptions) ?? null;
    if ("phaser" in rawFilters) this.phaser = (rawFilters.phaser as PhaserOptions) ?? null;
    if ("spatial" in rawFilters) this.spatial = (rawFilters.spatial as SpatialOptions) ?? null;
    if ("flanger" in rawFilters) this.flanger = (rawFilters.flanger as FlangerOptions) ?? null;
    if ("phonograph" in rawFilters)
      this.phonograph = (rawFilters.phonograph as PhonographOptions) ?? null;
    if ("tesseract" in rawFilters)
      this.tesseract = (rawFilters.tesseract as TesseractOptions) ?? null;
  }

  /** Serializes current filter configuration into a plain object. */
  public toJSON(): Record<string, unknown> {
    return {
      volume: this.volume,
      equalizer: this.equalizer,
      karaoke: this.karaoke,
      timescale: this.timescale,
      tremolo: this.tremolo,
      vibrato: this.vibrato,
      rotation: this.rotation,
      distortion: this.distortion,
      channelMix: this.channelMix,
      lowPass: this.lowPass,
      highpass: this.highpass,
      echo: this.echo,
      chorus: this.chorus,
      compressor: this.compressor,
      reverb: this.reverb,
      phaser: this.phaser,
      spatial: this.spatial,
      flanger: this.flanger,
      phonograph: this.phonograph,
      tesseract: this.tesseract,
      pluginFilters: this.pluginFilters,
      activeFilters: [...this.activeFilters],
    };
  }
}
