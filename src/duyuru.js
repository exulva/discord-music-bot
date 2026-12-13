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

    const everyone = interaction.options.getBoolean('herkes') ?? false;
    if (everyone && (!memberPermissions.has(PermissionFlagsBits.MentionEveryone) ||
        !botPermissions.has(PermissionFlagsBits.MentionEveryone))) {
      await interaction.editReply('@everyone bildirimi için hem sizin hem de botun bu kanalda @everyone etiketleme yetkisine sahip olması gerekir.');
      return;
    }

    const title = interaction.options.getString('baslik', true);
    const message = interaction.options.getString('mesaj', true);
    if (!title.trim() || !message.trim()) {
      await interaction.editReply('Başlık ve mesaj boş olamaz.');
      return;
    }

    // Components can trigger mentions from their text; only the explicit option
    // should turn on an everyone notification, never incidental message text.
    const neutralizeMentions = text => everyone
      ? text.replace(/@(everyone|here)/g, '@\u200b$1')
      : text;
    const heading = `# ${headingEmoji} ${neutralizeMentions(title).replace(/[\r\n]+/g, ' ')}`;
    const safeMessage = neutralizeMentions(message);
    const formattedMessage = message.includes('**') ? safeMessage : `**${safeMessage}**`;
    const body = `${formattedMessage}${everyone ? '\n\n@everyone' : ''}`;
    const role = member.roles.highest;
    const roleSuffix = role.id === interaction.guild.id ? '' : ` | ${neutralizeMentions(role.name)}`;
    const footer = `• <@${interaction.user.id}> (@${interaction.user.username})${roleSuffix}`;
    const allowedMentions = { parse: everyone ? ['everyone'] : [] };

    // Discord limits all text displays in one message to 4000 characters.
    // Preserve the existing 4000-character message option with an embed when
    // the heading and footer leave too little room for a component message.
    if (heading.length + body.length + footer.length > 4000) {
      const embed = new EmbedBuilder()
        .setColor(0x2b2d31)
        .setTitle(title)
        .setDescription(everyone ? `${message}\n\n@everyone` : message)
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
