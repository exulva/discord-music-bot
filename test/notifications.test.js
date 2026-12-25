const test = require('node:test');
const assert = require('node:assert/strict');
const { Collection, ChannelType, MessageFlags, PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const { Notifications, data, messageData } = require('../src/notifications');

const userId = '111111111111111111';
const botId = '222222222222222222';

function fixture() {
  let nextId = 100;
  const channels = new Collection();
  const sent = [];
  const timers = new Map();
  const pending = [];
  const scheduler = {
    setTimeout: (fn, delay) => { const id = ++nextId; timers.set(id, { fn, delay }); return id; },
    clearTimeout: id => timers.delete(id),
  };
  const guild = { id: '333333333333333333', emojis: { fetch: async () => new Collection([
    ['1', { id: '444444444444444444', name: 'owo_sign', available: true }],
  ]) }, channels: {
    fetch: async () => channels,
    create: async options => {
      const records = new Collection();
      const storage = { ...options, id: '555555555555555555', records,
        messages: { fetch: async () => records },
        send: async payload => {
          const record = { id: String(++nextId), author: { id: botId }, embeds: payload.embeds.map(e => e.toJSON()),
            edit: async update => { record.embeds = update.embeds.map(e => e.toJSON()); return record; } };
          records.set(record.id, record);
          return record;
        },
      };
      channels.set(storage.id, storage);
      return storage;
    },
  } };
  const client = { user: { id: botId } };
  let now = 0;
  const create = (random = () => 0) => new Notifications(client, { scheduler, track: work => pending.push(work), now: () => now, random });
  const interaction = { guild, user: { id: userId, displayAvatarURL: () => 'https://example.test/a.png' },
    inGuild: () => true, customId: `lux-owo-notify:${userId}:enabled`,
    deferReply: async value => { interaction.deferred = value; }, deferUpdate: async () => {},
    reply: async value => { interaction.replied = value; }, editReply: async value => { interaction.panel = value; },
    followUp: async value => { interaction.error = value; },
  };
  const message = { guild, author: { id: userId, bot: false }, content: 'owo h',
    channel: { send: async payload => sent.push({ type: 'send', payload }) },
    reply: async payload => sent.push({ type: 'reply', payload }),
  };
  return { guild, channels, timers, pending, sent, interaction, message, create, advance: ms => { now += ms; } };
}

test('panel herkese açıktır, ayarlar kişiseldir ve emoji adları sunucudan alınır', async () => {
  const f = fixture();
  const notifications = f.create();
  assert.equal(data.toJSON().name, 'notications-panel');
  assert.equal(data.toJSON().default_member_permissions, undefined);
  await notifications.execute(f.interaction);
  assert.equal(f.interaction.deferred.flags, MessageFlags.Ephemeral);
  assert.match(f.interaction.panel.embeds[0].toJSON().description, /❌ Kapalı \*\*OwO/);
  assert.equal(f.interaction.panel.components[0].toJSON().components[0].emoji.id, '444444444444444444');
  assert.equal(f.channels.size, 0);
  const foreign = { ...f.interaction, user: { id: '666666666666666666' }, replied: null,
    reply: async value => { foreign.replied = value; } };
  await notifications.toggle(foreign);
  assert.equal(foreign.replied.flags, MessageFlags.Ephemeral);
  assert.equal(f.channels.size, 0);
});

test('açık kullanıcı için hunt ve battle 10 saniye sonra yalnızca kendisini etiketler', async () => {
  const f = fixture();
  const rolls = [0, 0.99];
  const n = f.create(() => rolls.shift());
  await n.toggle(f.interaction);
  const storage = [...f.channels.values()][0];
  assert.deepEqual(storage.permissionOverwrites[0].deny, [1024n]);
  await n.onMessage(f.message);
  await n.onMessage(f.message);
  await n.onMessage({ ...f.message, content: 'OwO battle' });
  assert.equal(f.timers.size, 2);
  for (const { fn, delay } of f.timers.values()) { assert.equal(delay, 10000); fn(); }
  await Promise.all(f.pending);
  assert.equal(f.sent.length, 2);
  assert.equal(f.sent[0].payload.content, '**<:owo_logo:1585986653577810021> <@111111111111111111> Hunt is ready! 🐱**');
  assert.equal(f.sent[1].payload.content, '**<:owo_logo:1585986653577810021> <@111111111111111111> Battle is ready! 🌙**');
  assert.deepEqual(f.sent[0].payload.allowedMentions, { parse: [], users: [userId], repliedUser: false });
});

test('ayarlar yeniden başlatmadan sonra yüklenir ve bildirim seçeneği değiştirilebilir', async () => {
  const f = fixture();
  await f.create().toggle(f.interaction);
  const n = f.create();
  f.interaction.customId = `lux-owo-notify:${userId}:ping`;
  await n.toggle(f.interaction);
  f.interaction.customId = `lux-owo-notify:${userId}:reply`;
  await n.toggle(f.interaction);
  await n.onMessage({ ...f.message, content: 'uwu b' });
  assert.equal(f.timers.size, 1);
  [...f.timers.values()][0].fn();
  await Promise.all(f.pending);
  assert.equal(f.sent[0].type, 'reply');
  assert.doesNotMatch(f.sent[0].payload.content, /<@/);
  assert.deepEqual(f.sent[0].payload.allowedMentions.users, []);
});

test('kapalı ayar, diğer mesajlar, webhooklar ve botlar hatırlatma oluşturmaz', async () => {
  const f = fixture();
  const n = f.create();
  await n.onMessage(f.message);
  assert.equal(f.timers.size, 0);
  await n.toggle(f.interaction);
  for (const override of [{ content: 'owo hunt please' }, { content: 'hunted' }, { content: '' },
    { author: { id: userId, bot: true } }, { guild: null }, { webhookId: '1' }]) await n.onMessage({ ...f.message, ...override });
  assert.equal(f.timers.size, 0);
  await n.onMessage(f.message);
  assert.equal(f.timers.size, 1);
  await n.toggle(f.interaction);
  assert.equal(f.timers.size, 0);
});

test('kayıtlar yavaş yüklenirse süre komut alındığı andan hesaplanır', async () => {
  const f = fixture();
  await f.create().toggle(f.interaction);
  const fetch = f.guild.channels.fetch;
  f.guild.channels.fetch = async () => { f.advance(2000); return fetch(); };
  await f.create().onMessage(f.message);
  assert.equal([...f.timers.values()][0].delay, 8000);
});

test('ayar saklanamazsa kullanıcıya hata gösterilir', async () => {
  const f = fixture();
  f.guild.channels.create = async () => { throw new Error('izin yok'); };
  await f.create().toggle(f.interaction);
  assert.match(f.interaction.error.content, /kaydedilemedi/);
  assert.equal(f.interaction.error.flags, MessageFlags.Ephemeral);
});

test('yalnızca yönetici mesajı düzenler; şablon kaydedilir ve yeniden başlatmadan sonra kullanılır', async () => {
  const f = fixture();
  const n = f.create();
  await n.toggle(f.interaction);
  let value = '**{user} av zamanı {emoji}**';
  const admin = { ...f.interaction, memberPermissions: new PermissionsBitField(),
    options: { getString: key => key === 'tür' ? 'hunt' : value } };
  assert.equal(messageData.toJSON().default_member_permissions, String(PermissionFlagsBits.Administrator));
  await n.configureMessage(admin);
  assert.match(f.interaction.replied.content, /Yönetici/);
  admin.memberPermissions = new PermissionsBitField(PermissionFlagsBits.Administrator);
  value = 'kullanıcı yok';
  await n.configureMessage(admin);
  assert.match(f.interaction.replied.content, /\{user\}/);
  value = '**{user} av zamanı {emoji}**';
  await n.configureMessage(admin);
  assert.equal(f.interaction.panel, 'Hunt hatırlatma mesajı güncellendi.');
  const restarted = f.create();
  await restarted.onMessage(f.message);
  [...f.timers.values()][0].fn();
  await Promise.all(f.pending);
  assert.equal(f.sent[0].payload.content, '**<@111111111111111111> av zamanı 🐱**');
  assert.deepEqual(f.sent[0].payload.allowedMentions.users, [userId]);
  value = null;
  await restarted.configureMessage(admin);
  assert.equal(f.interaction.panel, 'Hunt hatırlatma mesajı varsayılana döndürüldü.');
  const loaded = f.create();
  await loaded.onMessage(f.message);
  [...f.timers.values()].at(-1).fn();
  await Promise.all(f.pending);
  assert.equal(f.sent.at(-1).payload.content, '**<:owo_logo:1585986653577810021> <@111111111111111111> Hunt is ready! 🐱**');
});
