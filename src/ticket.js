const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  ContainerBuilder,
  MessageFlags,
  PermissionFlagsBits,
  SeparatorSpacingSize,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
} = require('discord.js');

const PANEL_PREFIX = 'lux-ticket:open:';
const CLOSE_ID = 'lux-ticket:close';
const TOPIC_PREFIX = 'lux-ticket:v1:';
const inProgress = new Set();
const requiredPermissions = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.ReadMessageHistory,
  PermissionFlagsBits.ManageChannels,
  PermissionFlagsBits.ManageRoles,
];
const categories = {
  itiraz: { label: 'Ban İtirazı', description: 'Yasaklama hakkında itiraz', emoji: '🚫' },
  hata: { label: 'Hata Bildirimi', description: 'Tespit ettiğiniz bir hatayı bildirin', emoji: '⚠️' },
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

function parseTopic(topic) {
  const match = /^lux-ticket:v1:(open|closed):(\d{17,20}):(\d{17,20})$/.exec(topic || '');
  return match ? { status: match[1], ownerId: match[2], roleId: match[3] } : null;
}

function topic(status, ownerId, roleId) {
  return `${TOPIC_PREFIX}${status}:${ownerId}:${roleId}`;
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
    .addTextDisplayComponents(text => text.setContent(`# ${displayed(titleEmoji, '🎫')} Lux Technologies Destek & İtiraz Merkezi`))
    .addTextDisplayComponents(text => text.setContent('Lux Technologies Destek Ekibi olarak topluluğumuza hızlı ve adil destek sağlamak için buradayız.'))
    .addTextDisplayComponents(text => text.setContent([
      '• 🚫 **Ban İtirazı:** Yasaklamalara itiraz edin.',
      '• ⚠️ **Hata Bildirimi:** Tespit ettiğiniz hataları bildirin.',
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
    await interaction.editReply('Botun talep kanalları için Kanalları Yönet, Rolleri Yönet, Kanalı Görüntüle, Mesaj Gönder ve Mesaj Geçmişini Oku yetkilerine ihtiyacı var.');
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
  if (!interaction.inGuild() || !panel || !selected) {
    await interaction.reply({ content: 'Bu destek paneli geçersiz.', flags: MessageFlags.Ephemeral });
    return;
  }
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
      await interaction.editReply('Botun talep kategorisinde Kanalları Yönet, Rolleri Yönet, Kanalı Görüntüle, Mesaj Gönder ve Mesaj Geçmişini Oku yetkilerine ihtiyacı var.');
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
    try {
      await channel.send({
        content: `<@${interaction.user.id}> **Lux Technologies • ${selected.label}**\nTalebinizi aşağıya yazın, yetkililerimiz en kısa sürede yardımcı olacaktır.`,
        components: [new ActionRowBuilder().addComponents(button)],
        allowedMentions: { parse: [], users: [interaction.user.id] },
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
    }
    await interaction.editReply(`Talebiniz oluşturuldu: ${channel}`);
  } finally {
    inProgress.delete(key);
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
  await interaction.channel.permissionOverwrites.edit(info.ownerId, { ViewChannel: false });
  try {
    await interaction.channel.setTopic(topic('closed', info.ownerId, info.roleId));
  } catch (error) {
    try {
      await interaction.channel.permissionOverwrites.edit(info.ownerId, { ViewChannel: true });
    } catch (rollbackError) {
      console.error('Talep erişimi geri yüklenemedi:', rollbackError);
    }
    throw error;
  }
  await interaction.editReply('Talep kapatıldı. Kanal yetkililer için saklanıyor.');
  try {
    await interaction.channel.setName(`kapali-${info.ownerId}`);
    await interaction.channel.send({ content: 'Bu talep kapatıldı. Yetkililer geçmişi inceleyebilir.', allowedMentions: { parse: [] } });
  } catch (error) {
    console.error('Kapalı talep güncellenemedi:', error);
  }
}

module.exports = { data, execute, open, close, buildPanel, PANEL_PREFIX, CLOSE_ID };
