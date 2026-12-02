---
title: Node & NodeManager API
description: API documentation for Node and NodeManager, managing audio clustering, statistics, and REST/WebSocket connections.
---

# 🖧 Node & NodeManager API

EchoLink manages audio streaming servers through the `NodeManager` class, which holds multiple `Node` instances forming an audio cluster.

---

## 🔗 Accessing NodeManager & Nodes

::: code-group

```javascript [JavaScript]
const { echolink } = require("./manager");
const { useNodeManager, useNode, useEchoLink } = require("echolink.js");

// 1. Recommended: Access through your exported EchoLink instance
const nodeManager = echolink.nodes;
const directNode = echolink.nodes.get("Main-NodeLink");

// 2. Convenience: Direct NodeManager / Node hooks
const hookNodeManager = useNodeManager();
const mainNode = useNode("Main-NodeLink");

// 3. Convenience: Through useEchoLink()
const sameNodeManager = useEchoLink().nodes;
const sameMainNode = useEchoLink().nodes.get("Main-NodeLink");
```

```typescript [TypeScript]
import { echolink } from "./manager.js";
import { useNodeManager, useNode, useEchoLink, type NodeManager, type Node } from "echolink.js";

// 1. Recommended: Access through your exported EchoLink instance
const nodeManager: NodeManager = echolink.nodes;
const directNode: Node | undefined = echolink.nodes.get("Main-NodeLink");

// 2. Convenience: Direct NodeManager / Node hooks
const hookNodeManager: NodeManager = useNodeManager();
const mainNode: Node | undefined = useNode("Main-NodeLink");

// 3. Convenience: Through useEchoLink()
const sameNodeManager: NodeManager = useEchoLink().nodes;
const sameMainNode: Node | undefined = useEchoLink().nodes.get("Main-NodeLink");
```

:::

---

## 🧭 NodeManager API

The `NodeManager` instance is accessible via `useNodeManager()` or `echolink.nodes`.

### Properties & Getters
- `nodes: MiniMap<string, Node>`: Map of all registered audio nodes keyed by identifier.
- `all: Node[]`: Array of all registered `Node` instances.
- `connectedNodes: Node[]` (`onlineNodes` alias): Array of currently connected nodes.
- `strategy: NodeSelectionStrategy`: Active node selection strategy (default: `"leastLoad"`).
- `manager: IManager`: Owning `Manager` instance.

### Methods

#### `addNode(options)`
Registers a new audio node with the cluster and initiates connection.

::: code-group
```javascript [JavaScript]
const node = echolink.nodes.addNode({
  identifier: "Backup-Node",
  host: "backup.example.com",
  port: 2333,
  password: "youshallnotpass",
  secure: true,
});
```
```typescript [TypeScript]
import type { Node, NodeOptions } from "echolink.js";

const nodeOptions: NodeOptions = {
  identifier: "Backup-Node",
  host: "backup.example.com",
  port: 2333,
  password: "youshallnotpass",
  secure: true,
};

const node: Node = echolink.nodes.addNode(nodeOptions);
```
:::

#### `removeNode(identifier)`
Disconnects and unregisters a node from the cluster.

::: code-group
```javascript [JavaScript]
const removed = echolink.nodes.removeNode("Backup-Node");
console.log(`Node removed: ${removed}`);
```
```typescript [TypeScript]
const removed: boolean = echolink.nodes.removeNode("Backup-Node");
console.log(`Node removed: ${removed}`);
```
:::

#### `getOptimalNode(optionsOrStrategy?)`
Returns the optimal connected node using the configured `nodeSelectionStrategy` (defaults to **Least-Load Balancing Algorithm** `"leastLoad"`), or overrides the strategy/filters per call.

::: code-group
```javascript [JavaScript]
const bestNode = echolink.nodes.getOptimalNode();
// Or override strategy / region for a specific call:
const euNode = echolink.nodes.getOptimalNode({ strategy: "region", region: "eu-west" });
if (bestNode) {
  console.log(`Routing track search to ${bestNode.identifier}`);
}
```
```typescript [TypeScript]
import type { Node } from "echolink.js";

const bestNode: Node | undefined = echolink.nodes.getOptimalNode();
const euNode: Node | undefined = echolink.nodes.getOptimalNode({
  strategy: "region",
  region: "eu-west",
});
if (bestNode) {
  console.log(`Routing track search to ${bestNode.identifier}`);
}
```
:::

#### `setStrategy(strategy)`
Dynamically updates the active node selection strategy on `NodeManager` at runtime.

```javascript
echolink.nodes.setStrategy("roundRobin");
```

#### `get(identifier)`
Retrieves a specific node by its identifier.

