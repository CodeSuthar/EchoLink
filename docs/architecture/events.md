---
title: Events & Lifecycle
description: Directory of all EchoLink events emitted across nodes, players, queues, tracks, and audio processors.
---

# 📡 Events & Lifecycle

EchoLink extends `TypedEmitter`, consolidating and dispatching events across the audio pipeline. You can attach listeners directly to the master `EchoLink` instance.

::: code-group

```javascript [JavaScript]
const { EchoLink } = require("echolink.js");

echolink.on("trackStart", (player, track) => {
  client.channels.cache.get(player.textChannelId)?.send(`🎶 Now playing **${track.title}**`);
});

echolink.on("playerEmpty", (player) => {
  client.channels.cache.get(player.textChannelId)?.send("⏸️ Voice channel is empty, playback paused.");
});
```

```typescript [TypeScript]
import type { Player, Track } from "echolink.js";

echolink.on("trackStart", (player: Player, track: Track) => {
  const ch = player.textChannelId ? client.channels.cache.get(player.textChannelId) : null;
  if (ch?.isTextBased()) ch.send(`🎶 Now playing **${track.title}**`);
});

echolink.on("playerEmpty", (player: Player) => {
  const ch = player.textChannelId ? client.channels.cache.get(player.textChannelId) : null;
  if (ch?.isTextBased()) ch.send("⏸️ Voice channel is empty, playback paused.");
});
```

:::

---

## 🧭 Event Flow Overview

```mermaid
sequenceDiagram
    participant Bot as Discord Bot
    participant EL as EchoLink Manager
    participant N as Audio Node
    participant P as Player

    N->>EL: nodeConnect
    EL->>Bot: emit nodeConnect

    Bot->>EL: createPlayer
    EL->>Bot: emit playerCreate

    P->>EL: trackStart
    EL->>Bot: emit trackStart

    P->>EL: trackEnd
    EL->>Bot: emit trackEnd

    P->>EL: queueEnd
    EL->>Bot: emit queueEnd
```

---

## 🖧 Node Lifecycle Events

### `nodeConnect`
Fired when an audio node successfully establishes a WebSocket connection and passes authorization.

::: code-group
```javascript [JavaScript]
echolink.on("nodeConnect", (node) => {
  console.log(`[Node] Connected to ${node.identifier} (${node.isNodeLink ? "NodeLink" : "Lavalink"})`);
});
```
```typescript [TypeScript]
import type { Node } from "echolink.js";

echolink.on("nodeConnect", (node: Node) => {
  console.log(`[Node] Connected to ${node.identifier} (${node.isNodeLink ? "NodeLink" : "Lavalink"})`);
});
```
:::

### `nodeDisconnect`
Fired when an audio node connection closes.

::: code-group
```javascript [JavaScript]
echolink.on("nodeDisconnect", (node, code, reason) => {
  console.warn(`[Node] Disconnected from ${node.identifier}: [${code}] ${reason}`);
});
```
```typescript [TypeScript]
import type { Node } from "echolink.js";

echolink.on("nodeDisconnect", (node: Node, code?: number, reason?: string) => {
  console.warn(`[Node] Disconnected from ${node.identifier}: [${code}] ${reason}`);
});
```
:::

### `nodeError`
Fired when an audio node encounters an error.

::: code-group
```javascript [JavaScript]
echolink.on("nodeError", (node, error) => {
  console.error(`[Node] Error on ${node.identifier}:`, error.message);
});
```
```typescript [TypeScript]
import type { Node } from "echolink.js";

echolink.on("nodeError", (node: Node, error: Error) => {
  console.error(`[Node] Error on ${node.identifier}:`, error.message);
});
```
:::

### `nodeRaw`
Fired when a raw JSON WebSocket payload is received from a node.

::: code-group
```javascript [JavaScript]
echolink.on("nodeRaw", (node, payload) => {
  console.log(`[Node] Raw payload from ${node.identifier}:`, payload);
});
```
```typescript [TypeScript]
import type { Node } from "echolink.js";

echolink.on("nodeRaw", (node: Node, payload: unknown) => {
  console.log(`[Node] Raw payload from ${node.identifier}:`, payload);
});
```
:::

