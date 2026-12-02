---
title: Queue API
description: Complete reference for EchoLink's Queue class, managing tracks, history, repeat modes, and array transformations.
---

# 📜 Queue API

The `Queue` class manages the sequence of audio tracks for an active `Player`. It supports queue manipulation, repeat modes (`off`, `track`, `queue`), history tracking, and optional external store synchronization.

---

## 🔗 Accessing a Queue

Every access method returns the **same underlying `Queue` instance**:

::: code-group

```javascript [JavaScript]
const { manager } = require("./manager");
const { useQueue, usePlayer, useEchoLink } = require("echolink.js");

// 1. Recommended: Through your exported EchoLink instance
const queueDirect = manager.players.get(interaction.guildId)?.queue;

// 2. Convenience: Direct Queue hook (by guild ID or guild object)
const queue = useQueue(interaction.guildId);

// 3. Convenience: Through usePlayer() or useEchoLink().players
const queueFromHookPlayer = usePlayer(interaction.guildId)?.queue;
const queueFromHookEchoLink = useEchoLink().players.get(interaction.guildId)?.queue;
```

```typescript [TypeScript]
import { manager } from "./manager.js";
import { useQueue, usePlayer, useEchoLink, type Queue } from "echolink.js";

// 1. Recommended: Through your exported EchoLink instance
const queueDirect: Queue | undefined = manager.players.get(interaction.guildId!)?.queue;

// 2. Convenience: Direct Queue hook (by guild ID or guild object)
const queue: Queue | undefined = useQueue(interaction.guildId!);

// 3. Convenience: Through usePlayer() or useEchoLink().players
const queueFromHookPlayer: Queue | undefined = usePlayer(interaction.guildId!)?.queue;
const queueFromHookEchoLink: Queue | undefined = useEchoLink().players.get(interaction.guildId!)?.queue;
```

:::

---

## 🔑 Properties & Getters

| Property / Getter | Type | Description |
| :--- | :--- | :--- |
| `player` | `Player` | Reference to the owning `Player` instance. |
| `tracks` | `Track[]` | Mutable array of upcoming tracks in the queue. |
| `all` | `Track[]` | Returns a shallow copy array of all upcoming tracks in the queue. |
| `current` | `Track \| null` | The track currently playing on the player. |
| `previous` | `Track[]` | History array of tracks previously played. |
| `size` | `number` | The total count of upcoming tracks in the queue. |
| `isEmpty` | `boolean` | `true` if there are no upcoming tracks in the queue. |
| `first` | `Track \| undefined` | The very next track scheduled to play. |
| `last` | `Track \| undefined` | The last track in the queue. |
| `duration` | `number` | Total duration of all upcoming tracks in milliseconds. |
| `remainingDuration` | `number` | Total duration including remaining time on the current track. |
| `repeatMode` | `"off" \| "track" \| "queue"` | Current repeat mode setting. |

---

## 🛠️ Methods

### `add(track, index)`
Adds a single track or an array of tracks to the queue. If an `index` is provided, tracks are inserted at that specific zero-based index.

::: code-group
```javascript [JavaScript]
// Append single track to the end
player.queue.add(track);

// Add entire playlist array
player.queue.add(res.tracks);

// Insert at the front (play next)
player.queue.add(vipTrack, 0);
```
```typescript [TypeScript]
import type { Track } from "echolink.js";

// Append single track to the end
player.queue.add(track);

// Add entire playlist array
player.queue.add(res.tracks);

// Insert at the front (play next)
const nextIndex: number = 0;
player.queue.add(vipTrack, nextIndex);
```
:::

---

### `remove(indexOrTrack)`
Removes a track by its zero-based queue index, or removes a specific Track instance.

::: code-group
```javascript [JavaScript]
// Remove track at index 2 (the 3rd upcoming track)
const removedByIndex = player.queue.remove(2);

// Remove specific track instance
const removedByTrack = player.queue.remove(track);
```
```typescript [TypeScript]
import type { Track } from "echolink.js";

// Remove track at index 2 (the 3rd upcoming track)
const removedByIndex: Track | undefined = player.queue.remove(2);

// Remove specific track instance
const removedByTrack: Track | undefined = player.queue.remove(track);
```
:::

---

### `clear()`
Purges all upcoming tracks from the queue without affecting the currently playing track.

::: code-group
```javascript [JavaScript]
player.queue.clear();
console.log(`Queue is now empty: ${player.queue.isEmpty}`);
```
```typescript [TypeScript]
player.queue.clear();
console.log(`Queue is now empty: ${player.queue.isEmpty}`);
```
:::

---

### `shuffle()`
Randomizes the order of all upcoming tracks using the Fisher-Yates shuffle algorithm.

