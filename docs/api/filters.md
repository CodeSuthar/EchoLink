---
title: Filters & Audio Effects API
description: Full reference for EchoLink's Filters class, covering DSP audio transformations, presets, equalizer bands, and commit workflows.
---

# 🎛️ Filters & Audio Effects API

The `Filters` class provides an interface for DSP audio effects, hardware-accelerated transformations, 15-band equalizer curves, and pre-tuned audio presets.

### Accessing Filters

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const { useFilters, usePlayer, useEchoLink } = require("echolink.js");

// 1. Recommended: Through your exported EchoLink instance
const player = manager.players.get(interaction.guildId);
player?.filters.setBassBoost("high");
await player?.setFilters();

// 2. Convenience: Direct Filters hook
const filters = useFilters(interaction.guildId);
filters?.setNightcore(true);
await filters?.apply();

// 3. Convenience: Through useEchoLink().players
const samePlayer = useEchoLink().players.get(interaction.guildId);
samePlayer?.filters.set8D(true);
await samePlayer?.setFilters();
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import { useFilters, usePlayer, useEchoLink, type Filters, type Player } from "echolink.js";

// 1. Recommended: Through your exported EchoLink instance
const player: Player | undefined = manager.players.get(interaction.guildId!);
player?.filters.setBassBoost("high");
await player?.setFilters();

// 2. Convenience: Direct Filters hook
const filters: Filters | undefined = useFilters(interaction.guildId!);
filters?.setNightcore(true);
await filters?.apply();

// 3. Convenience: Through useEchoLink().players
const samePlayer: Player | undefined = useEchoLink().players.get(interaction.guildId!);
samePlayer?.filters.set8D(true);
await samePlayer?.setFilters();
```

:::

After modifying filters, commit them to the audio server using `await filters.apply()` (or `commit()`) or `await player.setFilters()`.

---

## ⚡ Filter Presets

EchoLink provides convenience methods for popular audio configurations:

::: code-group

```javascript [JavaScript]
// Bass Boost: "none" | "low" | "medium" | "high"
player.filters.setBassBoost("high");

// 8D Surround Audio: Binaural rotating stereo panning
player.filters.set8D(true);

// Nightcore: High-tempo, pitch-shifted sound
player.filters.setNightcore(true);

// Vaporwave: Slowed, pitched-down aesthetic
player.filters.setVaporwave(true);

// Commit active filters to the connected audio node
await player.setFilters();
```

```typescript [TypeScript]
// Bass Boost: "none" | "low" | "medium" | "high"
player.filters.setBassBoost("high");

// 8D Surround Audio: Binaural rotating stereo panning
player.filters.set8D(true);

// Nightcore: High-tempo, pitch-shifted sound
player.filters.setNightcore(true);

// Vaporwave: Slowed, pitched-down aesthetic
player.filters.setVaporwave(true);

// Commit active filters to the connected audio node
await player.setFilters();
```

:::

---

## 🏷️ Built-in Named Filters

In addition to helper methods, EchoLink includes named filter definitions in `BUILTIN_FILTERS`. You can enable, disable, or toggle them by name:

::: code-group
```javascript [JavaScript]
// Enable named filter
player.filters.enable("chipmunk");

// Enable multiple filters at once
player.filters.enableMultiple(["8d", "soft"]);

// Toggle filter
player.filters.toggle("nightcore");

// Commit to server
await player.setFilters();
```
```typescript [TypeScript]
// Enable named filter
player.filters.enable("chipmunk");

// Enable multiple filters at once
const filterNames: string[] = ["8d", "soft"];
player.filters.enableMultiple(filterNames);

// Toggle filter
player.filters.toggle("nightcore");

