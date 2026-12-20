import { Connector } from "./Connector.ts";

/**
 * Optional adapter for Seyfert bots.
 */
export class Seyfert extends Connector {
  public listen(client: any): void {
    if (!client) {
      throw new Error("[EchoLink] Seyfert connector requires a Client instance.");
    }
    this.setClientRef(client);

    const onReady = () => {
      const rawId = client.botId || client.me?.id;
      const userId = rawId ? String(rawId) : undefined;
      if (userId && this.manager && !this.manager.clientId) {
        this.manager.clientId = userId;
      }
      if (userId && this.manager && !this.manager.initiated) {
        this.manager.init(userId);
      }
    };

    if (client.botId || client.me?.id) {
      onReady();
    } else if (client.events?.values?.botReady) {
      client.events.values.botReady.once(onReady);
    }

    if (client.events?.values?.raw) {
      client.events.values.raw.on((packet: any) => {
        if (this.manager) {
          this.manager.handleVoiceUpdate(packet);
        }
      });
    }

    if (client.events?.values?.voiceStateUpdate) {
      client.events.values.voiceStateUpdate.on((state: any) => {
        const guildId = state?.guildId ?? state?.guild_id;
        if (guildId && this.manager) {
          const player = this.manager.players.get(guildId);
          if (player?.voiceChannelId) {
            Promise.resolve(player.updateVoiceChannelOccupancy()).catch(() => {});
          }
        }
      });
    }
  }

  public send(guildId: string, payload: any): void {
    const client = this.clientRef;
    const shardId = client?.gateway?.calculateShardId?.(guildId) ?? 0;
    client?.gateway?.send?.(shardId, payload);
  }
}
