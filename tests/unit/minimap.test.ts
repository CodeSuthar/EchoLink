import { describe, expect, it } from "vitest";
import { MiniMap } from "../../src/utils/MiniMap.ts";

describe("MiniMap", () => {
  it("should support basic map operations and functional methods", () => {
    const map = new MiniMap<string, { id: number; name: string }>();
    map.set("a", { id: 1, name: "Node A" });
    map.set("b", { id: 2, name: "Node B" });
    map.set("c", { id: 3, name: "Node C" });

    expect(map.size).toBe(3);

    // filter
    const filtered = map.filter((v) => v.id > 1);
    expect(filtered.size).toBe(2);
    expect(filtered.has("b")).toBe(true);
    expect(filtered.has("c")).toBe(true);

    // find
    const found = map.find((v) => v.name === "Node B");
    expect(found).toBeDefined();
    expect(found?.id).toBe(2);

    // map
    const names = map.map((v) => v.name);
    expect(names).toEqual(["Node A", "Node B", "Node C"]);

    // some & every
    expect(map.some((v) => v.id === 3)).toBe(true);
    expect(map.some((v) => v.id === 99)).toBe(false);
    expect(map.every((v) => v.id > 0)).toBe(true);
    expect(map.every((v) => v.id > 1)).toBe(false);

    // first & last
    expect(map.first()).toEqual({ id: 1, name: "Node A" });
    expect(map.last()).toEqual({ id: 3, name: "Node C" });

    // toJSON
    const json = map.toJSON();
    expect(json["a"]).toEqual({ id: 1, name: "Node A" });
  });
});
