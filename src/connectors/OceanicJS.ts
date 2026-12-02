import { Connector } from "./Connector.ts";

/**
 * Native connector for Oceanic.js bots.
 *
 * Automatically:
 * - Initializes the manager on `ready`.
 * - Forwards packets (`client.on("packet")`) to `handleVoiceUpdate`.
 * - Dispatches voice updates via `guild.shard.send(op, d)`.
 */
export class OceanicJS extends Connector {
  private readyBound = false;
  private rawBound = false;
  private voiceStateBound = false;

  public listen(client: any): void {
    if (!client) {
      throw new Error("[EchoLink] OceanicJS connector requires a Client instance.");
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
      this.client.on("packet", (packet: any) => {
        if (this.manager) {
          this.manager.handleVoiceUpdate(packet);
        }
      });
      this.rawBound = true;
    }

    if (!this.voiceStateBound) {
      this.client.on("voiceStateUpdate", (member: any, oldState: any) => {
        if (!this.manager) return;
        const guildId = member?.guildID ?? member?.guild?.id;
        if (!guildId) return;

        const player = this.manager.players.get(guildId);
        if (!player || !player.voiceChannelId) return;

        const currentChannel = player.voiceChannelId;
        const newChannel = member?.voiceState?.channelID;
        const oldChannel = oldState?.channelID;

        if (oldChannel === currentChannel || newChannel === currentChannel) {
          Promise.resolve(player.updateVoiceChannelOccupancy()).catch(() => {});
        }
      });
      this.voiceStateBound = true;
    }
  }

  public send(guildId: string, payload: any): void {
    const guild = this.client?.guilds?.get(guildId);
    if (guild?.shard) {
      guild.shard.send(payload.op, payload.d);
    }
  }
}
