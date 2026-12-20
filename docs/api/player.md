---
title: Player API
description: Complete API reference for the Player class, controlling per-guild playback, voice connections, and feature extensions.
---

# 🎵 Player API

The `Player` class manages audio playback, voice state connections, queue synchronization, DSP audio filters, and feature integrations for an individual Discord guild.

---

## 🔗 Accessing a Player

Every supported access pattern returns the **exact same `Player` instance**:

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const { usePlayer, usePlayerManager, useEchoLink } = require("echolink.js");

// 1. Recommended: Through your exported EchoLink instance (or manager.players)
const directPlayer = manager.players.get(interaction.guildId);
await directPlayer?.pause();

// 2. Convenience: Direct Player hook (or usePlayerManager().get(guildId))
const player = usePlayer(interaction.guildId);
const fromPmHook = usePlayerManager().get(interaction.guildId);
await player?.pause();

// 3. Convenience: Through useEchoLink().players
const samePlayer = useEchoLink().players.get(interaction.guildId);
await samePlayer?.pause();
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import {
  usePlayer,
  usePlayerManager,
  useEchoLink,
  type EchoLink,
  type Player,
} from "echolink.js";

// 1. Recommended: Through your exported EchoLink instance (or manager.players)
const directPlayer: Player | undefined = manager.players.get(interaction.guildId!);
await directPlayer?.pause();

// 2. Convenience: Direct Player hook (or usePlayerManager().get(guildId))
const player: Player | undefined = usePlayer(interaction.guildId!);
const fromPmHook: Player | undefined = usePlayerManager().get(interaction.guildId!);
await player?.pause();

