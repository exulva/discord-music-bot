const { randomInt } = require('node:crypto');
const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder,
  MessageFlags, PermissionFlagsBits, SlashCommandBuilder, escapeMarkdown,
} = require('discord.js');

const STORE_TOPIC = 'lux-giveaway-storage:v1';
const RECORD_PREFIX = 'lux-giveaway:v1:';
const JOIN_PREFIX = 'lux-giveaway:join:';
const MAX_TIMER = 2 ** 31 - 1;
const snowflake = /^\d{17,20}$/;
const requiredPermissions = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks];

const data = new SlashCommandBuilder().setName('çekiliş').setDescription('Katılım düğmeli bir çekiliş başlat')
  .setDMPermission(false).setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
  .addStringOption(o => o.setName('ödül').setDescription('Çekiliş ödülü').setRequired(true).setMaxLength(150))
  .addStringOption(o => o.setName('süre').setDescription('Örn. 30sn, 10dk, 2saat, 1gün (en çok 30 gün)').setRequired(true).setMaxLength(20))
  .addIntegerOption(o => o.setName('kazanan').setDescription('Kazanan sayısı (varsayılan 1)').setMinValue(1).setMaxValue(20));

function parseDuration(value) {
  const match = /^\s*(\d+)\s*(sn|saniye|s|dk|dakika|m|sa|saat|h|g|gün|gun|d)\s*$/iu.exec(value);
  if (!match) return null;
  const unit = match[2].toLocaleLowerCase('tr');
  const multiplier = ['sn', 'saniye', 's'].includes(unit) ? 1000 : ['dk', 'dakika', 'm'].includes(unit) ? 60000
    : ['sa', 'saat', 'h'].includes(unit) ? 3600000 : 86400000;
  const ms = Number(match[1]) * multiplier;
  return Number.isSafeInteger(ms) && ms >= 10000 && ms <= 30 * 86400000 ? ms : null;
}

async function allMessages(channel) {
  const result = [];
  let before;
  do {
    const page = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    result.push(...page.values());
    if (page.size < 100) break;
    const oldest = page.last()?.id;
    if (!oldest || oldest === before) throw new Error('Çekiliş kayıt geçmişi okunamadı.');
    before = oldest;
  } while (true);
  return result;
}

const DRAW_FOOTER = 'Lux Technologies • Çekiliş kaydı';
const ENTRY_FOOTER = 'Lux Technologies • Katılım kaydı';
const phaseLabels = { draft: 'Hazırlanıyor', active: 'Devam ediyor', ending: 'Kazanan seçildi', done: 'Tamamlandı' };

function recordPayload(record) {
  const embed = new EmbedBuilder().setColor(record.type === 'entry' ? 0x57f287 : 0x5865f2);
  if (record.type === 'entry') {
    embed.setTitle('🎟️ Çekiliş Katılımı').setDescription(`<@${record.userId}> çekilişe katıldı.`)
      .addFields({ name: 'Çekiliş numarası', value: record.drawId })
      .setFooter({ text: ENTRY_FOOTER });
  } else {
    embed.setTitle('🎉 Çekiliş Kaydı').setFooter({ text: DRAW_FOOTER }).setTimestamp(record.endAt)
      .addFields(
        { name: 'Ödül', value: record.prize },
        { name: 'Durum', value: phaseLabels[record.phase], inline: true },
        { name: 'Kazanan sayısı', value: String(record.winnerCount), inline: true },
        { name: 'Düzenleyen', value: `<@${record.hostId}>`, inline: true },
        { name: 'Çekiliş kanalı', value: `<#${record.channelId}>`, inline: true },
        { name: 'Bitiş', value: `<t:${Math.floor(record.endAt / 1000)}:F>`, inline: true },
        { name: 'Duyuru numarası', value: record.messageId || 'Henüz oluşturulmadı', inline: true },
        { name: 'Emoji', value: record.emoji || '🎉', inline: true },
      );
    if (record.phase === 'ending' || record.phase === 'done') {
      embed.addFields({ name: 'Kazananlar', value: record.winners?.length ? record.winners.map(id => `<@${id}>`).join(', ') : 'Katılım yok' });
    }
  }
  return { content: '', embeds: [embed], allowedMentions: { parse: [] } };
}

