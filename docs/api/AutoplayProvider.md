---
title: AutoplayProvider API
description: API reference for EchoLink's AutoplayProvider, covering multi-source recommendation queries, history deduplication, requester preservation, and access patterns.
---

# 🧠 AutoplayProvider API

`AutoplayProvider` is EchoLink's built-in recommendation engine, automatically instantiated on every `EchoLink` instance at **`manager.autoplay`**. When playback reaches the end of a queue with `player.autoPlay === true`, `AutoplayProvider` finds and plays a similar track while avoiding recent repeats.

---

## 🔗 Relationship with `EchoLink` & `Player`

- `EchoLink` constructs a single `AutoplayProvider` during initialization (`this.autoplay = new AutoplayProvider(this)`).
- Enable or disable autoplay per guild via `player.setAutoPlay(true)` (or `player.setAutoplay(true)` / `player.autoplay = true`), which emits `"playerAutoPlaySet"` `(player, enabled)`.
- EchoLink invokes `manager.autoplay.handleAutoplay(player, seedTrack)` automatically in two places:
  1. **Natural track conclusion (`EchoLink.handleTrackEnd`)**: When a track ends with `"finished"` or `"loadFailed"`, `player.queue.repeatMode === "off"`, and `player.queue.next()` returns `null`.
  2. **Skipping the final track (`Player.skip`)**: When `player.queue.next()` returns `null` and `player.autoPlay` is `true`, using `currentTrack ?? player.queue.previous[0]` as the seed track.

---

## 🧭 Accessing `AutoplayProvider`

Both approaches return the **exact same `AutoplayProvider` instance** (`===`):

::: code-group

```javascript [JavaScript]
// Approach 1 — Exported EchoLink Instance (Primary Recommended)
const { manager } = require("./manager");
const autoplay = manager.autoplay;

// Approach 2 — Through useEchoLink() Hook (Convenience)
const { useEchoLink } = require("echolink.js");
const echoLinkAutoplay = useEchoLink().autoplay;

console.log(autoplay === echoLinkAutoplay); // true
```

```typescript [TypeScript]
// Approach 1 — Exported EchoLink Instance (Primary Recommended)
import { manager } from "./manager.js";
import type { AutoplayProvider } from "echolink.js";

const autoplay: AutoplayProvider = manager.autoplay;

// Approach 2 — Through useEchoLink() Hook (Convenience)
import { useEchoLink } from "echolink.js";
const echoLinkAutoplay: AutoplayProvider = useEchoLink().autoplay;
```

:::

---

## 🛠️ Public API

### `handleAutoplay(player, previousTrack)`

Resolves a recommended track seeded from `previousTrack` and starts playback on `player`.

- **Parameters:**
  - `player: IPlayer` — Target guild player.
  - `previousTrack: ITrack` — Seed track (must contain `previousTrack.info`; returns `false` otherwise).
- **Returns:** `Promise<boolean>` — `true` if a candidate track was found and played; `false` if no queries could be constructed or no viable track was found.
- **Events Emitted on `EchoLink`:**
  - `"autoPlayed"` `(player, trackToPlay, previousTrack)` after `await player.play(trackToPlay)` succeeds.
  - `"debug"` diagnostics if an individual query fails or no viable candidate exists.

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const { usePlayer, useEchoLink } = require("echolink.js");

const player = usePlayer(guildId) ?? manager.players.get(guildId);
const seed = player?.current ?? player?.queue.previous[0];

if (player && seed) {
  // Approach 1 (Recommended)
  await manager.autoplay.handleAutoplay(player, seed);

  // Approach 2 (Via useEchoLink())
  // await useEchoLink().autoplay.handleAutoplay(player, seed);
}
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import { usePlayer, useEchoLink } from "echolink.js";

const player = usePlayer(guildId) ?? manager.players.get(guildId);
const seed = player?.current ?? player?.queue.previous[0];

if (player && seed) {
  // Approach 1 (Recommended)
  const ok1: boolean = await manager.autoplay.handleAutoplay(player, seed);

  // Approach 2 (Via useEchoLink())
  // const ok2: boolean = await useEchoLink().autoplay.handleAutoplay(player, seed);
}
```

:::

---

## 🔍 Multi-Source Query Pipeline

Before searching, `AutoplayProvider` computes `cleanTitle` by stripping bracketed/parenthesized suffixes (such as `(Official Video)` or `[MV]`), and resolves `cleanDefault` from `manager.options.defaultSearchPlatform` (default `"ytsearch"`, trailing `:` stripped):

| `sourceName` (lowercased) | Query Order Executed Until Viable Results Found |
| :--- | :--- |
| `youtube`, `youtubemusic`, `ytmusic` | 1. `ytrec:<identifier>` (if `identifier`)<br>2. `https://www.youtube.com/watch?v=<identifier>&list=RD<identifier>` (if `identifier`)<br>3. `<cleanDefault>:<cleanTitle> <author>` (if both exist)<br>4. `<cleanDefault>:<rawTitle> <author>` (if `rawTitle !== cleanTitle` & `author`)<br>5. `<cleanDefault>:<author>` (if `author`) |
| `spotify` | 1. `sprec:seed_tracks=<identifier>` (if `identifier`)<br>2. `sprec:<identifier>` (if `identifier`)<br>3. `<cleanDefault>:<cleanTitle> <author>`<br>4. `<cleanDefault>:<author>` |
| `deezer` | 1. `dzrec:<identifier>` (if `identifier`)<br>2. `<cleanDefault>:<cleanTitle> <author>`<br>3. `<cleanDefault>:<author>` |
| `applemusic`, `apple_music` | 1. `amrec:<identifier>` (if `identifier`)<br>2. `<cleanDefault>:<cleanTitle> <author>`<br>3. `<cleanDefault>:<author>` |
| `soundcloud` | 1. `scsearch:<author>` (if `author`)<br>2. `<cleanDefault>:<cleanTitle> <author>` |
| Any other source | 1. `<cleanDefault>:<cleanTitle> <author>`<br>2. `<cleanDefault>:<author>` |

---

## 🧩 Deduplication, Selection & Requester Preservation

- **Track key (`getTrackKey`)**: Normalizes each candidate by `${source}:${identifier}`, falling back to `encoded`, `info.uri`, or `${title}:${author}`.
- **Blocked set**: Blocks `previousTrack`, every track currently in `player.queue.tracks`, and the most recent **25** entries of `player.queue.previous` (`slice(-25)`).
- **Randomization & fallback**: Picks randomly from up to the top **5** unblocked candidates (`viableTracks.slice(0, 5)`). If every returned track was blocked, falls back to the first candidate whose key differs from `previousTrack` (`fallbackCandidate`).
- **Requester propagation**: Preserves `previousTrack.requester ?? previousTrack.userData?.requester ?? { username: "Autoplay", id: "autoplay" }` on both `trackToPlay.userData.requester` and `trackToPlay.requester`.

---

## 🔗 See Also

- **[Smart Autoplay Guide](/features/autoplay.md)** for enabling `player.setAutoPlay(true)` and listening to `autoPlayed`.
- **[Access Hooks](/api/hooks.md)** for hook usage and error handling.
