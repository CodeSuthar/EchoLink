/**
 * EchoLink - ThrottledQueue
 *
 * A concurrency-limited asynchronous queue with backpressure delay.
 * Eliminates burst-overload during cluster failovers and mass migrations.
 */

export interface ThrottledQueueOptions {
  concurrency?: number;
  backpressureDelayMs?: number;
}

interface QueuedTask<T> {
  task: () => Promise<T>;
  resolve: (value: T | PromiseLike<T>) => void;
  reject: (reason?: unknown) => void;
}

export class ThrottledQueue {
  private queue: Array<QueuedTask<unknown>> = [];
  private activeCount = 0;
  private concurrency: number;
  private backpressureDelayMs: number;
  private paused = false;

  constructor(options: ThrottledQueueOptions = {}) {
    this.concurrency = Math.max(1, options.concurrency ?? 5);
    this.backpressureDelayMs = Math.max(0, options.backpressureDelayMs ?? 25);
  }

  /** Schedules a task to execute within concurrency limits */
  public add<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push({
        task: task as () => Promise<unknown>,
        resolve: resolve as (val: unknown) => void,
        reject,
      });
      this.processNext();
    });
  }

  /** The number of pending tasks waiting in the queue */
  public get size(): number {
    return this.queue.length;
  }

  /** The number of actively executing tasks */
  public get running(): number {
    return this.activeCount;
  }

  /** Temporarily pauses execution of queued tasks */
  public pause(): void {
    this.paused = true;
  }

  /** Resumes processing queued tasks */
  public resume(): void {
    if (this.paused) {
      this.paused = false;
      this.processNext();
    }
  }

  /** Clears all pending tasks in the queue */
  public clear(): void {
    this.queue = [];
  }

  private processNext(): void {
    if (this.paused || this.activeCount >= this.concurrency || this.queue.length === 0) {
      return;
    }

    const item = this.queue.shift();
    if (!item) return;

    this.activeCount++;

    const run = async () => {
      try {
        const result = await item.task();
        item.resolve(result);
      } catch (error) {
        item.reject(error);
      } finally {
        this.activeCount--;
        if (this.backpressureDelayMs > 0) {
          setTimeout(() => this.processNext(), this.backpressureDelayMs);
        } else {
          this.processNext();
        }
      }
    };

    run();
  }
}