// Commit to server
await player.setFilters();
```
:::

### Supported Built-in Filter Names

| Name | Effect Description |
| :--- | :--- |
| `"8d"` | Binaural rotating audio (0.2 Hz). |
| `"nightcore"` | Speed 1.2x, Pitch 1.2x. |
| `"vaporwave"` | Speed 0.8x, Pitch 0.8x. |
| `"chipmunk"` | Pitch 1.5x, Speed 1.0x. |
| `"darthvader"` | Pitch 0.5x, Speed 1.0x. |
| `"daycore"` | Pitch 0.8x, Speed 0.8x. |
| `"double-time"` / `"doubletime"` | Speed 1.5x, Pitch 1.0x. |
| `"karaoke"` | Vocal attenuation filter. |
| `"soft"` | Reduced high-end frequencies. |
| `"pop"` | Enhanced vocal presence and punch. |
| `"treblebass"` | Scooped mid-range with boosted highs and lows. |
| `"bassboost-low"` | Mild low-end boost. |
| `"bassboost-medium"` | Medium low-end boost. |
| `"bassboost-high"` | Strong low-end boost. |
| `"earrape"` | Extreme gain boost across all bands. |

---

## 🎚️ 15-Band Equalizer

Lavalink and NodeLink feature a 15-band equalizer spanning from 25Hz to 16kHz. Each band's gain ranges from `-0.25` (attenuated) to `1.0` (amplified):

::: code-group
```javascript [JavaScript]
player.filters.setEqualizer([
  { band: 0, gain: 0.25 },  // 25 Hz
  { band: 1, gain: 0.20 },  // 40 Hz
  { band: 2, gain: 0.15 },  // 63 Hz
]);

await player.setFilters();
```
```typescript [TypeScript]
import type { EqualizerBand } from "echolink.js";

const bands: EqualizerBand[] = [
  { band: 0, gain: 0.25 },  // 25 Hz
  { band: 1, gain: 0.20 },  // 40 Hz
  { band: 2, gain: 0.15 },  // 63 Hz
];

player.filters.setEqualizer(bands);
await player.setFilters();
```
:::

### Frequency Bands

| Band | Frequency | Target |
| :---: | :---: | :--- |
| `0` | 25 Hz | Sub-bass rumble |
| `1` | 40 Hz | Deep bass |
| `2` | 63 Hz | Kick drum punch |
| `3` | 100 Hz | Bass warmth |
| `4` | 160 Hz | Low mid-range |
| `5` | 250 Hz | Snare body |
| `6` | 400 Hz | Vocal chest resonance |
| `7` | 630 Hz | Guitar / synth presence |
| `8` | 1 kHz | Vocal clarity |
| `9` | 1.6 kHz | High mid-range |
| `10` | 2.5 kHz | Upper vocal clarity |
| `11` | 4 kHz | Sibilance attack |
| `12` | 6.3 kHz | Cymbals & acoustic snap |
| `13` | 10 kHz | High-frequency sparkle |
| `14` | 16 kHz | Air & ambient frequencies |

---

## 🎛️ Low-Level DSP Setters

You can configure individual DSP components directly:

::: code-group
```javascript [JavaScript]
// Timescale (speed, pitch, rate)
player.filters.setTimescale({ speed: 1.1, pitch: 1.05 });

// Karaoke (level, monoLevel, filterBand, filterWidth)
player.filters.setKaraoke({ level: 1.0, monoLevel: 1.0, filterBand: 220.0, filterWidth: 100.0 });

// Tremolo (amplitude modulation)
player.filters.setTremolo({ frequency: 2.0, depth: 0.5 });

// Vibrato (pitch modulation)
player.filters.setVibrato({ frequency: 2.0, depth: 0.5 });

// LowPass (high-frequency smoothing)
player.filters.setLowPass({ smoothing: 20 });

// HighPass (automatic equalizer approximation on vanilla Lavalink nodes!)
player.filters.setHighPass({ smoothing: 15 });

// Commit changes
await player.setFilters();
```
```typescript [TypeScript]
import type {
  TimescaleOptions,
  KaraokeOptions,
  TremoloOptions,
  VibratoOptions,
  LowPassOptions,
  HighPassOptions,
} from "echolink.js";

