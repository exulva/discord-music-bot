const { ChannelType, EmbedBuilder, InteractionContextType, MessageFlags, PermissionFlagsBits, SlashCommandBuilder } = require('discord.js');

const LOGO = '<:loogo:1580703247981871305>';
const LOGO_URL = 'https://cdn.discordapp.com/emojis/1580703247981871305.png';
const LUX_EMOJI = '<a:active_lux:1582062390584021032>';
const specs = {
  'sustur': { description: 'Bir üyeyi belirli süre sustur', permission: PermissionFlagsBits.ModerateMembers },
  'sil': { description: 'Bu kanaldaki son mesajları sil', permission: PermissionFlagsBits.ManageMessages },
  'yavaş-mod': { description: 'Bu kanalın yavaş mod süresini ayarla', permission: PermissionFlagsBits.ManageChannels },
  'rol-ver': { description: 'Bir üyeye rol ver', permission: PermissionFlagsBits.ManageRoles },
  'rol-al': { description: 'Bir üyeden rol al', permission: PermissionFlagsBits.ManageRoles },
  'kullanıcı-bilgi': { description: 'Bir üyenin bilgilerini göster' },
};
const commands = Object.entries(specs).map(([name, spec]) => {
  const command = new SlashCommandBuilder().setName(name).setDescription(spec.description).setContexts(InteractionContextType.Guild);
  if (spec.permission) command.setDefaultMemberPermissions(spec.permission);
  if (['sustur', 'rol-ver', 'rol-al', 'kullanıcı-bilgi'].includes(name)) {
    command.addUserOption(option => option.setName('kullanıcı').setDescription('Sunucudaki üye').setRequired(name !== 'kullanıcı-bilgi'));
  }
  if (name === 'sustur') command.addIntegerOption(option => option.setName('dakika').setDescription('Süre (1–40320 dakika)').setMinValue(1).setMaxValue(40320).setRequired(true));
  if (name === 'sil') command.addIntegerOption(option => option.setName('sayı').setDescription('Silinecek son mesaj sayısı').setMinValue(1).setMaxValue(100).setRequired(true));
  if (name === 'yavaş-mod') command.addIntegerOption(option => option.setName('saniye').setDescription('Süre; kapatmak için 0').setMinValue(0).setMaxValue(21600).setRequired(true));
  if (name === 'rol-ver' || name === 'rol-al') command.addRoleOption(option => option.setName('rol').setDescription('Değiştirilecek rol').setRequired(true));
  if (name === 'sustur') command.addStringOption(option => option.setName('neden').setDescription('Susturma nedeni').setMaxLength(200));
  return command;
});

function card(title, description, color = 0x5865f2) {
  return { embeds: [new EmbedBuilder().setAuthor({ name: 'LUX TECHNOLOGIES • Yönetim' }).setTitle(title)
    .setDescription(description).setColor(color).setTimestamp()], allowedMentions: { parse: [] } };
}
function timestamp(value) { return value ? `<t:${Math.floor(value / 1000)}:F>` : 'Bilinmiyor'; }
function above(actor, target, guild) {
  return actor.id === guild.ownerId || actor.roles.highest.comparePositionTo(target.roles.highest) > 0;
}

