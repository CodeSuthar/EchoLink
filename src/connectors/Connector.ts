import type { EchoLink } from "../core/EchoLink.ts";

/**
 * Abstract base class for Discord library gateway connectors.
 * Connectors automatically bridge Discord gateway events and voice dispatch
 * to EchoLink, eliminating boilerplate code.
 */
export abstract class Connector {
  public manager!: EchoLink;
  protected client: any;

  constructor(client?: any) {
    this.client = client;
  }

  /**
   * Links this connector to the active EchoLink instance.
   */
  public setManager(manager: EchoLink): void {
    this.manager = manager;
    if (this.client) {
      this.listen(this.client);
    }
  }

  /**
   * Retrieves the linked Discord client instance.
   */
  public getClient(): any {
    return this.client;
  }

  /**
   * Attaches event listeners to the Discord client instance.
   */
  public abstract listen(client: any): void;

  /**
   * Sends voice gateway payloads to Discord shards.
   */
  public abstract send(guildId: string, payload: any): void;

  /**
   * Optional cleanup hook called when the connector is detached or manager destroyed.
   */
  public destroy?(): void;
}
