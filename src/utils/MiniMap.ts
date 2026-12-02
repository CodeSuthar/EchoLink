/**
 * EchoLink - MiniMap
 *
 * A high-performance Map extension providing functional collection methods
 * for managing active nodes, players, and caches.
 */

export class MiniMap<K, V> extends Map<K, V> {
  /** Filters items and returns a new MiniMap containing matches */
  public filter(predicate: (value: V, key: K, map: this) => boolean): MiniMap<K, V> {
    const result = new MiniMap<K, V>();
    for (const [key, value] of this) {
      if (predicate(value, key, this)) {
        result.set(key, value);
      }
    }
    return result;
  }

  /** Finds the first item satisfying the predicate */
  public find(predicate: (value: V, key: K, map: this) => boolean): V | undefined {
    for (const [key, value] of this) {
      if (predicate(value, key, this)) {
        return value;
      }
    }
    return undefined;
  }

  /** Maps all entries into an array of transformed values */
  public map<T>(transformer: (value: V, key: K, map: this) => T): T[] {
    const result: T[] = [];
    for (const [key, value] of this) {
      result.push(transformer(value, key, this));
    }
    return result;
  }

  /** Returns true if at least one item satisfies the predicate */
  public some(predicate: (value: V, key: K, map: this) => boolean): boolean {
    for (const [key, value] of this) {
      if (predicate(value, key, this)) {
        return true;
      }
    }
    return false;
  }

  /** Returns true if all items satisfy the predicate */
  public every(predicate: (value: V, key: K, map: this) => boolean): boolean {
    for (const [key, value] of this) {
      if (!predicate(value, key, this)) {
        return false;
      }
    }
    return true;
  }

  /** Returns the first value in the map */
  public first(): V | undefined {
    return this.values().next().value;
  }

  /** Returns the last value in the map */
  public last(): V | undefined {
    let lastValue: V | undefined;
    for (const value of this.values()) {
      lastValue = value;
    }
    return lastValue;
  }

  /** Converts the map into a plain object */
  public toJSON(): Record<string, V> {
    const obj: Record<string, V> = {};
    for (const [key, value] of this) {
      obj[String(key)] = value;
    }
    return obj;
  }
}
