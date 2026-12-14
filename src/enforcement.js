const {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, EmbedBuilder,
  InteractionContextType, MessageFlags, PermissionFlagsBits, RESTJSONErrorCodes,
  SlashCommandBuilder, escapeMarkdown,
} = require('discord.js');

const reviewers = new Set(['1482698408723611690', '1552310470071943290']);
const PARDON_PREFIX = 'lux-pardon:';
const locks = new Set();
const lockFlags = ['SendMessages', 'SendMessagesInThreads', 'CreatePublicThreads', 'CreatePrivateThreads'];
const commands = [
  new SlashCommandBuilder().setName('blacklist').setDescription('Bir kullanıcıyı botun bulunduğu sunuculardan yasakla')
    .setContexts(InteractionContextType.Guild).setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(option => option.setName('kullanıcı').setDescription('Yasaklanacak kullanıcı').setRequired(true))
    .addStringOption(option => option.setName('neden').setDescription('Yasaklama nedeni').setRequired(true)
      .setMinLength(1).setMaxLength(300)),
  ...[['lock', 'Kanalı mesajlara kapat'], ['unlock', 'Kanalın mesaj kilidini kaldır']]
    .map(([name, description]) => new SlashCommandBuilder().setName(name).setDescription(description)
      .setContexts(InteractionContextType.Guild).setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)),
];

function card(title, description, { color = 0x5865f2, icon } = {}) {
  return new EmbedBuilder().setAuthor({ name: 'LUX TECHNOLOGIES • Moderasyon', ...(icon && { iconURL: icon }) })
    .setTitle(title).setDescription(description).setColor(color).setTimestamp();
}
const payload = (embed, components = []) => ({ embeds: [embed], components, allowedMentions: { parse: [] } });
const privateReply = (interaction, embed) => interaction.reply({ ...payload(embed), flags: MessageFlags.Ephemeral });

async function blacklistIcon(guild) {
  try {
    const emoji = (await guild.emojis.fetch()).find(item => item.name === 'bl_lux' && item.available !== false);
    return emoji?.imageURL({ extension: emoji.animated ? 'gif' : 'png' });
  } catch {
    return undefined;
  }
}

function caseTag(caseId) {
  return `[Lux BL:${caseId}]`;
}

function auditReason(caseId, reason) {
  // Stay under Discord's limit even when the UTF-8 reason is URL encoded.
  let value = caseTag(caseId);
  for (const char of ` ${reason.toWellFormed().replace(/\s+/g, ' ')}`) {
    if (encodeURIComponent(value + char).length > 512) break;
    value += char;
  }
  return value;
}

async function currentBan(guild, userId) {
  try {
    return await guild.bans.fetch({ user: userId, force: true });
  } catch (error) {
    if (error.code === RESTJSONErrorCodes.UnknownBan) return null;
    throw error;
  }
}

async function visitGuilds(client, action) {
  const guilds = Array.from(client.guilds.cache.values());
  const counts = { changed: 0, skipped: 0, failed: 0 };
  let index = 0;
  await Promise.all(Array.from({ length: Math.min(4, guilds.length) }, async () => {
    while (index < guilds.length) {
      const guild = guilds[index++];
      try {
        if (!guild.available) {
          counts.failed++;
        } else {
          counts[await action(guild)]++;
        }
      } catch (error) {
        counts.failed++;
        console.warn('Blacklist sunucu işlemi başarısız:', guild.id, error.code ?? error.name);
      }
    }
  }));
  return counts;
}

async function sendDM(user, message) {
  try {
    await user.send(message);
    return true;
  } catch (error) {
    console.warn('Blacklist DM gönderilemedi:', user.id, error.code ?? error.name);
    return false;
  }
}

async function blacklist(interaction) {
  if (!interaction.inGuild() || !reviewers.has(interaction.user.id) ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.BanMembers)) {
    return privateReply(interaction, card('Blacklist · Yetki gerekli', 'Bu komut yalnızca yetkili blacklist hesapları içindir.'));
  }
  const user = interaction.options.getUser('kullanıcı', true);
  const reason = interaction.options.getString('neden', true).trim();
  if (!reason || user.id === interaction.client.user.id || reviewers.has(user.id)) {
    return privateReply(interaction, card('Blacklist · İşlem yapılamadı', 'Bir neden girin ve korumalı hesaplar dışında bir kullanıcı seçin.'));
  }
  if (locks.has(user.id)) return privateReply(interaction, card('Blacklist · İşlem sürüyor', 'Bu kullanıcı için devam eden bir işlem var.'));
  locks.add(user.id);
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const caseId = interaction.id;
    const icon = await blacklistIcon(interaction.guild);
    const counts = await visitGuilds(interaction.client, async guild => {
      if (await currentBan(guild, user.id)) return 'skipped';
      await guild.bans.create(user.id, { reason: auditReason(caseId, reason), deleteMessageSeconds: 0 });
      return 'changed';
    });
    let targetDelivered = false;
    let reviewersDelivered = 0;
    const caseCard = (title, description) => card(title, description, { color: 0xc52d45, icon })
      .addFields(
        { name: 'Kullanıcı', value: escapeMarkdown(user.tag), inline: true },
        { name: 'Kullanıcı ID', value: user.id, inline: true },
        { name: 'Neden', value: escapeMarkdown(reason) },
        { name: 'İşlem No', value: caseId },
      );
    if (counts.changed > 0) {
      const button = new ButtonBuilder().setCustomId(`${PARDON_PREFIX}${user.id}:${caseId}`)
        .setLabel('Af Yap').setEmoji('✅').setStyle(ButtonStyle.Success);
      const modPayload = payload(caseCard('Blacklist · Yeni kayıt', `Bu işlemle **${counts.changed}** sunucuda yasak uygulandı.`),
        [new ActionRowBuilder().addComponents(button)]);
      const [target, ...notices] = await Promise.all([
        sendDM(user, payload(caseCard('Blacklist’e alındınız', 'Botun yasaklama yetkisine sahip olduğu sunucularda hesabınıza yasak uygulandı.'))),
        ...Array.from(reviewers, async id => {
          try {
            return await sendDM(await interaction.client.users.fetch(id), modPayload);
          } catch (error) {
            console.warn('Blacklist yetkilisi alınamadı:', id, error.code ?? error.name);
            return false;
          }
        }),
      ]);
      targetDelivered = target;
      reviewersDelivered = notices.filter(Boolean).length;
    }
    return interaction.editReply(payload(caseCard(counts.changed ? 'Blacklist · İşlem tamamlandı' : 'Blacklist · Yeni yasak uygulanmadı',
      `**Yasaklanan:** ${counts.changed} · **Önceden yasaklı:** ${counts.skipped} · **Başarısız:** ${counts.failed}` +
      (counts.changed ? `\n**Kullanıcı DM:** ${targetDelivered ? 'Gönderildi' : 'Gönderilemedi'} · **Yetkili DM:** ${reviewersDelivered}/${reviewers.size}` : ''))));
  } finally {
    locks.delete(user.id);
  }
}

