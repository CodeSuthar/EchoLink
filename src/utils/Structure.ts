/**
 * EchoLink - Structure Registry
 *
 * Allows global registration and extension of core EchoLink entities (Player, Queue, Filters, Node, etc.).
 */

import { Filters } from "../structures/Filters.ts";
import { Node } from "../structures/Node.ts";
import { Player } from "../structures/Player.ts";
import { Queue } from "../structures/Queue.ts";
import { SearchResult } from "../structures/SearchResult.ts";
import { Track } from "../structures/Track.ts";

export type StructureName = "Player" | "Queue" | "Node" | "Filters" | "Track" | "SearchResult";

const defaultStructures: Record<string, any> = {
  Player,
  Queue,
  Node,
  Filters,
  Track,
  SearchResult,
};

const customStructures: Record<string, any> = {};

// biome-ignore lint/complexity/noStaticOnlyClass: Familiar static structure registry matching Moonlink and Erela.js
export abstract class Structure {
  /**
   * Retrieves the current constructor for a registered structure.
   */
  public static get<T = any>(name: StructureName | string): T {
    return customStructures[name] ?? defaultStructures[name];
  }

  /**
   * Registers a custom class for a structure.
   */
  public static set(name: StructureName | string, structure: any): void {
    if (typeof name !== "string" || !name.trim()) {
      throw new TypeError("EchoLink Structure: Name must be a non-empty string.");
    }
    customStructures[name] = structure;
  }

  /**
   * Extends an existing structure with custom methods or properties.
   */
  public static extend(name: StructureName | string, extender: (baseClass: any) => any): void {
    if (typeof extender !== "function") {
      throw new TypeError("EchoLink Structure: Extender must be a function.");
    }
    const base = Structure.get(name);
    if (!base) {
      throw new TypeError(`EchoLink Structure: "${name}" is not a valid structure to extend.`);
    }
    const extended = extender(base);
    customStructures[name] = extended;
  }

  /**
   * Resets all custom structure extensions back to EchoLink defaults.
   */
  public static reset(): void {
    for (const key of Object.keys(customStructures)) {
      delete customStructures[key];
    }
  }
}