::: code-group
```javascript [JavaScript]
const primaryNode = echolink.nodes.get("Main-NodeLink");
if (primaryNode) {
  console.log(`Node connected: ${primaryNode.connected}`);
}
```
```typescript [TypeScript]
import type { Node } from "echolink.js";

const primaryNode: Node | undefined = echolink.nodes.get("Main-NodeLink");
if (primaryNode) {
  console.log(`Node connected: ${primaryNode.connected}`);
}
```
:::

#### `selectNodes(optionsOrStrategy?)` / `leastUsedNodes(sortKey?)` / `leastLoadNodes(options?)` / `migratePlayer(player, targetNode)`
Additional cluster utilities on `NodeManager`:
- `selectNodes(optionsOrStrategy?)`: Returns connected candidate nodes ranked by the active or overridden strategy.
- `leastUsedNodes(sortKey = "players")`: Sorts connected nodes by `"players"`, `"cpu"`, or `"memory"`.
- `leastLoadNodes(options?)`: Shortcut returning the single least-loaded healthy node.
- `migratePlayer(player, targetNode)`: Enqueues a player migration inside the throttled failover pool (`Promise<boolean>`).

---

## 🖧 Node API

Each `Node` represents a WebSocket and REST connection to a NodeLink or Lavalink server.

### Properties

| Property | Type | Description |
| :--- | :--- | :--- |
| `identifier` | `string` | The human-readable name or address of the node. |
| `host` | `string` | IP address or domain name of the node. |
| `port` | `number` | Port number of the server (e.g. `2333`). |
| `secure` | `boolean` | Whether SSL/TLS (HTTPS/WSS) is enabled. |
| `connected` | `boolean` | `true` if the WebSocket is actively authenticated. |
| `isNodeLink` | `boolean` | `true` if the server is NodeLink (`IamNodelink` header/info). |
| `latency` | `number` | Latest WebSocket heartbeat round-trip latency in ms (`-1` if unknown). |
| `priority` | `number` | Configured node priority weight (default: `0`). |
| `regions` | `string[]` | Configured voice regions served by this node. |
| `stats` | `NodeStats \| null` | Real-time CPU, memory, frame drop, and player statistics. |
| `info` | `NodeInfo \| null` | Server version, plugins, and source manager info fetched on ready. |
| `capabilities` | `CapabilityRegistry` | Discovered server filters, sources, and plugins. |
| `rest` | `Rest` | Low-level REST API client for Lavalink/NodeLink v4 endpoints. |
| `socket` | `WebSocket` | Underlying WebSocket transport client. |
| `sessionId` | `string \| null` | The active Lavalink/NodeLink session identifier. |

---

### Node Statistics (`NodeStats`)

You can inspect node statistics directly:

::: code-group
```javascript [JavaScript]
const node = echolink.nodes.get("Main-NodeLink");
if (node && node.stats) {
  console.log(`Active players: ${node.stats.playingPlayers}`);
  console.log(`Node CPU Load: ${(node.stats.cpu.lavalinkLoad * 100).toFixed(1)}%`);
  console.log(`Memory Used: ${(node.stats.memory.used / 1024 / 1024).toFixed(1)} MB`);
}
```
```typescript [TypeScript]
import type { Node } from "echolink.js";

const node: Node | undefined = echolink.nodes.get("Main-NodeLink");
if (node && node.stats) {
  console.log(`Active players: ${node.stats.playingPlayers}`);
  console.log(`Node CPU Load: ${(node.stats.cpu.lavalinkLoad * 100).toFixed(1)}%`);
  console.log(`Memory Used: ${(node.stats.memory.used / 1024 / 1024).toFixed(1)} MB`);
}
```
:::

---

### Methods

#### `connect()`
Manually initiates WebSocket connection to the audio server.

::: code-group
```javascript [JavaScript]
const node = echolink.nodes.get("Main-NodeLink");
if (node && !node.connected) {
  node.connect();
}
```
```typescript [TypeScript]
import type { Node } from "echolink.js";

const node: Node | undefined = echolink.nodes.get("Main-NodeLink");
if (node && !node.connected) {
  node.connect();
}
```
:::

#### `disconnect()`
Closes the WebSocket connection and marks the node as inactive.

::: code-group
```javascript [JavaScript]
const node = echolink.nodes.get("Backup-Node");
if (node && node.connected) {
  node.disconnect();
}
```
```typescript [TypeScript]
import type { Node } from "echolink.js";

const node: Node | undefined = echolink.nodes.get("Backup-Node");
if (node && node.connected) {
  node.disconnect();
}
```
:::

#### `getPenalties()` / `loadLyrics(track, lang?, source?)` / `loadChapters(track)`
- `getPenalties()`: Returns the weighted penalty score used by `"leastLoad"` selection.
- `loadLyrics(track, lang?, source?)`: Native NodeLink `/loadlyrics` REST lookup (`Promise<unknown>`).
- `loadChapters(track)`: Native NodeLink `/loadchapters` REST lookup (`Promise<unknown>`).
