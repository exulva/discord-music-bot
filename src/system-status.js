const { EmbedBuilder, PermissionFlagsBits } = require('discord.js');

const DEFAULT_CHANNEL_ID = '1580929484134289479';
const STATUS_MARKER = 'LUX TECHNOLOGIES • Sistem Durumu';
const INTERVAL_MS = 15 * 60 * 1000;
const requiredPermissions = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.ReadMessageHistory,
  PermissionFlagsBits.EmbedLinks,
];

class SystemStatus {
  constructor(client, { channelId = DEFAULT_CHANNEL_ID, intervalMs = INTERVAL_MS, scheduler = globalThis } = {}) {
    this.client = client;
    this.channelId = channelId;
    this.intervalMs = intervalMs;
    this.scheduler = scheduler;
    this.queue = Promise.resolve();
    this.knownMessages = null;
    this.knownEmojis = null;
    this.timer = null;
    this.started = false;
  }

  async findPrevious(channel) {
    const found = [];
    let before;
    do {
      const messages = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
      for (const message of messages.values()) {
        if (message.author.id === this.client.user.id && message.embeds.some(embed => embed.footer?.text === STATUS_MARKER)) {
          found.push(message);
        }
      }
      if (messages.size < 100) break;
      const oldest = messages.last()?.id;
      if (!oldest || oldest === before) throw new Error('Durum mesajı geçmişi okunamadı.');
      before = oldest;
    } while (true);
    return found;
  }

  async send(kind) {
    const channel = await this.client.channels.fetch(this.channelId);
    if (!channel?.guild || !channel.isTextBased() || !channel.messages || !channel.send) {
      throw new Error('Sistem durumu kanalı bulunamadı veya yazı kanalı değil.');
    }
    const bot = await channel.guild.members.fetchMe();
    if (!channel.permissionsFor(bot)?.has(requiredPermissions)) {
      throw new Error('Sistem durumu kanalı için görüntüleme, mesaj gönderme, geçmişi okuma ve bağlantı yerleştirme yetkileri gerekli.');
    }
    if (this.knownMessages === null) this.knownMessages = await this.findPrevious(channel);
    try {
      const closing = kind === 'closing';
      const opening = kind === 'opening';
      let emojis = this.knownEmojis || channel.guild.emojis.cache;
      if (!closing) {
        try {
          emojis = await channel.guild.emojis.fetch();
          this.knownEmojis = emojis;
        } catch (error) {
          console.error('Sistem durumu emojileri alınamadı:', error);
        }
      }
      const activeEmoji = emojis?.find(emoji => emoji.name === 'active_lux' && emoji.available !== false);
      const logoEmoji = emojis?.find(emoji => emoji.name === 'lux_logo' && emoji.available !== false);
      const activeIcon = activeEmoji ? `<${activeEmoji.animated ? 'a' : ''}:${activeEmoji.name}:${activeEmoji.id}>` : '🟢';
      const logoURL = logoEmoji?.imageURL({ extension: logoEmoji.animated ? 'gif' : 'png' });
      const embed = new EmbedBuilder()
        .setColor(closing ? 0xed4245 : 0x2ecc71)
        .setAuthor({ name: 'LUX TECHNOLOGIES', ...(logoURL ? { iconURL: logoURL } : {}) })
        .setTitle(closing ? 'KAPANIŞ' : opening ? 'AÇILIŞ' : 'SİSTEM DURUMU')
        .setDescription(closing ? '🔴 Sistem kapatılıyor.' : opening ? `${activeIcon} Sistem başarıyla başlatıldı!` : `${activeIcon} Sistem çalışıyor.`)
        .addFields(
          { name: 'DURUM', value: closing ? 'KAPATILIYOR' : 'AKTİF' },
          { name: 'SUNUCU', value: channel.guild.name },
        )
        .setFooter({ text: STATUS_MARKER })
        .setTimestamp();
      while (this.knownMessages.length) {
        const message = this.knownMessages[0];
        try { await message.delete(); } catch (error) {
          if (error.code !== 10008) throw error;
        }
        this.knownMessages.shift();
      }
      const sent = await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
      this.knownMessages = [sent];
    } catch (error) {
      // Discord may have completed a request even if its response was lost.
      // Rediscover before retrying to avoid leaving duplicate status messages.
      this.knownMessages = null;
      throw error;
    }
  }

  publish(kind) {
    const operation = this.queue.catch(() => {}).then(() => this.send(kind));
    this.queue = operation;
    return operation;
  }

  start() {
    if (this.started) return this.queue;
    this.started = true;
    this.timer = this.scheduler.setInterval(() => {
      this.publish('active').catch(error => console.error('Sistem durumu güncellenemedi:', error));
    }, this.intervalMs);
    return this.publish('opening');
  }

  stop() {
    if (this.timer) this.scheduler.clearInterval(this.timer);
    this.timer = null;
    return this.publish('closing');
  }
}

module.exports = { SystemStatus, DEFAULT_CHANNEL_ID, STATUS_MARKER, INTERVAL_MS };
