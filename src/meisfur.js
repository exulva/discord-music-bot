const { ChannelType, EmbedBuilder, PermissionFlagsBits: P } = require('discord.js');

const COMMAND_USER = '1552310470071943290';
const roleSpecs = [
  { key: 'meisfur', name: '♡ meisfur', permissions: 0n, colors: { primaryColor: 0xff69b4 } },
  { key: 'owner', name: '♡ owner', permissions: P.Administrator },
  { key: 'coOwner', name: '♡ co-owner', permissions: P.Administrator },
  { key: 'administrator', name: '♡ administrator', permissions: P.ManageChannels | P.ManageMessages | P.ManageRoles | P.KickMembers | P.BanMembers | P.ViewAuditLog },
  { key: 'moderator', name: '♡ moderator', permissions: P.ManageMessages | P.ModerateMembers | P.KickMembers | P.ManageNicknames },
  { key: 'helper', name: '♡ helper', permissions: P.ManageMessages },
  { key: 'vip', name: '♡ vip', permissions: 0n },
  { key: 'dost', name: '♡ Dost', formerName: '♡ special', permissions: 0n },
  { key: 'member', name: '♡ member', permissions: 0n },
  { key: 'newcomer', name: '♡ newcomer', permissions: 0n },
];
const categorySpecs = [
  { name: 'WELCOME', channels: ['welcome', 'kurallar', 'duyurular', 'roller'], type: ChannelType.GuildText },
  { name: 'COMMUNITY', channels: ['genel-sohbet', 'fotoğraflar', 'müzik', 'gece-sohbeti', 'anılarımız'], type: ChannelType.GuildText },
  { name: 'OUR SPACE', channels: ['sana-özel', 'küçük-notlar', 'seni-anlatan', 'özel-anılar'], type: ChannelType.GuildText },
  { name: 'VOICE', channels: ['sohbet', 'birlikte-müzik', 'gece-sesi'], type: ChannelType.GuildVoice },
  { name: 'STAFF', channels: ['staff-chat', 'staff-log'], type: ChannelType.GuildText },
];
const pending = new Set();
const reason = 'Meisfur sunucu düzeni';
const unique = (items, name, caseInsensitive = false) => {
  const compare = value => caseInsensitive ? value.normalize('NFC').toLocaleLowerCase('tr') : value;
  const matches = [...items.values()].filter(item => item?.name && compare(item.name) === compare(name));
  if (matches.length > 1) throw new Error(`Birden fazla "${name}" bulundu; önce adları ayırın.`);
  return matches[0];
};
function resultCard(result) {
  const list = values => values.length ? values.map(value => `• ${value}`).join('\n').slice(0, 1000) : 'Yok';
  return { embeds: [new EmbedBuilder().setColor(result.errors.length ? 0xe67e22 : 0xff69b4)
    .setTitle('♡ Meisfur · Sunucu düzeni')
    .setDescription('Administrator yetkisi özel kanalları da görüntüleyebilir.')
    .addFields(
      { name: 'Oluşturulan kategoriler', value: list(result.categories) },
      { name: 'Oluşturulan kanallar', value: list(result.channels) },
      { name: 'Oluşturulan roller', value: list(result.roles) },
      { name: 'Ayarlanan izinler', value: list(result.permissions) },
      { name: 'Başarısız işlemler', value: list(result.errors) },
    ).setFooter({ text: 'Lux Technologies' }).setTimestamp()], allowedMentions: { parse: [] } };
}
function permissionSets(guild, roles, botId) {
  const everyone = guild.id;
  const bot = { id: botId, type: 1, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.Connect, P.Speak] };
  const publicRead = { id: everyone, allow: [P.ViewChannel, P.ReadMessageHistory], deny: [P.SendMessages] };
  const management = ['owner', 'coOwner', 'administrator', 'moderator'].map(key => ({ id: roles[key].id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] }));
  const members = ['meisfur', 'owner', 'coOwner', 'administrator', 'moderator', 'helper', 'vip', 'dost', 'member'];
  const privateSet = keys => [{ id: everyone, deny: [P.ViewChannel] }, bot, ...keys.map(key => ({ id: roles[key].id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] }))];
  return {
    'OUR SPACE': { category: privateSet(['meisfur', 'owner']), synced: true },
    'welcome': [publicRead, bot],
    'kurallar': [publicRead, bot, ...management],
    'duyurular': [publicRead, bot, ...management],
    'roller': [{ id: everyone, allow: [P.ViewChannel, P.ReadMessageHistory] }, bot],
    'COMMUNITY': [{ id: everyone, allow: [P.ViewChannel, P.ReadMessageHistory], deny: [P.SendMessages] }, bot,
      ...members.map(key => ({ id: roles[key].id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory,
        ...(['vip', 'dost'].includes(key) ? [P.BypassSlowmode, P.AttachFiles] : [])] }))],
    'VOICE': [{ id: everyone, allow: [P.ViewChannel], deny: [P.Connect] }, bot,
      ...members.map(key => ({ id: roles[key].id, allow: [P.ViewChannel, P.Connect, P.Speak] }))],
    'STAFF': { category: privateSet(['owner', 'coOwner', 'administrator', 'moderator', 'helper']) },
  };
}
async function setup(guild, botId) {
  const result = { categories: [], channels: [], roles: [], permissions: [], errors: [] };
  let step = 'Ön kontrol';
  try {
    const bot = await guild.members.fetchMe();
    if (!bot.permissions.has(P.Administrator)) throw new Error('Botun Administrator yetkisi ve rollerin üstünde bir rolü olmalı.');
    const roleCollection = await guild.roles.fetch();
    const channelCollection = await guild.channels.fetch();
    const roleMap = {};
    for (const spec of roleSpecs) {
      const current = unique(roleCollection, spec.name, true);
      const former = spec.formerName ? unique(roleCollection, spec.formerName, true) : null;
      if (current && former) throw new Error(`${spec.name} ve ${spec.formerName} birlikte bulundu; önce rolleri ayırın.`);
      const role = current || former;
      if (role && (role.managed || bot.roles.highest.comparePositionTo(role) <= 0)) throw new Error(`${spec.name} rolü yönetilemiyor; botun rol sırasını kontrol edin.`);
      roleMap[spec.key] = role;
    }
    const categories = {};
    const conflicts = result.errors;
    for (const spec of categorySpecs) {
      const category = unique(channelCollection, spec.name);
      if (category && category.type !== ChannelType.GuildCategory) conflicts.push(`<#${category.id}> (${spec.name}) kategori değil.`);
      categories[spec.name] = category;
      for (const name of spec.channels) {
        const channel = unique(channelCollection, name);
        if (!channel) continue;
        if (channel.type !== spec.type) {
          const expected = spec.type === ChannelType.GuildVoice ? 'ses' : 'metin';
          conflicts.push(`<#${channel.id}> (${name}) için ${expected} kanalı gerekiyor.`);
        } else if (!category || channel.parentId !== category.id) {
          conflicts.push(`<#${channel.id}> (${name}) başka bir kategoride veya kategorisiz. Hedef: **${spec.name}**.`);
        }
      }
    }
    if (conflicts.length) {
      conflicts[0] += ' Çakışan kanal adlarının başına `eski-` ekleyip `.meisfur` yaz.';
      return result;
    }
    for (const name of ['OUR SPACE', 'STAFF']) {
      const privateCategory = categories[name];
      const expected = categorySpecs.find(spec => spec.name === name).channels;
      if (privateCategory && [...channelCollection.values()].some(channel => channel?.parentId === privateCategory.id && !expected.includes(channel.name))) {
        throw new Error(`${name} içinde listelenmeyen kanallar var; izinler güvenle eşitlenemiyor.`);
      }
    }
    for (const spec of roleSpecs) {
      if (!roleMap[spec.key]) {
        step = `${spec.name} rolünü oluşturma`;
        roleMap[spec.key] = await guild.roles.create({ name: spec.name, permissions: 0n, ...(spec.colors && { colors: spec.colors }), reason });
        result.roles.push(spec.name);
      }
    }
    step = 'Rol sıralaması';
    const refreshed = await guild.roles.fetch();
    const currentBot = await guild.members.fetchMe();
    for (const spec of roleSpecs) roleMap[spec.key] = refreshed.get(roleMap[spec.key].id);
    if (roleSpecs.some(spec => !roleMap[spec.key] || currentBot.roles.highest.comparePositionTo(roleMap[spec.key]) <= 0)) throw new Error('Botun rolü oluşturulan rollerin üstünde değil.');
    const ordered = () => roleSpecs.slice(0, -1).every((spec, index) => roleMap[spec.key].comparePositionTo(roleMap[roleSpecs[index + 1].key]) > 0);
    if (!ordered()) {
      // Reuse only positions already occupied by these roles beneath the bot.
      const positions = roleSpecs.map(spec => roleMap[spec.key].position).sort((a, b) => b - a);
      try {
        await guild.roles.setPositions(roleSpecs.map((spec, index) => ({ role: roleMap[spec.key].id, position: positions[index] })));
      } catch (error) {
        if (error.code === 50013 || error.status === 403) throw new Error('Discord rol sırasını reddetti. Sunucu Ayarları → Roller bölümünde botun rolünü bu rollerin üzerine taşıyıp tekrar deneyin.');
        throw error;
      }
      const positioned = await guild.roles.fetch();
      const positionedBot = await guild.members.fetchMe();
      for (const spec of roleSpecs) roleMap[spec.key] = positioned.get(roleMap[spec.key].id);
      if (roleSpecs.some(spec => !roleMap[spec.key] || positionedBot.roles.highest.comparePositionTo(roleMap[spec.key]) <= 0)) throw new Error('Rol sırası botun yönetim sınırını aşıyor.');
      if (!ordered()) throw new Error('Rol sırası Discord tarafından uygulanamadı.');
    }
    for (const spec of roleSpecs) {
      step = `${spec.name} rolünün izinleri`;
      await guild.roles.edit(roleMap[spec.key].id, { name: spec.name, permissions: spec.permissions, ...(spec.colors && { colors: spec.colors }), reason });
      result.permissions.push(spec.name);
    }
    const overwrites = permissionSets(guild, roleMap, botId);
    for (const spec of categorySpecs) {
      step = `${spec.name} kategorisi`;
      let category = categories[spec.name];
      if (!category) {
        category = await guild.channels.create({ name: spec.name, type: ChannelType.GuildCategory,
          ...(['OUR SPACE', 'STAFF'].includes(spec.name) && { permissionOverwrites: overwrites[spec.name].category }), reason });
        result.categories.push(spec.name);
      } else if (['OUR SPACE', 'STAFF'].includes(spec.name)) {
        await category.permissionOverwrites.set(overwrites[spec.name].category, reason);
      }
      for (const name of spec.channels) {
        step = `${name} kanalı`;
        const existing = unique(channelCollection, name);
        const selected = overwrites[name] ?? overwrites[spec.name]?.category ?? overwrites[spec.name];
        if (!existing) {
          await guild.channels.create({ name, type: spec.type, parent: category.id, permissionOverwrites: selected, reason });
          result.channels.push(name);
        } else if (['OUR SPACE', 'STAFF'].includes(spec.name)) {
          await existing.lockPermissions();
        } else {
          await existing.permissionOverwrites.set(selected, reason);
        }
        result.permissions.push(name);
      }
    }
  } catch (error) {
    result.errors.push(`${step}: ${error.message || 'Discord işlemi başarısız.'}`);
  }
  return result;
}
async function handle(message) {
  if (!message.guild || message.author?.bot || message.author?.id !== COMMAND_USER || message.content?.trim() !== '.meisfur') return false;
  if (pending.has(message.guild.id)) {
    await message.channel.send(resultCard({ categories: [], channels: [], roles: [], permissions: [], errors: ['Bu sunucuda işlem zaten sürüyor.'] }));
    return true;
  }
  pending.add(message.guild.id);
  try {
    const result = await setup(message.guild, message.client.user.id);
    await message.channel.send(resultCard(result));
  } finally {
    pending.delete(message.guild.id);
  }
  return true;
}
module.exports = { COMMAND_USER, roleSpecs, categorySpecs, permissionSets, resultCard, setup, handle };
