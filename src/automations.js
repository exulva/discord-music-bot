const {
  ChannelType, EmbedBuilder, MessageFlags, PermissionFlagsBits, SlashCommandBuilder, escapeMarkdown,
} = require('discord.js');

const STORE_TOPIC = 'lux-automation-storage:v1';
const CONFIG_FOOTER = 'Lux Technologies • Otomasyon ayarları';
const REPLY_FOOTER = 'Lux Technologies • Otomatik cevap';
const kinds = {
  'otorol': { label: 'Otorol', option: 'rol', type: 'role', capability: 'members' },
  'hoşgeldin': { label: 'Hoş geldin', option: 'kanal', type: 'text', capability: 'members' },
  'sayaç': { label: 'Sayaç', option: 'kanal', type: 'voice', capability: 'members' },
  'log-kanalı': { label: 'Log kanalı', option: 'kanal', type: 'text', capability: 'both' },
};
const deniedRolePermissions = [PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild,
  PermissionFlagsBits.ManageRoles, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageWebhooks,
  PermissionFlagsBits.BanMembers, PermissionFlagsBits.KickMembers, PermissionFlagsBits.ModerateMembers,
  PermissionFlagsBits.ManageMessages, PermissionFlagsBits.MentionEveryone];
const required = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks];
const idRegex = /^\d{17,20}$/;
const configIds = ['otorol', 'hoşgeldin', 'sayaç', 'log-kanalı'];
const empty = () => Object.fromEntries(configIds.map(key => [key, null]));
const card = (title, description, color = 0x5865f2) => new EmbedBuilder().setColor(color).setTitle(title).setDescription(description).setTimestamp();
const payload = (embed, extra = {}) => ({ embeds: [embed], allowedMentions: { parse: [] }, ...extra });
const ephemeral = (title, message) => payload(card(title, message), { flags: MessageFlags.Ephemeral });

const commands = Object.entries(kinds).map(([name, kind]) => {
  const command = new SlashCommandBuilder().setName(name).setDescription(`${kind.label} sistemini aç veya kapat`)
    .setDMPermission(false).setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption(o => o.setName('durum').setDescription('Aç veya kapat').setRequired(true)
      .addChoices({ name: 'Aç', value: 'ac' }, { name: 'Kapat', value: 'kapat' }));
  if (kind.type === 'role') return command.addRoleOption(o => o.setName('rol').setDescription('Yeni üyelere verilecek rol'));
  return command.addChannelOption(o => o.setName('kanal').setDescription(kind.type === 'voice' ? 'Üye sayısı olarak adı güncellenecek ses kanalı' : 'Mesajların gönderileceği kanal')
    .addChannelTypes(...(kind.type === 'voice' ? [ChannelType.GuildVoice] : [ChannelType.GuildText, ChannelType.GuildAnnouncement])));
});
commands.push(new SlashCommandBuilder().setName('otomatik-cevap').setDescription('Otomatik cevapları yönet')
  .setDMPermission(false).setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addSubcommand(s => s.setName('ekle').setDescription('Bir tetikleyici ve cevap ekle')
    .addStringOption(o => o.setName('tetikleyici').setDescription('Mesajda aranacak kelime veya ifade').setRequired(true).setMaxLength(80))
    .addStringOption(o => o.setName('cevap').setDescription('Botun vereceği cevap').setRequired(true).setMaxLength(1000)))
  .addSubcommand(s => s.setName('sil').setDescription('Otomatik cevabı sil')
    .addStringOption(o => o.setName('tetikleyici').setDescription('Silinecek ifade').setRequired(true).setMaxLength(80)))
  .addSubcommand(s => s.setName('liste').setDescription('Kayıtlı cevapları listele')));

