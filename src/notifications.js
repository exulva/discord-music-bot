const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder,
  MessageFlags, PermissionFlagsBits: P, SlashCommandBuilder,
} = require('discord.js');

const STORE_TOPIC = 'lux-owo-notifications:v1';
const FOOTER = 'lux-owo-notifications:v1:';
const TEMPLATE_FOOTER = 'lux-owo-notifications:templates:v1';
const BUTTON = 'lux-owo-notify:';
const RANDOM_EMOJIS = ['🐱', '🦊', '🌸', '✨', '💖', '🌙'];
const DEFAULT_TEMPLATES = {
  hunt: '**<:owo_logo:1585986653577810021> {user} Hunt is ready! {emoji}**',
  battle: '**<:owo_logo:1585986653577810021> {user} Battle is ready! {emoji}**',
};
const defaults = () => ({ enabled: false, ping: true, reply: false });
const data = new SlashCommandBuilder().setName('notications-panel')
  .setDescription('OwO hunt ve battle hatırlatma ayarlarını açar.').setDMPermission(false);
const messageData = new SlashCommandBuilder().setName('notications-mesaj')
  .setDescription('OwO hatırlatma mesajını değiştirir veya varsayılana döndürür.')
  .setDMPermission(false).setDefaultMemberPermissions(P.Administrator)
  .addStringOption(option => option.setName('tür').setDescription('Hatırlatma türü').setRequired(true)
    .addChoices({ name: 'Hunt', value: 'hunt' }, { name: 'Battle', value: 'battle' }))
  .addStringOption(option => option.setName('mesaj').setDescription('{user}: etiket, {emoji}: rastgele emoji; boşsa sıfırla')
    .setMaxLength(500));

function validTemplate(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 500 &&
    value.split('{user}').length === 2 && value.split('{emoji}').length <= 2;
}

function templatePayload(templates) {
  return { embeds: [new EmbedBuilder().setTitle('OwO hatırlatma mesajları').setColor(0x57f287)
    .setFooter({ text: TEMPLATE_FOOTER }).addFields(
      { name: 'Hunt', value: templates.hunt }, { name: 'Battle', value: templates.battle })],
    allowedMentions: { parse: [] } };
}

function readRecord(message, botId) {
  if (message.author?.id !== botId) return null;
  const embed = message.embeds?.[0];
  const id = /^lux-owo-notifications:v1:(\d{17,20})$/.exec(embed?.footer?.text || '')?.[1];
  const fields = new Map((embed?.fields || []).map(field => [field.name, field.value]));
  if (!id || !['Açık', 'Kapalı'].includes(fields.get('OwO')) ||
      !['Açık', 'Kapalı'].includes(fields.get('Ping')) || !['Açık', 'Kapalı'].includes(fields.get('Yanıt'))) return null;
  return { id, settings: { enabled: fields.get('OwO') === 'Açık', ping: fields.get('Ping') === 'Açık', reply: fields.get('Yanıt') === 'Açık' } };
}

function recordPayload(userId, settings) {
  const value = on => on ? 'Açık' : 'Kapalı';
  return { embeds: [new EmbedBuilder().setTitle('OwO hatırlatma ayarı').setColor(0x57f287)
    .setDescription(`<@${userId}>`).setFooter({ text: FOOTER + userId })
    .addFields({ name: 'OwO', value: value(settings.enabled) }, { name: 'Ping', value: value(settings.ping) },
      { name: 'Yanıt', value: value(settings.reply) })], allowedMentions: { parse: [] } };
}

class Notifications {
  constructor(client, { scheduler = globalThis, track = () => {}, now = Date.now, random = Math.random } = {}) {
    this.client = client;
    this.scheduler = scheduler;
    this.track = track;
    this.now = now;
    this.random = random;
    this.states = new Map();
    this.queues = new Map();
    this.timers = new Map();
  }

  lock(guildId, task) {
    const previous = this.queues.get(guildId) || Promise.resolve();
    const next = previous.catch(() => {}).then(task);
    this.queues.set(guildId, next);
    return next.finally(() => { if (this.queues.get(guildId) === next) this.queues.delete(guildId); });
  }