// Timescale (speed, pitch, rate)
const timescale: TimescaleOptions = { speed: 1.1, pitch: 1.05 };
player.filters.setTimescale(timescale);

// Karaoke (level, monoLevel, filterBand, filterWidth)
const karaoke: KaraokeOptions = { level: 1.0, monoLevel: 1.0, filterBand: 220.0, filterWidth: 100.0 };
player.filters.setKaraoke(karaoke);

// Tremolo (amplitude modulation)
const tremolo: TremoloOptions = { frequency: 2.0, depth: 0.5 };
player.filters.setTremolo(tremolo);

// Vibrato (pitch modulation)
const vibrato: VibratoOptions = { frequency: 2.0, depth: 0.5 };
player.filters.setVibrato(vibrato);

// LowPass (high-frequency smoothing)
const lowPass: LowPassOptions = { smoothing: 20 };
player.filters.setLowPass(lowPass);

// HighPass (automatic equalizer approximation on vanilla Lavalink nodes!)
const highPass: HighPassOptions = { smoothing: 15 };
player.filters.setHighPass(highPass);

// Commit changes
await player.setFilters();
```
:::

---

## 🧩 Defining Custom Filters

Register reusable custom filters using `addCustomFilter`:

::: code-group

```javascript [JavaScript]
player.filters.addCustomFilter("lofi", {
  timescale: { speed: 0.9, pitch: 0.9 },
  equalizer: [
    { band: 0, gain: 0.2 },
    { band: 13, gain: -0.25 },
    { band: 14, gain: -0.25 },
  ],
});

// Enable and commit
player.filters.enable("lofi");
await player.setFilters();
```

```typescript [TypeScript]
import type { FilterOptions } from "echolink.js";

const lofiFilter: FilterOptions = {
  timescale: { speed: 0.9, pitch: 0.9 },
  equalizer: [
    { band: 0, gain: 0.2 },
    { band: 13, gain: -0.25 },
    { band: 14, gain: -0.25 },
  ],
};

player.filters.addCustomFilter("lofi", lofiFilter);

// Enable and commit
player.filters.enable("lofi");
await player.setFilters();
```

:::

---

## 🧹 Clearing & Resetting

::: code-group
```javascript [JavaScript]
// Clears active filters and resets DSP parameters to flat (`reset()` is an alias for `clear()`)
player.filters.clear();
await player.filters.apply();
```
```typescript [TypeScript]
// Clears active filters and resets DSP parameters to flat
player.filters.clear();
await player.filters.apply();
```
:::

---

## 📋 Complete Filters Properties & Methods

- **Getters & Inspection**: `available` (`string[]`), `enabled` (`string[]`), `active` (`Set<string>`), `list()`, `has(name)`, `isActive(name)`, `exists(name)`, `getFilter(name)`, `Filters.BUILTIN_FILTERS`.
- **Preset & Named Controls**: `enable(name)`, `disable(name)`, `toggle(name)`, `enableMultiple(names)`, `disableMultiple(names)`, `addCustomFilter(name, def)`, `define(name, def)`, `set(name, def)`.
- **Convenience Setters**: `setNightcore(enabled?)`, `setVaporwave(enabled?)`, `set8D(enabled?)`, `setBassBoost(level)`.
- **DSP Setters**: `setEqualizer(bands)`, `setTimescale(opts)`, `setKaraoke(opts)`, `setTremolo(opts)`, `setVibrato(opts)`, `setRotation(opts)`, `setDistortion(opts)`, `setChannelMix(opts)`, `setLowPass(opts)`, `setHighPass(opts)`, `setEcho(opts)`, `setChorus(opts)`, `setCompressor(opts)`, `setReverb(opts)`, `setPhaser(opts)`, `setSpatial(opts)`.
- **Lifecycle & Serialization**: `clear()`, `reset()`, `apply()`, `commit()`, `buildPayload()`, `toJSON()`.