function configPayload(config) {
  const display = (key, marker) => config[key] ? `<${marker}${config[key]}>` : 'Kapalı';
  return payload(new EmbedBuilder().setColor(0x5865f2).setTitle('⚙️ Otomasyon Ayarları').setFooter({ text: CONFIG_FOOTER })
    .addFields(...configIds.map(key => ({ name: kinds[key].label, value: display(key, key === 'otorol' ? '@&' : '#'), inline: true }))));
}
function replyPayload(trigger, answer) {
  return payload(new EmbedBuilder().setColor(0x57f287).setTitle('💬 Otomatik Cevap')
    .addFields({ name: 'Tetikleyici', value: trigger }, { name: 'Cevap', value: answer }).setFooter({ text: REPLY_FOOTER }));
}
function parseConfig(embed) {
  const fields = new Map((embed.fields || []).map(f => [f.name, f.value]));
  return Object.fromEntries(configIds.map(key => {
    const raw = fields.get(kinds[key].label) || '';
    const pattern = key === 'otorol' ? /^<@&(\d{17,20})>$/ : /^<#(\d{17,20})>$/;
    return [key, pattern.exec(raw)?.[1] || null];
  }));
}
function normalize(text) { return text.normalize('NFKC').toLocaleLowerCase('tr-TR'); }
function excerpt(text, limit = 900) { return text ? String(text).slice(0, limit) : 'Metin yok veya önbellekte değil.'; }
async function allMessages(channel) {
  const messages = []; let before;
  do {
    const page = await channel.messages.fetch({ limit: 100, ...(before ? { before } : {}) });
    messages.push(...page.values());
    if (page.size < 100) break;
    const next = page.last()?.id;
    if (!next || next === before) throw new Error('Otomasyon kayıtları okunamadı.');
    before = next;
  } while (true);
  return messages;
}

