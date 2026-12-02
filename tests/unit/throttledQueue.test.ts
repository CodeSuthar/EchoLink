import { describe, expect, it } from "vitest";
import { ThrottledQueue } from "../../src/utils/ThrottledQueue.ts";

describe("ThrottledQueue", () => {
  it("should enforce concurrency limits and resolve tasks in order", async () => {
    const queue = new ThrottledQueue({ concurrency: 2, backpressureDelayMs: 5 });
    let maxConcurrent = 0;
    let active = 0;

    const createTask = (val: number, ms: number) => {
      return queue.add(async () => {
        active++;
        maxConcurrent = Math.max(maxConcurrent, active);
        await new Promise((resolve) => setTimeout(resolve, ms));
        active--;
        return val * 2;
      });
    };

    const p1 = createTask(1, 20);
    const p2 = createTask(2, 20);
    const p3 = createTask(3, 20);
    const p4 = createTask(4, 20);

    const results = await Promise.all([p1, p2, p3, p4]);

    expect(results).toEqual([2, 4, 6, 8]);
    expect(maxConcurrent).toBeLessThanOrEqual(2);
    expect(queue.size).toBe(0);
    expect(queue.running).toBe(0);
  });

  it("should propagate task errors without blocking subsequent tasks", async () => {
    const queue = new ThrottledQueue({ concurrency: 1, backpressureDelayMs: 0 });

    const failed = queue.add(async () => {
      throw new Error("Task failed");
    });

    const succeeded = queue.add(async () => {
      return "Recovered";
    });

    await expect(failed).rejects.toThrow("Task failed");
    await expect(succeeded).resolves.toBe("Recovered");
  });
});
