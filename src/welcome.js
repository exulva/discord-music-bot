const { ChannelType, EmbedBuilder, MessageFlags, PermissionFlagsBits: P, SlashCommandBuilder } = require('discord.js');

const PREFIX = 'lux-welcome:v1:';
const queues = new Map();
const data = new SlashCommandBuilder()
  .setName('hosgeldin-kur')
  .setDescription('Hoş geldin mesajı gönderilecek kanalı ayarlar.')
  .setDMPermission(false)
  .setDefaultMemberPermissions(P.ManageGuild)
  .addChannelOption(option => option.setName('kanal').setDescription('Hoş geldin kanalı')
    .setRequired(true).addChannelTypes(ChannelType.GuildText));
const testData = new SlashCommandBuilder()
  .setName('hosgeldin-test')
  .setDescription('Ayarlı kanala bir hoş geldin deneme mesajı gönderir.')
  .setDMPermission(false)
  .setDefaultMemberPermissions(P.ManageGuild);

function serialize(guildId, task) {
  const previous = queues.get(guildId) || Promise.resolve();
  const next = previous.catch(() => {}).then(task);
  queues.set(guildId, next);
  return next.finally(() => { if (queues.get(guildId) === next) queues.delete(guildId); });
}

async function storage(guild) {
  const channels = await guild.channels.fetch();
  const matches = channels.filter(channel => channel?.type === ChannelType.GuildText && channel.topic?.startsWith(PREFIX));
  if (matches.size > 1) throw new Error('Birden fazla hoş geldin ayar kanalı bulundu.');
  return matches.first() || null;
}

async function execute(interaction, membersEnabled = true) {
  if (!interaction.inGuild() || !interaction.memberPermissions?.has(P.ManageGuild)) {
    return interaction.reply({ content: 'Bu komut için Sunucuyu Yönet yetkisi gerekir.', flags: MessageFlags.Ephemeral });
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const target = await interaction.guild.channels.fetch(interaction.options.getChannel('kanal', true).id);
    const bot = await interaction.guild.members.fetchMe();
    if (!target || target.type !== ChannelType.GuildText ||
        !target.permissionsFor(bot)?.has([P.ViewChannel, P.SendMessages, P.EmbedLinks])) {
      return interaction.editReply('Botun seçilen kanalı görme, mesaj gönderme ve bağlantı yerleştirme yetkisi olmalı.');
    }
    await serialize(interaction.guild.id, async () => {
      const existing = await storage(interaction.guild);
      if (existing) await existing.setTopic(PREFIX + target.id, 'Hoş geldin kanalı güncellendi');
      else await interaction.guild.channels.create({
        name: 'lux-hosgeldin-ayar', type: ChannelType.GuildText, topic: PREFIX + target.id,
        permissionOverwrites: [
          { id: interaction.guild.id, deny: [P.ViewChannel] },
          { id: bot.id, allow: [P.ViewChannel, P.ManageChannels] },
        ],
        reason: 'Hoş geldin ayarlarını sakla',
      });
    });
    return interaction.editReply(`Hoş geldin kanalı <#${target.id}> olarak ayarlandı.${membersEnabled ? '' : ' Mesajların çalışması için Developer Portal’da Server Members Intent açılmalı ve bot yeniden başlatılmalı.'}`);
  } catch (error) {
    console.error('Hoş geldin ayarı kaydedilemedi:', error.code ?? error.message);
    return interaction.editReply('Ayar kaydedilemedi. Botun Kanalları Yönet yetkisini ve ayar kanalını kontrol et.');
  }
}

async function send(member) {
  const config = await storage(member.guild);
  const id = config && /^lux-welcome:v1:(\d{17,20})$/.exec(config.topic)?.[1];
  if (!id) return;
  const channel = await member.guild.channels.fetch(id);
  if (!channel || channel.type !== ChannelType.GuildText) return;
  let emojis;
  try { emojis = await member.guild.emojis.fetch(); } catch (error) {
    console.warn('Hoş geldin emojileri alınamadı:', error.code ?? error.message);
  }
  const emoji = (name, fallback) => {
    const match = emojis?.find(item => item.name === name && item.available !== false);
    return match ? `<${match.animated ? 'a' : ''}:${match.name}:${match.id}>` : fallback;
  };
  return channel.send({
    content: `<@${member.id}>`,
    embeds: [new EmbedBuilder().setColor(0xff69b4)
      .setDescription(`# Hoş Geldin, <@${member.id}>!\n\n${emoji('ayıck', '🧸')} Meisfur sunucusuna hoş geldin!\n\n${emoji('mutlu_meis', '😊')} Aramıza katıldığın için mutluyuz. Kurallara göz atmayı ve kendini tanıtmayı unutma.\n\n**Seninle burada güzel anılar biriktirmek dileğiyle.**\n\nÜye sayımız: ${member.guild.memberCount}`)],
    allowedMentions: { parse: [], users: [member.id] },
  });
}

async function test(interaction) {
  if (!interaction.inGuild() || !interaction.memberPermissions?.has(P.ManageGuild)) {
    return interaction.reply({ content: 'Bu komut için Sunucuyu Yönet yetkisi gerekir.', flags: MessageFlags.Ephemeral });
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const message = await send({ guild: interaction.guild, id: interaction.user.id });
    return interaction.editReply(message ? 'Deneme mesajı gönderildi.' : 'Hoş geldin kanalı bulunamadı; /hosgeldin-kur ile ayarla.');
  } catch (error) {
    console.error('Hoş geldin deneme mesajı gönderilemedi:', error.code ?? error.message);
    return interaction.editReply('Deneme mesajı gönderilemedi. Botun kanal izinlerini kontrol et.');
  }
}
module.exports = { data, testData, execute, send, test };
