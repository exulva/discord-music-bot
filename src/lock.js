const {
  ChannelType, EmbedBuilder, InteractionContextType, MessageFlags, OverwriteType,
  PermissionFlagsBits: P, SlashCommandBuilder,
} = require('discord.js');
const { roleSpecs } = require('./meisfur');

const admin = roleSpecs.find(role => role.key === 'administrator');
const manage = P.ManageChannels | P.ManageRoles;
const writing = P.SendMessages | P.SendMessagesInThreads | P.CreatePublicThreads | P.CreatePrivateThreads;
const data = new SlashCommandBuilder()
  .setName('lock')
  .setDescription('Bu kanalda yalnızca yönetimin yazmasına izin verir.')
  .setContexts(InteractionContextType.Guild)
  .setDefaultMemberPermissions(manage);

function lockedOverwrites(channel, adminId, botId) {
  const entries = new Map();
  for (const { id, type, allow, deny } of channel.permissionOverwrites.cache.values()) {
    // Individual grants override role restrictions; inherit the new policy instead.
    entries.set(id, { id, type, allow: allow.bitfield & ~writing, deny: deny.bitfield & ~writing });
  }
  function apply(id, type, key, bits = writing) {
    const entry = entries.get(id) ?? { id, type, allow: 0n, deny: 0n };
    entry[key] |= bits;
    entries.set(id, entry);
  }
  apply(channel.guildId, OverwriteType.Role, 'deny');
  if (adminId) apply(adminId, OverwriteType.Role, 'allow');
  apply(botId, OverwriteType.Member, 'allow', P.SendMessages);
  return [...entries.values()];
}

async function execute(interaction) {
  const error = content => interaction.reply({ content, flags: MessageFlags.Ephemeral });
  if (!interaction.inCachedGuild() || ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(interaction.channel?.type)) {
    return error('Bu komutu bir sunucu metin veya duyuru kanalında kullan.');
  }
  const matches = interaction.guild.roles.cache.filter(role => role.name === admin.name);
  if (matches.size > 1) return error('Birden fazla ♡ administrator rolü var. Önce rol adlarını ayır.');
  const role = matches.first();
  if (role && (role.managed || !role.permissions.has(manage))) {
    return error('♡ administrator rolünün kanal ve rol yönetimi izinlerini kontrol et.');
  }
  if (!interaction.memberPermissions.has(P.Administrator) &&
      !(role && interaction.member.roles.cache.has(role.id) && interaction.memberPermissions.has(manage))) {
    return error('Kanalı yalnızca ♡ administrator ve üstü kilitleyebilir.');
  }
  if (!interaction.appPermissions.has(manage)) return error('Botun Kanalları Yönet ve Rolleri Yönet izinleri gerekli.');

  await interaction.deferReply();
  try {
    const channel = await interaction.channel.fetch(true);
    const overwrites = lockedOverwrites(channel, role?.id, interaction.client.user.id);
    await channel.permissionOverwrites.set(overwrites, 'Kanal kilidi: ' + interaction.user.id);
  } catch (err) {
    console.error('Kanal kilidi hatası:', err.code ?? err.message);
    return interaction.editReply('Kanal kilitlenemedi. Botun kanal izinlerini ve rol sırasını kontrol et.');
  }
  let emoji = '🔒';
  try {
    const match = (await interaction.guild.emojis.fetch()).find(item => item.name === 'lock' && item.available !== false);
    if (match) emoji = `<${match.animated ? 'a' : ''}:${match.name}:${match.id}>`;
  } catch (err) {
    console.warn('Kilit emojisi alınamadı:', err.code ?? err.message);
  }
  return interaction.editReply({ embeds: [new EmbedBuilder()
    .setTitle(`${emoji} Kanal kilitlendi`)
    .setDescription(role ? 'Bu kanalda yalnızca **♡ administrator** ve üstü yazabilir.' : 'Bu kanalda yalnızca Discord yöneticileri yazabilir.')
    .setColor(0xff69b4).setFooter({ text: 'Lux Technologies' }).setTimestamp()] });
}

module.exports = { data, execute };