---

## 🎮 Player Lifecycle Events

### `playerCreate`
Fired when a new `Player` instance is created.

::: code-group
```javascript [JavaScript]
echolink.on("playerCreate", (player) => {
  console.log(`[Player] Created for guild: ${player.guildId}`);
});
```
```typescript [TypeScript]
import type { Player } from "echolink.js";

echolink.on("playerCreate", (player: Player) => {
  console.log(`[Player] Created for guild: ${player.guildId}`);
});
```
:::

### `playerDestroy`
Fired when a player is destroyed and leaves voice.

::: code-group
```javascript [JavaScript]
echolink.on("playerDestroy", (player, reason, payload) => {
  console.log(`[Player] Destroyed for guild: ${player.guildId} (reason: ${reason})`);
});
```
```typescript [TypeScript]
import type { Player, PlayerDestroyPayload } from "echolink.js";

echolink.on("playerDestroy", (player: Player, reason?: string, payload?: PlayerDestroyPayload) => {
  console.log(`[Player] Destroyed for guild: ${player.guildId} (reason: ${reason})`);
});
```
:::

### `playerDisconnect`
Fired when the player disconnects from the voice channel.

::: code-group
```javascript [JavaScript]
echolink.on("playerDisconnect", (player, payload) => {
  console.log(`[Player] Disconnected in guild: ${player.guildId} (reason: ${payload.reason})`);
});
```
```typescript [TypeScript]
import type { Player, PlayerDisconnectPayload } from "echolink.js";

echolink.on("playerDisconnect", (player: Player, payload: PlayerDisconnectPayload) => {
  console.log(`[Player] Disconnected in guild: ${player.guildId} (reason: ${payload.reason})`);
});
```
:::

### `playerReconnect`
Fired when the player successfully reconnects to its voice channel.

::: code-group
```javascript [JavaScript]
echolink.on("playerReconnect", (player, payload) => {
  console.log(`[Player] Reconnected in guild: ${player.guildId}`);
});
```
```typescript [TypeScript]
import type { Player, PlayerReconnectPayload } from "echolink.js";

echolink.on("playerReconnect", (player: Player, payload: PlayerReconnectPayload) => {
  console.log(`[Player] Reconnected in guild: ${player.guildId}`);
});
```
:::

### `playerMove`
Fired when the player moves between voice channels.

::: code-group
```javascript [JavaScript]
echolink.on("playerMove", (player, payload) => {
  console.log(`[Player] Moved in guild: ${player.guildId} from ${payload.oldVoiceChannelId} to ${payload.newVoiceChannelId}`);
});
```
```typescript [TypeScript]
import type { Player, PlayerMovePayload } from "echolink.js";

echolink.on("playerMove", (player: Player, payload: PlayerMovePayload) => {
  console.log(`[Player] Moved in guild: ${player.guildId} from ${payload.oldVoiceChannelId} to ${payload.newVoiceChannelId}`);
});
```
:::

### `playerIdle`
Fired when playback becomes idle and the queue is empty.

::: code-group
```javascript [JavaScript]
echolink.on("playerIdle", (player, payload) => {
  console.log(`[Player] Idle in guild ${player.guildId}. Idle timeout countdown active.`);
});
```
```typescript [TypeScript]
import type { Player, PlayerIdlePayload } from "echolink.js";

echolink.on("playerIdle", (player: Player, payload: PlayerIdlePayload) => {
  console.log(`[Player] Idle in guild ${player.guildId}. Idle timeout countdown active.`);
});
```
:::

### `playerActive`
Fired when the player transitions from idle back to actively streaming audio.

::: code-group
```javascript [JavaScript]
echolink.on("playerActive", (player, payload) => {
  console.log(`[Player] Resumed activity in guild ${player.guildId}`);
});
```
```typescript [TypeScript]
import type { Player, PlayerActivePayload } from "echolink.js";

echolink.on("playerActive", (player: Player, payload: PlayerActivePayload) => {
  console.log(`[Player] Resumed activity in guild ${player.guildId}`);
});
```
:::