// 3. Convenience: Through useEchoLink().players
const activeEchoLink: EchoLink = useEchoLink();
const samePlayer: Player | undefined = activeEchoLink.players.get(interaction.guildId!);
await samePlayer?.pause();
```

:::

---

## 🔑 Properties

| Property | Type | Description |
| :--- | :--- | :--- |
| `manager` | `IManager` | Reference to the owning `Manager` (`EchoLink`) instance. |
| `guildId` | `string` | The ID of the Discord guild this player belongs to. |
| `node` | `Node` | The audio node handling audio streaming for this player. |
| `queue` | `Queue` | The guild's track queue instance. |
| `filters` | `Filters` | The audio DSP filter and equalizer manager. |
| `voice` | `Voice` | Voice connection state and session controller. |
| `state` | `PlayerState` | Lifecycle state (`"CONNECTED" \| "CONNECTING" \| "DISCONNECTED" \| "DESTROYED"`). |
| `voiceChannelId` | `string \| null` | Active Discord voice channel ID. |
| `textChannelId` | `string \| null` | Bound Discord text channel ID. |
| `playing` | `boolean` | `true` if audio is currently streaming (and not paused). |
| `paused` | `boolean` | `true` if audio playback is currently paused. |
| `volume` | `number` | Current audio volume (default: `100`). |
| `position` | `number` | Current playback position in milliseconds. |
| `ping` | `number` | Node WebSocket latency in milliseconds. |
| `connected` | `boolean` | Whether the player is currently connected to a voice channel. |
| `isIdle` | `boolean` | Whether the player is idle (not playing and queue empty). |
| `isEmpty` | `boolean` | Whether the voice channel has no human members remaining. |
| `pausedByEmpty` | `boolean` | Whether playback was paused due to an empty voice channel. |
| `manuallyPaused` | `boolean` | Whether playback was explicitly paused by a user/command. |
| `fairPlay` | `boolean` | Whether FairPlay round-robin queue interleaving is active. |
| `crossfade` | `CrossfadeState` | Current Crossfade configuration, backend mode, and preloaded `nextTrack` state. |
| `tapeUp` | `TapeDirectionState` | Current Tape Up (spin-up) configuration and backend execution mode. |
| `tapeDown` | `TapeDirectionState` | Current Tape Down (spin-down) configuration and backend execution mode. |
| `autoPlay` / `autoplay` | `boolean` | Whether automatic track recommendation is active. |
| `autoLeave` | `boolean` | Alias for `autoDestroyOnIdle`. |
| `autoDestroyOnIdle` | `boolean` | Auto-destroys player after idle timeout. |
| `idleTimeout` | `number` | Inactivity destruction delay in ms (default: `180000`). |
| `autoDestroyOnEmpty` | `boolean` | Auto-destroys player after empty timeout. |
| `emptyTimeout` | `number` | Deserted channel destruction delay in ms (default: `180000`). |
| `pauseOnEmpty` | `boolean` | Auto-pauses when voice channel is deserted. |
| `resumeOnJoin` | `boolean` | Auto-resumes when listeners rejoin voice channel. |
| `includeBots` | `boolean` | Whether other bots (excluding self) count toward voice channel occupancy (default: `false`). |
| `selfDeaf` | `boolean` | Auto self-deafens on voice channel join. |
| `selfMute` | `boolean` | Auto self-mutes on voice channel join. |
| `current` | `Track \| null` | Getter shortcut for `player.queue.current`. |
| `previous` | `Track[]` | History list of previously played tracks (`player.queue.previous`). |
| `loop` | `RepeatMode` | Current repeat setting (`"off" \| "track" \| "queue"`). |
| `guild` | `Guild \| null` | Auto-resolved Discord Guild instance (if client provided). |
| `voiceChannel` | `VoiceChannel \| null` | Auto-resolved Discord VoiceChannel instance. |
| `textChannel` | `TextChannel \| null` | Auto-resolved Discord TextChannel instance. |
| `data` / `customData` | `Record<string, unknown>` | Custom user metadata attached to the player. |
| `idleTimerRemaining` | `number \| null` | Remaining ms until idle destruction, or `null`. |
| `emptyTimerRemaining` | `number \| null` | Remaining ms until empty-channel destruction, or `null`. |

---

## 🛠️ Methods

### `connect()`
Connects to the configured voice channel.

::: code-group

```javascript [JavaScript]
await player.connect();
```

```typescript [TypeScript]
await player.connect();
```

:::

---

### `reconnect()`
Reconnects to the voice channel, refreshing gateway sessions and audio state.

::: code-group

```javascript [JavaScript]
await player.reconnect();
```

```typescript [TypeScript]
await player.reconnect();
```

:::

---

### `disconnect()`
Leaves the Discord voice channel and resets voice state credentials.

::: code-group

```javascript [JavaScript]
await player.disconnect();
```

```typescript [TypeScript]
await player.disconnect();
```

:::

---

### `setVoiceChannelId(channelId)` / `setTextChannelId(channelId)` / `connect(options?)`
Updates voice or text channel bindings and moves or connects the voice session.

::: code-group

```javascript [JavaScript]
player.setVoiceChannelId("987654321098765432");
await player.connect();
```

```typescript [TypeScript]
player.setVoiceChannelId("987654321098765432");
await player.connect();
```

:::

---

### `setOptions(options)`
Dynamically modifies player automation and lifecycle options at runtime without recreation.

::: code-group

```javascript [JavaScript]
player.setOptions({
  idleTimeout: 300000, // 5 minutes
  pauseOnEmpty: false,
});
```

```typescript [TypeScript]
import type { PlayerLifecycleOptions } from "echolink.js";

const options: Partial<PlayerLifecycleOptions> = {
  idleTimeout: 300000, // 5 minutes
  pauseOnEmpty: false,
};
player.setOptions(options);
```

:::

---

### `play(track, options)`
Starts playing the current track or a specified track. If `UnresolvedTrack` instances are passed, they are automatically resolved before streaming begins.

::: code-group

```javascript [JavaScript]
// Play next track in queue
await player.play();

// Play specific track with custom start offset and volume
await player.play(track, {
  startTime: 30000, // start at 30 seconds
  volume: 85,
});
```

```typescript [TypeScript]
import type { Track, PlayOptions } from "echolink.js";

// Play next track in queue
await player.play();

