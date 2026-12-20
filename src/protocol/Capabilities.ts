/**
 * EchoLink - Capability Registry
 *
 * Discovers and manages server capabilities, installed plugins, supported sources,
 * and audio filters. Decides optimal execution strategy (native, plugin, or client fallback).
 */

import type { NodeInfo } from "../typings/protocol.ts";

export type FeatureType =
  | "lyrics"
  | "sponsorblock"
  | "groups"
  | "fading"
  | "crossfade"
  | "tape"
  | "highpass"
  | "mix"
  | "voicereceive"
  | "chapters"
  | "meaning";

export type ExecutionStrategy = "native" | "plugin" | "client";

export class CapabilityRegistry {
  public isNodeLink = false;
  public version = "unknown";
  public readonly sources = new Set<string>();
  public readonly filters = new Set<string>();
  public readonly plugins = new Map<string, string>();
  public readonly capabilities = new Set<string>();

  /** Parses node info and headers to discover node capabilities. */
  public registerFromInfo(info: Partial<NodeInfo> | null, headers?: Headers | null): void {
    const headerFlag =
      headers?.get("iamnodelink") || headers?.get("IamNodelink") || headers?.get("IAMNODELINK");
    const headerIsNodeLink = typeof headerFlag === "string" && headerFlag.toLowerCase() === "true";
    this.isNodeLink = Boolean(info?.isNodelink) || headerIsNodeLink;

    if (info?.version?.semver) {
      this.version = info.version.semver;
    }

    this.sources.clear();
    if (Array.isArray(info?.sourceManagers)) {
      for (const source of info.sourceManagers) {
        this.sources.add(source.toLowerCase());
      }
    }

    this.filters.clear();
    if (Array.isArray(info?.filters)) {
      for (const filter of info.filters) {
        this.filters.add(filter.toLowerCase());
      }
    }

    this.plugins.clear();
    if (Array.isArray(info?.plugins)) {
      for (const plugin of info.plugins) {
        this.plugins.set(plugin.name.toLowerCase(), plugin.version);
      }
    }

    this.capabilities.clear();

    if (this.isNodeLink) {
      this.capabilities.add("server:nodelink");
      this.capabilities.add("lyrics:native");
      this.capabilities.add("sponsorblock:native");
      this.capabilities.add("groups:native");
      this.capabilities.add("fading:native");
      this.capabilities.add("crossfade:native");
      this.capabilities.add("tape:native");
      this.capabilities.add("nexttrack:native");
      this.capabilities.add("mix:native");
      this.capabilities.add("voicereceive:native");
      this.capabilities.add("loadstream:native");
      this.capabilities.add("chapters:native");
      this.capabilities.add("meaning:native");
    } else {
      this.capabilities.add("server:lavalink");

      if (this.hasPluginContaining("lyrics")) {
        this.capabilities.add("lyrics:plugin");
      }
      if (this.hasPluginContaining("sponsorblock")) {
        this.capabilities.add("sponsorblock:plugin");
      }
      if (this.hasPluginContaining("voice-receive")) {
        this.capabilities.add("voicereceive:plugin");
      }
      if (this.hasPluginContaining("filter") || this.hasPluginContaining("dsp")) {
        this.capabilities.add("filters:plugin");
      }
    }
  }

  public has(capability: string): boolean {
    return this.capabilities.has(capability);
  }

  public hasSource(source: string): boolean {
    return this.sources.has(source.toLowerCase());
  }

  public hasFilter(filter: string): boolean {
    return this.filters.has(filter.toLowerCase());
  }

  public hasPlugin(name: string): boolean {
    return this.plugins.has(name.toLowerCase());
  }

  public hasPluginContaining(term: string): boolean {
    const lowered = term.toLowerCase();
    for (const name of this.plugins.keys()) {
      if (name.includes(lowered)) return true;
    }
    return false;
  }

  public getStrategy(feature: FeatureType): ExecutionStrategy {
    switch (feature) {
      case "lyrics":
        if (this.isNodeLink) return "native";
        if (this.hasPluginContaining("lyrics")) return "plugin";
        return "client";

      case "sponsorblock":
        if (this.isNodeLink) return "native";
        if (this.hasPluginContaining("sponsorblock")) return "plugin";
        return "client";

      case "groups":
      case "fading":
      case "crossfade":
      case "tape":
      case "mix":
      case "chapters":
      case "meaning":
        return this.isNodeLink ? "native" : "client";

      case "voicereceive":
        if (this.isNodeLink) return "native";
        if (this.hasPluginContaining("voice-receive")) return "plugin";
        return "client";

      case "highpass":
        if (this.isNodeLink || this.hasFilter("highpass") || this.hasPluginContaining("dsp")) {
          return "native";
        }
        return "client";

      default:
        return "client";
    }
  }
}