async function pardon(interaction) {
  const ids = /^(\d{17,20}):(\d{17,20})$/.exec(interaction.customId.slice(PARDON_PREFIX.length));
  if (!ids || interaction.inGuild() || !reviewers.has(interaction.user.id) ||
      interaction.message.author.id !== interaction.client.user.id) {
    return privateReply(interaction, card('Blacklist · Yetki gerekli', 'Bu af düğmesi yalnızca yetkili hesaplar içindir.'));
  }
  const [, userId, caseId] = ids;
  if (locks.has(userId)) return privateReply(interaction, card('Blacklist · İşlem sürüyor', 'Bu kullanıcı için devam eden bir işlem var.'));
  locks.add(userId);
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const tag = caseTag(caseId);
    const counts = await visitGuilds(interaction.client, async guild => {
      const ban = await currentBan(guild, userId);
      if (ban?.reason !== tag && !ban?.reason?.startsWith(`${tag} `)) return 'skipped';
      try {
        await guild.bans.remove(userId, `Lux Blacklist affı: ${caseId}`);
        return 'changed';
      } catch (error) {
        if (error.code === RESTJSONErrorCodes.UnknownBan) return 'skipped';
        throw error;
      }
    });
    return interaction.editReply(payload(card('Blacklist · Af sonucu',
      `**Kaldırılan yasak:** ${counts.changed} · **Başarısız:** ${counts.failed}\n**Kullanıcı ID:** ${userId}\n**İşlem No:** ${caseId}`,
      { color: 0x2ecc71 })));
  } finally {
    locks.delete(userId);
  }
}

async function channelLock(interaction) {
  const channel = interaction.channel;
  if (!interaction.inGuild() || ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel?.type) ||
      !interaction.memberPermissions?.has(PermissionFlagsBits.ManageChannels)) {
    return privateReply(interaction, card('Kanal kilidi · İşlem yapılamadı', 'Bu komut için bir metin kanalında Kanalları Yönet yetkisi gerekir.'));
  }
  if (!interaction.appPermissions?.has(PermissionFlagsBits.ManageRoles)) {
    return privateReply(interaction, card('Kanal kilidi · Yetki gerekli', 'Botun bu kanalda Rolleri Yönet yetkisi olmalı.'));
  }
  const key = `channel:${channel.id}`;
  if (locks.has(key)) return privateReply(interaction, card('Kanal kilidi · İşlem sürüyor', 'Bu kanal için devam eden bir işlem var.'));
  locks.add(key);
  const lock = interaction.commandName === 'lock';
  try {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const fresh = await interaction.guild.channels.fetch(channel.id, { force: true });
    const role = interaction.guild.roles.everyone;
    const denied = fresh.permissionOverwrites.cache.get(role.id)?.deny;
    const changes = lockFlags.filter(flag => lock || denied?.has(PermissionFlagsBits[flag]));
    if (changes.length) {
      await fresh.permissionOverwrites.edit(role, Object.fromEntries(changes.map(flag => [flag, lock ? false : null])),
        { reason: `Lux kanal kilidi · ${interaction.user.id}` });
    }
    return interaction.editReply(payload(card(lock ? '🔒 Kanal kilitlendi' : '🔓 Kanal kilidi açıldı',
      lock ? 'Herkes rolünün mesaj ve konu açma izinleri kapatıldı. Açıkça izin verilen roller ve yöneticiler yazabilir.'
        : 'Herkes rolünün mesaj ve konu izinleri kanal izinleri hiyerarşisine göre uygulanır.',
      { color: lock ? 0xf1a82e : 0x2ecc71 })));
  } catch (error) {
    console.warn('Kanal kilidi değiştirilemedi:', channel.id, error.code ?? error.name);
    const failure = card('Kanal kilidi · İşlem başarısız', 'Botun kanal izinlerini kontrol edin.', { color: 0xc52d45 });
    return interaction.deferred ? interaction.editReply(payload(failure)) : privateReply(interaction, failure);
  } finally {
    locks.delete(key);
  }
}

module.exports = { commands, blacklist, pardon, channelLock, PARDON_PREFIX };
