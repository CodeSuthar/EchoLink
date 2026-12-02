import { describe, expect, it, vi } from "vitest";
import { TypedEmitter } from "../../src/utils/TypedEmitter.ts";

interface TestEvents {
  testEvent: (msg: string, count: number) => void;
  onceEvent: (id: string) => void;
  error: (err: Error) => void;
}

describe("TypedEmitter", () => {
  it("should register and trigger listeners with exact typed arguments", () => {
    const emitter = new TypedEmitter<TestEvents>();
    const fn = vi.fn();

    emitter.on("testEvent", fn);
    expect(emitter.listenerCount("testEvent")).toBe(1);

    emitter.emit("testEvent", "hello", 42);
    expect(fn).toHaveBeenCalledWith("hello", 42);

    emitter.off("testEvent", fn);
    expect(emitter.listenerCount("testEvent")).toBe(0);

    emitter.emit("testEvent", "world", 99);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("should support once listener", () => {
    const emitter = new TypedEmitter<TestEvents>();
    const fn = vi.fn();

    emitter.once("onceEvent", fn);
    emitter.emit("onceEvent", "first");
    emitter.emit("onceEvent", "second");

    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith("first");
  });
});
