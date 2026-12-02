---
title: Queue & Persistence Options
description: Options for configuring queue limits, duplicates behavior, and persistent store adapters.
---

# 📜 Queue & Persistence Options

The `QueueOptions` interface configures capacity boundaries, duplicate track restrictions, and external persistence synchronization for your player queues.

---

## ⚙️ `QueueOptions` Parameters

When configuring queues or instantiating custom queue classes, you can provide `QueueOptions`:

| Option | Type | Default | Description |
| :--- | :--- | :---: | :--- |
| `maxSize` | `number` | `5000` | Maximum number of upcoming tracks allowed in the queue. |
| `allowDuplicates` | `boolean` | `true` | If `false`, tracks that already exist in the queue are rejected on `queue.add()`. |

---

## 💾 External Store Persistence

By default, EchoLink maintains queues in high-speed in-memory arrays via `DefaultMemoryQueueStore`.

To preserve queues across bot restarts or process crashes, implement the `QueueStore` contract:

::: code-group

```javascript [JavaScript]
class MongoQueueStore {
  async get(guildId) {
    const record = await QueueModel.findOne({ guildId });
    return record ? record.tracks : null;
  }

  async set(guildId, tracks) {
    await QueueModel.updateOne(
      { guildId },
      { $set: { tracks: tracks.map((t) => t.toJSON()) } },
      { upsert: true }
    );
  }

  async delete(guildId) {
    await QueueModel.deleteOne({ guildId });
  }
}

module.exports = { MongoQueueStore };
```

```typescript [TypeScript]
import type { QueueStore, Track } from "echolink.js";

export class MongoQueueStore implements QueueStore {
  async get(guildId: string): Promise<Track[] | null> {
    const record = await QueueModel.findOne({ guildId });
    return record ? (record.tracks as Track[]) : null;
  }

  async set(guildId: string, tracks: Track[]): Promise<void> {
    await QueueModel.updateOne(
      { guildId },
      { $set: { tracks: tracks.map((t) => t.toJSON()) } },
      { upsert: true }
    );
  }

  async delete(guildId: string): Promise<void> {
    await QueueModel.deleteOne({ guildId });
  }
}
```

:::
