const {
  ChannelType,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} = require('discord.js');

const supportedChannels = [ChannelType.GuildText, ChannelType.GuildAnnouncement];

const data = new SlashCommandBuilder()
  .setName('duyuru')
  .setDescription('Embed ile duyuru gönderir.')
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

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle(title)
      .setDescription(everyone ? `@everyone\n\n${message}` : message)
      .setTimestamp();

    await channel.send({
      content: everyone ? '@everyone' : undefined,
      embeds: [embed],
      allowedMentions: { parse: everyone ? ['everyone'] : [] },
    });
    await interaction.editReply(`Duyuru ${channel} kanalına gönderildi.`);
  } catch (error) {
    console.error('Duyuru gönderilemedi:', error);
    await interaction.editReply('Duyuru gönderilemedi. Kanal erişimini ve bot yetkilerini kontrol edin.');
  }
}

module.exports = { data, execute };