### `playerEmpty`
Fired when no human listeners remain in the player's voice channel.

::: code-group
```javascript [JavaScript]
echolink.on("playerEmpty", (player, payload) => {
  console.log(`[Player] Voice channel empty in guild ${player.guildId}`);
});
```
```typescript [TypeScript]
import type { Player, PlayerEmptyPayload } from "echolink.js";

echolink.on("playerEmpty", (player: Player, payload: PlayerEmptyPayload) => {
  console.log(`[Player] Voice channel empty in guild ${player.guildId}`);
});
```
:::

### `playerNotEmpty`
Fired when a human listener joins a previously empty voice channel.

::: code-group
```javascript [JavaScript]
echolink.on("playerNotEmpty", (player, payload) => {
  console.log(`[Player] Listener joined voice channel in guild ${player.guildId}`);
});
```
```typescript [TypeScript]
import type { Player, PlayerNotEmptyPayload } from "echolink.js";

echolink.on("playerNotEmpty", (player: Player, payload: PlayerNotEmptyPayload) => {
  console.log(`[Player] Listener joined voice channel in guild ${player.guildId}`);
});
```
:::

### `playerIdleTimeout`
Fired when the player's inactivity timeout expires.

::: code-group
```javascript [JavaScript]
echolink.on("playerIdleTimeout", (player, payload) => {
  console.log(`[Player] Idle timeout reached in guild ${player.guildId}`);
});
```
```typescript [TypeScript]
import type { Player, PlayerTimeoutPayload } from "echolink.js";

echolink.on("playerIdleTimeout", (player: Player, payload: PlayerTimeoutPayload) => {
  console.log(`[Player] Idle timeout reached in guild ${player.guildId}`);
});
```
:::

### `playerEmptyTimeout`
Fired when the deserted channel destruction timeout expires.

::: code-group
```javascript [JavaScript]
echolink.on("playerEmptyTimeout", (player, payload) => {
  console.log(`[Player] Empty channel timeout reached in guild ${player.guildId}`);
});
```
```typescript [TypeScript]
import type { Player, PlayerTimeoutPayload } from "echolink.js";

echolink.on("playerEmptyTimeout", (player: Player, payload: PlayerTimeoutPayload) => {
  console.log(`[Player] Empty channel timeout reached in guild ${player.guildId}`);
});
```
:::

### `playerPause`
Fired when playback is paused manually or automatically.

::: code-group
```javascript [JavaScript]
echolink.on("playerPause", (player, payload) => {
  const reason = typeof payload === "object" ? payload.reason : "unknown";
  console.log(`[Player] Paused in guild ${player.guildId} (reason: ${reason})`);
});
```
```typescript [TypeScript]
import type { Player, PlayerPausePayload } from "echolink.js";

echolink.on("playerPause", (player: Player, payload: PlayerPausePayload | boolean) => {
  const reason: string = typeof payload === "object" ? payload.reason : "unknown";
  console.log(`[Player] Paused in guild ${player.guildId} (reason: ${reason})`);
});
```
:::

### `playerResume`
Fired when playback is resumed manually or automatically.

::: code-group
```javascript [JavaScript]
echolink.on("playerResume", (player, payload) => {
  console.log(`[Player] Resumed in guild ${player.guildId} (reason: ${payload.reason})`);
});
```
```typescript [TypeScript]
import type { Player, PlayerResumePayload } from "echolink.js";

echolink.on("playerResume", (player: Player, payload: PlayerResumePayload) => {
  console.log(`[Player] Resumed in guild ${player.guildId} (reason: ${payload.reason})`);
});
```
:::

### `playerUpdate`
Fired when the audio server sends position and ping updates.

::: code-group
```javascript [JavaScript]
echolink.on("playerUpdate", (player, state) => {
  console.log(`[Player] Position: ${state.position}ms, Ping: ${state.ping}ms`);
});
```
```typescript [TypeScript]
import type { Player, PlayerStatePayload } from "echolink.js";

echolink.on("playerUpdate", (player: Player, state: PlayerStatePayload) => {
  console.log(`[Player] Position: ${state.position}ms, Ping: ${state.ping}ms`);
});
```
:::

