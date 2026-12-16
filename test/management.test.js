const test = require('node:test');
const assert = require('node:assert/strict');
const { ChannelType, PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const { commands, execute } = require('../src/management');

function fixture(name, overrides = {}) {
  const calls = []; const replies = [];
  const roleAt = position => ({ position, comparePositionTo: other => position - other.position });
  const actor = { id: 'actor', roles: { highest: roleAt(5) } };
  const bot = { permissions: new PermissionsBitField(['ManageRoles', 'ModerateMembers']), roles: { highest: roleAt(10) } };
  const target = { id: 'target', user: { createdTimestamp: 100000 }, joinedTimestamp: 200000, moderatable: true, manageable: true,
    displayAvatarURL: () => 'https://cdn.discordapp.com/avatars/test/avatar.png',
    timeout: async (...args) => calls.push(['timeout', ...args]),
    roles: { highest: roleAt(1), cache: new Map([['everyone', {}], ['a', {}]]),
      add: async (...args) => calls.push(['add', ...args]), remove: async (...args) => calls.push(['remove', ...args]) } };
  const role = { id: 'role', ...roleAt(2), managed: false };
  const channel = { type: ChannelType.GuildText,
    bulkDelete: async (...args) => { calls.push(['delete', ...args]); return new Map([[1, {}], [2, {}]]); },
    setRateLimitPerUser: async (...args) => calls.push(['slow', ...args]) };
  const interaction = { commandName: name, user: actor, inGuild: () => true, channel,
    guild: { id: 'guild', ownerId: 'owner', members: { fetch: async id => id === actor.id ? actor : target, fetchMe: async () => bot } },
    memberPermissions: new PermissionsBitField(['ManageRoles', 'ManageMessages', 'ManageChannels', 'ModerateMembers']),
    appPermissions: new PermissionsBitField(['ManageMessages', 'ManageChannels', 'ReadMessageHistory']),
    options: { getUser: () => target.user, getRole: () => role, getInteger: option => ({ 'sayı': 10, 'saniye': 30, 'dakika': 15 }[option]), getString: () => 'neden' },
    reply: async message => replies.push(message), deferReply: async options => calls.push(['defer', options]), editReply: async message => replies.push(message), ...overrides };
  target.user.id = target.id;
  return { interaction, calls, replies, actor, bot, target, role, channel, roleAt };
}
const description = f => f.replies.at(-1).embeds[0].toJSON().description;

test('komutlar doğru izinler, seçenekler ve süre sınırları ile kayıt edilir', () => {
  const data = Object.fromEntries(commands.map(command => { const item = command.toJSON(); return [item.name, item]; }));
  assert.equal(data.sustur.default_member_permissions, String(PermissionFlagsBits.ModerateMembers));
  assert.equal(data.sil.default_member_permissions, String(PermissionFlagsBits.ManageMessages));
  assert.equal(data['rol-ver'].default_member_permissions, String(PermissionFlagsBits.ManageRoles));
  assert.deepEqual([data.sustur.options[1].min_value, data.sustur.options[1].max_value], [1, 40320]);
  assert.deepEqual([data['yavaş-mod'].options[0].min_value, data['yavaş-mod'].options[0].max_value], [0, 21600]);
  assert.deepEqual([data.sil.options[0].min_value, data.sil.options[0].max_value], [1, 100]);
  assert.equal(data['kullanıcı-bilgi'].options[0].required, false);
});

test('susturma süreyi ve nedeni uygular; yetkisiz veya üst roldeki hedefi reddeder', async () => {
  const f = fixture('sustur');
  await execute(f.interaction);
  assert.deepEqual(f.calls.filter(call => call[0] !== 'defer'), [['timeout', 900000, 'neden']]);
  assert.match(description(f), /15 dakika/);
  f.interaction.memberPermissions = new PermissionsBitField();
  await execute(f.interaction);
  assert.equal(f.calls.filter(call => call[0] === 'timeout').length, 1);
  f.interaction.memberPermissions.add(PermissionFlagsBits.ModerateMembers);
  f.target.roles.highest = f.roleAt(5);
  await execute(f.interaction);
  assert.equal(f.calls.filter(call => call[0] === 'timeout').length, 1);
  f.target.roles.highest = f.roleAt(1); f.target.moderatable = false;
  await execute(f.interaction);
  assert.equal(f.calls.filter(call => call[0] === 'timeout').length, 1);
});

test('rol verme ve alma bot ve kullananın rol sıralamasını denetler', async () => {
  const f = fixture('rol-ver');
  await execute(f.interaction);
  f.interaction.commandName = 'rol-al';
  await execute(f.interaction);
  assert.deepEqual(f.calls.filter(x => x[0] !== 'defer').map(x => x[0]), ['add', 'remove']);
  f.role.position = 5;
  await execute(f.interaction);
  f.role.position = 2; f.role.managed = true;
  await execute(f.interaction);
  f.role.managed = false; f.target.manageable = false;
  await execute(f.interaction);
  assert.equal(f.calls.filter(x => x[0] === 'add' || x[0] === 'remove').length, 2);
});

test('mesaj silme 14 gün filtresini ve sonuç sayısını kullanır, bot yetkisi gerekir', async () => {
  const f = fixture('sil');
  await execute(f.interaction);
  assert.deepEqual(f.calls.filter(x => x[0] !== 'defer'), [['delete', 10, true]]);
  assert.match(description(f), /2\*\* mesaj silindi/);
  f.interaction.appPermissions.remove(PermissionFlagsBits.ReadMessageHistory);
  await execute(f.interaction);
  assert.equal(f.calls.filter(x => x[0] === 'delete').length, 1);
});

test('yavaş mod sıfır ile kapanır, bot yetkisi ve kanal türü kontrol edilir', async () => {
  const f = fixture('yavaş-mod');
  f.interaction.options.getInteger = () => 0;
  await execute(f.interaction);
  assert.equal(f.calls.find(x => x[0] === 'slow')[1], 0);
  assert.match(description(f), /kapatıldı/);
  f.channel.type = ChannelType.GuildVoice;
  await execute(f.interaction);
  assert.equal(f.calls.filter(x => x[0] === 'slow').length, 1);
});

test('kullanıcı bilgisi yetkisiz üyeler için herkese açık Lux kartı üretir', async () => {
  const f = fixture('kullanıcı-bilgi');
  f.interaction.memberPermissions = new PermissionsBitField();
  await execute(f.interaction);
  assert.deepEqual(f.calls.find(call => call[0] === 'defer')[1], {});
  const embed = f.replies[0].embeds[0].toJSON();
  assert.match(embed.title, /<:loogo:1580703247981871305>/);
  assert.match(embed.description, /<a:active_lux:1582062390584021032>/);
  assert.equal(embed.author.name, 'Lux Technologies • Kullanıcı Bilgisi');
  assert.equal(embed.thumbnail.url, 'https://cdn.discordapp.com/avatars/test/avatar.png');
  assert.equal(embed.fields.find(field => field.name === '👤 Kullanıcı').value, '<@target>');
  assert.equal(embed.fields.find(field => field.name === '🎭 Rol sayısı').value, '1');
  assert.deepEqual(f.replies[0].allowedMentions.parse, []);
});

test('yönetim işlemleri özel cevap vermeye devam eder', async () => {
  const f = fixture('sil');
  await execute(f.interaction);
  assert.equal(f.calls.find(call => call[0] === 'defer')[1].flags, require('discord.js').MessageFlags.Ephemeral);
});

test('üye seçilmezse komutu kullanan üye gösterilir; eksik tarihler belirtilir', async () => {
  const f = fixture('kullanıcı-bilgi');
  f.interaction.user = f.target.user;
  f.interaction.options.getUser = () => null;
  f.target.user.createdTimestamp = null;
  f.target.joinedTimestamp = null;
  await execute(f.interaction);
  const fields = f.replies[0].embeds[0].toJSON().fields;
  assert.equal(fields.find(field => field.name === '👤 Kullanıcı').value, '<@target>');
  assert.equal(fields.find(field => field.name === '📅 Hesap oluşturulması').value, 'Bilinmiyor');
  assert.equal(fields.find(field => field.name === '📥 Sunucuya katılım').value, 'Bilinmiyor');
});

test('Discord API hatası işlemi başarı gibi göstermez', async t => {
  t.mock.method(console, 'warn', () => {});
  const f = fixture('sustur');
  f.target.timeout = async () => { throw new Error('Missing permissions'); };
  await execute(f.interaction);
  assert.equal(f.replies[0].embeds[0].toJSON().title, 'İşlem başarısız');
});
