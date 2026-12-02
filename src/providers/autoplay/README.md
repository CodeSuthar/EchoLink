# EchoLink Autoplay (`AutoplayProvider`)

`AutoplayProvider` (`src/providers/autoplay/AutoplayProvider.ts`) is EchoLink's built-in track recommendation engine. When a player's queue finishes with `autoPlay` enabled (or when `player.skip()` runs on the last track), `AutoplayProvider.handleAutoplay(player, previousTrack)` searches for a similar track across source-specific recommendation endpoints and fallback search queries, avoids repeating recently played or queued tracks, preserves requester metadata, and starts playback automatically.

---

## Architecture & Triggers

1. **Enabling Autoplay on a Player**:
   - Call `player.setAutoPlay(true)` (or `player.setAutoplay(true)` / `player.autoplay = true`).
   - Setting this updates `player.autoPlay` and emits `"playerAutoPlaySet"` on the `Manager` (`(player, enabled)`).
2. **Automatic Invocation Points**:
   - **Natural track conclusion (`Manager.handleTrackEnd`)**: When a track ends with reason `"finished"` or `"loadFailed"`, `repeatMode` is `"off"`, and `player.queue.next()` returns `null`, `Manager` calls `this.autoplay.handleAutoplay(player, current)`. If it returns `false` or throws, `Manager` marks `player.playing = false`, emits `"queueEnd"`, and calls `player.checkIdleState()`.
   - **Skipping when queue is empty (`Player.skip`)**: When `player.queue.next()` returns `null` and `player.autoPlay` is `true`, `Player.skip()` uses `currentTrack ?? player.queue.previous[0]` as the seed and calls `manager.autoplay.handleAutoplay(this, prevTrack)`. If that fails, `player.stop()` is called.
3. **Manager Ownership**:
   - Every `Manager` instantiates `this.autoplay = new AutoplayProvider(this)` in its constructor.

---

## Multi-Source Query Tiers

Queries are constructed from `previousTrack.info` (`sourceName`, `identifier`, `title`, `author`) and `manager.options.defaultSearchPlatform` (default `"ytsearch"`, trailing `:` stripped). Before building fallback title searches, bracketed/parenthesized decorations such as `(Official Video)` or `[MV]` are stripped into `cleanTitle`:

| `sourceName` (lowercased) | Query Order Tried |
| :--- | :--- |
| `youtube`, `youtubemusic`, `ytmusic` | 1. `ytrec:<identifier>` (if `identifier`)<br>2. `https://www.youtube.com/watch?v=<identifier>&list=RD<identifier>` (if `identifier`)<br>3. `<defaultPlatform>:<cleanTitle> <author>` (if both exist)<br>4. `<defaultPlatform>:<rawTitle> <author>` (if `rawTitle !== cleanTitle` and `author` exists)<br>5. `<defaultPlatform>:<author>` (if `author`) |
| `spotify` | 1. `sprec:seed_tracks=<identifier>` (if `identifier`)<br>2. `sprec:<identifier>` (if `identifier`)<br>3. `<defaultPlatform>:<cleanTitle> <author>`<br>4. `<defaultPlatform>:<author>` |
| `deezer` | 1. `dzrec:<identifier>` (if `identifier`)<br>2. `<defaultPlatform>:<cleanTitle> <author>`<br>3. `<defaultPlatform>:<author>` |
| `applemusic`, `apple_music` | 1. `amrec:<identifier>` (if `identifier`)<br>2. `<defaultPlatform>:<cleanTitle> <author>`<br>3. `<defaultPlatform>:<author>` |
| `soundcloud` | 1. `scsearch:<author>` (if `author`)<br>2. `<defaultPlatform>:<cleanTitle> <author>` |
| Any other source | 1. `<defaultPlatform>:<cleanTitle> <author>`<br>2. `<defaultPlatform>:<author>` |

Each query runs through `manager.search(query, requester)` sequentially until viable tracks are found. Query errors emit a `"debug"` event and advance cleanly to the next tier.

---

## Deduplication, Candidate Selection, and Events

- **Track key normalization (`getTrackKey`)**: Identifies tracks by `${source}:${identifier}`, falling back to `encoded`, `info.uri`, or `${title}:${author}` (lowercased).
- **Blocked set**: Combines `previousTrack`, all upcoming `player.queue.tracks`, and the last **25** entries of `player.queue.previous` (`slice(-25)`).
- **Randomization & fallback**: Collects unblocked candidates as `viableTracks` and randomly selects one from the first **5** (`viableTracks.slice(0, 5)`). If all results were blocked, the first candidate whose key differs from `previousTrack` (`fallbackCandidate`) is selected instead.
- **Requester propagation**: Resolves `requester` from `previousTrack.requester ?? previousTrack.userData?.requester ?? { username: "Autoplay", id: "autoplay" }` and assigns it to both `trackToPlay.userData.requester` and `trackToPlay.requester`.
- **Playback & events**: Calls `await player.play(trackToPlay)`, emits `"debug"`, and emits `"autoPlayed"` (`(player, trackToPlay, previousTrack)`).

---

## Usage Examples

### Approach 1: Exported Manager (Recommended)

```js
// autoplay.js
import { manager } from "./manager.js";

export function toggleAutoplay(guildId) {
  const player = manager.players.get(guildId);
  if (!player) return null;

  const nextState = !player.autoPlay;
  player.setAutoPlay(nextState);
  return nextState;
}

// Listening to autoplay events
manager.on("autoPlayed", (player, track, previousTrack) => {
  console.log(
    `[Autoplay] Guild ${player.guildId}: playing "${track.info.title}" after "${previousTrack?.info?.title}"`,
  );
});
```

### Approach 2 — Via `useEchoLink()` or `usePlayer()` (Convenience)

```js
import { useEchoLink, usePlayer } from "echolink.js";

const player = usePlayer(guildId);
if (player) {
  player.setAutoPlay(true);
}

// Access AutoplayProvider via useEchoLink()
const autoplay = useEchoLink().autoplay;
```

---

## NodeLink vs Lavalink Behavior

- **NodeLink**: Native recommendation prefixes such as `ytrec:<id>`, `sprec:...`, `dzrec:<id>`, and `amrec:<id>` are resolved directly by the server on Tier 1 before any search fallback is needed.
- **Lavalink**: If a native recommendation prefix fails or returns no tracks, `AutoplayProvider` catches the query failure or empty result and automatically continues to YouTube Radio (`RD` mix) and platform search fallbacks without crashing.

---

## Troubleshooting

- **Autoplay did not trigger at track end**: Confirm `player.autoPlay` is `true`, `player.queue.repeatMode` is `"off"`, `previousTrack.info` exists, and at least one query tier yields results from `manager.search()`.
- **YouTube/Spotify recommendations fail on Lavalink**: Make sure `options.defaultSearchPlatform` points to an enabled search source on your node so Tier 2/fallback text searches succeed.
