import { Connector } from "./Connector.ts";

/**
 * Optional adapter for Oceanic.js bots.
 */
export class OceanicJS extends Connector {
  private readyBound = false;
  private rawBound = false;
  private voiceStateBound = false;

  public listen(client: any): void {
    if (!client) {
      throw new Error("[EchoLink] OceanicJS connector requires a Client instance.");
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
      client.on("packet", (packet: any) => {
        if (this.manager) {
          this.manager.handleVoiceUpdate(packet);
        }
      });
      this.rawBound = true;
    }

    if (!this.voiceStateBound) {
      client.on("voiceStateUpdate", (member: any, oldState: any) => {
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
      guild.shard.send(payload.op, payload.d);
    }
  }
}
