const { setTimeout: delay } = require('node:timers/promises');
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  ComponentType,
  ContainerBuilder,
  EmbedBuilder,
  MessageFlags,
  ModalBuilder,
  OverwriteType,
  PermissionFlagsBits,
  SeparatorSpacingSize,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  UserSelectMenuBuilder,
} = require('discord.js');

const PANEL_PREFIX = 'lux-ticket:open:';
const MODAL_PREFIX = 'lux-ticket:submit:';
const CLOSE_ID = 'lux-ticket:close';
const CONFIRM_CLOSE_ID = 'lux-ticket:confirm-close';
const closing = new Set();
const MEMBERS_ID = 'lux-ticket:members';
const ADD_MEMBER_ID = 'lux-ticket:member:add';
const REMOVE_MEMBER_ID = 'lux-ticket:member:remove';
const TOPIC_PREFIX = 'lux-ticket:v1:';
const inProgress = new Set();
const claiming = new Set();
const claimed = new Set();
const pendingStarters = new Map();
const ticketUpdates = new Map();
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
  meisfur: { label: 'Meisfur’a Ulaş', description: 'Meisfur’a iletmek istediğiniz mesajı yazın', emoji: '💌' },
  diger: { label: 'Genel Sorular', description: 'Sunucuyla ilgili sorularınızı sorun', emoji: '❓', custom: 'ticket_soru' },
  oneri: { label: 'Öneri / Talep', description: 'Öneri ve taleplerinizi paylaşın', emoji: '💡', custom: 'ticket_simgesi' },
};

async function withTicketUpdate(channelId, task) {
  const previous = ticketUpdates.get(channelId) || Promise.resolve();
  const current = previous.catch(() => {}).then(task);
  ticketUpdates.set(channelId, current);
  try { return await current; } finally {
    if (ticketUpdates.get(channelId) === current) ticketUpdates.delete(channelId);
  }
}

function cardData(message) {
  const component = message.components?.find(item => item.type === ComponentType.Container);
  if (!component) return null;
  const data = structuredClone(typeof component.toJSON === 'function' ? component.toJSON() : component);
  return data.components?.some(item => item.type === ComponentType.TextDisplay && item.content.startsWith('• Destek Durumu: ')) ? data : null;
}

function setCardText(card, prefix, value) {
  const component = card.components.find(item => item.type === ComponentType.TextDisplay && item.content.startsWith(prefix));
  if (!component) throw new Error('Talep kartı alanı bulunamadı.');
  component.content = `${prefix}${value}`;
}

function hasCloseButton(component) {
  return component.customId === CLOSE_ID || component.custom_id === CLOSE_ID ||
    component.components?.some(hasCloseButton);
}

async function findStarter(channel, info, botId) {
  let starter = pendingStarters.has(channel.id) ? await pendingStarters.get(channel.id) : null;
  if (!starter && info.starterId) starter = await channel.messages.fetch({ message: info.starterId, force: true });
  if (!starter) {
    const messages = await channel.messages.fetch({ limit: 100 });
    starter = messages.find(item => item.author?.id === botId && item.components?.some(hasCloseButton));
  }
  return starter?.author?.id === botId ? starter : null;
}

