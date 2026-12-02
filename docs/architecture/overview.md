---
title: System Architecture
description: Internal architectural overview of EchoLink, showing data flow, component hierarchies, and connection lifecycles.
---

# 🏗️ System Architecture

EchoLink is structured into decoupled, modular layers designed for high-throughput Discord bots. It operates as the bridge between Discord's gateway voice system, your bot application, and your audio streaming nodes (NodeLink or Lavalink).

---

## 🧭 High-Level Architecture Diagram

```mermaid
flowchart TD
    subgraph Discord_Infrastructure ["Discord Gateway & Voice"]
        D_GW["Discord Gateway WebSocket"]
        D_VOICE["Discord Voice Server"]
    end

    subgraph Bot_Application ["Discord Bot / Application Layer"]
        BOT["Client Application / Commands"]
        ADAPTER["Guild Voice Adapter"]
    end

    subgraph EchoLink_Core ["EchoLink Library Core"]
        MGR["EchoLink Manager"]
        NM["NodeManager"]
        PM["PlayerManager"]
        
        subgraph Guild_Instances ["Per-Guild Audio State"]
            PLAYER["Player Instance"]
            QUEUE["Queue / FairPlayQueue"]
            FILTERS["Filters DSP"]
        end
    end

    subgraph Audio_Servers ["Audio Server Cluster"]
        NL_1[("NodeLink Primary")]
        NL_2[("NodeLink Secondary")]
    end

    BOT -->|"search, createPlayer"| MGR
    D_GW -->|"raw voice state packets"| MGR
    MGR -->|"dispatch voice state"| PLAYER
    MGR --> NM
    MGR --> PM
    PM --> PLAYER
    PLAYER --> QUEUE
    PLAYER --> FILTERS
    PLAYER -->|"REST & WS control"| NM
    NM -->|"Least-Load Balancing"| NL_1
    NM -.->|"Failover on Error"| NL_2
    NL_1 -->|"Opus Voice Stream UDP"| D_VOICE
    PLAYER -->|"join voice"| ADAPTER
```

---

## 🧱 Component Breakdown

### 1. EchoLink (Manager)
The root coordinator (`echolink.js`).
- Holds references to `NodeManager` and `PlayerManager`.
- Receives Discord raw gateway events (`VOICE_STATE_UPDATE`, `VOICE_SERVER_UPDATE`) and passes them down to the correct guild's `Player`.
- Exposes top-level APIs: `search()`, `createPlayer()`, `getPlayer()`, `destroyPlayer()`, `init()`.
- Emits global lifecycle events forwarded from nodes and players.

### 2. NodeManager & Node
Handles audio node cluster orchestration (`src/structures/Node.ts`).
- Maintains persistent WebSockets to NodeLink/Lavalink nodes.
- Performs automatic reconnects with exponential backoff on connection drops.
- Collects real-time CPU, memory, frame drop, and player statistics.
- Implements the **Least-Load Balancing Algorithm** to ensure players are automatically routed to the healthiest server.

### 3. PlayerManager & Player
Controls per-guild playback sessions (`src/structures/Player.ts`).
- Maintains voice connection credentials (session ID, token, endpoint).
- Manages track playback (`play`, `pause`, `resume`, `stop`, `skip`, `seek`, `setVolume`, `setLoop`).
- Controls track loop modes (`off`, `track`, `queue`).
- Hosts the guild's `Queue` and `Filters`.
- Integrates with the **Autoplay Engine**, **LRCLIB Synchronized Lyrics**, and **SponsorBlock**.

### 4. Queue & FairPlay Queue
Manages the audio playlist for a guild (`src/structures/Queue.ts`).
- Standard FIFO queue mode or FairPlay round-robin mode.
- Provides atomic array operations: `add()`, `remove()`, `clear()`, `shuffle()`, `move()`, `removeDuplicates()`.
- Tracks `current` track, `previous` track, `duration`, and total track count.

### 5. Filters
Audio DSP filter pipeline (`src/structures/Filters.ts`).
- Calculates equalizer curves and audio transformation bands.
- Translates high-level methods (`setBassBoost`, `set8D`, `setNightcore`, `setVaporwave`, `setEqualizer`) into audio server payloads.
- Supports custom equalizer bands and user-defined filter presets.

---

## 🔄 Voice Connection Lifecycle

1. **User triggers `/play`:** Bot calls `echolink.createPlayer()` with `guildId`, `voiceChannelId`, and `textChannelId`.
2. **Auto-Resolution:** `player.connect()` requests a voice connection from Discord through the bot's voice adapter.
3. **Gateway Handshake:** Discord sends `VOICE_STATE_UPDATE` and `VOICE_SERVER_UPDATE` gateway packets.
4. **Packet Dispatch:** The bot passes these packets to `echolink.handleVoiceUpdate(packet)` (or `echolink.packetUpdate(packet)`).
5. **Node Handshake:** EchoLink translates voice tokens and endpoints into a `PATCH /v4/sessions/{sessionId}/players/{guildId}` request to the selected audio node.
6. **UDP Voice Streaming:** The audio node connects directly to Discord's voice servers and begins streaming Opus packets.

---

## ⏭️ Next Step

Read about **[Node Balancing & Failover](./nodes.md)** to see how EchoLink handles multi-node clusters and automatic failovers.
