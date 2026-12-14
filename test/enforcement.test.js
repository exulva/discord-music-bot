const test = require('node:test');
const assert = require('node:assert/strict');
const { ChannelType, Collection, PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const { blacklist, pardon, channelLock } = require('../src/enforcement');

const reviewerIds = ['1482698408723611690', '1552310470071943290'];
const userId = '123456789012345678';
const caseId = '223456789012345678';
const botId = '323456789012345678';
function discordError(code) {
  return Object.assign(new Error('Discord API'), { code });
}
function guild(id, current, { available = true, deny = false } = {}) {
  const bans = new Map(current ? [[userId, { reason: current }]] : []);
  return {
    id, available, storedBans: bans,
    bans: {
      async fetch({ user, force }) {
        assert.equal(force, true);
        if (deny) throw discordError(50013);
        if (!bans.has(user)) throw discordError(10026);
        return bans.get(user);
      },
      async create(user, { reason, deleteMessageSeconds }) {
        assert.equal(deleteMessageSeconds, 0);
        assert.ok(encodeURIComponent(reason).length <= 512);
        bans.set(user, { reason });
      },
      async remove(user) { bans.delete(user); },
    },
  };
}
function fixture(guilds) {
  const sent = [];
  const replies = [];
  const makeUser = id => ({ id, tag: 'member_' + id, send: async message => sent.push([id, message]) });
  const client = { guilds: { cache: new Collection(guilds.map(g => [g.id, g])) }, users: { fetch: async id => makeUser(id) }, user: { id: botId } };
  const interaction = {
    id: caseId, client,
    user: { id: reviewerIds[0] }, memberPermissions: new PermissionsBitField(PermissionFlagsBits.BanMembers),
    inGuild: () => true,
    guild: { emojis: { fetch: async () => new Collection([['emoji', {
      name: 'bl_lux', imageURL: () => 'https://cdn.discordapp.com/emojis/1234567890.png',
    }]]) } },
    options: { getUser: () => makeUser(userId), getString: () => 'Örnek blacklist nedeni' },
    deferReply: async () => {}, reply: async message => replies.push(message), editReply: async message => replies.push(message),
  };
  return { interaction, sent, replies };
}

test('blacklist applies fresh bans across guilds and sends embedded notices to the user and both reviewers', async t => {
  t.mock.method(console, 'warn', () => {});
  const first = guild('1');
  const second = guild('2');
  const existing = guild('3', 'Independent local ban');
  const unavailable = guild('4', null, { available: false });
  const forbidden = guild('5', null, { deny: true });
  const f = fixture([first, second, existing, unavailable, forbidden]);
  await blacklist(f.interaction);
  for (const g of [first, second]) assert.match(g.storedBans.get(userId).reason, /Lux BL:/);
  assert.equal(existing.storedBans.get(userId).reason, 'Independent local ban');
  assert.equal(unavailable.storedBans.size + forbidden.storedBans.size, 0);
  assert.deepEqual(f.sent.map(([id]) => id).sort(), [...reviewerIds, userId].sort());
  for (const [id, message] of f.sent) {
    const embed = message.embeds[0].toJSON();
    assert.equal(embed.author.icon_url, 'https://cdn.discordapp.com/emojis/1234567890.png');
    assert.equal(embed.fields.find(field => field.name === 'Kullanıcı ID').value, userId);
    assert.equal(embed.fields.find(field => field.name === 'Neden').value, 'Örnek blacklist nedeni');
    assert.deepEqual(message.allowedMentions.parse, []);
    if (id !== userId) assert.match(message.components[0].toJSON().components[0].custom_id, /lux-pardon:/);
  }
  assert.match(f.replies[0].embeds[0].toJSON().description, /Yasaklanan:\*\* 2.*Önceden yasaklı:\*\* 1.*Başarısız:\*\* 2/);
});

test('only reviewers with Ban Members can blacklist; reviewer accounts cannot be targeted', async () => {
  const target = guild('1');
  const f = fixture([target]);
  f.interaction.user.id = '987654321987654321';
  await blacklist(f.interaction);
  f.interaction.user.id = reviewerIds[0];
  f.interaction.memberPermissions = new PermissionsBitField();
  await blacklist(f.interaction);
  f.interaction.memberPermissions = new PermissionsBitField(PermissionFlagsBits.BanMembers);
  f.interaction.options.getUser = () => ({ id: reviewerIds[1] });
  await blacklist(f.interaction);
  assert.equal(f.replies.length, 3);
  assert.equal(target.storedBans.size, 0);
  assert.equal(f.sent.length, 0);
});

test('pardon uses the case marker after restart and keeps unrelated bans and bans from other blacklist cases', async () => {
  const linked = guild('1', `[Lux BL:${caseId}] original reason`);
  const unrelated = guild('2', 'Independent local ban');
  const newer = guild('3', '[Lux BL:423456789012345678] different case');
  const f = fixture([linked, unrelated, newer, guild('4')]);
  Object.assign(f.interaction, {
    customId: `lux-pardon:${userId}:${caseId}`, message: { author: { id: botId } }, inGuild: () => false,
  });
  f.interaction.user.id = '987654321987654321';
  await pardon(f.interaction);
  assert.equal(linked.storedBans.size, 1);
  f.interaction.user.id = reviewerIds[1];
  await pardon(f.interaction);
  await pardon(f.interaction);
  assert.equal(linked.storedBans.size, 0);
  assert.equal(unrelated.storedBans.size, 1);
  assert.equal(newer.storedBans.size, 1);
  assert.match(f.replies[1].embeds[0].toJSON().description, /Kaldırılan yasak:\*\* 1/);
  assert.match(f.replies[2].embeds[0].toJSON().description, /Kaldırılan yasak:\*\* 0/);
});

test('a blocked user DM does not prevent either reviewer from receiving a pardon button', async t => {
  t.mock.method(console, 'warn', () => {});
  const f = fixture([guild('1')]);
  const getUser = f.interaction.options.getUser;
  f.interaction.options.getUser = () => ({ ...getUser(), send: async () => { throw discordError(50007); } });
  await blacklist(f.interaction);
  assert.equal(f.sent.length, 2);
  assert.match(f.replies[0].embeds[0].toJSON().description, /Kullanıcı DM:\*\* Gönderilemedi/);
});

test('lock and unlock edit only writing permissions on the everyone overwrite', async () => {
  const edits = [];
  const denied = new PermissionsBitField(PermissionFlagsBits.ViewChannel);
  const f = fixture([]);
  const channel = {
    type: ChannelType.GuildText,
    permissionOverwrites: {
      cache: new Collection([['everyone', { deny: denied }]]),
      edit: async (role, values) => {
        edits.push([role.id, { ...values }]);
        for (const [name, value] of Object.entries(values)) {
          if (value === false) denied.add(PermissionFlagsBits[name]);
          else denied.remove(PermissionFlagsBits[name]);
        }
      },
    },
  };
  Object.assign(f.interaction, {
    channel, commandName: 'lock', memberPermissions: new PermissionsBitField(PermissionFlagsBits.ManageChannels),
    appPermissions: new PermissionsBitField(PermissionFlagsBits.ManageRoles),
    guild: { roles: { everyone: { id: 'everyone' } }, channels: { fetch: async () => channel } },
  });
  await channelLock(f.interaction);
  f.interaction.commandName = 'unlock';
  await channelLock(f.interaction);
  assert.deepEqual(edits, [
    ['everyone', { SendMessages: false, SendMessagesInThreads: false, CreatePublicThreads: false, CreatePrivateThreads: false }],
    ['everyone', { SendMessages: null, SendMessagesInThreads: null, CreatePublicThreads: null, CreatePrivateThreads: null }],
  ]);
  assert.equal(denied.bitfield, PermissionFlagsBits.ViewChannel);
  assert.match(f.replies[0].embeds[0].toJSON().title, /kilitlendi/);
  assert.match(f.replies[1].embeds[0].toJSON().title, /açıldı/);
});
