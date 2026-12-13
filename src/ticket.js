const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  ContainerBuilder,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  SeparatorSpacingSize,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');

const PANEL_PREFIX = 'lux-ticket:open:';
const MODAL_PREFIX = 'lux-ticket:submit:';
const CLOSE_ID = 'lux-ticket:close';
const TOPIC_PREFIX = 'lux-ticket:v1:';
const inProgress = new Set();
const claiming = new Set();
const claimed = new Set();
const pendingStarters = new Map();
const unclaimed = 'Henüz üstlenilmedi';
const requiredPermissions = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.ReadMessageHistory,
  PermissionFlagsBits.EmbedLinks,
  PermissionFlagsBits.ManageChannels,
  PermissionFlagsBits.ManageRoles,
];
const categories = {
  oneri: { label: 'Öneri / Talep', description: 'Öneri ve taleplerinizi paylaşın', emoji: '💡', custom: 'ticket_simgesi' },
  diger: { label: 'Diğer', description: 'Genel sorular ve diğer konular', emoji: '❓', custom: 'ticket_soru' },
};

const data = new SlashCommandBuilder()
  .setName('destek-paneli')
  .setDescription('Lux Technologies destek panelini gönderir.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addRoleOption(option => option.setName('yetkili').setDescription('Talepleri görecek yetkili rolü').setRequired(true))
  .addChannelOption(option => option.setName('kategori').setDescription('Taleplerin açılacağı kategori (isteğe bağlı)').addChannelTypes(ChannelType.GuildCategory));

function panelId(roleId, categoryId) {
  return `${PANEL_PREFIX}${roleId}:${categoryId || '0'}`;
}

function parsePanelId(id) {
  const match = /^lux-ticket:open:(\d{17,20}):(0|\d{17,20})$/.exec(id);
  return match ? { roleId: match[1], categoryId: match[2] === '0' ? null : match[2] } : null;
}

function parseModalId(id) {
  const match = /^lux-ticket:submit:(\d{17,20}):(0|\d{17,20}):(oneri|diger)$/.exec(id);
  return match ? { roleId: match[1], categoryId: match[2] === '0' ? null : match[2], selection: match[3] } : null;
}

function parseTopic(topic) {
  const match = /^lux-ticket:v1:(open|closed):(\d{17,20}):(\d{17,20})(?::(\d{17,20}))?$/.exec(topic || '');
  return match ? { status: match[1], ownerId: match[2], roleId: match[3], starterId: match[4] || null } : null;
}

function topic(status, ownerId, roleId, starterId) {
  return `${TOPIC_PREFIX}${status}:${ownerId}:${roleId}${starterId ? `:${starterId}` : ''}`;
}

async function buildPanel(guild, roleId, categoryId) {
  let emojis;
  try {
    emojis = await guild.emojis.fetch();
  } catch (error) {
    console.error('Sunucu emojileri alınamadı:', error);
  }
  const findEmoji = name => emojis?.find(emoji => emoji.name === name && emoji.available !== false);
  const titleEmoji = findEmoji('baslik_destek');
  const suggestionEmoji = findEmoji('ticket_simgesi');
  const questionEmoji = findEmoji('ticket_soru');
  const displayed = (emoji, fallback) => emoji ? `<${emoji.animated ? 'a' : ''}:${emoji.name}:${emoji.id}>` : fallback;
  const select = new StringSelectMenuBuilder()
    .setCustomId(panelId(roleId, categoryId))
    .setPlaceholder('Bir talep kategorisi seçin...')
    .addOptions(Object.entries(categories).map(([value, item]) => {
      const emoji = item.custom ? findEmoji(item.custom) : null;
      return {
        label: item.label,
        value,
        description: item.description,
        emoji: emoji ? { id: emoji.id, name: emoji.name, animated: emoji.animated } : { name: item.emoji },
      };
    }));
  const container = new ContainerBuilder()
    .setAccentColor(0x3b82f6)
    .addTextDisplayComponents(text => text.setContent(`# ${displayed(titleEmoji, '🎫')} Lux Technologies Destek Merkezi`))
    .addTextDisplayComponents(text => text.setContent('Lux Technologies Destek Ekibi olarak topluluğumuza hızlı ve adil destek sağlamak için buradayız.'))
    .addTextDisplayComponents(text => text.setContent([
      `• ${displayed(suggestionEmoji, '💡')} **Öneri / Talep:** Öneri ve taleplerinizi paylaşın.`,
      `• ${displayed(questionEmoji, '❓')} **Diğer:** Genel sorular ve diğer konular.`,
    ].join('\n')))
    .addTextDisplayComponents(text => text.setContent('› *Talep açmak için aşağıdaki menüden ilgili kategoriyi seçiniz:*'))
    .addSeparatorComponents(separator => separator.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
    .addActionRowComponents(new ActionRowBuilder().addComponents(select));
  return { container, missing: ['baslik_destek', 'ticket_soru', 'ticket_simgesi'].filter(name => !findEmoji(name)) };
}

async function execute(interaction) {
  if (!interaction.inGuild() || !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    await interaction.reply({ content: 'Bu komut için sunucuda Sunucuyu Yönet yetkisi gerekir.', flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const role = interaction.options.getRole('yetkili', true);
  const selectedCategory = interaction.options.getChannel('kategori');
  const category = selectedCategory ? await interaction.guild.channels.fetch(selectedCategory.id) : null;
  if (role.id === interaction.guild.id) {
    await interaction.editReply('@everyone yetkili rolü olarak seçilemez.');
    return;
  }
  if (selectedCategory && (!category || category.type !== ChannelType.GuildCategory)) {
    await interaction.editReply('Seçilen kategori bulunamadı.');
    return;
  }
  const bot = await interaction.guild.members.fetchMe();
  const targetPermissions = category ? category.permissionsFor(bot) : bot.permissions;
  if (!targetPermissions?.has(requiredPermissions)) {
    await interaction.editReply('Botun talep kanalları için Kanalları Yönet, Rolleri Yönet, Kanalı Görüntüle, Mesaj Gönder, Bağlantı Yerleştir ve Mesaj Geçmişini Oku yetkilerine ihtiyacı var.');
    return;
  }
  const { container, missing } = await buildPanel(interaction.guild, role.id, category?.id);
  await interaction.channel.send({ flags: MessageFlags.IsComponentsV2, components: [container], allowedMentions: { parse: [] } });
  await interaction.editReply(missing.length
    ? `Destek paneli gönderildi. Şu emojiler sunucuda bulunamadığı için geçici simge kullanıldı: ${missing.join(', ')}.`
    : 'Lux Technologies destek paneli gönderildi.');
}

async function open(interaction) {
  const panel = parsePanelId(interaction.customId);
  const selected = categories[interaction.values[0]];
  if (!interaction.inGuild() || !panel) {
    await interaction.reply({ content: 'Bu destek paneli geçersiz.', flags: MessageFlags.Ephemeral });
    return;
  }
  if (!selected) {
    await interaction.reply({ content: 'Bu kategori kaldırıldı. Bir yetkili yeni destek paneli oluşturmalı.', flags: MessageFlags.Ephemeral });
    return;
  }
  const input = new TextInputBuilder()
    .setCustomId('durum')
    .setLabel('Durumunuzu anlatınız')
    .setPlaceholder('Ne olduğunu kısaca yazınız (en az 5 karakter).')
    .setStyle(TextInputStyle.Paragraph)
    .setMinLength(5)
    .setMaxLength(1000)
    .setRequired(true);
  const modal = new ModalBuilder()
    .setCustomId(`${MODAL_PREFIX}${panel.roleId}:${panel.categoryId || '0'}:${interaction.values[0]}`)
    .setTitle('Lux Technologies Destek')
    .addComponents(new ActionRowBuilder().addComponents(input));
  await interaction.showModal(modal);
}

async function submit(interaction) {
  const panel = parseModalId(interaction.customId);
  if (!interaction.inGuild() || !panel || !Object.hasOwn(categories, panel.selection)) {
    await interaction.reply({ content: 'Bu destek formu geçersiz.', flags: MessageFlags.Ephemeral });
    return;
  }
  const description = interaction.fields.getTextInputValue('durum').trim();
  if (Array.from(description).length < 5 || description.length > 1000) {
    await interaction.reply({ content: 'Durumunuzu en az 5 karakterle anlatın ve formu yeniden açın.', flags: MessageFlags.Ephemeral });
    return;
  }
  const selected = categories[panel.selection];
  const key = `${interaction.guild.id}:${interaction.user.id}`;
  if (inProgress.has(key)) {
    await interaction.reply({ content: 'Talebiniz oluşturuluyor, lütfen bekleyin.', flags: MessageFlags.Ephemeral });
    return;
  }
  inProgress.add(key);
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const [role, parent, channels, bot] = await Promise.all([
      interaction.guild.roles.fetch(panel.roleId),
      panel.categoryId ? interaction.guild.channels.fetch(panel.categoryId) : Promise.resolve(null),
      interaction.guild.channels.fetch(),
      interaction.guild.members.fetchMe(),
    ]);
    if (!role || role.id === interaction.guild.id || (panel.categoryId && (!parent || parent.type !== ChannelType.GuildCategory))) {
      await interaction.editReply('Panelin yetkili rolü veya kategorisi bulunamadı. Bir yönetici yeni panel oluşturmalı.');
      return;
    }
    const existing = channels.find(channel => channel && parseTopic(channel.topic)?.status === 'open' && parseTopic(channel.topic)?.ownerId === interaction.user.id);
    if (existing) {
      await interaction.editReply(`Zaten açık bir talebiniz var: ${existing}`);
      return;
    }
    const targetPermissions = parent ? parent.permissionsFor(bot) : bot.permissions;
    if (!targetPermissions?.has(requiredPermissions)) {
      await interaction.editReply('Botun talep kategorisinde Kanalları Yönet, Rolleri Yönet, Kanalı Görüntüle, Mesaj Gönder, Bağlantı Yerleştir ve Mesaj Geçmişini Oku yetkilerine ihtiyacı var.');
      return;
    }
    if (!role.mentionable && !targetPermissions.has(PermissionFlagsBits.MentionEveryone)) {
      await interaction.editReply('Yetkili rolünü etiketlemek için rolün etiketlenebilir olması veya botun @everyone etiketleme yetkisi gerekir.');
      return;
    }
    const channel = await interaction.guild.channels.create({
      name: `talep-${interaction.user.id}`,
      type: ChannelType.GuildText,
      parent: parent?.id,
      topic: topic('open', interaction.user.id, role.id),
      permissionOverwrites: [
        { id: interaction.guild.id, deny: [PermissionFlagsBits.ViewChannel] },
        { id: interaction.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
        { id: role.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
        { id: bot.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
      ],
      reason: `Lux Technologies destek talebi: ${selected.label}`,
    });
    const button = new ButtonBuilder().setCustomId(CLOSE_ID).setLabel('Talebi Kapat').setStyle(ButtonStyle.Danger);
    const embed = new EmbedBuilder()
      .setColor(0x3b82f6)
      .setTitle(`Lux Technologies • ${selected.label}`)
      .setDescription(description)
      .addFields(
        { name: 'Talebi açan', value: `<@${interaction.user.id}>` },
        { name: 'Üstlenen', value: unclaimed },
      )
      .setTimestamp();
    let resolveStarter;
    const starterPending = new Promise(resolve => { resolveStarter = resolve; });
    pendingStarters.set(channel.id, starterPending);
    let starter;
    try {
      starter = await channel.send({
        content: `<@${interaction.user.id}> <@&${role.id}>`,
        embeds: [embed],
        components: [new ActionRowBuilder().addComponents(button)],
        allowedMentions: { parse: [], users: [interaction.user.id], roles: [role.id] },
      });
    } catch (error) {
      console.error('Talep açılış mesajı gönderilemedi:', error);
      try {
        await channel.delete('Açılış mesajı gönderilemedi');
      } catch (cleanupError) {
        console.error('Talep kanalı temizlenemedi:', cleanupError);
        await interaction.editReply(`Kanal oluşturuldu ancak açılış mesajı gönderilemedi: ${channel}. Bir yetkili kanalı kontrol etmeli.`);
        return;
      }
      await interaction.editReply('Talep oluşturulamadı. Botun mesaj gönderme yetkisini kontrol edin.');
      return;
    } finally {
      resolveStarter(starter || null);
      pendingStarters.delete(channel.id);
    }
    try {
      await channel.setTopic(topic('open', interaction.user.id, role.id, starter.id));
    } catch (error) {
      // The channel still works; older channels and this failure use history lookup.
      console.error('Talep mesajı kanala kaydedilemedi:', error);
    }
    await interaction.editReply(`Talebiniz oluşturuldu: ${channel}`);
  } finally {
    inProgress.delete(key);
  }
}

async function claim(message) {
  if (!message.guild || !message.author || message.author.bot || message.webhookId) return;
  const channel = message.channel;
  const info = parseTopic(channel?.topic);
  if (!info || info.status !== 'open' || message.author.id === info.ownerId || claimed.has(channel.id) || claiming.has(channel.id)) return;
  claiming.add(channel.id);
  try {
    let starter = pendingStarters.has(channel.id) ? await pendingStarters.get(channel.id) : null;
    if (!starter && info.starterId) {
      starter = await channel.messages.fetch(info.starterId);
    }
    if (!starter) {
      const messages = await channel.messages.fetch({ limit: 100 });
      starter = messages.find(item => item.author?.id === message.client.user.id &&
        item.components?.some(row => row.components?.some(component => component.customId === CLOSE_ID)));
    }
    if (!starter || starter.author?.id !== message.client.user.id) return;
    const embed = starter.embeds[0]
      ? EmbedBuilder.from(starter.embeds[0])
      : new EmbedBuilder().setColor(0x3b82f6).setTitle('Lux Technologies Destek Talebi')
        .addFields({ name: 'Talebi açan', value: `<@${info.ownerId}>` });
    const index = embed.data.fields?.findIndex(field => field.name === 'Üstlenen') ?? -1;
    if (index >= 0 && embed.data.fields[index].value !== unclaimed) {
      claimed.add(channel.id);
      return;
    }
    const field = { name: 'Üstlenen', value: `<@${message.author.id}>` };
    if (index >= 0) embed.spliceFields(index, 1, field);
    else embed.addFields(field);
    await starter.edit({ embeds: [embed], allowedMentions: { parse: [] } });
    claimed.add(channel.id);
  } finally {
    claiming.delete(channel.id);
  }
}

async function close(interaction) {
  const info = parseTopic(interaction.channel?.topic);
  if (!interaction.inGuild() || !info || info.status !== 'open') {
    await interaction.reply({ content: 'Bu talep zaten kapalı veya geçersiz.', flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const member = await interaction.guild.members.fetch(interaction.user.id);
  if (interaction.user.id !== info.ownerId && !member.roles.cache.has(info.roleId) && !member.permissions.has(PermissionFlagsBits.ManageChannels)) {
    await interaction.editReply('Bu talebi yalnızca talep sahibi veya yetkililer kapatabilir.');
    return;
  }
  try {
    await interaction.channel.delete(`Talep kapatıldı: ${interaction.user.id}`);
  } catch (error) {
    console.error('Talep kanalı silinemedi:', error);
    await interaction.editReply('Talep kanalı silinemedi. Botun Kanalları Yönet yetkisini kontrol edin.');
    return;
  }
  claimed.delete(interaction.channel.id);
  try {
    await interaction.editReply('Talep kapatıldı ve kanal silindi.');
  } catch (error) {
    // The channel may be gone before Discord can deliver the ephemeral reply.
    console.error('Kapatma yanıtı gönderilemedi:', error);
  }
}

module.exports = { data, execute, open, submit, claim, close, buildPanel, PANEL_PREFIX, MODAL_PREFIX, CLOSE_ID };