// Play specific track with custom start offset and volume
const options: PlayOptions = {
  startTime: 30000, // start at 30 seconds
  volume: 85,
};
await player.play(track, options);
```

:::

#### `PlayOptions`

| Option | Type | Description |
| :--- | :--- | :--- |
| `startTime` | `number` | Millisecond offset to begin playback at. |
| `endTime` | `number` | Millisecond offset to end playback at. |
| `volume` | `number` | Playback volume override (0–1000). |
| `paused` | `boolean` | Whether to start playback in a paused state. |
| `noReplace` | `boolean` | If `true`, playback will not interrupt an already playing track. |

---

### `pause(pause = true, reason = "manual")`
Pauses or resumes playback. Passing `true` pauses, `false` resumes.

::: code-group

```javascript [JavaScript]
await player.pause(true); // Pause
```

```typescript [TypeScript]
await player.pause(true); // Pause
```

:::

---

### `resume(reason = "manual")`
Resumes audio playback (convenience wrapper for `player.pause(false)`).

::: code-group

```javascript [JavaScript]
await player.resume();
```

```typescript [TypeScript]
await player.resume();
```

:::

---

### `stop(clearQueue = true)`
Stops the currently playing track. If `clearQueue` is `true`, all upcoming tracks are cleared as well.

::: code-group

```javascript [JavaScript]
await player.stop(true);
```

```typescript [TypeScript]
await player.stop(true);
```

:::

---

### `skip(position)`
Skips the current track or skips to a specific position in the queue.

::: code-group

```javascript [JavaScript]
// Skip current track
await player.skip();

// Skip to track at index 3
await player.skip(3);
```

```typescript [TypeScript]
// Skip current track
await player.skip();

// Skip to track at index 3
await player.skip(3);
```

:::

---

### `seek(position)`
Jumps to a specific millisecond position within the currently playing track.

::: code-group

```javascript [JavaScript]
// Seek to 1 minute 30 seconds
await player.seek(90000);
```

```typescript [TypeScript]
// Seek to 1 minute 30 seconds
await player.seek(90000);
```

:::

---

### `forward(ms)`
Fast-forwards current track position by a given millisecond offset.

::: code-group

```javascript [JavaScript]
await player.forward(10000); // Forward 10 seconds
```

```typescript [TypeScript]
await player.forward(10000); // Forward 10 seconds
```

:::

---

### `rewind(ms)`
Rewinds current track position backwards by a given millisecond offset.

::: code-group

```javascript [JavaScript]
await player.rewind(10000); // Rewind 10 seconds
```

```typescript [TypeScript]
await player.rewind(10000); // Rewind 10 seconds
```

:::

---

### `replay()`
Replays the current track from position 0.

::: code-group

```javascript [JavaScript]
await player.replay();
```

```typescript [TypeScript]
await player.replay();
```

:::

---

### `restart()`
Restarts playback of the current track from the beginning.

::: code-group

```javascript [JavaScript]
await player.restart();
```

```typescript [TypeScript]
await player.restart();
```

:::

---

### `back()`
Plays the most recently played track from `previous` history.

::: code-group

```javascript [JavaScript]
await player.back();
```

```typescript [TypeScript]
await player.back();
```

:::

---

### `setVolume(volume)`
Adjusts the player volume level (0 to 1000). 100 represents 100% standard volume.

::: code-group

```javascript [JavaScript]
await player.setVolume(120);
```

```typescript [TypeScript]
await player.setVolume(120);
```

:::

---

### `setRepeatMode(mode)`
Configures the repeat mode for playback:
- `"off"`: Normal linear playback.
- `"track"`: Continuously replays the current song.
- `"queue"`: Automatically pushes finished songs back to the end of the queue.

::: code-group

```javascript [JavaScript]
player.setRepeatMode("queue");
```

```typescript [TypeScript]
import type { RepeatMode } from "echolink.js";

