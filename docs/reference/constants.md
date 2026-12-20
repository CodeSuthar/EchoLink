---
title: Constants & Protocols Reference
description: Package constants, internal defaults, DSP filter presets, and search protocol mappings for EchoLink.
---

# ⚙️ Constants & Protocols Reference

This page provides an exhaustive directory of all constants, default configuration dictionaries, built-in filter presets, and protocol mappings exported by `echolink`.

---

## 📋 Constants Quick Directory

| Constant | Type | Description |
| :--- | :--- | :--- |
| [`LIBRARY_NAME`](#library-metadata) | `string` | Display name of the library (`"EchoLink"`). |
| [`LIBRARY_VERSION`](#library-metadata) | `string` | Current package semver release (`"1.1.0"`). |
| [`DEFAULT_PROTOCOL_VERSION`](#library-metadata) | `string` | Default audio server protocol version (`"v4"`). |
| [`DEFAULT_USER_AGENT`](#library-metadata) | `string` | HTTP User-Agent header string sent during REST operations. |
| [`DEFAULT_PLAYER_LIFECYCLE_OPTIONS`](#default-player-lifecycle-options) | `Required<PlayerLifecycleOptions>` | Canonical default values for idle, empty, and disconnect timers. |
| [`FILTER_PRESETS`](#builtin-audio-filter-presets) | `Record<string, FilterOptions>` | Preconfigured DSP filter presets (8D, Nightcore, Vaporwave, Warm, Vocal, etc.). |
| [`DEFAULT_SEARCH_PLATFORMS`](#search-platforms-protocol-aliases) | `Record<string, string>` | Comprehensive mapping table from user-friendly alias to protocol prefix. |
| [`resolveSearchIdentifier`](#resolvesearchidentifier) | `Function` | Query normalizer mapping queries and sources to server search prefixes. |

---

## 🏷️ Library Metadata

Exported foundational constants providing library identifiers and HTTP headers.

::: code-group

```javascript [JavaScript]
const { 
  LIBRARY_NAME, 
  LIBRARY_VERSION, 
  DEFAULT_PROTOCOL_VERSION, 
  DEFAULT_USER_AGENT 
} = require("echolink.js");

console.log(`${LIBRARY_NAME} v${LIBRARY_VERSION} (Protocol: ${DEFAULT_PROTOCOL_VERSION})`);
// Output: EchoLink v1.1.0 (Protocol: v4)
```

```typescript [TypeScript]
import { 
  LIBRARY_NAME, 
  LIBRARY_VERSION, 
  DEFAULT_PROTOCOL_VERSION, 
  DEFAULT_USER_AGENT 
} from "echolink.js";

console.log(`${LIBRARY_NAME} v${LIBRARY_VERSION} (Protocol: ${DEFAULT_PROTOCOL_VERSION})`);
// Output: EchoLink v1.1.0 (Protocol: v4)
```

:::

### Values

```typescript
export const LIBRARY_NAME = "EchoLink";
export const LIBRARY_VERSION = "1.1.0";
export const LIBRARY_DESCRIPTION =
  "EchoLink is an ultra-fast, beginner-friendly audio client for NodeLink and Lavalink, built to make music in your Discord bot effortless from day one.";
export const DEFAULT_PROTOCOL_VERSION = "v4";
export const DEFAULT_USER_AGENT = `${LIBRARY_NAME}/${LIBRARY_VERSION} (NodeLink & Lavalink Compatible Client)`;
```

---

## ⏱️ Default Player Lifecycle Options

EchoLink implements an automated lifecycle system that safely cleans up idle players, pauses playback when voice channels empty, and disconnects after configurable grace periods.

The internal baseline defaults are exported as `DEFAULT_PLAYER_LIFECYCLE_OPTIONS`:

```typescript
export const DEFAULT_PLAYER_LIFECYCLE_OPTIONS: Required<PlayerLifecycleOptions> = {
  autoDestroyOnIdle: true,
  idleTimeout: 180000,       // 3 minutes (180,000 ms)
  autoDestroyOnEmpty: true,
  emptyTimeout: 180000,      // 3 minutes (180,000 ms)
  pauseOnEmpty: true,
  resumeOnJoin: true,
  includeBots: false,
  selfMute: false,
  selfDeaf: true,
};
```

### Configuration Priority Cascade

When resolving lifecycle settings for a player, EchoLink uses a three-tier cascade:

$$\text{Player Options} \longrightarrow \text{Manager Options} \longrightarrow \text{DEFAULT\_PLAYER\_LIFECYCLE\_OPTIONS}$$

1. **Player-Level Options**: Explicit options passed to `manager.create({ ... })` take highest precedence. Explicit `false` values are strictly respected.
2. **EchoLink-Level Options**: Options passed to `new EchoLink({ ... })` act as guild-wide defaults.
3. **EchoLink Internal Defaults**: `DEFAULT_PLAYER_LIFECYCLE_OPTIONS` serves as the fallback.

---

## 🎛️ Built-in Audio Filter Presets

Exported via `FILTER_PRESETS`. These presets can be inspected directly or applied to any active player via `player.filters.enable(presetName)`.

::: code-group

```javascript [JavaScript]
const { FILTER_PRESETS } = require("echolink.js");

// Inspect Nightcore filter parameters
console.log(FILTER_PRESETS.nightcore);
// Output: { timescale: { speed: 1.25, pitch: 1.3, rate: 1.0 } }
```

```typescript [TypeScript]
import { FILTER_PRESETS, type FilterOptions } from "echolink.js";

// Inspect Nightcore filter parameters
const nightcoreConfig: FilterOptions = FILTER_PRESETS.nightcore;
console.log(nightcoreConfig);
// Output: { timescale: { speed: 1.2, pitch: 1.2, rate: 1.0 } }
```

:::

### Presets Directory

| Preset Name | Applied Effect | Primary Parameters |
| :--- | :--- | :--- |
| `"8d"` | Rotation | `rotationHz: 0.2` (Binaural stereo panning) |
| `"nightcore"` | Timescale | `speed: 1.2, pitch: 1.2, rate: 1.0` |
| `"vaporwave"` | Timescale | `speed: 0.8, pitch: 0.8, rate: 1.0` |
| `"chipmunk"` | Timescale | `speed: 1.0, pitch: 1.5, rate: 1.0` |
| `"darthvader"` | Timescale | `speed: 1.0, pitch: 0.5, rate: 1.0` |
| `"daycore"` | Timescale | `speed: 0.8, pitch: 0.8, rate: 1.0` |
| `"doubletime"` | Timescale | `speed: 1.5, pitch: 1.0, rate: 1.0` (also `"double-time"`) |
| `"karaoke"` | Karaoke | `level: 1.0, monoLevel: 1.0, filterBand: 220.0, filterWidth: 100.0` |
| `"soft"` | Equalizer | 15-band EQ with high frequencies attenuated by -0.25 |
| `"pop"` | Equalizer | Boosted vocal presence (bands 5–9) with subdued sub-bass |
| `"treblebass"` | Equalizer | V-curve with boosted low-bass and high-treble, scooped mids |
| `"bassboost-low"` | Equalizer | Mild low-shelf boost (+0.2 gain on sub-bass) |
| `"bassboost-medium"` | Equalizer | Medium low-shelf boost (+0.4 gain on sub-bass) |
| `"bassboost-high"` | Equalizer | Heavy low-shelf boost (+0.7 gain on sub-bass) |
| `"television"` | Equalizer | Radio/telephone bandpass simulation (bands 0-3 & 10-14 cut) |

---

## 🔍 Search Platforms & Protocol Aliases

Exported via `DEFAULT_SEARCH_PLATFORMS`. Provides bidirectional resolution between user-friendly platform names and internal Lavalink / NodeLink search prefixes.

### Protocol Mapping Table

| User-Friendly Alias | Resolved Protocol Prefix | Target Platform / Engine |
| :--- | :--- | :--- |
| `youtube music`, `youtubemusic`, `ytm`, `ytmusic` | `ytmsearch:` | YouTube Music |
| `youtube`, `yt` | `ytsearch:` | YouTube Standard Search |
| `ytrec` | `ytrec:` | YouTube Recommendations |
| `soundcloud`, `sc` | `scsearch:` | SoundCloud |
| `spotify`, `sp` | `spsearch:` | Spotify (via NodeLink or Lavalink plugin) |
| `sprec`, `spsuggestion` | `sprec:` | Spotify Recommendations |
| `apple music`, `applemusic`, `apple`, `am` | `amsearch:` | Apple Music |
| `amrec` | `amrec:` | Apple Music Recommendations |
| `deezer`, `dz` | `dzsearch:` | Deezer |
| `dzisrc`, `dzrec` | `dzisrc:`, `dzrec:` | Deezer ISRC & Recommendations |
| `yandex music`, `yandexmusic`, `ymsearch` | `ymsearch:` | Yandex Music |
| `jiosaavn`, `js` | `jssearch:` | JioSaavn |
| `bandcamp`, `bc` | `bcsearch:` | Bandcamp |
| `audiomack`, `adm` | `admsearch:` | Audiomack |
| `tidal`, `td` | `tdsearch:` | Tidal |
| `vkmusic`, `vk` | `vksearch:` | VKontakte Music |
| `pandora`, `pd` | `pdsearch:` | Pandora |
| `qobuz`, `qb` | `qbsearch:` | Qobuz |
| `anghami`, `ag` | `agsearch:` | Anghami |
| `bilibili`, `bsearch` | `bilibili:` | Bilibili |
| `nicovideo`, `nvsearch` | `nicovideo:` | Nico Nico Douga |
| `flowery`, `flowerytts`, `ftts` | `ftts:` | Flowery TTS Voice Engine |
| `google-tts`, `googletts`, `gtts` | `gtts:` | Google Translate TTS |
| `piper`, `pipertts` | `pipertts:` | Local Neural Piper TTS |
| `local` | `local:` | Local filesystem paths |

---

## `resolveSearchIdentifier()`

A helper function that resolves user queries, raw URLs, and explicit search platforms into a fully qualified NodeLink / Lavalink protocol query string.

### Signature

```typescript
function resolveSearchIdentifier(
  query: string,
  explicitSource?: string,
  defaultPlatform = "ytsearch",
  customPlatforms?: Record<string, string>
): string
```

### Usage Examples

::: code-group

```javascript [JavaScript]
const { resolveSearchIdentifier } = require("echolink.js");

// 1. Direct URLs pass through untouched
resolveSearchIdentifier("https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT");
// -> "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT"

// 2. Query with alias prefix
resolveSearchIdentifier("youtubemusic:Never Gonna Give You Up");
// -> "ytmsearch:Never Gonna Give You Up"

// 3. Plain text query with default platform fallback
resolveSearchIdentifier("Interstellar Main Theme", undefined, "spsearch");
// -> "spsearch:Interstellar Main Theme"
```

```typescript [TypeScript]
import { resolveSearchIdentifier } from "echolink.js";

// 1. Direct URLs pass through untouched
const url = resolveSearchIdentifier("https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT");
// -> "https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT"

// 2. Query with alias prefix
const query = resolveSearchIdentifier("youtubemusic:Never Gonna Give You Up");
// -> "ytmsearch:Never Gonna Give You Up"

// 3. Plain text query with default platform fallback
const custom = resolveSearchIdentifier("Interstellar Main Theme", undefined, "spsearch");
// -> "spsearch:Interstellar Main Theme"
```

:::
