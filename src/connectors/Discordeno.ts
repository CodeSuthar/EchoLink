import { Connector } from "./Connector.ts";

/**
 * Native connector for Discordeno bots.
 */
export class Discordeno extends Connector {
  public listen(bot: any): void {
    if (!bot) {
      throw new Error("[EchoLink] Discordeno connector requires a Bot instance.");
    }
    this.client = bot;

    const userId = bot.id ? String(bot.id) : null;
    if (userId && this.manager && !this.manager.initiated) {
      this.manager.init();
    }

    if (bot.events) {
      const originalRaw = bot.events.raw;
      bot.events.raw = (rawBot: any, payload: any) => {
        if (this.manager) {
          this.manager.handleVoiceUpdate(payload);
        }
        if (typeof originalRaw === "function") {
          originalRaw(rawBot, payload);
        }
      };

      const originalVoiceStateUpdate = bot.events.voiceStateUpdate;
      bot.events.voiceStateUpdate = (rawBot: any, voiceState: any) => {
        if (this.manager) {
          const guildId = voiceState.guildId ? String(voiceState.guildId) : null;
          if (guildId) {
            const player = this.manager.players.get(guildId);
            if (player?.voiceChannelId) {
              const currentChannel = player.voiceChannelId;
              const channelId = voiceState.channelId ? String(voiceState.channelId) : null;
              if (!channelId || channelId === currentChannel) {
                Promise.resolve(player.updateVoiceChannelOccupancy()).catch(() => {});
              }
            }
          }
        }
        if (typeof originalVoiceStateUpdate === "function") {
          originalVoiceStateUpdate(rawBot, voiceState);
        }
      };
    }
  }

  public send(guildId: string, payload: any): void {
    try {
      const shardId = this.client?.gateway?.calculateShardId?.(BigInt(guildId)) ?? 0;
      this.client?.gateway?.sendWebsocketMessage?.(shardId, payload);
    } catch {
      // Fallback if BigInt calculation fails
      this.client?.gateway?.sendWebsocketMessage?.(0, payload);
    }
  }
}
