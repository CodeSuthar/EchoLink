---
title: NodeLink vs Lavalink v4
description: Understanding audio server differences, why NodeLink is recommended, and setup guides for both servers.
---

# ⚡ Audio Servers: NodeLink vs Lavalink v4

**EchoLink** connects your Discord bot to an external audio streaming server that handles the CPU-intensive tasks of decoding, audio filtering, resamping, and transmitting Opus voice packets to Discord's voice gateways.

EchoLink natively supports both **NodeLink** and **Lavalink v4**. However, **NodeLink** is the recommended choice.

---

## ⚖️ NodeLink vs Lavalink v4 Comparison

| Feature | NodeLink (Recommended) | Lavalink v4 |
| :--- | :--- | :--- |
| **Runtime** | 100% Pure Node.js | Java (JVM 17+) |
| **Memory Footprint** | Extremely low (~60MB–120MB idle) | Higher (~300MB–800MB JVM) |
| **Startup Speed** | Instant (< 1 second) | Moderate (5–15 seconds JVM warmup) |
| **Built-in Sources** | 15+ platforms (YouTube, Spotify, Deezer, Apple Music, SoundCloud, Bandcamp, Twitch, etc.) | Requires external Java plugins |
| **Smart Autoplay** | Native `ytrec:` endpoint | Requires manual playlist searching |
| **Lyrics Support** | Built-in LRCLIB integration | Requires Java plugin |
| **SponsorBlock** | Built-in segment filtering | Requires Java plugin |
| **Crossfade Mixing** | Native overlapping PCM `CrossfadeController` & `nextTrack` preloading | Not supported natively (EchoLink uses sequential volume fade fallback) |
| **Tape Up / Tape Down** | Native `fading` REST payload & `TapeTransformer` resampling | Not supported natively (EchoLink uses stepped `timescale` filter fallback) |
| **Installation** | Single `git clone` & `pnpm install` or Docker | Requires Java JDK 17, `application.yml`, and JAR downloads |

---

## 🚀 Setting Up NodeLink (Recommended)

NodeLink is an ultra-fast, lightweight audio server built completely in Node.js by PerformanC.

### Method 1: Git & Node.js

1. **Clone the repository:**
   ```bash
   git clone https://github.com/PerformanC/NodeLink.git
   cd NodeLink
   ```

2. **Install dependencies:**
   ```bash
   pnpm install
   # or npm install
   ```

3. **Configure `config.js`:**
   ```javascript
   export default {
     server: {
       port: 2333,
       password: "youshallnotpass",
       address: "0.0.0.0"
     },
     sources: {
       youtube: true,
       spotify: true,
       deezer: true,
       soundcloud: true,
       applemusic: true
     }
   };
   ```

4. **Start NodeLink:**
   ```bash
   node index.js
   ```

### Method 2: Docker

```bash
docker run -d \
  --name nodelink \
  -p 2333:2333 \
  -e SERVER_PASSWORD=youshallnotpass \
  ghcr.io/performanc/nodelink:latest
```

---

## ☕ Setting Up Lavalink v4 (Alternative)

If your infrastructure already runs traditional Java Lavalink servers, EchoLink works out of the box with Lavalink v4.

1. Ensure **Java 17 or 21** is installed:
   ```bash
   java -version
   ```

2. Download the latest `Lavalink.jar` from the [Lavalink GitHub Releases](https://github.com/lavalink-devs/Lavalink/releases).

3. Create an `application.yml` file in the same directory:
   ```yaml
   server:
     port: 2333
     address: 0.0.0.0

   lavalink:
     server:
       password: "youshallnotpass"
       sources:
         youtube: false
         bandcamp: true
         soundcloud: true
         twitch: true
         vimeo: true
         http: true
         local: false
       filters:
         volume: true
         equalizer: true
         karaoke: true
         timescale: true
         tremolo: true
         vibrato: true
         distortion: true
         rotation: true
         channelMix: true
         lowPass: true
       bufferDurationMs: 400
       frameBufferDurationMs: 5000
       opusEncodingQuality: 10
       resamplingQuality: HIGH
       trackStuckThresholdMs: 10000
       useSeekGhosting: true
       youtubePlaylistLoadLimit: 6
       playerUpdateInterval: 5
       youtubeSearchEnabled: true
       soundcloudSearchEnabled: true
       gc-warnings: true

   logging:
     file:
       path: ./logs/lavalink.log
     level:
       root: INFO
       lavalink: INFO
   ```

4. Run Lavalink:
   ```bash
   java -jar Lavalink.jar
   ```

---

## 🔗 Connecting EchoLink to Your Audio Server

In your bot's code, define your audio server in the `nodes` array:

::: code-group
```javascript [JavaScript]
const { EchoLink, Connectors } = require("echolink.js");

const echolink = new EchoLink({
  nodes: [
    {
      identifier: "Primary-NodeLink",
      host: "localhost",
      port: 2333,
      password: "youshallnotpass",
      secure: false, // Set to true if using SSL/WSS (port 443)
    },
  ],
  connector: new Connectors.DiscordJS(client),
});
```
```typescript [TypeScript]
import { EchoLink, Connectors, type ManagerOptions } from "echolink.js";

const options: ManagerOptions = {
  nodes: [
    {
      identifier: "Primary-NodeLink",
      host: "localhost",
      port: 2333,
      password: "youshallnotpass",
      secure: false, // Set to true if using SSL/WSS (port 443)
    },
  ],
  connector: new Connectors.DiscordJS(client),
};

const echolink = new EchoLink(options);
```
:::

---

## ⏭️ Next Step

Now explore the **[System Architecture](/architecture/overview.md)** to learn how EchoLink manages node clusters, failover, and audio dispatching.