function decode(message, botId) {
  if (message.author.id !== botId) return null;
  if (message.content?.startsWith(RECORD_PREFIX)) {
    try { return JSON.parse(message.content.slice(RECORD_PREFIX.length)); } catch { return null; }
  }
  const embed = message.embeds?.[0];
  if (!embed) return null;
  const fields = new Map((embed.fields || []).map(field => [field.name, field.value]));
  if (embed.footer?.text === ENTRY_FOOTER) {
    const userId = /^<@(\d{17,20})> çekilişe katıldı\.$/.exec(embed.description || '')?.[1];
    return { type: 'entry', drawId: fields.get('Çekiliş numarası'), userId };
  }
  if (embed.footer?.text !== DRAW_FOOTER) return null;
  const phase = Object.keys(phaseLabels).find(key => phaseLabels[key] === fields.get('Durum'));
  const hostId = /^<@(\d{17,20})>$/.exec(fields.get('Düzenleyen') || '')?.[1];
  const channelId = /^<#(\d{17,20})>$/.exec(fields.get('Çekiliş kanalı') || '')?.[1];
  const messageId = fields.get('Duyuru numarası');
  const winnersText = fields.get('Kazananlar');
  const winners = winnersText && winnersText !== 'Katılım yok' ? [...winnersText.matchAll(/<@(\d{17,20})>/g)].map(match => match[1]) : [];
  return { type: 'draw', phase, hostId, channelId, messageId, endAt: Date.parse(embed.timestamp),
    prize: fields.get('Ödül'), winnerCount: Number(fields.get('Kazanan sayısı')), emoji: fields.get('Emoji'),
    ...(phase === 'ending' || phase === 'done' ? { winners } : {}) };
}

class Giveaways {
  constructor(client, { now = Date.now, pick = randomInt, scheduler = globalThis, track = work => void work } = {}) {
    this.client = client;
    this.now = now;
    this.pick = pick;
    this.scheduler = scheduler;
    this.track = track;
    this.guilds = new Map();
    this.queues = new Map();
    this.timers = new Map();
  }

  lock(guildId, task) {
    const prior = this.queues.get(guildId) || Promise.resolve();
    const next = prior.catch(() => {}).then(task);
    this.queues.set(guildId, next);
    return next.finally(() => { if (this.queues.get(guildId) === next) this.queues.delete(guildId); });
  }

  async load(guild, create = false) {
    if (this.guilds.has(guild.id)) return this.guilds.get(guild.id);
    const channels = await guild.channels.fetch();
    let storage = channels.find(channel => channel?.type === ChannelType.GuildText && channel.topic === STORE_TOPIC);
    if (!storage && create) {
      storage = await guild.channels.create({ name: 'lux-cekilis-kayit', type: ChannelType.GuildText, topic: STORE_TOPIC,
        permissionOverwrites: [
          { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
          { id: this.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks] },
        ], reason: 'Çekiliş kayıtları' });
    }
    if (!storage) return null;
    const bot = await guild.members.fetchMe();
    if (!storage.permissionsFor(bot)?.has(PermissionFlagsBits.EmbedLinks)) {
      await storage.permissionOverwrites.edit(this.client.user.id, { EmbedLinks: true }, { reason: 'Çekiliş kayıtları için embed izni' });
    }
    const messages = await allMessages(storage);
    const draws = new Map();
    const entries = [];
    const legacy = [];
    for (const message of messages) {
      const record = decode(message, this.client.user.id);
      if (record?.type === 'draw' && ['active', 'ending', 'done'].includes(record.phase) &&
          snowflake.test(record.channelId || '') && snowflake.test(record.messageId || '') &&
          snowflake.test(record.hostId || '') && Number.isSafeInteger(record.endAt) &&
          Number.isInteger(record.winnerCount) && record.winnerCount > 0 && record.winnerCount <= 20 &&
          typeof record.prize === 'string' && record.prize.length <= 150) {
        draws.set(message.id, { id: message.id, record, message, participants: new Set() });
        if (message.content?.startsWith(RECORD_PREFIX)) legacy.push({ message, record });
      } else if (record?.type === 'entry' && snowflake.test(record.drawId || '') && snowflake.test(record.userId || '')) {
        entries.push(record);
        if (message.content?.startsWith(RECORD_PREFIX)) legacy.push({ message, record });
      }
    }
    for (const entry of entries) draws.get(entry.drawId)?.participants.add(entry.userId);
    const state = { storage, draws };
    this.guilds.set(guild.id, state);
    for (const { message, record } of legacy) {
      try { await message.edit(recordPayload(record)); }
      catch (error) { console.warn('Eski çekiliş kaydı dönüştürülemedi:', message.id, error.code ?? error.message); }
    }
    for (const draw of draws.values()) if (draw.record.phase !== 'done') this.schedule(guild, draw);
    return state;
  }