async function execute(interaction) {
  const spec = specs[interaction.commandName];
  if (!spec || !interaction.inGuild() || (spec.permission && !interaction.memberPermissions?.has(spec.permission))) {
    return interaction.reply({ ...card('İşlem yapılamadı', 'Bu komut için gerekli yetkiniz yok.', 0xed4245), flags: MessageFlags.Ephemeral });
  }
  await interaction.deferReply(interaction.commandName === 'kullanıcı-bilgi' ? {} : { flags: MessageFlags.Ephemeral });
  const done = (title, description, color) => interaction.editReply(card(title, description, color));
  try {
    const { guild, channel, options, commandName: name } = interaction;
    if (name === 'sil' || name === 'yavaş-mod') {
      if (![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel?.type)) return done('İşlem yapılamadı', 'Bu komutu bir metin kanalında kullanın.', 0xed4245);
      const needed = name === 'sil' ? PermissionFlagsBits.ManageMessages : PermissionFlagsBits.ManageChannels;
      if (!interaction.appPermissions?.has(needed)) return done('Botun yetkisi eksik', name === 'sil' ? 'Botun Mesajları Yönet yetkisi olmalı.' : 'Botun Kanalları Yönet yetkisi olmalı.', 0xed4245);
      if (name === 'sil') {
        if (!interaction.appPermissions.has(PermissionFlagsBits.ReadMessageHistory)) return done('Botun yetkisi eksik', 'Botun Mesaj Geçmişini Oku yetkisi olmalı.', 0xed4245);
        const deleted = await channel.bulkDelete(options.getInteger('sayı', true), true);
        return done('Mesajlar silindi', `**${deleted.size}** mesaj silindi. 14 günden eski mesajlar toplu silinmez.`, 0x2ecc71);
      }
      const seconds = options.getInteger('saniye', true);
      await channel.setRateLimitPerUser(seconds, `Lux yavaş mod · ${interaction.user.id}`);
      return done('Yavaş mod güncellendi', seconds ? `Mesaj aralığı **${seconds} saniye** olarak ayarlandı.` : 'Yavaş mod kapatıldı.', 0x2ecc71);
    }
    const user = options.getUser('kullanıcı') || interaction.user;
    const target = await guild.members.fetch(user.id);
    if (name === 'kullanıcı-bilgi') {
      const embed = new EmbedBuilder()
        .setAuthor({ name: 'Lux Technologies • Kullanıcı Bilgisi', iconURL: LOGO_URL })
        .setTitle(`${LOGO} Kullanıcı Profili`)
        .setDescription(`${LUX_EMOJI} **Lux Technologies**`)
        .setThumbnail(target.displayAvatarURL({ size: 256 }))
        .addFields(
          { name: '👤 Kullanıcı', value: `<@${target.id}>`, inline: true },
          { name: '🆔 Kullanıcı ID', value: `\`${target.id}\``, inline: true },
          { name: '📅 Hesap oluşturulması', value: timestamp(target.user.createdTimestamp), inline: true },
          { name: '📥 Sunucuya katılım', value: timestamp(target.joinedTimestamp), inline: true },
          { name: '🎭 Rol sayısı', value: String(Math.max(0, target.roles.cache.size - 1)), inline: true },
        )
        .setColor(0x5865f2).setFooter({ text: 'Lux Technologies' }).setTimestamp();
      return interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
    }
    const actor = await guild.members.fetch(interaction.user.id);
    const bot = await guild.members.fetchMe();
    if (target.id === interaction.user.id || target.id === guild.ownerId || !above(actor, target, guild)) {
      return done('İşlem yapılamadı', 'Kendinize, sunucu sahibine veya sizinle aynı ya da üst roldeki bir üyeye işlem uygulayamazsınız.', 0xed4245);
    }
    if (!bot.permissions.has(spec.permission)) return done('Botun yetkisi eksik', 'Botun bu işlem için gerekli sunucu yetkisi yok.', 0xed4245);
    if (name === 'sustur') {
      if (!target.moderatable) return done('İşlem yapılamadı', 'Bot bu üyeyi susturamıyor; rol sıralamasını ve üye yetkilerini kontrol edin.', 0xed4245);
      const minutes = options.getInteger('dakika', true);
      await target.timeout(minutes * 60000, options.getString('neden')?.trim() || `Lux susturma · ${interaction.user.id}`);
      return done('Üye susturuldu', `<@${target.id}> **${minutes} dakika** susturuldu.`, 0x2ecc71);
    }
    const role = options.getRole('rol', true);
    if (role.id === guild.id || role.managed || (actor.id !== guild.ownerId && actor.roles.highest.comparePositionTo(role) <= 0) ||
        bot.roles.highest.comparePositionTo(role) <= 0 || !target.manageable) {
      return done('İşlem yapılamadı', 'Rolün ve üyenin yetkili ile botun rol sıralamasının altında olduğundan emin olun.', 0xed4245);
    }
    if (name === 'rol-ver') await target.roles.add(role, `Lux rol ver · ${interaction.user.id}`);
    else await target.roles.remove(role, `Lux rol al · ${interaction.user.id}`);
    return done(name === 'rol-ver' ? 'Rol verildi' : 'Rol alındı', `<@${target.id}> · <@&${role.id}>`, 0x2ecc71);
  } catch (error) {
    console.warn('Yönetim komutu başarısız:', interaction.commandName, error.code ?? error.name);
    return done('İşlem başarısız', 'Üyenin sunucuda olduğunu ve botun gerekli yetkilere sahip olduğunu kontrol edin.', 0xed4245);
  }
}

module.exports = { commands, specs, execute };
