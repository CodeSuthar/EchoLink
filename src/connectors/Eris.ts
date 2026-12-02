import { Connector } from "./Connector.ts";

/**
 * Native connector for Eris bots.
 *
 * Automatically:
 * - Initializes the manager on `ready`.
 * - Forwards raw WebSocket packets (`client.on("rawWS")`) to `handleVoiceUpdate`.
 * - Dispatches voice updates via `guild.shard.sendWS(op, d)`.
 */
export class Eris extends Connector {
  private readyBound = false;
  private rawBound = false;
  private voiceStateBound = false;

  public listen(client: any): void {
    if (!client) {
      throw new Error("[EchoLink] Eris connector requires a Client instance.");
    }
    this.client = client;

    const onReady = () => {
      if (this.manager && !this.manager.initiated && this.client?.user?.id) {
        this.manager.init();
      }
    };

    if (!this.readyBound) {
      if (this.client.ready) {
        onReady();
      } else {
        this.client.once("ready", onReady);
      }
      this.readyBound = true;
    }

    if (!this.rawBound) {
      this.client.on("rawWS", (packet: any) => {
        if (this.manager) {
          this.manager.handleVoiceUpdate(packet);
        }
      });
      this.rawBound = true;
    }

    if (!this.voiceStateBound) {
      const checkOccupancy = (guildId?: string, channelId?: string) => {
        if (!guildId || !channelId || !this.manager) return;
        const player = this.manager.players.get(guildId);
        if (player?.voiceChannelId && player.voiceChannelId === channelId) {
          Promise.resolve(player.updateVoiceChannelOccupancy()).catch(() => {});
        }
      };

      this.client.on("voiceChannelJoin", (member: any, channel: any) => {
        checkOccupancy(member?.guild?.id, channel?.id);
      });
      this.client.on("voiceChannelLeave", (member: any, channel: any) => {
        checkOccupancy(member?.guild?.id, channel?.id);
      });
      this.client.on("voiceChannelSwitch", (member: any, newChannel: any, oldChannel: any) => {
        checkOccupancy(member?.guild?.id, newChannel?.id);
        checkOccupancy(member?.guild?.id, oldChannel?.id);
      });
      this.voiceStateBound = true;
    }
  }

  public send(guildId: string, payload: any): void {
    const guild = this.client?.guilds?.get(guildId);
    if (guild?.shard) {
      guild.shard.sendWS(payload.op, payload.d);
    }
  }
}