const mode: RepeatMode = "queue";
player.setRepeatMode(mode);
```

:::

---

### `shuffle()`
Randomizes upcoming tracks in the queue.

::: code-group

```javascript [JavaScript]
player.shuffle();
```

```typescript [TypeScript]
player.shuffle();
```

:::

---

### `setAutoPlay(enable = true)`
Toggles smart autoplay recommendations when the queue ends.

::: code-group

```javascript [JavaScript]
player.setAutoPlay(true);
```

```typescript [TypeScript]
player.setAutoPlay(true);
```

:::

---

### `setFairPlay(enabled = true, options)`
Toggles FairPlay persistent round-robin queue distribution.

::: code-group

```javascript [JavaScript]
player.setFairPlay(true);
```

```typescript [TypeScript]
player.setFairPlay(true);
```

:::

---

### `reorganizeFairPlay(options)`
Reorganizes current upcoming tracks into round-robin order without keeping persistent mode active.

::: code-group

```javascript [JavaScript]
player.reorganizeFairPlay();
```

```typescript [TypeScript]
player.reorganizeFairPlay();
```

:::

---

### `setFilters(filters)`
Commits active audio filters and equalizer settings to the audio node.

::: code-group

```javascript [JavaScript]
player.filters.setBassBoost("high");
await player.setFilters();
```

```typescript [TypeScript]
player.filters.setBassBoost("high");
await player.setFilters();
```

:::

---

### Crossfade, Tape Up & Tape Down

EchoLink manages **Crossfade**, **Tape Up**, and **Tape Down** automatically based on the connected audio server's capabilities (`node.isNodeLink` / `node.capabilities`):

- **NodeLink (Primary Native Backend):**
  - **Crossfade:** Sends native `crossfade` and `nextTrack` payloads via `PATCH /v4/sessions/{id}/players/{guildId}` so NodeLink mixes both PCM streams simultaneously through its `CrossfadeController` and keeps `nextTrack` synchronized with queue changes.
  - **Tape Up & Tape Down:** Sends native `fading` (`type: "tape"`) payloads so NodeLink's in-stream `TapeTransformer` executes smooth cubic Hermite resampling ramps on `pause`, `resume`, and optional lifecycle triggers (`trackStart`, `trackEnd`, `trackStop`, `seek`).
- **Standard Lavalink v4 (Fallback Backend):**
  - **Crossfade:** Standard Lavalink supports only one active track per guild (`track`), with no `nextTrack`, `crossfade`, or dual-stream mixing. EchoLink falls back to a sequential volume fade-out before track end and volume fade-in on the next track while preserving `player.volume`.
  - **Tape Up & Tape Down:** Standard Lavalink lacks `fading` / `TapeTransformer`, so EchoLink falls back to stepped `filters.timescale` updates while preserving unrelated active filters and baseline timescale presets.

#### `setCrossfade(options)` / `enableCrossfade(options?)` / `disableCrossfade()`
Configures, enables, or disables Crossfade transitions.

::: code-group

```javascript [JavaScript]
await player.enableCrossfade({
  duration: 5000,
  curve: "sinusoidal", // "linear" | "sine" | "sinusoidal" | "scurve" | "exponential" | "logarithmic"
  mode: "preload",     // NodeLink only: "preload" | "stream" | "smart"
});

// Disable while preserving configured duration and curve
await player.disableCrossfade();
```

```typescript [TypeScript]
import type { CrossfadeOptions } from "echolink.js";

const options: CrossfadeOptions = {
  enabled: true,
  duration: 5000,
  curve: "sinusoidal",
  mode: "preload",
};

await player.setCrossfade(options);
await player.disableCrossfade();
```

:::

> [!NOTE]
> - On NodeLink, `crossfade` is attached when a track stream starts; if enabled mid-track on a player that started with Crossfade disabled, the first overlap applies starting on the next track transition.
> - Live streams without finite duration (`isStream: true`) skip preloading and pre-end transitions on both NodeLink and Lavalink.
> - NodeLink's REST crossfade validator normalizes non-sinusoidal curves other than `"linear"` and `"sine"` to `"sinusoidal"`.

#### `setTapeUp(options)` / `setTapeDown(options)` / `setTape(options)`
Configures **Tape Up** (spin-up on resume/start/seek) and **Tape Down** (spin-down on pause/stop/end) independently or together.

::: code-group

```javascript [JavaScript]
// Configure Tape Down (pause) and Tape Up (resume) separately
await player.enableTapeDown({ duration: 500, curve: "sinusoidal", onPause: true });
await player.enableTapeUp({ duration: 600, curve: "sinusoidal", onResume: true });

// Or configure both together
await player.setTape({
  enabled: true,
  duration: 500,
  curve: "linear",
});

await player.disableTapeDown();
await player.disableTapeUp();
```

```typescript [TypeScript]
await player.enableTapeDown({ duration: 500, curve: "sinusoidal", onPause: true });
await player.enableTapeUp({ duration: 600, curve: "sinusoidal", onResume: true });

await player.setTape({
  enabled: true,
  duration: 500,
  curve: "linear",
});
```

:::

#### `getEffectsState()`
Reads the full runtime snapshot for Crossfade, Tape Up, Tape Down, active execution phase, backend capabilities, and any backend-specific limitations.

::: code-group

```javascript [JavaScript]
const state = player.getEffectsState();
console.log(state.backend, state.phase, state.crossfade.executionMode, state.limitations);
```

```typescript [TypeScript]
import type { PlayerEffectsState } from "echolink.js";