class Automations {
  constructor(client, { members = false, content = false, now = Date.now, scheduler = globalThis, track = p => void p } = {}) {
    this.client = client; this.capabilities = { members, content }; this.now = now; this.scheduler = scheduler; this.track = track;
    this.guilds = new Map(); this.queues = new Map(); this.counterTimers = new Map(); this.counterLast = new Map();
  }
  lock(id, work) {
    const prior = this.queues.get(id) || Promise.resolve();
    const next = prior.catch(() => {}).then(work); this.queues.set(id, next);
    return next.finally(() => { if (this.queues.get(id) === next) this.queues.delete(id); });
  }
  async load(guild, create = false) {
    if (this.guilds.has(guild.id) && (this.guilds.get(guild.id) || !create)) return this.guilds.get(guild.id);
    const channels = await guild.channels.fetch();
    let storage = channels.find(c => c?.type === ChannelType.GuildText && c.topic === STORE_TOPIC);
    if (!storage && create) {
      const bot = await guild.members.fetchMe();
      if (!bot.permissions.has(PermissionFlagsBits.ManageChannels)) throw new Error('Botun Kanalları Yönet yetkisi gerekir.');
      storage = await guild.channels.create({ name: 'lux-otomasyon-kayit', type: ChannelType.GuildText, topic: STORE_TOPIC,
        permissionOverwrites: [
          { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
          { id: this.client.user.id, allow: required },
        ], reason: 'Otomasyon ayarlarını saklamak için' });
    }
    if (!storage) { this.guilds.set(guild.id, null); return null; }
    const bot = await guild.members.fetchMe();
    if (!storage.permissionsFor(bot)?.has(required)) throw new Error('Otomasyon kayıt kanalında botun mesaj ve embed yetkileri gerekir.');
    const records = await allMessages(storage); let configRecord = null; let config = empty(); const replies = new Map();
    for (const message of records) {
      if (message.author.id !== this.client.user.id) continue;
      const embed = message.embeds?.[0];
      if (embed?.footer?.text === CONFIG_FOOTER && !configRecord) { configRecord = message; config = parseConfig(embed); }
      else if (embed?.footer?.text === REPLY_FOOTER) {
        const values = new Map((embed.fields || []).map(f => [f.name, f.value]));
        const trigger = values.get('Tetikleyici'); const answer = values.get('Cevap');
        if (trigger && answer && !replies.has(normalize(trigger))) replies.set(normalize(trigger), { trigger, answer, message });
      }
    }
    const state = { storage, config, configRecord, replies }; this.guilds.set(guild.id, state); return state;
  }
  capabilityText(key) {
    const needed = key === 'both' ? ['members', 'content'] : [key];
    const missing = needed.filter(flag => !this.capabilities[flag]);
    if (!missing.length) return '';
    const names = missing.map(flag => flag === 'members' ? 'Server Members Intent' : 'Message Content Intent').join(' ve ');
    return `\n⚠️ Çalışması için Discord Developer Portal'da **${names}** açılmalı ve bot yeniden başlatılmalı.`;
  }
  async execute(interaction) {
    if (!interaction.inGuild() || !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply(ephemeral('Yetki gerekli', 'Bu komut için Sunucuyu Yönet yetkisi gerekir.'));
    }
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    try {
      return await this.lock(interaction.guild.id, async () => {
        const guild = interaction.guild;
        if (interaction.commandName === 'otomatik-cevap') return this.replyCommand(interaction);
        const kind = kinds[interaction.commandName];
        if (!kind) return interaction.editReply(payload(card('Hata', 'Komut bulunamadı.')));
        const enabled = interaction.options.getString('durum', true) === 'ac';
        const selected = enabled ? (kind.type === 'role' ? interaction.options.getRole('rol') : interaction.options.getChannel('kanal')) : null;
        if (enabled && !selected) return interaction.editReply(payload(card('Eksik bilgi', `Açmak için bir ${kind.type === 'role' ? 'rol' : 'kanal'} seç.`)));
        if (enabled && kind.type === 'role') {
          if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageRoles)) return interaction.editReply(payload(card('Yetki gerekli', 'Otorol ayarlamak için Rolleri Yönet yetkisi de gerekir.')));
          const role = await guild.roles.fetch(selected.id);
          if (!role || role.id === guild.id || role.managed || !role.editable ||
              deniedRolePermissions.some(permission => role.permissions.has(permission)) ||
              (interaction.user.id !== guild.ownerId && role.comparePositionTo(interaction.member.roles.highest) >= 0)) {
            return interaction.editReply(payload(card('Rol kullanılamıyor', 'Yönetim yetkisi olmayan, senin ve botun rollerinden aşağıda bir rol seç.')));
          }
        }
        if (enabled && kind.type !== 'role') {
          const channel = await guild.channels.fetch(selected.id);
          const validTypes = kind.type === 'voice' ? [ChannelType.GuildVoice] : [ChannelType.GuildText, ChannelType.GuildAnnouncement];
          if (!channel || !validTypes.includes(channel.type)) return interaction.editReply(payload(card('Kanal kullanılamıyor', 'Uygun bir sunucu kanalı seç.')));
          const bot = await guild.members.fetchMe();
          const need = kind.type === 'voice' ? [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ManageChannels] : [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks];
          if (!channel.permissionsFor(bot)?.has(need)) return interaction.editReply(payload(card('Bot yetkisi eksik', kind.type === 'voice' ? 'Botun seçilen kanalda Kanalları Yönet yetkisi gerekir.' : 'Botun seçilen kanalda mesaj ve embed gönderme yetkisi gerekir.')));
        }
        const state = await this.load(guild, enabled);
        if (state) {
          const next = { ...state.config, [interaction.commandName]: selected?.id || null };
          if (state.configRecord) await state.configRecord.edit(configPayload(next));
          else state.configRecord = await state.storage.send(configPayload(next));
          state.config = next;
          if (interaction.commandName === 'sayaç') {
            this.cancelCounter(guild.id);
            if (enabled && this.capabilities.members) this.queueCounter(guild);
          }
        }
        return interaction.editReply(payload(card('⚙️ Otomasyon', `**${kind.label}** ${enabled ? 'açıldı' : 'kapatıldı'}.${enabled ? this.capabilityText(kind.capability) : ''}`)));
      });
    } catch (error) {
      // Invalidate cache because a request may have succeeded before its response was lost.
      this.guilds.delete(interaction.guild.id);
      console.error('Otomasyon ayarı güncellenemedi:', error.code ?? error.message);
      return interaction.editReply(payload(card('İşlem başarısız', error.message?.startsWith('Botun ') || error.message?.startsWith('Otomasyon kayıt') ? error.message : 'Botun kanal, rol ve mesaj yetkilerini kontrol et.')));
    }
  }
  async replyCommand(interaction) {
    const sub = interaction.options.getSubcommand(); const guild = interaction.guild;
    const state = await this.load(guild, sub === 'ekle');
    if (sub === 'liste') {
      const list = [...(state?.replies.values() || [])].map(rule => `• **${escapeMarkdown(rule.trigger)}** → ${escapeMarkdown(excerpt(rule.answer, 80))}`).join('\n');
      return interaction.editReply(payload(card('💬 Otomatik Cevaplar', list || 'Henüz otomatik cevap yok.')));
    }
    const trigger = interaction.options.getString('tetikleyici', true).trim();
    if (!trigger) return interaction.editReply(payload(card('Eksik bilgi', 'Tetikleyici boş olamaz.')));
    const key = normalize(trigger); const old = state?.replies.get(key);
    if (sub === 'sil') {
      if (old) { await old.message.delete(); state.replies.delete(key); }
      return interaction.editReply(payload(card('💬 Otomatik Cevap', old ? 'Cevap silindi.' : 'Bu tetikleyici bulunamadı.')));
    }
    const answer = interaction.options.getString('cevap', true).trim();
    if (!answer) return interaction.editReply(payload(card('Eksik bilgi', 'Cevap boş olamaz.')));
    if (!old && state.replies.size >= 20) return interaction.editReply(payload(card('Sınır', 'En fazla 20 otomatik cevap eklenebilir.')));
    const message = old ? await old.message.edit(replyPayload(trigger, answer)) : await state.storage.send(replyPayload(trigger, answer));
    state.replies.set(key, { trigger, answer, message });
    return interaction.editReply(payload(card('💬 Otomatik Cevap', `Cevap kaydedildi.${this.capabilityText('content')}`)));
  }
  async settings(guild) { return this.lock(guild.id, () => this.load(guild)); }
  async send(guild, channelId, embed) {
    if (!channelId) return;
    try {
      const channel = await guild.channels.fetch(channelId);
      if (channel?.isTextBased() && channel.send) await channel.send(payload(embed));
    } catch (error) { console.warn('Otomasyon mesajı gönderilemedi:', guild.id, error.code ?? error.message); }
  }
  async log(guild, title, description) {
    const state = await this.settings(guild);
    if (state?.config['log-kanalı']) await this.send(guild, state.config['log-kanalı'], card(title, description));
  }
  async onMemberAdd(member) {
    const guild = member.guild; const state = await this.settings(guild); if (!state) return;
    if (state.config['otorol'] && !member.user.bot) {
      try {
        const role = await guild.roles.fetch(state.config['otorol']);
        if (role && role.editable && !role.managed && !deniedRolePermissions.some(permission => role.permissions.has(permission))) await member.roles.add(role, 'Lux otorol');
      } catch (error) { console.warn('Otorol verilemedi:', guild.id, error.code ?? error.message); }
    }
    await this.send(guild, state.config['hoşgeldin'], card('👋 Hoş Geldin!', `<@${member.id}> aramıza katıldı!\n**${escapeMarkdown(guild.name)}** sunucusuna hoş geldin.`));
    await this.send(guild, state.config['log-kanalı'], card('📥 Üye Katıldı', `<@${member.id}>\n**ID:** ${member.id}`));
    this.queueCounter(guild);
  }
  async onMemberRemove(member) {
    const state = await this.settings(member.guild); if (!state) return;
    await this.send(member.guild, state.config['log-kanalı'], card('📤 Üye Ayrıldı', `<@${member.id}>\n**ID:** ${member.id}`));
    this.queueCounter(member.guild);
  }
  async onMessage(message) {
    if (!message.guild || message.author?.bot || message.webhookId || !message.content || !this.capabilities.content) return;
    const state = await this.settings(message.guild); if (!state || !message.channel?.send) return;
    if (message.channel.id === state.storage.id || message.channel.id === state.config['log-kanalı']) return;
    const value = normalize(message.content);
    const rule = [...state.replies.values()].find(item => value.includes(normalize(item.trigger)));
    if (rule) await message.channel.send({ content: rule.answer, allowedMentions: { parse: [] } });
  }
  async onMessageDelete(message) {
    if (!message.guild || message.author?.bot || message.webhookId) return;
    const state = await this.settings(message.guild); if (!state?.config['log-kanalı'] || message.channelId === state.config['log-kanalı'] || message.channelId === state.storage.id) return;
    const author = message.author?.id ? `<@${message.author.id}>` : 'Bilinmiyor';
    await this.send(message.guild, state.config['log-kanalı'], card('🗑️ Mesaj Silindi', `**Kullanıcı:** ${author}\n**Kanal:** <#${message.channelId}>\n**İçerik:**\n${escapeMarkdown(excerpt(message.content))}`));
  }
  async onMessageUpdate(oldMessage, newMessage) {
    if (!newMessage.guild || newMessage.author?.bot || newMessage.webhookId) return;
    if (!oldMessage.partial && oldMessage.content === newMessage.content) return;
    const state = await this.settings(newMessage.guild); if (!state?.config['log-kanalı'] || newMessage.channelId === state.config['log-kanalı'] || newMessage.channelId === state.storage.id) return;
    const author = newMessage.author?.id ? `<@${newMessage.author.id}>` : 'Bilinmiyor';
    await this.send(newMessage.guild, state.config['log-kanalı'], card('✏️ Mesaj Düzenlendi', `**Kullanıcı:** ${author}\n**Kanal:** <#${newMessage.channelId}>\n**Önce:** ${escapeMarkdown(excerpt(oldMessage.content, 600))}\n**Sonra:** ${escapeMarkdown(excerpt(newMessage.content, 600))}`));
  }
  async onMemberUpdate(oldMember, newMember) {
    if (oldMember.partial || newMember.partial) return;
    const oldRoles = oldMember.roles?.cache; const newRoles = newMember.roles?.cache;
    const added = newRoles && oldRoles ? [...newRoles.keys()].filter(id => !oldRoles.has(id)) : [];
    const removed = newRoles && oldRoles ? [...oldRoles.keys()].filter(id => !newRoles.has(id)) : [];
    const parts = [];
    if (added.length) parts.push(`**Verilen roller:** ${added.map(id => `<@&${id}>`).join(', ')}`);
    if (removed.length) parts.push(`**Alınan roller:** ${removed.map(id => `<@&${id}>`).join(', ')}`);
    if (oldMember.nickname !== newMember.nickname) parts.push(`**Takma ad:** ${escapeMarkdown(excerpt(oldMember.nickname || 'Yok', 100))} → ${escapeMarkdown(excerpt(newMember.nickname || 'Yok', 100))}`);
    if (parts.length) await this.log(newMember.guild, '👤 Üye Güncellendi', `**Üye:** <@${newMember.id}>\n${parts.join('\n')}`.slice(0, 4000));
  }
  async onChannel(channel, created) {
    if (!channel.guild || channel.topic === STORE_TOPIC) return;
    await this.log(channel.guild, created ? '📁 Kanal Oluşturuldu' : '🗑️ Kanal Silindi', `**Kanal:** ${escapeMarkdown(excerpt(channel.name, 100))}\n**ID:** ${channel.id}`);
  }
  async onRole(role, created) { await this.log(role.guild, created ? '🏷️ Rol Oluşturuldu' : '🗑️ Rol Silindi', `**Rol:** ${escapeMarkdown(excerpt(role.name, 100))}\n**ID:** ${role.id}`); }
  async onBan(ban, added) { await this.log(ban.guild, added ? '🔨 Üye Yasaklandı' : '✅ Yasak Kaldırıldı', `**Kullanıcı:** <@${ban.user.id}>\n**ID:** ${ban.user.id}`); }
  cancelCounter(id) { const timer = this.counterTimers.get(id); if (timer) this.scheduler.clearTimeout(timer); this.counterTimers.delete(id); }
  queueCounter(guild) {
    if (!this.capabilities.members || this.counterTimers.has(guild.id)) return;
    const wait = Math.max(0, (this.counterLast.get(guild.id) ?? -Infinity) + 600000 - this.now());
    const timer = this.scheduler.setTimeout(() => {
      this.counterTimers.delete(guild.id);
      this.track(this.updateCounter(guild).catch(error => console.warn('Sayaç güncellenemedi:', guild.id, error.code ?? error.message)));
    }, wait);
    this.counterTimers.set(guild.id, timer);
  }
  async updateCounter(guild) {
    const state = await this.settings(guild); const id = state?.config['sayaç']; if (!id) return;
    const channel = await guild.channels.fetch(id);
    if (!channel || channel.type !== ChannelType.GuildVoice || !Number.isSafeInteger(guild.memberCount)) return;
    const name = `👥 Üye Sayısı: ${guild.memberCount}`;
    if (channel.name !== name) await channel.setName(name, 'Lux otomatik üye sayacı');
    this.counterLast.set(guild.id, this.now());
  }
  async recover() {
    if (!this.capabilities.members) return;
    for (const guild of this.client.guilds.cache.values()) {
      if (!guild.available) continue;
      try { const state = await this.settings(guild); if (state?.config['sayaç']) this.queueCounter(guild); }
      catch (error) { console.warn('Otomasyon yüklenemedi:', guild.id, error.code ?? error.message); }
    }
  }
}
module.exports = { commands, kinds, Automations, STORE_TOPIC, CONFIG_FOOTER, REPLY_FOOTER };
