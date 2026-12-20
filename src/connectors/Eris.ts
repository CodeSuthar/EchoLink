import { Connector } from "./Connector.ts";

/**
 * Optional adapter for Eris bots.
 */
export class Eris extends Connector {
  private readyBound = false;
  private rawBound = false;
  private voiceStateBound = false;

  public listen(client: any): void {
    if (!client) {
      throw new Error("[EchoLink] Eris connector requires a Client instance.");
    }
    this.setClientRef(client);

    const onReady = () => {
      const userId = client?.user?.id ? String(client.user.id) : undefined;
      if (userId && this.manager && !this.manager.clientId) {
        this.manager.clientId = userId;
      }
      if (this.manager && !this.manager.initiated && userId) {
        this.manager.init(userId);
      }
    };

    if (!this.readyBound) {
      if (client.ready) {
        onReady();
      } else {
        client.once("ready", onReady);
      }
      this.readyBound = true;
    }

    if (!this.rawBound) {
      client.on("rawWS", (packet: any) => {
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

      client.on("voiceChannelJoin", (member: any, channel: any) => {
        checkOccupancy(member?.guild?.id, channel?.id);
      });
      client.on("voiceChannelLeave", (member: any, channel: any) => {
        checkOccupancy(member?.guild?.id, channel?.id);
      });
      client.on("voiceChannelSwitch", (member: any, newChannel: any, oldChannel: any) => {
        checkOccupancy(member?.guild?.id, newChannel?.id);
        checkOccupancy(member?.guild?.id, oldChannel?.id);
      });
      this.voiceStateBound = true;
    }
  }

  public override getChannelOccupancy(
    guildId: string,
    channelId: string,
    includeBots: boolean,
  ): number | null {
    const client = this.clientRef;
    const guild = client?.guilds?.get(guildId);
    const channel = guild?.channels?.get(channelId);
    const members = channel?.voiceMembers;
    if (!members || typeof members.values !== "function") return null;

    const botId = this.manager?.clientId || client?.user?.id;
    let count = 0;
    for (const m of members.values()) {
      const id = m.id ?? m.user?.id;
      if (botId && id === botId) continue;
      const isBot = Boolean(m.user?.bot ?? m.bot ?? false);
      if (includeBots || !isBot) count++;
    }
    return count;
  }

  public send(guildId: string, payload: any): void {
    const guild = this.clientRef?.guilds?.get(guildId);
    if (guild?.shard) {
      guild.shard.sendWS(payload.op, payload.d);
    }
  }
}