### `volumeChange`
Fired when player volume is adjusted.

::: code-group
```javascript [JavaScript]
echolink.on("volumeChange", (player, oldVolume, newVolume) => {
  console.log(`Volume changed from ${oldVolume} to ${newVolume}`);
});
```
```typescript [TypeScript]
import type { Player } from "echolink.js";

echolink.on("volumeChange", (player: Player, oldVolume: number, newVolume: number) => {
  console.log(`Volume changed from ${oldVolume} to ${newVolume}`);
});
```
:::

---

## 🎵 Track & Queue Events

### `trackStart`
Fired when a track begins playing.

::: code-group
```javascript [JavaScript]
echolink.on("trackStart", (player, track) => {
  console.log(`Now playing: ${track.info.title} in guild ${player.guildId}`);
});
```
```typescript [TypeScript]
import type { Player, Track } from "echolink.js";

echolink.on("trackStart", (player: Player, track: Track) => {
  console.log(`Now playing: ${track.info.title} in guild ${player.guildId}`);
});
```
:::

### `trackEnd`
Fired when a track finishes playing, is skipped, stops, or completes a native NodeLink transition (`"crossfading"` or `"gapless"`).

> [!NOTE]
> When `reason` is `"crossfading"` or `"gapless"`, NodeLink has already promoted the preloaded `nextTrack` into active playback. EchoLink automatically advances `player.queue` and emits `trackEnd` without issuing a duplicate `play()` request.

::: code-group
```javascript [JavaScript]
echolink.on("trackEnd", (player, track, reason) => {
  // reason: "finished" | "loadFailed" | "stopped" | "replaced" | "cleanup" | "crossfading" | "gapless"
  console.log(`Track ended: ${track?.info.title} (${reason})`);
});
```
```typescript [TypeScript]
import type { Player, Track, TrackEndReason } from "echolink.js";

echolink.on("trackEnd", (player: Player, track: Track | null, reason: TrackEndReason) => {
  console.log(`Track ended: ${track?.info.title} (${reason})`);
});
```
:::

### `trackError`
Fired when the audio node encounters an exception decoding or streaming a track.

::: code-group
```javascript [JavaScript]
echolink.on("trackError", (player, track, error) => {
  console.error(`Error streaming ${track?.info.title}:`, error.message);
});
```
```typescript [TypeScript]
import type { Player, Track, TrackException } from "echolink.js";

echolink.on("trackError", (player: Player, track: Track | null, error: TrackException) => {
  console.error(`Error streaming ${track?.info.title}:`, error.message);
});
```
:::

### `trackStuck`
Fired when a track stops emitting audio frames for longer than the stuck threshold.

::: code-group
```javascript [JavaScript]
echolink.on("trackStuck", (player, track, thresholdMs) => {
  console.warn(`Track stuck: ${track?.info.title} for ${thresholdMs}ms`);
});
```
```typescript [TypeScript]
import type { Player, Track } from "echolink.js";

echolink.on("trackStuck", (player: Player, track: Track | null, thresholdMs: number) => {
  console.warn(`Track stuck: ${track?.info.title} for ${thresholdMs}ms`);
});
```
:::

### `queueEnd`
Fired when the queue has no more tracks to play and autoplay is disabled.

::: code-group
```javascript [JavaScript]
echolink.on("queueEnd", (player, track) => {
  console.log(`Queue concluded in guild ${player.guildId}`);
});
```
```typescript [TypeScript]
import type { Player, Track } from "echolink.js";

echolink.on("queueEnd", (player: Player, track?: Track | null) => {
  console.log(`Queue concluded in guild ${player.guildId}`);
});
```
:::

### `queueAdd` & `queueRemove`
Fired when tracks are added or removed from the queue.

