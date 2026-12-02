---
title: Node Balancing & Failover
description: How EchoLink balances player traffic across node clusters and recovers from node disconnections.
---

# ⚖️ Node Balancing & Failover

EchoLink is designed from the foundation for zero-downtime clustering. When running a music bot across hundreds or thousands of servers, audio nodes can experience CPU spikes, network partitions, or process restarts.

EchoLink's **NodeManager** continuously monitors node health, scores nodes using a weighted least-load algorithm, and transparently handles failover.

---

## 🎯 Least-Load Balancing Algorithm

When a new player is created or a search request is dispatched, EchoLink selects the optimal node using a weighted penalty scoring function:

$$\text{Total Penalty} = \text{Player Penalty} + \text{CPU Penalty} + \text{Frame Deficit Penalty}$$

```mermaid
flowchart TD
    Req["Incoming Player / Search Request"] --> Eval{"Evaluate All Connected Nodes"}
    Eval --> N1["Node 1: Score 42"]
    Eval --> N2["Node 2: Score 110"]
    Eval --> N3["Node 3: Score 15"]
    N3 --> Selected["Route Request to Node 3 (Lowest Penalty Score)"]
```

### Penalty Metric Breakdown

1. **Active Players Penalty:**
   - Each active player adds a linear penalty ($+1$ point).
   - Discourages piling all connections onto a single node.

2. **CPU Utilization Penalty:**
   - If CPU usage exceeds 70%, exponential penalties are applied:
     $$\text{Penalty}_{\text{cpu}} = 1.05^{(\text{cpuUsage} \times 100)} - 1$$
   - Prevents audio stuttering caused by CPU-bound DSP filtering.

3. **Frame Deficit & Null Frames Penalty:**
   - Nodes report frame statistics in their periodic status heartbeats.
   - Dropped frames indicate network congestion or thread starvation, triggering significant score penalties.

---

## 🧭 Configurable Selection Strategies

While **Least-Load (`"leastLoad"`)** is EchoLink's default strategy, you can select any built-in strategy or supply a custom selector function via `ManagerOptions`:

| Strategy | Behavior |
| :--- | :--- |
| `"leastLoad"` *(default)* / `"penalty"` | Lowest weighted penalty score (players + CPU + frame deficit). |
| `"leastPlayers"` | Fewest connected players on the node. |
| `"playingPlayers"` | Fewest actively playing players on the node. |
| `"cpu"` / `"cpuSystem"` | Lowest host system CPU load. |
| `"cpuLavalink"` | Lowest audio server process CPU load. |
| `"memory"` | Lowest used memory. |
| `"latency"` | Lowest WebSocket ping latency. |
| `"uptime"` | Longest-running connected node. |
| `"roundRobin"` | Distributes requests evenly across connected nodes in rotation. |
| `"random"` | Selects a connected node at random. |
| `"priority"` | Highest configured `NodeOptions.priority` (with penalty tie-breaker). |
| `"region"` | Prefers nodes whose `NodeOptions.regions` matches the requested region, ranked by `"leastLoad"`. |
| `(nodes, context) => Node` | Custom selection callback receiving connected candidate nodes and `{ guildId, region, exclude }`. |

```javascript
const echolink = new EchoLink(client, {
  nodes: [...],
  nodeSelectionStrategy: "leastLoad", // default; e.g. "roundRobin", "latency", "region", or custom fn
  nodeOptions: {
    avoidUnhealthyNodes: true,
    maxCpuLoad: 80,
    maxMemoryUsage: 90,
  },
});
```

---

## 🛡️ Automatic Reconnection & Failover

When a node loses its WebSocket connection:

1. **State Marking:** The node is immediately marked as inactive and removed from the active least-load pool.
2. **Backoff Reconnects:** EchoLink initiates reconnection attempts using configurable exponential backoff (`reconnectTimeout` and `reconnectTries`).
3. **Player Migration (Failover):**
   - If configured with multiple nodes, active players connected to the failed node are smoothly migrated to the next healthiest available node.
   - The player restores its voice server credentials, re-issues the current track at its last tracked playback position, and resumes playback with minimal audible interruption.

```mermaid
sequenceDiagram
    participant Bot as Discord Bot
    participant EL as EchoLink NodeManager
    participant N1 as Node 1 (Primary)
    participant N2 as Node 2 (Backup)

    N1--xEL: WebSocket Connection Severed
    EL->>EL: Mark Node 1 as Inactive
    EL->>N2: Request Player Migration & Track Resume
    N2-->>Bot: Playback Resumed at Offset ms
    EL->>N1: Retry Connection (Exponential Backoff)
```

---

## ⚙️ Multi-Node Configuration Example

::: code-group

```javascript [JavaScript]
const { EchoLink } = require("echolink.js");

const echolink = new EchoLink(client, {
  nodes: [
    {
      name: "Node-US-East",
      host: "us-east.myaudionode.com",
      port: 2333,
      password: "secretpassword",
      secure: true,
    },
    {
      name: "Node-EU-Central",
      host: "eu-central.myaudionode.com",
      port: 2333,
      password: "secretpassword",
      secure: true,
    },
    {
      name: "Node-Fallback-Local",
      host: "127.0.0.1",
      port: 2333,
      password: "secretpassword",
      secure: false,
    },
  ],
  sendToShard: (guildId, payload) => {
    client.guilds.cache.get(guildId)?.shard.send(payload);
  },
});
```

```typescript [TypeScript]
import { EchoLink, type ManagerOptions } from "echolink.js";

const options: ManagerOptions = {
  nodes: [
    {
      name: "Node-US-East",
      host: "us-east.myaudionode.com",
      port: 2333,
      password: "secretpassword",
      secure: true,
    },
    {
      name: "Node-EU-Central",
      host: "eu-central.myaudionode.com",
      port: 2333,
      password: "secretpassword",
      secure: true,
    },
    {
      name: "Node-Fallback-Local",
      host: "127.0.0.1",
      port: 2333,
      password: "secretpassword",
      secure: false,
    },
  ],
  sendToShard: (guildId, payload) => {
    client.guilds.cache.get(guildId)?.shard.send(payload);
  },
};

const echolink = new EchoLink(client, options);
```

:::

---

## ⏭️ Next Step

Discover how EchoLink prevents user track spam with **[FairPlay Mechanics](./fairplay.md)**.
