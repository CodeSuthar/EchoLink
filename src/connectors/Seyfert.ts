import { Connector } from "./Connector.ts";

/**
 * Native connector for Seyfert bots.
 */
export class Seyfert extends Connector {
  public listen(client: any): void {
    if (!client) {
      throw new Error("[EchoLink] Seyfert connector requires a Client instance.");
    }
    this.client = client;

    const onReady = () => {
      const userId = this.client.botId || this.client.me?.id;
      if (userId && this.manager && !this.manager.initiated) {
        this.manager.init();
      }
    };

    if (this.client.botId || this.client.me?.id) {
      onReady();
    } else if (this.client.events?.values?.botReady) {
      this.client.events.values.botReady.once(onReady);
    }

    if (this.client.events?.values?.raw) {
      this.client.events.values.raw.on((packet: any) => {
        if (this.manager) {
          this.manager.handleVoiceUpdate(packet);
        }
      });
    }

    if (this.client.events?.values?.voiceStateUpdate) {
      this.client.events.values.voiceStateUpdate.on((state: any) => {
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
    const shardId = this.client?.gateway?.calculateShardId?.(guildId) ?? 0;
    this.client?.gateway?.send?.(shardId, payload);
  }
}