::: code-group
```javascript [JavaScript]
echolink.on("queueAdd", (player, track) => {
  const count = Array.isArray(track) ? track.length : 1;
  console.log(`Added ${count} track(s) to queue in guild ${player.guildId}`);
});

echolink.on("queueRemove", (player, track) => {
  const count = Array.isArray(track) ? track.length : 1;
  console.log(`Removed ${count} track(s) from queue in guild ${player.guildId}`);
});
```
```typescript [TypeScript]
import type { Player, Track } from "echolink.js";

echolink.on("queueAdd", (player: Player, track: Track | Track[]) => {
  const count: number = Array.isArray(track) ? track.length : 1;
  console.log(`Added ${count} track(s) to queue in guild ${player.guildId}`);
});

echolink.on("queueRemove", (player: Player, track: Track | Track[]) => {
  const count: number = Array.isArray(track) ? track.length : 1;
  console.log(`Removed ${count} track(s) from queue in guild ${player.guildId}`);
});
```
:::

### `autoPlayed`
Fired when the autoplay engine queues a recommended track.

::: code-group
```javascript [JavaScript]
echolink.on("autoPlayed", (player, track, previousTrack) => {
  console.log(`Autoplay queued: ${track.info.title} following ${previousTrack?.info.title}`);
});
```
```typescript [TypeScript]
import type { Player, Track } from "echolink.js";

echolink.on("autoPlayed", (player: Player, track: Track, previousTrack?: Track | null) => {
  console.log(`Autoplay queued: ${track.info.title} following ${previousTrack?.info.title}`);
});
```
:::

---

## 🎛️ Filter, Lyrics & SponsorBlock Events

### `filtersUpdate`
Fired when a player applies or commits filter settings to an audio node.

::: code-group
```javascript [JavaScript]
echolink.on("filtersUpdate", (player, filters) => {
  console.log(`Updated active filters for guild ${player.guildId}:`, filters.enabled);
});
```
```typescript [TypeScript]
import type { Player, Filters } from "echolink.js";

echolink.on("filtersUpdate", (player: Player, filters: Filters) => {
  console.log(`Updated active filters for guild ${player.guildId}:`, filters.enabled);
});
```
:::

### `effectsUpdate`
Fired when Crossfade, Tape Up, or Tape Down configuration or runtime phase changes on a player.

::: code-group
```javascript [JavaScript]
echolink.on("effectsUpdate", (player, effectsState) => {
  console.log(
    `[Effects] Guild ${player.guildId}: backend=${effectsState.backend}, phase=${effectsState.phase}`,
  );
});
```
```typescript [TypeScript]
import type { Player, PlayerEffectsState } from "echolink.js";

echolink.on("effectsUpdate", (player: Player, effectsState: PlayerEffectsState) => {
  console.log(
    `[Effects] Guild ${player.guildId}: backend=${effectsState.backend}, phase=${effectsState.phase}`,
  );
});
```
:::

### `lyricsLine` & `lyricsFound`
Fired during synchronized lyrics streaming.

::: code-group
```javascript [JavaScript]
echolink.on("lyricsLine", (player, line, index) => {
  console.log(`[${line.timestamp}ms] ${line.line} (line #${index})`);
});
```
```typescript [TypeScript]
import type { Player } from "echolink.js";

interface LyricsLine {
  line: string;
  timestamp?: number;
}

echolink.on("lyricsLine", (player: Player, line: LyricsLine, index: number) => {
  console.log(`[${line.timestamp}ms] ${line.line} (line #${index})`);
});
```
:::

### `sponsorBlockSkip`
Fired when a SponsorBlock non-music segment is skipped.

::: code-group
```javascript [JavaScript]
echolink.on("sponsorBlockSkip", (player, segment) => {
  console.log(`Skipped segment: ${segment.category} (${segment.start}s - ${segment.end}s)`);
});
```
```typescript [TypeScript]
import type { Player } from "echolink.js";

interface SponsorBlockSegment {
  category: string;
  start: number;
  end: number;
}

echolink.on("sponsorBlockSkip", (player: Player, segment: SponsorBlockSegment) => {
  console.log(`Skipped segment: ${segment.category} (${segment.start}s - ${segment.end}s)`);
});
```
:::
