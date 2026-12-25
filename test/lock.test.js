const test = require('node:test');
const assert = require('node:assert/strict');
const { Collection, ChannelType, OverwriteType, PermissionsBitField, PermissionFlagsBits: P } = require('discord.js');
const { execute } = require('../src/lock');

function fixture() {
  const manage = P.ManageChannels | P.ManageRoles;
  const admin = { id: 'admin', name: '♡ administrator', permissions: new PermissionsBitField(manage) };
  const roles = new Collection([[admin.id, admin]]);
  const cache = new Collection();
  const replies = [];
  const writes = [];
  const channel = {
    type: ChannelType.GuildText, guildId: 'everyone', fetch: async () => channel,
    permissionOverwrites: { cache, set: async entries => writes.push(entries) },
  };
  const interaction = {
    channel, guild: { roles: { cache: roles }, emojis: { fetch: async () => new Collection() } }, inCachedGuild: () => true,
    member: { roles: { cache: roles.clone() } }, memberPermissions: admin.permissions,
    appPermissions: new PermissionsBitField(P.Administrator), client: { user: { id: 'bot' } }, user: { id: 'actor' },
    reply: async value => replies.push(value), deferReply: async () => {}, editReply: async value => replies.push(value),
  };
  return { interaction, cache, replies, writes };
}

test('kilit kişi ve rol istisnalarını kapatır, görünürlüğü ve dosya izinlerini korur', async () => {
  const { interaction, cache, replies, writes } = fixture();
  for (const id of ['everyone', 'vip', 'member', 'admin', 'user']) {
    cache.set(id, { id, type: id === 'user' ? OverwriteType.Member : OverwriteType.Role,
      allow: new PermissionsBitField(P.SendMessages | P.SendMessagesInThreads | P.AttachFiles),
      deny: new PermissionsBitField(id === 'everyone' ? P.ViewChannel : 0n) });
  }
  await execute(interaction);
  assert.equal(writes.length, 1);
  const byId = id => writes[0].find(entry => entry.id === id);
  assert.ok(byId('everyone').deny & P.ViewChannel);
  assert.ok(byId('everyone').deny & P.SendMessages);
  assert.ok(byId('everyone').deny & P.SendMessagesInThreads);
  for (const id of ['vip', 'member', 'user']) assert.equal(byId(id).allow, P.AttachFiles);
  assert.ok(byId('admin').allow & P.SendMessages);
  assert.equal(byId('admin').allow & P.ViewChannel, 0n);
  assert.match(replies[0].embeds[0].toJSON().title, /kilitlendi/);
});

test('sunucunun lock emojisi kullanılır; bulunamazsa veya alınamazsa yedek simge gösterilir', async () => {
  for (const [items, expected] of [
    [new Collection([['1', { id: '123456789012345678', name: 'lock', animated: false }]]), '<:lock:123456789012345678>'],
    [new Collection([['1', { id: '123456789012345678', name: 'lock', animated: true }]]), '<a:lock:123456789012345678>'],
    [new Collection([['1', { id: '123456789012345678', name: 'lock', available: false }]]), '🔒'],
    [new Collection(), '🔒'],
  ]) {
    const f = fixture();
    f.interaction.guild.emojis.fetch = async () => items;
    await execute(f.interaction);
    assert.equal(f.writes.length, 1);
    assert.equal(f.replies[0].embeds[0].toJSON().title, `${expected} Kanal kilitlendi`);
  }
  const f = fixture();
  f.interaction.guild.emojis.fetch = async () => { throw new Error('Erişim yok'); };
  await execute(f.interaction);
  assert.equal(f.writes.length, 1);
  assert.equal(f.replies[0].embeds[0].toJSON().title, '🔒 Kanal kilitlendi');
});

test('rolü olmayan kanal yöneticisi kilitleyemez, Discord yöneticisi kilitleyebilir', async () => {
  const { interaction, writes } = fixture();
  interaction.member.roles.cache.clear();
  await execute(interaction);
  assert.equal(writes.length, 0);
  interaction.memberPermissions = new PermissionsBitField(P.Administrator);
  await execute(interaction);
  assert.equal(writes.length, 1);
});

test('bot izinleri eksikse veya yönetici rolü belirsizse izinler değişmez', async () => {
  const { interaction, writes } = fixture();
  interaction.appPermissions = new PermissionsBitField(P.ManageChannels);
  await execute(interaction);
  interaction.appPermissions = new PermissionsBitField(P.Administrator);
  interaction.guild.roles.cache.set('other', { name: '♡ administrator' });
  await execute(interaction);
  assert.equal(writes.length, 0);
});