  schedule(guild, draw, retry = false) {
    const key = `${guild.id}:${draw.id}`;
    if (this.timers.has(key)) this.scheduler.clearTimeout(this.timers.get(key));
    const delay = retry ? 60000 : Math.max(0, Math.min(MAX_TIMER, draw.record.endAt - this.now()));
    const timer = this.scheduler.setTimeout(() => {
      this.timers.delete(key);
      this.track(this.finish(guild, draw.id).catch(error => {
        console.error('Çekiliş tamamlanamadı:', guild.id, draw.id, error.code ?? error.message);
        this.schedule(guild, draw, true);
      }));
    }, delay);
    this.timers.set(key, timer);
  }

  card(draw) {
    const r = draw.record;
    const ending = r.phase !== 'active';
    const winners = Array.isArray(r.winners) ? r.winners : [];
    const safeEmoji = typeof r.emoji === 'string' && /^<a?:[A-Za-z0-9_]{2,32}:\d{17,20}>$/.test(r.emoji) ? r.emoji : '🎉';
    const description = ending
      ? (winners.length ? winners.map(id => `<@${id}>`).join(', ') : 'Yeterli katılım olmadı.')
      : `**Ödül:** ${escapeMarkdown(r.prize)}\n**Bitiş:** <t:${Math.floor(r.endAt / 1000)}:R>\n**Kazanan sayısı:** ${r.winnerCount}\n**Katılan:** ${draw.participants.size}\n**Düzenleyen:** <@${r.hostId}>`;
    const embed = new EmbedBuilder().setColor(ending ? 0x57f287 : 0x5865f2)
      .setTitle(`${safeEmoji} ${ending ? 'Çekiliş Sonucu' : 'Lux Technologies Çekiliş'}`)
      .setDescription(ending ? `**Ödül:** ${escapeMarkdown(r.prize)}\n**Kazanan${winners.length === 1 ? '' : 'lar'}:** ${description}` : description)
      .setTimestamp(r.endAt);
    const button = new ButtonBuilder().setCustomId(JOIN_PREFIX + draw.id).setLabel('Katıl')
      .setEmoji('🎉').setStyle(ButtonStyle.Primary).setDisabled(ending);
    return { embeds: [embed], components: [new ActionRowBuilder().addComponents(button)], allowedMentions: { parse: [] } };
  }

