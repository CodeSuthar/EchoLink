/**
 * EchoLink - TypedEmitter
 *
 * A lightweight, high-performance, strictly typed event emitter.
 */

export type AnyListener = (...args: unknown[]) => void;

export class TypedEmitter<Events extends { [K in keyof Events]: (...args: any[]) => void }> {
  private readonly _listeners = new Map<keyof Events, Set<AnyListener>>();

  /** Registers a persistent event listener */
  public on<K extends keyof Events>(event: K, listener: Events[K]): this {
    let set = this._listeners.get(event);
    if (!set) {
      set = new Set();
      this._listeners.set(event, set);
    }
    set.add(listener as unknown as AnyListener);
    return this;
  }

  /** Registers a one-time event listener */
  public once<K extends keyof Events>(event: K, listener: Events[K]): this {
    const onceWrapper = ((...args: Parameters<Events[K]>) => {
      this.off(event, onceWrapper as unknown as Events[K]);
      listener(...args);
    }) as unknown as Events[K];

    return this.on(event, onceWrapper);
  }

  /** Removes a registered listener */
  public off<K extends keyof Events>(event: K, listener: Events[K]): this {
    const set = this._listeners.get(event);
    if (set) {
      set.delete(listener as unknown as AnyListener);
      if (set.size === 0) {
        this._listeners.delete(event);
      }
    }
    return this;
  }

  /** Emits an event with typed arguments */
  public emit<K extends keyof Events>(event: K, ...args: Parameters<Events[K]>): boolean {
    const set = this._listeners.get(event);
    if (!set || set.size === 0) return false;

    // Clone listener set to prevent mutation side-effects during dispatch
    for (const fn of [...set]) {
      try {
        fn(...args);
      } catch (err) {
        const errorKey = "error" as unknown as keyof Events;
        if (event !== errorKey && this._listeners.has(errorKey)) {
          const errorSet = this._listeners.get(errorKey);
          if (errorSet) {
            for (const errorFn of [...errorSet]) {
              errorFn(err);
            }
          }
        } else {
          throw err;
        }
      }
    }
    return true;
  }

  /** Returns the count of registered listeners for an event */
  public listenerCount<K extends keyof Events>(event: K): number {
    return this._listeners.get(event)?.size ?? 0;
  }

  /** Removes all listeners for an event or all events */
  public removeAllListeners<K extends keyof Events>(event?: K): this {
    if (event) {
      this._listeners.delete(event);
    } else {
      this._listeners.clear();
    }
    return this;
  }
}
