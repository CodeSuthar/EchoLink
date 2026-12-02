---
layout: home

hero:
  name: "EchoLink"
  text: "High-Performance Discord Audio Client"
  tagline: "Developer-first audio client for Discord.js v14, NodeLink, and Lavalink featuring FairPlay queueing, real-time DSP audio filters, and minimal boilerplate."
  image:
    src: /echo-echo.png
    alt: EchoLink Logo (Echo Echo from Ben 10)
  actions:
    - theme: brand
      text: 🚀 Quickstart Guide
      link: /getting-started/quickstart
    - theme: alt
      text: 🪝 Access Hooks
      link: /api/hooks
    - theme: alt
      text: 📦 Package Reference
      link: /reference/
    - theme: alt
      text: 📚 API Reference
      link: /api/manager
    - theme: alt
      text: ⚡ NodeLink vs Lavalink
      link: /getting-started/audio-servers
    - theme: alt
      text: ⚖️ FairPlay Mechanics
      link: /features/fairplay

features:
  - icon: ⚡
    title: NodeLink & Lavalink Dual Support
    details: First-class support for NodeLink (100% pure Node.js with built-in multi-source support) alongside backwards-compatible Lavalink v4 integration.

  - icon: ⚖️
    title: FairPlay Queueing
    details: Dynamic round-robin track interleaving prevents single-user queue domination, ensuring every listener in voice gets an equal turn to hear their songs.

  - icon: 🎛️
    title: Real-Time DSP Audio Filters
    details: Built-in audio presets including Bass Boost, 8D, Nightcore, Vaporwave, Tremolo, Vibrato, Karaoke, Timescale, and customizable 15-band Equalizer settings.

  - icon: 🔌
    title: Streamlined Voice Handling
    details: Automatic voice channel discovery, gateway event packet routing, guild voice adapter attachment, and smart payload validation.

  - icon: 🧠
    title: Smart Autoplay Engine
    details: Continuous stream recommendation powered by NodeLink's native `ytrec:` endpoint, YouTube Mix playlists, and algorithmic fallback searches.

  - icon: 🛡️
    title: Pluggable Structure Extension
    details: Extend or replace core internal classes — pass custom subclasses for `Player`, `Queue`, `Filters`, or `Node` directly via `ManagerOptions`.

  - icon: 📝
    title: Synchronized Lyrics & SponsorBlock
    details: Real-time time-stamped lyrics extraction via LRCLIB and automated segment skipping (sponsor, intro, outro, dialogue) built into the player.

  - icon: 💎
    title: Strict TypeScript Support
    details: Written in TypeScript with strict typing, full generic parameter inference, deep JSDoc annotations, and clean architectural separation.
---

<div style="display: flex; flex-direction: column; align-items: center; text-align: center; margin: 4rem 1rem 2rem 1rem; padding: 2.5rem 1.5rem; background: var(--vp-c-bg-soft); border-radius: 16px; border: 1px solid var(--vp-c-gutter);">
  <h2 style="font-size: 1.85rem; font-weight: 700; margin-bottom: 0.75rem; color: var(--vp-c-text-1);">
    🔊 Powering Modern Discord Audio
  </h2>
  <p style="max-width: 680px; font-size: 1.05rem; line-height: 1.6; color: var(--vp-c-text-2); margin-bottom: 1.75rem;">
    EchoLink is an audio library designed for Discord.js v14 bots, providing fast audio streaming, least-load node balancing, and intuitive controls.
  </p>

  <div style="display: flex; gap: 1rem; flex-wrap: wrap; justify-content: center; margin-bottom: 2rem;">
    <a href="/getting-started/quickstart" style="background: #00D26A; color: #052e16; padding: 0.75rem 1.5rem; border-radius: 8px; font-weight: 700; text-decoration: none; display: inline-flex; align-items: center; gap: 0.5rem; box-shadow: 0 4px 14px rgba(0, 210, 106, 0.4);">
      🚀 Get Started in 5 Minutes
    </a>
    <a href="https://github.com/CodeSuthar/EchoLink" target="_blank" rel="noopener noreferrer" style="background: var(--vp-c-bg-mute); color: var(--vp-c-text-1); padding: 0.75rem 1.5rem; border-radius: 8px; font-weight: 600; text-decoration: none; display: inline-flex; align-items: center; gap: 0.5rem; border: 1px solid var(--vp-c-gutter);">
      ⭐ View on GitHub
    </a>
    <a href="https://discord.gg/6UwVYHu2zu" target="_blank" rel="noopener noreferrer" style="background: #5865F2; color: #fff; padding: 0.75rem 1.5rem; border-radius: 8px; font-weight: 600; text-decoration: none; display: inline-flex; align-items: center; gap: 0.5rem; box-shadow: 0 4px 14px rgba(88, 101, 242, 0.4);">
      💬 Join Discord Community
    </a>
  </div>

  <div style="width: 100%; max-width: 600px; text-align: left; background: var(--vp-code-block-bg); border-radius: 12px; border: 1px solid var(--vp-c-gutter); padding: 1.25rem 1.5rem; font-family: var(--vp-font-family-mono); font-size: 0.9rem;">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.5rem; border-bottom: 1px solid var(--vp-c-gutter); padding-bottom: 0.5rem;">
      <span style="color: var(--vp-c-text-2); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 600;">⚡ Quick Install (npm: echolink.js)</span>
      <span style="color: #00D26A; font-size: 0.8rem; font-weight: 600;">v2.0.0</span>
    </div>
    <div style="color: var(--vp-c-text-1); line-height: 1.8;">
      <span style="color: #00D26A;">npm</span> install echolink.js discord.js<br />
      <span style="color: var(--vp-c-text-3);"># or with pnpm</span><br />
      <span style="color: #00D26A;">pnpm</span> add echolink.js discord.js
    </div>
  </div>
</div>
