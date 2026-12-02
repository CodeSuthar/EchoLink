---
title: Package Reference Index
description: Comprehensive API, class, type, and protocol reference for the EchoLink package.
---

# 📦 Package Reference

Welcome to the **EchoLink Package Reference**. This section provides complete, strongly-typed technical documentation for every class, interface, type definition, event payload, and constant exported by the `echolink` npm package.

Whether you are developing in standard **JavaScript** or strict **TypeScript**, this reference outlines exact constructor signatures, method definitions, parameter contracts, and runtime defaults.

---

## 🧭 Reference Sections

Explore the package reference by category:

<div class="tip custom-block" style="padding-top: 8px">

### 🏛️ [Classes Directory](./classes.md)
Detailed specification of every class exported by EchoLink, including constructors, inheritance hierarchies, public properties, methods, and code examples.
- **Access & Action Hooks**: [`useEchoLink`](/api/hooks.md), [`usePlayer`](/api/hooks.md), [`createPlayer`](/api/hooks.md), [`destroyPlayer`](/api/hooks.md), [`search`](/api/hooks.md), [`useQueue`](/api/hooks.md), [`useTrack`](/api/hooks.md), [`useFilters`](/api/hooks.md), [`usePlayerManager`](/api/hooks.md), [`useNodeManager`](/api/hooks.md), [`useNode`](/api/hooks.md), [`useLyrics`](/api/hooks.md), [`useSponsorBlock`](/api/hooks.md)
- **Core Orchestration**: [`EchoLink`](./classes.md#echolink), [`PlayerManager`](/api/PlayerManager.md), [`NodeManager`](/api/nodes.md)
- **Audio Control**: [`Player`](./classes.md#player), [`Queue`](./classes.md#queue), [`Filters`](./classes.md#filters)
- **Data & Tracks**: [`Track`](./classes.md#track), [`UnresolvedTrack`](./classes.md#unresolvedtrack), [`SearchResult`](./classes.md#searchresult)
- **Protocol & Transport**: [`Node`](./classes.md#node), [`Rest`](./classes.md#rest), [`WebSocket`](./classes.md#websocket)
- **Connectors & Gateways**: [`Connectors.DiscordJS`](./classes.md#connectors-discordjs), [`Connectors.OceanicJS`](./classes.md#connectors-oceanicjs), [`Connectors.Discordeno`](./classes.md#connectors-discordeno), [`Connectors.Eris`](./classes.md#connectors-eris), [`Connectors.Seyfert`](./classes.md#connectors-seyfert)
- **Providers & Utilities**: [`LyricsProvider`](./classes.md#lyricsprovider), [`SponsorBlockProvider`](./classes.md#sponsorblockprovider), [`AutoplayProvider`](/api/AutoplayProvider.md), [`GroupProvider`](/api/GroupProvider.md), [`MiniMap`](./classes.md#minimap), [`TypedEmitter`](./classes.md#typedemitter)

</div>

<div class="tip custom-block" style="padding-top: 8px">

### 📐 [Types & Interfaces](./types.md)
Complete TypeScript type dictionary covering configurations, filter parameters, event payloads, and interface contracts.
- **Options & Configs**: [`ManagerOptions`](./types.md#manageroptions), [`PlayerCreateOptions`](./types.md#playercreateoptions), [`PlayerLifecycleOptions`](./types.md#playerlifecycleoptions), [`NodeOptions`](./types.md#nodeoptions), [`QueueOptions`](./types.md#queueoptions), [`FairPlayOptions`](./types.md#fairplayoptions)
- **Audio DSP Filters**: [`FilterOptions`](./types.md#filteroptions), [`EqualizerBand`](./types.md#equalizerband), [`TimescaleOptions`](./types.md#timescaleoptions), [`KaraokeOptions`](./types.md#karaokeoptions), [`ReverbOptions`](./types.md#reverboptions), etc.
- **Lifecycle & Automation Payloads**: [`PlayerContextPayload`](./types.md#playercontextpayload), [`PlayerIdlePayload`](./types.md#playeridlepayload), [`PlayerEmptyPayload`](./types.md#playeremptypayload), [`PlayerPausePayload`](./types.md#playerpausepayload), [`PlayerResumePayload`](./types.md#playerresumepayload), [`PlayerTimeoutPayload`](./types.md#playertimeoutpayload), [`PlayerDisconnectPayload`](./types.md#playerdisconnectpayload), [`PlayerDestroyPayload`](./types.md#playerdestroypayload), [`PlayerReconnectPayload`](./types.md#playerreconnectpayload), [`PlayerMovePayload`](./types.md#playermovepayload)
- **Event Maps**: [`ManagerEvents`](./types.md#managerevents) (All 32+ event signatures)
- **Contracts**: [`ITrackInfo`](./types.md#itrackinfo), [`ITrack`](./types.md#itrack), [`IPlayer`](./types.md#iplayer), [`IQueue`](./types.md#iqueue), [`INode`](./types.md#inode), [`IManager`](./types.md#imanager)

</div>

<div class="tip custom-block" style="padding-top: 8px">

### ⚙️ [Constants & Protocols](./constants.md)
Foundational constants, preset configurations, and search protocol mappings.
- **Package Metadata**: `LIBRARY_NAME`, `LIBRARY_VERSION`, `DEFAULT_PROTOCOL_VERSION`, `DEFAULT_USER_AGENT`
- **Internal Defaults**: `DEFAULT_PLAYER_LIFECYCLE_OPTIONS`
- **Built-in DSP Presets**: `BUILTIN_FILTERS` (8D, Nightcore, Vaporwave, Bassboost, Soft, Pop, Karaoke, etc.)
- **Platform Protocol Mapping**: `DEFAULT_SEARCH_PLATFORMS`, `resolveSearchIdentifier()`

</div>

---

## 📦 Package Import Matrix

EchoLink is packaged as a dual-module library, providing full compatibility with both CommonJS (`require`) and ES Modules (`import`).

::: code-group

```javascript [JavaScript]
// Direct class, hook, and connector imports in JavaScript
const { 
  EchoLink, 
  PlayerManager,
  NodeManager,
  Player, 
  Queue, 
  Filters, 
  Node, 
  Connectors, 
  useEchoLink,
  usePlayer,
  createPlayer,
  destroyPlayer,
  search,
  useQueue,
  useTrack,
  useFilters,
  usePlayerManager,
  useNodeManager,
  useNode,
  useLyrics,
  useSponsorBlock,
  BUILTIN_FILTERS, 
  DEFAULT_PLAYER_LIFECYCLE_OPTIONS 
} = require("echolink.js");
```

```typescript [TypeScript]
// Direct class, hook, interface, and type imports in TypeScript
import { 
  EchoLink, 
  PlayerManager,
  NodeManager,
  Player, 
  Queue, 
  Filters, 
  Node, 
  Connectors, 
  useEchoLink,
  usePlayer,
  createPlayer,
  destroyPlayer,
  search,
  useQueue,
  useTrack,
  useFilters,
  usePlayerManager,
  useNodeManager,
  useNode,
  useLyrics,
  useSponsorBlock,
  BUILTIN_FILTERS, 
  DEFAULT_PLAYER_LIFECYCLE_OPTIONS,
  type ManagerOptions,
  type PlayerCreateOptions,
  type PlayerLifecycleOptions,
  type ITrack,
  type SearchResultPayload
} from "echolink.js";
```

:::