const data = new SlashCommandBuilder()
  .setName('destek-paneli')
  .setDescription('Lux Technologies destek panelini gönderir.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addRoleOption(option => option.setName('yetkili').setDescription('Talepleri görecek yetkili rolü').setRequired(true))
  .addRoleOption(option => option.setName('meisfur').setDescription('Meisfur’a Ulaş taleplerini alacak rol (varsayılan: yetkili)'))
  .addChannelOption(option => option.setName('kategori').setDescription('Taleplerin açılacağı kategori (isteğe bağlı)').addChannelTypes(ChannelType.GuildCategory));

function panelId(roleId, categoryId, meisfurId) {
  return `${PANEL_PREFIX}${roleId}:${categoryId || '0'}${meisfurId ? ':' + meisfurId : ''}`;
}

function parsePanelId(id) {
  const match = /^lux-ticket:open:(\d{17,20}):(0|\d{17,20})(?::(\d{17,20}))?$/.exec(id);
  return match ? { roleId: match[1], categoryId: match[2] === '0' ? null : match[2], meisfurId: match[3] } : null;
}

function parseModalId(id) {
  const match = /^lux-ticket:submit:(\d{17,20}):(0|\d{17,20}):(oneri|diger|meisfur)$/.exec(id);
  return match ? { roleId: match[1], categoryId: match[2] === '0' ? null : match[2], selection: match[3] } : null;
}

function parseTopic(topic) {
  const match = /^lux-ticket:v1:(open|closed):(\d{17,20}):(\d{17,20})(?::(\d{17,20}))?$/.exec(topic || '');
  return match ? { status: match[1], ownerId: match[2], roleId: match[3], starterId: match[4] || null } : null;
}

function topic(status, ownerId, roleId, starterId) {
  return `${TOPIC_PREFIX}${status}:${ownerId}:${roleId}${starterId ? `:${starterId}` : ''}`;
}

async function buildPanel(guild, roleId, categoryId, meisfurId) {
  let emojis;
  try {
    emojis = await guild.emojis.fetch();
  } catch (error) {
    console.error('Sunucu emojileri alınamadı:', error);
  }
  const findEmoji = name => emojis?.find(emoji => emoji.name === name && emoji.available !== false);
  const titleEmoji = findEmoji('baslik_destek');
  const displayed = (emoji, fallback) => emoji ? `<${emoji.animated ? 'a' : ''}:${emoji.name}:${emoji.id}>` : fallback;
  const select = new StringSelectMenuBuilder()
    .setCustomId(panelId(roleId, categoryId, meisfurId))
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
    .addTextDisplayComponents(text => text.setContent(Object.values(categories).map(item =>
      `• ${displayed(item.custom && findEmoji(item.custom), item.emoji)} **${item.label}:** ${item.description}.`
    ).join('\n')))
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
  const meisfur = interaction.options.getRole('meisfur');
  const selectedCategory = interaction.options.getChannel('kategori');
  const category = selectedCategory ? await interaction.guild.channels.fetch(selectedCategory.id) : null;
  if (role.id === interaction.guild.id || meisfur?.id === interaction.guild.id) {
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
  const { container, missing } = await buildPanel(interaction.guild, role.id, category?.id, meisfur?.id);
  await interaction.channel.send({ flags: MessageFlags.IsComponentsV2, components: [container], allowedMentions: { parse: [] } });
  await interaction.editReply(missing.length
    ? `Destek paneli gönderildi. Şu emojiler sunucuda bulunamadığı için geçici simge kullanıldı: ${missing.join(', ')}.`
    : 'Lux Technologies destek paneli gönderildi.');
}

async function open(interaction) {
  const panel = parsePanelId(interaction.customId);
  const selection = interaction.values[0];
  if (!interaction.inGuild() || !panel) {
    await interaction.reply({ content: 'Bu destek paneli geçersiz.', flags: MessageFlags.Ephemeral });
    return;
  }
  if (!Object.hasOwn(categories, selection)) {
    await interaction.reply({ content: 'Bu kategori kaldırıldı. Bir yetkili yeni destek paneli oluşturmalı.', flags: MessageFlags.Ephemeral });
    return;
  }
  const direct = selection === 'meisfur' && panel.meisfurId;
  const roleId = direct ? panel.meisfurId : panel.roleId;
  const input = new TextInputBuilder()
    .setCustomId('durum')
    .setLabel('Durumunuzu anlatınız')
    .setPlaceholder('Ne olduğunu kısaca yazınız (en az 5 karakter).')
    .setStyle(TextInputStyle.Paragraph)
    .setMinLength(5)
    .setMaxLength(1000)
    .setRequired(true);
  const modal = new ModalBuilder()
    .setCustomId(`${MODAL_PREFIX}${roleId}:${panel.categoryId || '0'}:${selection}`)
    .setTitle(selection === 'meisfur' && !direct ? 'Meisfur’a Ulaş · Destek ekibi aracılığıyla' : categories[selection].label)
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
    const closeButton = new ButtonBuilder().setCustomId(CLOSE_ID).setLabel('Bileti Kapat').setEmoji('🗑️').setStyle(ButtonStyle.Danger);
    const membersButton = new ButtonBuilder().setCustomId(MEMBERS_ID).setLabel('Üyeleri Yönet').setEmoji('👤').setStyle(ButtonStyle.Secondary);
    let categoryEmoji;
    try {
      const emojis = await interaction.guild.emojis.fetch();
      categoryEmoji = emojis.find(emoji => emoji.name === selected.custom && emoji.available !== false);
    } catch (error) {
      console.error('Talep emojisi alınamadı:', error);
    }
    const emoji = categoryEmoji ? `<${categoryEmoji.animated ? 'a' : ''}:${categoryEmoji.name}:${categoryEmoji.id}>` : selected.emoji;
    const createdAt = Math.floor(Date.now() / 1000);
    const card = new ContainerBuilder()
      .setAccentColor(0x3b82f6)
      .addTextDisplayComponents(text => text.setContent(`# ${emoji} ${selected.label}`))
      .addTextDisplayComponents(text => text.setContent(`> <@${interaction.user.id}> tarafından talep <t:${createdAt}:F> tarihinde oluşturuldu.\n> <@&${role.id}> sizinle ilgilenecektir.`))
      .addSeparatorComponents(separator => separator.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
      .addTextDisplayComponents(text => text.setContent(`• Destek Kategorisi: **${selected.label}**`))
      .addTextDisplayComponents(text => text.setContent(`• Sorun: ${description}`))
      .addTextDisplayComponents(text => text.setContent(`• Destek Durumu: ${unclaimed}`))
      .addTextDisplayComponents(text => text.setContent('## İlgili Kullanıcılar'))
      .addTextDisplayComponents(text => text.setContent('Eklenen kullanıcı yok.'))
      .addActionRowComponents(new ActionRowBuilder().addComponents(closeButton, membersButton));
    let resolveStarter;
    const starterPending = new Promise(resolve => { resolveStarter = resolve; });
    pendingStarters.set(channel.id, starterPending);
    let starter;
    try {
      starter = await channel.send({
        flags: MessageFlags.IsComponentsV2,
        components: [card],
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
    await withTicketUpdate(channel.id, async () => {
      const starter = await findStarter(channel, info, message.client.user.id);
      if (!starter) return;
      const card = cardData(starter);
      if (card) {
        const status = card.components.find(item => item.type === ComponentType.TextDisplay && item.content.startsWith('• Destek Durumu: '));
        if (status.content !== `• Destek Durumu: ${unclaimed}`) {
          claimed.add(channel.id);
          return;
        }
        setCardText(card, '• Destek Durumu: ', `<@${message.author.id}> sahiplendi`);
        await starter.edit({ components: [card], allowedMentions: { parse: [] } });
      } else {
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
      }
      claimed.add(channel.id);
    });
  } finally {
    claiming.delete(channel.id);
  }
}

function canManageTicket(member, actorId, info) {
  return actorId === info.ownerId || member.roles.cache.has(info.roleId) || member.permissions.has(PermissionFlagsBits.ManageChannels);
}

async function manageMembers(interaction) {
  const info = parseTopic(interaction.channel?.topic);
  if (!interaction.inGuild() || !info || info.status !== 'open') {
    await interaction.reply({ content: 'Bu talep kapalı veya geçersiz.', flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const member = await interaction.guild.members.fetch(interaction.user.id);
  if (!canManageTicket(member, interaction.user.id, info)) {
    await interaction.editReply('Üyeleri yalnızca talep sahibi veya yetkililer yönetebilir.');
    return;
  }
  const add = new UserSelectMenuBuilder().setCustomId(ADD_MEMBER_ID).setPlaceholder('Eklenecek üyeyi seçin');
  const remove = new UserSelectMenuBuilder().setCustomId(REMOVE_MEMBER_ID).setPlaceholder('Çıkarılacak üyeyi seçin');
  await interaction.editReply({
    content: 'Üye eklemek veya çıkarmak için aşağıdaki menüleri kullanın.',
    components: [new ActionRowBuilder().addComponents(add), new ActionRowBuilder().addComponents(remove)],
  });
}

async function changeMember(interaction) {
  const info = parseTopic(interaction.channel?.topic);
  const adding = interaction.customId === ADD_MEMBER_ID;
  if (!interaction.inGuild() || !info || info.status !== 'open' || (!adding && interaction.customId !== REMOVE_MEMBER_ID)) {
    await interaction.reply({ content: 'Bu talep kapalı veya geçersiz.', flags: MessageFlags.Ephemeral });
    return;
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const actor = await interaction.guild.members.fetch(interaction.user.id);
  if (!canManageTicket(actor, interaction.user.id, info)) {
    await interaction.editReply('Üyeleri yalnızca talep sahibi veya yetkililer yönetebilir.');
    return;
  }
  const targetId = interaction.values[0];
  if (!targetId || targetId === info.ownerId || targetId === interaction.client.user.id) {
    await interaction.editReply('Talep sahibi veya bot bu listeden değiştirilemez.');
    return;
  }
  let target;
  try { target = await interaction.guild.members.fetch(targetId); } catch {
    await interaction.editReply('Seçilen üye sunucuda bulunamadı.');
    return;
  }
  if (target.roles.cache.has(info.roleId) || target.permissions.has(PermissionFlagsBits.ManageChannels) ||
      interaction.channel.permissionsFor?.(target)?.has(PermissionFlagsBits.ManageChannels)) {
    await interaction.editReply('Yetkili üyelerin erişimi bu menüden değiştirilemez.');
    return;
  }
  await withTicketUpdate(interaction.channel.id, async () => {
    await interaction.channel.permissionOverwrites.edit(targetId,
      { ViewChannel: adding },
      { type: OverwriteType.Member });
    try {
      const channel = await interaction.guild.channels.fetch(interaction.channel.id, { force: true });
      const starter = await findStarter(channel, info, interaction.client.user.id);
      const card = starter && cardData(starter);
      if (!card) throw new Error('Talep kartı bulunamadı.');
      const headingIndex = card.components.findIndex(item => item.type === ComponentType.TextDisplay && item.content === '## İlgili Kullanıcılar');
      const list = card.components[headingIndex + 1];
      if (headingIndex < 0 || list?.type !== ComponentType.TextDisplay) throw new Error('Üye listesi bulunamadı.');
      const ids = channel.permissionOverwrites.cache
        .filter(overwrite => overwrite.type === OverwriteType.Member && overwrite.id !== info.ownerId && overwrite.id !== interaction.client.user.id && overwrite.allow.has(PermissionFlagsBits.ViewChannel) && !overwrite.deny.has(PermissionFlagsBits.ViewChannel))
        .map(overwrite => `<@${overwrite.id}>`);
      list.content = ids.length ? ids.join(', ') : 'Eklenen kullanıcı yok.';
      await starter.edit({ components: [card], allowedMentions: { parse: [] } });
    } catch (error) {
      console.error('Talep üye listesi güncellenemedi:', error);
      await interaction.editReply('Üyenin erişimi güncellendi ancak karttaki liste yenilenemedi.');
      return;
    }
    await interaction.editReply(adding ? 'Üye talebe eklendi.' : 'Üye talepten çıkarıldı.');
  });
}

function closeCard(description, showButton = false) {
  const card = new ContainerBuilder()
    .setAccentColor(0xed4245)
    .addTextDisplayComponents(text => text.setContent('## Ticket Silme Onayı'))
    .addTextDisplayComponents(text => text.setContent(description));
  if (showButton) {
    card.addSeparatorComponents(separator => separator.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
      .addActionRowComponents(new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(CONFIRM_CLOSE_ID).setLabel('Onayla ve Sil').setEmoji('🗑️').setStyle(ButtonStyle.Danger),
      ));
  }
  return { components: [card], allowedMentions: { parse: [] } };
}

async function close(interaction) {
  const channel = interaction.channel;
  const info = parseTopic(channel?.topic);
  if (!interaction.inGuild() || info?.status !== 'open') {
    await interaction.reply({ content: 'Bu talep zaten kapalı veya geçersiz.', flags: MessageFlags.Ephemeral });
    return;
  }
  const { id: actorId } = interaction.user;
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const member = await interaction.guild.members.fetch(actorId);
  if (!canManageTicket(member, actorId, info)) {
    await interaction.editReply('Bu talebi yalnızca talep sahibi veya yetkililer kapatabilir.');
    return;
  }
  if (closing.has(channel.id)) {
    await interaction.editReply('Bu bilet zaten kapatılıyor.');
    return;
  }

  if (interaction.customId !== CONFIRM_CLOSE_ID) {
    await channel.send({
      ...closeCard(`<@${actorId}> kapatma işlemini başlattı. Kanal ve mesaj geçmişi silinsin mi?`, true),
      flags: MessageFlags.IsComponentsV2,
    });
    await interaction.editReply('Silme onayı kanala gönderildi.');
    return;
  }
  if (interaction.message?.author.id !== interaction.client.user.id) {
    await interaction.editReply('Bu silme onayı geçersiz.');
    return;
  }

  closing.add(channel.id);
  try {
    await interaction.message.edit(closeCard(`<@${actorId}> onayladı. Kanal 3 saniye sonra silinecek.`));
    await delay(3000);
    try {
      await channel.delete(`Talep kapatıldı: ${actorId}`);
    } catch (error) {
      console.error('Talep kanalı silinemedi:', error);
      await interaction.message.edit(closeCard('Kanal silinemedi. Botun Kanalları Yönet yetkisini kontrol edip yeniden deneyin.', true));
      await interaction.editReply('Talep kanalı silinemedi.');
      return;
    }
    claimed.delete(channel.id);
  } finally {
    closing.delete(channel.id);
  }
}

module.exports = { data, execute, open, submit, claim, close, manageMembers, changeMember, buildPanel, PANEL_PREFIX, MODAL_PREFIX, CLOSE_ID, CONFIRM_CLOSE_ID, MEMBERS_ID, ADD_MEMBER_ID, REMOVE_MEMBER_ID };
