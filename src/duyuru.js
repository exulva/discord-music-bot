const {
  ChannelType,
  ContainerBuilder,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  SeparatorSpacingSize,
  SlashCommandBuilder,
} = require('discord.js');

const supportedChannels = [ChannelType.GuildText, ChannelType.GuildAnnouncement];
const headingEmoji = '<a:emoji_2:1581604523812585482>';

const data = new SlashCommandBuilder()
  .setName('duyuru')
  .setDescription('Duyuru kartı gönderir.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
  .addStringOption(option => option
    .setName('baslik')
    .setDescription('Duyurunun başlığı')
    .setRequired(true)
    .setMaxLength(256))
  .addStringOption(option => option
    .setName('mesaj')
    .setDescription('Duyuru metni')
    .setRequired(true)
    .setMaxLength(4000))
  .addBooleanOption(option => option
    .setName('herkes')
    .setDescription('@everyone ile bildirim gönderilsin mi?'))
  .addChannelOption(option => option
    .setName('kanal')
    .setDescription('Duyurunun gönderileceği kanal (varsayılan: bu kanal)')
    .addChannelTypes(...supportedChannels));

async function execute(interaction) {
  if (!interaction.inGuild()) {
    await interaction.reply({ content: 'Bu komut yalnızca sunucularda kullanılabilir.', flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.deferReply({ flags: MessageFlags.Ephemeral });

  try {
    const channelId = interaction.options.getChannel('kanal')?.id ?? interaction.channelId;
    const channel = channelId ? await interaction.guild.channels.fetch(channelId) : null;
    if (!channel || !supportedChannels.includes(channel.type)) {
      await interaction.editReply('Lütfen bir yazı veya duyuru kanalı seçin.');
      return;
    }

    const [member, botMember] = await Promise.all([
      interaction.guild.members.fetch(interaction.user.id),
      interaction.guild.members.fetchMe(),
    ]);
    const memberPermissions = channel.permissionsFor(member);
    const botPermissions = channel.permissionsFor(botMember);

    if (!memberPermissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ManageMessages])) {
      await interaction.editReply('Bu kanalda duyuru göndermek için kanalı görüntüleme ve Mesajları Yönet yetkilerine sahip olmalısınız.');
      return;
    }
    if (!botPermissions?.has([
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.EmbedLinks,
    ])) {
      await interaction.editReply('Duyuru için botun kanalı görüntüleme, mesaj gönderme ve bağlantı yerleştirme yetkilerine ihtiyacı var.');
      return;
    }

    const title = interaction.options.getString('baslik', true);
    const message = interaction.options.getString('mesaj', true);
    if (!title.trim() || !message.trim()) {
      await interaction.editReply('Başlık ve mesaj boş olamaz.');
      return;
    }

    const typedEveryone = title.includes('@everyone') || message.includes('@everyone');
    const everyoneOption = interaction.options.getBoolean('herkes') ?? false;
    const everyone = everyoneOption || typedEveryone;
    if (everyone && (!memberPermissions.has(PermissionFlagsBits.MentionEveryone) ||
        !botPermissions.has(PermissionFlagsBits.MentionEveryone))) {
      await interaction.editReply('@everyone bildirimi için hem sizin hem de botun bu kanalda @everyone etiketleme yetkisine sahip olması gerekir.');
      return;
    }

    // The everyone parse permission also enables @here; preserve only the
    // requested @everyone mentions in user input and never ping from a role name.
    const neutralizeHere = text => everyone
      ? text.replace(/@here/g, '@\u200bhere')
      : text;
    const heading = `# ${headingEmoji} ${neutralizeHere(title).replace(/[\r\n]+/g, ' ')}`;
    const safeMessage = neutralizeHere(message);
    const formattedMessage = message.includes('**') ? safeMessage : `**${safeMessage}**`;
    const body = `${formattedMessage}${everyoneOption && !typedEveryone ? '\n\n@everyone' : ''}`;
    const role = member.roles.highest;
    const safeRoleName = everyone ? role.name.replace(/@(everyone|here)/g, '@\u200b$1') : role.name;
    const roleSuffix = role.id === interaction.guild.id ? '' : ` | ${safeRoleName}`;
    const footer = `• <@${interaction.user.id}> (@${interaction.user.username})${roleSuffix}`;
    const allowedMentions = { parse: everyone ? ['everyone'] : [] };

    // Discord limits all text displays in one message to 4000 characters.
    // Preserve the existing 4000-character message option with an embed when
    // the heading and footer leave too little room for a component message.
    if (heading.length + body.length + footer.length > 4000) {
      const embed = new EmbedBuilder()
        .setColor(0x2b2d31)
        .setTitle(title)
        .setDescription(everyoneOption && !typedEveryone ? `${message}\n\n@everyone` : message)
        .setFooter({ text: interaction.user.username })
        .setTimestamp();
      await channel.send({ content: everyone ? '@everyone' : undefined, embeds: [embed], allowedMentions });
    } else {
      const container = new ContainerBuilder()
        .setAccentColor(0x2b2d31)
        .addTextDisplayComponents(text => text.setContent(heading))
        .addSeparatorComponents(separator => separator.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addTextDisplayComponents(text => text.setContent(body))
        .addSeparatorComponents(separator => separator.setDivider(true).setSpacing(SeparatorSpacingSize.Small))
        .addTextDisplayComponents(text => text.setContent(footer));
      await channel.send({ flags: MessageFlags.IsComponentsV2, components: [container], allowedMentions });
    }
    await interaction.editReply(`Duyuru ${channel} kanalına gönderildi.`);
  } catch (error) {
    console.error('Duyuru gönderilemedi:', error);
    await interaction.editReply('Duyuru gönderilemedi. Kanal erişimini ve bot yetkilerini kontrol edin.');
  }
}

module.exports = { data, execute };
