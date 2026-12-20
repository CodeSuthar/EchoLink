import type { EchoLink } from "../core/EchoLink.ts";

/**
 * Abstract base class for optional Discord library gateway adapters.
 * Adapters wire gateway dispatches, shard sending, and optional channel occupancy
 * queries while keeping EchoLink's core completely free of Discord client references.
 */
export abstract class Connector {
  #manager: EchoLink | null = null;
  #client: any;

  constructor(client?: any) {
    this.#client = client;
  }

  public get manager(): EchoLink {
    return this.#manager as EchoLink;
  }

  protected get clientRef(): any {
    return this.#client;
  }

  protected setClientRef(client: any): void {
    this.#client = client;
  }

  /**
   * Links this adapter to an EchoLink instance and attaches gateway listeners if a client is bound.
   */
  public setManager(manager: EchoLink): void {
    this.#manager = manager;
    if (this.#client) {
      this.listen(this.#client);
    }
  }

  /**
   * Optional helper implemented by adapters to inspect live voice channel occupancy
   * from a framework cache without exposing the framework's Channel/Client to EchoLink core.
   */
  public getChannelOccupancy?(
    guildId: string,
    channelId: string,
    includeBots: boolean,
  ): number | null;

  /**
   * Attaches event listeners to the external Discord client/bot object.
   */
  public abstract listen(client: any): void;

  /**
   * Sends Discord gateway OP 4 voice state payloads through the shard/gateway transport.
   */
  public abstract send(guildId: string, payload: any): void;

  /**
   * Optional cleanup hook called when the manager shuts down or detaches the adapter.
   */
  public destroy?(): void;
}