  async create(interaction) {
    if (!interaction.inGuild() || !interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) {
      return interaction.reply({ content: 'Çekiliş başlatmak için Mesajları Yönet yetkisi gerekir.', flags: MessageFlags.Ephemeral });
    }
    const prize = interaction.options.getString('ödül', true).trim();
    const duration = parseDuration(interaction.options.getString('süre', true));
    const winnerCount = interaction.options.getInteger('kazanan') ?? 1;
    if (!prize || !duration) return interaction.reply({ content: 'Ödül ve geçerli süre girin (ör. 30sn, 10dk, 2saat, 1gün; 10 saniye–30 gün).', flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      return await this.lock(interaction.guild.id, async () => {
        const bot = await interaction.guild.members.fetchMe();
        if (!bot.permissions.has(PermissionFlagsBits.ManageChannels) || !interaction.channel.permissionsFor(bot)?.has(requiredPermissions)) {
          return interaction.editReply('Botun Kanalları Yönet ve bu kanalda mesaj gönderme, geçmişi okuma ve embed yetkileri olmalı.');
        }
        let emoji = '🎉';
        try {
          const item = (await interaction.guild.emojis.fetch()).find(e => e.name === 'lux_cekilis' && e.available !== false);
          if (item) emoji = `<${item.animated ? 'a' : ''}:${item.name}:${item.id}>`;
        } catch (error) { console.warn('Çekiliş emojisi alınamadı:', error.code ?? error.message); }
        const state = await this.load(interaction.guild, true);
        const r = { type: 'draw', phase: 'draft', channelId: interaction.channel.id, hostId: interaction.user.id,
          endAt: this.now() + duration, winnerCount, prize, emoji };
        const recordMessage = await state.storage.send(recordPayload(r));
        const draw = { id: recordMessage.id, record: r, message: recordMessage, participants: new Set() };
        let publicMessage;
        try {
          draw.record.phase = 'active';
          publicMessage = await interaction.channel.send(this.card(draw));
          draw.record.messageId = publicMessage.id;
          await recordMessage.edit(recordPayload(draw.record));
        } catch (error) {
          if (publicMessage) await publicMessage.delete().catch(() => {});
          await recordMessage.delete().catch(() => {});
          throw error;
        }
        state.draws.set(draw.id, draw);
        this.schedule(interaction.guild, draw);
        return interaction.editReply('Çekiliş başlatıldı!');
      });
    } catch (error) {
      console.error('Çekiliş oluşturulamadı:', error.code ?? error.message);
      return interaction.editReply('Çekiliş oluşturulamadı. Botun kanal ve mesaj yetkilerini kontrol edin.');
    }
  }

  async join(interaction) {
    if (!interaction.inGuild() || interaction.user.bot) return interaction.reply({ content: 'Bu çekilişe katılamazsın.', flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      return await this.lock(interaction.guild.id, async () => {
        const state = await this.load(interaction.guild);
        const id = interaction.customId.slice(JOIN_PREFIX.length);
        const draw = state?.draws.get(id);
        if (!draw || draw.record.messageId !== interaction.message.id || draw.record.channelId !== interaction.channelId ||
            draw.record.phase !== 'active' || this.now() >= draw.record.endAt) return interaction.editReply('Bu çekiliş sona ermiş veya bulunamadı.');
        if (draw.participants.has(interaction.user.id)) return interaction.editReply('Bu çekilişe zaten katıldın.');
        try {
          await state.storage.send(recordPayload({ type: 'entry', drawId: id, userId: interaction.user.id }));
        } catch (error) {
          // Discord may have accepted a request even when its response was lost.
          this.guilds.delete(interaction.guild.id);
          throw error;
        }
        draw.participants.add(interaction.user.id);
        try { await interaction.message.edit(this.card(draw)); } catch (error) { console.warn('Çekiliş sayacı güncellenemedi:', error.code ?? error.message); }
        return interaction.editReply('Çekilişe katıldın!');
      });
    } catch (error) {
      console.error('Çekiliş katılımı kaydedilemedi:', error.code ?? error.message);
      return interaction.editReply('Katılım kaydedilemedi, lütfen tekrar dene.');
    }
  }

  async finish(guild, id) {
    return this.lock(guild.id, async () => {
      const state = await this.load(guild);
      const draw = state?.draws.get(id);
      if (!draw || draw.record.phase === 'done') return;
      if (draw.record.phase === 'active' && this.now() < draw.record.endAt) return this.schedule(guild, draw);
      if (draw.record.phase === 'active') {
        const candidates = [...draw.participants];
        const winners = [];
        while (candidates.length && winners.length < draw.record.winnerCount) winners.push(candidates.splice(this.pick(candidates.length), 1)[0]);
        const ending = { ...draw.record, phase: 'ending', winners };
        try { await draw.message.edit(recordPayload(ending)); }
        catch (error) { this.guilds.delete(guild.id); throw error; }
        draw.record = ending;
      }
      const channel = await guild.channels.fetch(draw.record.channelId);
      if (!channel?.messages) throw new Error('Çekiliş kanalı bulunamadı.');
      const message = await channel.messages.fetch(draw.record.messageId);
      await message.edit(this.card(draw));
      const done = { ...draw.record, phase: 'done' };
      try { await draw.message.edit(recordPayload(done)); }
      catch (error) { this.guilds.delete(guild.id); throw error; }
      draw.record = done;
    });
  }

  async recover() {
    for (const guild of this.client.guilds.cache.values()) {
      if (!guild.available) continue;
      try { await this.lock(guild.id, () => this.load(guild)); }
      catch (error) { console.error('Çekiliş kayıtları yüklenemedi:', guild.id, error.code ?? error.message); }
    }
  }
}
module.exports = { data, Giveaways, parseDuration, JOIN_PREFIX, STORE_TOPIC, RECORD_PREFIX };
