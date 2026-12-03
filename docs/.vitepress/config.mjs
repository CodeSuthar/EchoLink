import { defineConfig } from "vitepress";
import { withMermaid } from "vitepress-plugin-mermaid";

function resolveVitePressBase(rawBase = process.env.VITEPRESS_BASE) {
  const trimmed = rawBase?.trim();
  if (!trimmed || trimmed === "/") {
    return "/";
  }
  const withLeadingSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return withLeadingSlash.endsWith("/") ? withLeadingSlash : `${withLeadingSlash}/`;
}

export default withMermaid(
  defineConfig({
    base: resolveVitePressBase(),
    title: "EchoLink",
    description:
      "Ultra-fast, beginner-friendly audio client for NodeLink and Lavalink with FairPlay, real-time DSP audio filters, and seamless Discord.js v14 integration.",
    cleanUrls: true,
    ignoreDeadLinks: true,
    head: [
      ["link", { rel: "icon", href: "/favicon.png" }],
      ["link", { rel: "stylesheet", href: "https://cdn.jsdelivr.net/npm/katex@0.16.8/dist/katex.min.css" }],
      ["meta", { name: "google-site-verification", content: "9CbNlFEVWRHuV2VJ02gDhaoyebT0YBRfwnLIf5z2MWI" }],
      ["meta", { name: "theme-color", content: "#00D26A" }],
      ["meta", { property: "og:type", content: "website" }],
      ["meta", { property: "og:title", content: "EchoLink Documentation" }],
      [
        "meta",
        {
          property: "og:description",
          content:
            "Modern, server-agnostic audio client for Discord bots powered by NodeLink and Lavalink.",
        },
      ],
      ["meta", { property: "og:url", content: "https://echolink.js.org/" }],
      ["meta", { property: "og:image", content: "https://echolink.js.org/logo.png" }],
    ],

    markdown: {
      math: true,
    },

    mermaid: {
      securityLevel: "loose",
      startOnLoad: false,
    },
    mermaidPlugin: {
      class: "mermaid",
    },

    themeConfig: {
      logo: "/logo.png",
      siteTitle: "EchoLink",

      nav: [
        { text: "Getting Started", link: "/getting-started/overview" },
        { text: "Architecture", link: "/architecture/overview" },
        {
          text: "API Reference",
          items: [
            { text: "Access Hooks", link: "/api/hooks" },
            { text: "EchoLink Client", link: "/api/manager" },
            { text: "PlayerManager", link: "/api/PlayerManager" },
            { text: "Player", link: "/api/player" },
            { text: "Queue", link: "/api/queue" },
            { text: "Filters & Presets", link: "/api/filters" },
            { text: "Node & NodeManager", link: "/api/nodes" },
            { text: "Track & SearchResult", link: "/api/tracks" },
            { text: "AutoplayProvider", link: "/api/AutoplayProvider" },
            { text: "GroupProvider", link: "/api/GroupProvider" },
            { text: "Class Extensibility", link: "/api/structure" },
          ],
        },
        {
          text: "Package Reference",
          items: [
            { text: "Reference Overview", link: "/reference/" },
            { text: "Classes Directory", link: "/reference/classes" },
            { text: "Types & Interfaces", link: "/reference/types" },
            { text: "Constants & Protocols", link: "/reference/constants" },
          ],
        },
        {
          text: "Features",
          items: [
            { text: "Library Connectors", link: "/features/connectors" },
            { text: "FairPlay Queueing", link: "/features/fairplay" },
            { text: "Audio Sources", link: "/features/sources" },
            { text: "Autoplay Recommendations", link: "/features/autoplay" },
            { text: "Player Groups", link: "/features/groups" },
            { text: "Synchronized Lyrics", link: "/features/lyrics" },
            { text: "SponsorBlock Skipping", link: "/features/sponsorblock" },
          ],
        },
        { text: "Examples", link: "/examples/basic-bot" },
        {
          text: "Ecosystem",
          items: [
            { text: "Reverb Music Bot (Sister Project)", link: "https://github.com/CodeSuthar/Reverb" },
            { text: "NodeLink Audio Server", link: "https://github.com/PerformanC/NodeLink" },
            { text: "Discord Support Server", link: "https://discord.gg/6UwVYHu2zu" },
          ],
        },
      ],

      sidebar: [
        {
          text: "🚀 Getting Started",
          collapsed: false,
          items: [
            { text: "Overview & Features", link: "/getting-started/overview" },
            { text: "Quickstart (Discord.js v14)", link: "/getting-started/quickstart" },
            { text: "Installation", link: "/getting-started/installation" },
            { text: "NodeLink vs Lavalink", link: "/getting-started/audio-servers" },
            { text: "Repository README", link: "/getting-started/readme" },
          ],
        },
        {
          text: "🏗️ System Architecture",
          collapsed: false,
          items: [
            { text: "Architecture Overview", link: "/architecture/overview" },
            { text: "Node Balancing & Failover", link: "/architecture/nodes" },
            { text: "FairPlay Mechanics", link: "/architecture/fairplay" },
            { text: "Events & Lifecycle", link: "/architecture/events" },
          ],
        },
        {
          text: "📚 API Reference",
          collapsed: false,
          items: [
            { text: "Access Hooks", link: "/api/hooks" },
            { text: "EchoLink Client", link: "/api/manager" },
            { text: "PlayerManager", link: "/api/PlayerManager" },
            { text: "Player", link: "/api/player" },
            { text: "Queue", link: "/api/queue" },
            { text: "Filters & Presets", link: "/api/filters" },
            { text: "Node & NodeManager", link: "/api/nodes" },
            { text: "Track & SearchResult", link: "/api/tracks" },
            { text: "AutoplayProvider", link: "/api/AutoplayProvider" },
            { text: "GroupProvider", link: "/api/GroupProvider" },
            { text: "Class Extensibility", link: "/api/structure" },
          ],
        },
        {
          text: "📦 Package Reference",
          collapsed: false,
          items: [
            { text: "Reference Overview", link: "/reference/" },
            { text: "Classes Directory", link: "/reference/classes" },
            { text: "Types & Interfaces", link: "/reference/types" },
            { text: "Constants & Protocols", link: "/reference/constants" },
          ],
        },
        {
          text: "🎛️ Features & Engine",
          collapsed: false,
          items: [
            { text: "Library Connectors", link: "/features/connectors" },
            { text: "FairPlay In-Depth", link: "/features/fairplay" },
            { text: "Audio Sources & Platforms", link: "/features/sources" },
            { text: "Smart Autoplay Engine", link: "/features/autoplay" },
            { text: "Player Groups", link: "/features/groups" },
            { text: "Synchronized Lyrics", link: "/features/lyrics" },
            { text: "SponsorBlock Integration", link: "/features/sponsorblock" },
            { text: "TypeScript & Typing Parity", link: "/features/typescript" },
          ],
        },
        {
          text: "⚙️ Configuration",
          collapsed: false,
          items: [
            { text: "Manager Options", link: "/configuration/manager-options" },
            { text: "Queue & Persistence Options", link: "/configuration/queue-options" },
          ],
        },
        {
          text: "💡 Examples & Recipes",
          collapsed: false,
          items: [
            { text: "Complete Music Bot", link: "/examples/basic-bot" },
            { text: "Advanced Filter Controls", link: "/examples/filters-and-controls" },
            { text: "Custom Structure Injection", link: "/examples/custom-structures" },
          ],
        },
        {
          text: "🩺 Troubleshooting",
          collapsed: true,
          items: [
            { text: "Frequently Asked Questions", link: "/troubleshooting/faq" },
            { text: "Error Solutions Guide", link: "/troubleshooting/errors" },
          ],
        },
        {
          text: "📖 About & Releases",
          collapsed: false,
          items: [
            { text: "The EchoLink Story", link: "/about/story" },
            { text: "Release Changelog", link: "/about/changelog" },
          ],
        },
      ],

      socialLinks: [
        { icon: "github", link: "https://github.com/CodeSuthar/EchoLink" },
        { icon: "discord", link: "https://discord.gg/6UwVYHu2zu" },
      ],

      footer: {
        message:
          'Released under the <a href="https://github.com/CodeSuthar/EchoLink/blob/main/LICENSE" target="_blank" rel="noopener noreferrer" style="color: #00D26A; font-weight: 600;">Apache 2.0 License</a>. Fully Open Source.',
        copyright:
          'Copyright © 2026 — maintained by <a href="https://github.com/CodeSuthar" target="_blank" rel="noopener noreferrer" style="color: #00D26A; font-weight: 600;">Aditya Suthar (CodeSuthar)</a> and the EchoLink community.',
      },

      search: {
        provider: "local",
      },
    },
  }),
);