  async load(guild, create = false) {
    let state = this.states.get(guild.id);
    if (!state) {
      const channels = await guild.channels.fetch();
      const matches = channels.filter(channel => channel?.type === ChannelType.GuildText && channel.topic === STORE_TOPIC);
      if (matches.size > 1) throw new Error('Birden fazla OwO kayıt kanalı var.');
      const channel = matches.first() || null;
      state = { channel, users: new Map(), templates: { ...DEFAULT_TEMPLATES }, templateMessage: null };
      if (channel) {
        let before;
        do {
          const page = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
          for (const message of page.values()) {
            const embed = message.embeds?.[0];
            if (!state.templateMessage && message.author?.id === this.client.user.id && embed?.footer?.text === TEMPLATE_FOOTER) {
              const fields = new Map((embed.fields || []).map(field => [field.name, field.value]));
              const hunt = fields.get('Hunt');
              const battle = fields.get('Battle');
              if (validTemplate(hunt) && validTemplate(battle)) {
                state.templates = { hunt, battle };
                state.templateMessage = message;
              }
            }
            const record = readRecord(message, this.client.user.id);
            if (record && !state.users.has(record.id)) state.users.set(record.id, { settings: record.settings, message });
          }
          if (page.size < 100) break;
          const oldest = page.last()?.id;
          if (!oldest || oldest === before) throw new Error('OwO kayıt geçmişi okunamadı.');
          before = oldest;
        } while (true);
      }
      this.states.set(guild.id, state);
    }
    if (!state.channel && create) {
      state.channel = await guild.channels.create({ name: 'lux-owo-bildirim-kayit', type: ChannelType.GuildText,
        topic: STORE_TOPIC, permissionOverwrites: [
          { id: guild.id, deny: [P.ViewChannel] },
          { id: this.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.EmbedLinks] },
        ], reason: 'OwO hatırlatma ayarları' });
    }
    return state;
  }

  async panel(interaction, settings) {
    let emojis;
    try { emojis = await interaction.guild.emojis.fetch(); } catch (error) {
      console.warn('OwO emojileri alınamadı:', error.code ?? error.message);
    }
    const button = (key, label, name, on) => {
      const result = new ButtonBuilder().setCustomId(`${BUTTON}${interaction.user.id}:${key}`).setLabel(label)
        .setStyle(on ? ButtonStyle.Success : ButtonStyle.Secondary);
      const emoji = emojis?.find(item => item.name === name && item.available !== false);
      if (emoji) result.setEmoji({ id: emoji.id, name: emoji.name, animated: Boolean(emoji.animated) });
      return result;
    };
    const status = on => on ? '✅ Açık' : '❌ Kapalı';
    const embed = new EmbedBuilder().setColor(0x57f287).setTitle('OwO hatırlatma ayarların')
      .setDescription(`${status(settings.enabled)} **OwO hatırlatması**\n${status(settings.ping)} **Ping**\n${status(settings.reply)} **Mesaja yanıt**\n\nHunt veya battle komutundan 10 saniye sonra hatırlatılır.`)
      .setFooter({ text: 'Lux Technologies' });
    const icon = interaction.user.displayAvatarURL?.();
    if (icon) embed.setThumbnail(icon);
    return { embeds: [embed], components: [new ActionRowBuilder().addComponents(
      button('enabled', 'OwO', 'owo_sign', settings.enabled),
      button('ping', 'Ping', 'owoheart', settings.ping),
      button('reply', 'Yanıt', 'owo_logo', settings.reply),
      button('reset', 'Varsayılan', 'owospin', false))] };
  }

  async execute(interaction) {
    if (!interaction.inGuild()) return interaction.reply({ content: 'Bu komutu bir sunucuda kullan.', flags: MessageFlags.Ephemeral });
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const settings = await this.lock(interaction.guild.id, async () => (await this.load(interaction.guild)).users.get(interaction.user.id)?.settings || defaults());
    return interaction.editReply(await this.panel(interaction, settings));
  }

  async configureMessage(interaction) {
    if (!interaction.inGuild() || !interaction.memberPermissions?.has(P.Administrator)) {
      return interaction.reply({ content: 'Bu komut için Yönetici yetkisi gerekir.', flags: MessageFlags.Ephemeral });
    }
    const type = interaction.options.getString('tür', true);
    const value = interaction.options.getString('mesaj');
    if (!Object.hasOwn(DEFAULT_TEMPLATES, type) || (value !== null && !validTemplate(value))) {
      return interaction.reply({ content: 'Mesajda bir kez {user} bulunmalı; {emoji} isteğe bağlı ve en fazla bir kez kullanılabilir.', flags: MessageFlags.Ephemeral });
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      await this.lock(interaction.guild.id, async () => {
        const state = await this.load(interaction.guild, true);
        const templates = { ...state.templates, [type]: value === null ? DEFAULT_TEMPLATES[type] : value };
        const payload = templatePayload(templates);
        const saved = state.templateMessage ? await state.templateMessage.edit(payload) : await state.channel.send(payload);
        state.templates = templates;
        state.templateMessage = saved;
      });
      return interaction.editReply(`${type === 'hunt' ? 'Hunt' : 'Battle'} hatırlatma mesajı ${value === null ? 'varsayılana döndürüldü' : 'güncellendi'}.`);
    } catch (error) {
      console.error('OwO mesajı kaydedilemedi:', error.code ?? error.message);
      return interaction.editReply('Mesaj kaydedilemedi. Botun Kanalları Yönet ve kayıt kanalı izinlerini kontrol et.');
    }
  }

  async toggle(interaction) {
    const match = /^lux-owo-notify:(\d{17,20}):(enabled|ping|reply|reset)$/.exec(interaction.customId);
    if (!interaction.inGuild() || !match || match[1] !== interaction.user.id) {
      return interaction.reply({ content: 'Bu panel yalnızca sahibine ait.', flags: MessageFlags.Ephemeral });
    }
    await interaction.deferUpdate();
    try {
      const settings = await this.lock(interaction.guild.id, async () => {
        const state = await this.load(interaction.guild, true);
        const old = state.users.get(match[1]);
        const next = match[2] === 'reset' ? defaults() : { ...(old?.settings || defaults()) };
        if (match[2] !== 'reset') next[match[2]] = !next[match[2]];
        const payload = recordPayload(match[1], next);
        const message = old ? await old.message.edit(payload) : await state.channel.send(payload);
        state.users.set(match[1], { settings: next, message });
        return next;
      });
      if (!settings.enabled) {
        for (const action of ['hunt', 'battle']) {
          const key = `${interaction.guild.id}:${interaction.user.id}:${action}`;
          if (this.timers.has(key)) this.scheduler.clearTimeout(this.timers.get(key));
          this.timers.delete(key);
        }
      }
      await interaction.editReply(await this.panel(interaction, settings));
    } catch (error) {
      console.error('OwO ayarı kaydedilemedi:', error.code ?? error.message);
      await interaction.followUp({ content: 'Ayar kaydedilemedi. Botun Kanalları Yönet ve kayıt kanalındaki mesaj izinlerini kontrol et.', flags: MessageFlags.Ephemeral });
    }
  }

  async onMessage(message) {
    if (!message.guild || !message.author || message.author.bot || message.webhookId || typeof message.content !== 'string') return;
    const match = /^(?:owo|uwu)\s+(hunt|h|battle|b)\s*$/i.exec(message.content.trim());
    if (!match) return;
    const dueAt = this.now() + 10000;
    const action = /^(h|hunt)$/i.test(match[1]) ? 'hunt' : 'battle';
    const key = `${message.guild.id}:${message.author.id}:${action}`;
    const enabled = await this.lock(message.guild.id, async () => (await this.load(message.guild)).users.get(message.author.id)?.settings.enabled);
    if (!enabled || this.timers.has(key)) return;
    const timer = this.scheduler.setTimeout(() => {
      this.timers.delete(key);
      const work = this.deliver(message, action).catch(error => console.error('OwO hatırlatması gönderilemedi:', error.code ?? error.message));
      this.track(work);
    }, Math.max(0, dueAt - this.now()));
    this.timers.set(key, timer);
  }

  async deliver(message, action) {
    const { settings, template } = await this.lock(message.guild.id, async () => {
      const state = await this.load(message.guild);
      return { settings: state.users.get(message.author.id)?.settings, template: state.templates[action] };
    });
    if (!settings?.enabled) return;
    const mention = settings.ping ? `<@${message.author.id}>` : '';
    const randomEmoji = RANDOM_EMOJIS[Math.floor(this.random() * RANDOM_EMOJIS.length)];
    const payload = { content: template.replace('{user}', mention).replace('{emoji}', randomEmoji),
      allowedMentions: { parse: [], users: settings.ping ? [message.author.id] : [], repliedUser: false } };
    if (settings.reply) return message.reply(payload);
    return message.channel.send(payload);
  }
}

module.exports = { data, messageData, Notifications, BUTTON, STORE_TOPIC };