const state: PlayerEffectsState = player.getEffectsState();
console.log(state.backend, state.phase, state.crossfade.executionMode, state.limitations);
```

:::

---

### `getLyrics(lang)`
Retrieves time-stamped, synchronized lyrics for the currently playing track via NodeLink or LRCLIB.

::: code-group

```javascript [JavaScript]
const lyrics = await player.getLyrics();
if (lyrics) {
  console.log(`Lyrics by ${lyrics.artist}`);
}
```

```typescript [TypeScript]
import type { LyricsResult } from "echolink.js";

const lyrics: LyricsResult | null = await player.getLyrics();
if (lyrics) {
  console.log(`Lyrics by ${lyrics.artist}`);
}
```

:::

---

### `setSponsorBlock(categories)`
Configures automated segment skipping using SponsorBlock:

::: code-group

```javascript [JavaScript]
await player.setSponsorBlock(["sponsor", "intro", "outro", "music_offtopic"]);
```

```typescript [TypeScript]
import type { SponsorBlockCategory } from "echolink.js";

const categories: SponsorBlockCategory[] = ["sponsor", "intro", "outro", "music_offtopic"];
await player.setSponsorBlock(categories);
```

:::

---

### `changeNode(targetNode)`
Migrates the player to a different connected audio node seamlessly.

::: code-group

```javascript [JavaScript]
const backupNode = echolink.nodes.get("Backup-Node");
if (backupNode) {
  await player.changeNode(backupNode);
}
```

```typescript [TypeScript]
import type { Node } from "echolink.js";

const backupNode: Node | undefined = echolink.nodes.get("Backup-Node");
if (backupNode) {
  await player.changeNode(backupNode);
}
```

:::

---

### `destroy(reason = "manual")`
Destroys the player, frees audio node resources, and disconnects from voice.

::: code-group

```javascript [JavaScript]
await player.destroy();
```

```typescript [TypeScript]
await player.destroy();
```

:::

---

### Additional Utility & Feature Methods

| Method | Signature | Return Type | Description |
| :--- | :--- | :--- | :--- |
| `search` | `search(query, requester?)` | `Promise<SearchResult>` | Convenience delegator to `player.manager.search(query, requester)`. |
| `toggleMute` | `toggleMute()` | `Promise<this>` | Toggles `selfMute` and re-dispatches OP 4 voice state update. |
| `toggleDeaf` | `toggleDeaf()` | `Promise<this>` | Toggles `selfDeaf` and re-dispatches OP 4 voice state update. |
| `setVoiceChannelId` | `setVoiceChannelId(id)` | `this` | Updates `player.voiceChannelId`, clears stale occupancy cache, and re-evaluates. |
| `setTextChannelId` | `setTextChannelId(id)` | `this` | Updates `player.textChannelId` cleanly using raw Discord channel IDs. |
| `set` | `set(key, value)` | `this` | Stores custom per-player metadata in `player.data`. |
| `get` | `get<T>(key)` | `T \| undefined` | Reads custom metadata by key. |
| `delete` | `delete(key)` | `boolean` | Removes a metadata key from `player.data`. |
| `loadChapters` | `loadChapters(encodedTrack?)` | `Promise<ChapterItem[]>` | **NodeLink only:** Fetches embedded chapter timestamps for the track. |
| `subscribeLyrics` | `subscribeLyrics()` | `Promise<void>` | Starts real-time synchronized `lyricsLine` emissions for the active track. |
| `mixer` | `AudioMixer` property | `AudioMixer` | **NodeLink only:** Adds, updates volume (`0..1`), lists, and removes audio mix layers. |
| `voice.createReceiver` | `voice.createReceiver(opts?)` | `VoiceReceiver` | **NodeLink only:** Opens binary WebSocket relay to receive user audio frames (`opus`/`ogg`/`pcm_s16le`). |
| `updateVoiceChannelOccupancy` | `updateVoiceChannelOccupancy(countOrOpts?)` | `Promise<void> \| void` | Evaluates channel human occupancy and triggers pause/resume/empty timers. |