::: code-group
```javascript [JavaScript]
player.queue.shuffle();
console.log(`Queue shuffled. Next track: ${player.queue.first?.info.title}`);
```
```typescript [TypeScript]
player.queue.shuffle();
console.log(`Queue shuffled. Next track: ${player.queue.first?.info.title}`);
```
:::

---

### `move(from, to)`
Moves a track from one queue position to another. Returns `true` if successful.

::: code-group
```javascript [JavaScript]
// Move track at index 4 to index 0 (play next)
const moved = player.queue.move(4, 0);
console.log(`Track moved: ${moved}`);
```
```typescript [TypeScript]
// Move track at index 4 to index 0 (play next)
const moved: boolean = player.queue.move(4, 0);
console.log(`Track moved: ${moved}`);
```
:::

---

### `removeDuplicates()`
Removes duplicate tracks based on their unique audio identifier. Returns `true` if duplicates were removed.

::: code-group
```javascript [JavaScript]
const removedAny = player.queue.removeDuplicates();
console.log(`Duplicates cleaned: ${removedAny}`);
```
```typescript [TypeScript]
const removedAny: boolean = player.queue.removeDuplicates();
console.log(`Duplicates cleaned: ${removedAny}`);
```
:::

---

### `next()`
Advances the queue, moving the next track into `current`, pushing the previous `current` into `previous` history, and honoring repeat modes.

::: code-group
```javascript [JavaScript]
const nextTrack = player.queue.next();
if (nextTrack) {
  console.log(`Now playing: ${nextTrack.info.title}`);
}
```
```typescript [TypeScript]
import type { Track } from "echolink.js";

const nextTrack: Track | null = player.queue.next();
if (nextTrack) {
  console.log(`Now playing: ${nextTrack.info.title}`);
}
```
:::

---

### Additional Queue Methods

| Method | Signature | Return Type | Description |
| :--- | :--- | :--- | :--- |
| `insert` | `insert(indexOrTrack, trackOrIndex?)` | `void` | Inserts tracks at a specific index (supports `(index, track)` or `(track, index)`). |
| `unshift` | `unshift(...tracks)` | `void` | Prepends one or more tracks to the front of the queue. |
| `shift` | `shift()` | `ITrack \| undefined` | Removes and returns the first upcoming track. |
| `pop` | `pop()` | `ITrack \| undefined` | Removes and returns the last upcoming track. |
| `get` | `get(index)` | `ITrack \| undefined` | Returns the track at a zero-based index without removing it. |
| `has` | `has(track)` | `boolean` | Checks whether a track with the same `encoded` payload exists in the queue. |
| `splice` | `splice(start, deleteCount?, ...items)` | `ITrack[]` | Mutates tracks in place and emits `queueRemove` for removed entries. |
| `find` | `find(predicateOrQuery)` | `ITrack \| undefined` | Finds a track by title, author, identifier substring, or predicate function. |
| `shuffleRange` | `shuffleRange(start, end)` | `void` | Randomly shuffles a slice `[start, end]` of the queue in place. |
| `sortByTitle` | `sortByTitle()` | `this` | Sorts upcoming tracks alphabetically by `info.title`. |
| `sortByAuthor` | `sortByAuthor()` | `this` | Sorts upcoming tracks alphabetically by `info.author`. |
| `sortByDuration` | `sortByDuration()` | `this` | Sorts upcoming tracks ascending by `info.length`. |
| `setRepeatMode` | `setRepeatMode(mode)` | `this` | Sets repeat mode (`"off"`, `"track"`, `"queue"`). |

---

## 💾 Custom Queue Storage (`QueueStore`)

You can provide an external persistent store (such as Redis or MongoDB) by implementing the `QueueStore` interface:

::: code-group

```javascript [JavaScript]
class RedisQueueStore {
  constructor(redis) {
    this.redis = redis;
  }

  async get(guildId) {
    const raw = await this.redis.get(`queue:${guildId}`);
    return raw ? JSON.parse(raw) : null;
  }

  async set(guildId, tracks) {
    await this.redis.set(`queue:${guildId}`, JSON.stringify(tracks));
  }

  async delete(guildId) {
    await this.redis.del(`queue:${guildId}`);
  }
}

module.exports = { RedisQueueStore };
```

```typescript [TypeScript]
import type { QueueStore, Track } from "echolink.js";

export class RedisQueueStore implements QueueStore {
  private redis: any;

  constructor(redis: any) {
    this.redis = redis;
  }

  async get(guildId: string): Promise<Track[] | null> {
    const raw = await this.redis.get(`queue:${guildId}`);
    return raw ? JSON.parse(raw) : null;
  }

  async set(guildId: string, tracks: Track[]): Promise<void> {
    await this.redis.set(`queue:${guildId}`, JSON.stringify(tracks));
  }

  async delete(guildId: string): Promise<void> {
    await this.redis.del(`queue:${guildId}`);
  }
}
```

:::
