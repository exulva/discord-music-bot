const test = require('node:test');
const assert = require('node:assert/strict');
const { Collection, ChannelType, MessageFlags, PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const ticket = require('../src/ticket');

const guildId = '111111111111111111';
const userId = '222222222222222222';
const roleId = '333333333333333333';
const categoryId = '444444444444444444';
const botId = '555555555555555555';
const panelId = `${ticket.PANEL_PREFIX}${roleId}:${categoryId}`;
const botPermissions = new PermissionsBitField([
  PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles, PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory,
]);

function fixture({ existing = [], role = { id: roleId }, botPerms = botPermissions, isGuild = true } = {}) {
  const replies = [];
  const created = [];
  const sent = [];
  const bot = { id: botId, permissions: botPerms };
  const parent = { id: categoryId, type: ChannelType.GuildCategory, permissionsFor: () => botPerms };
  const channel = { id: '666666666666666666', send: async message => sent.push(message), toString: () => '<#666666666666666666>' };
  const guild = {
    id: guildId,
    emojis: { fetch: async () => new Collection() },
    roles: { fetch: async () => role },
    members: { fetchMe: async () => bot },
    channels: {
      fetch: async id => id ? parent : new Collection(existing.map((value, index) => [String(index), value])),
      create: async options => { created.push(options); return channel; },
    },
  };
  const interaction = {
    customId: panelId,
    values: ['oneri'],
    user: { id: userId },
    guild,
    inGuild: () => isGuild,
    reply: async payload => replies.push(payload),
    deferReply: async payload => replies.push(payload),
    editReply: async payload => replies.push(payload),
  };
  return { interaction, guild, channel, replies, created, sent };
}

test('panel istenen özel emojileri ve iki kategoriyi içerir, bağlantı düğmesi içermez', async () => {
  const emojis = new Collection([
    ['1', { id: '777777777777777771', name: 'baslik_destek', available: true, animated: true }],
    ['2', { id: '777777777777777772', name: 'ticket_soru', available: true, animated: false }],
    ['3', { id: '777777777777777773', name: 'ticket_simgesi', available: null, animated: false }],
  ]);
  const { container, missing } = await ticket.buildPanel({ emojis: { fetch: async () => emojis } }, roleId, categoryId);
  const data = container.toJSON();
  assert.deepEqual(missing, []);
  assert.match(data.components[0].content, /<a:baslik_destek:777777777777777771> Lux Technologies/);
  assert.match(data.components[2].content, /<:ticket_simgesi:777777777777777773>/);
  assert.match(data.components[2].content, /<:ticket_soru:777777777777777772>/);
  const controls = data.components.filter(component => component.type === 1).flatMap(row => row.components);
  assert.deepEqual(controls.map(control => control.type), [3]);
  assert.deepEqual(controls[0].options.map(option => option.value), ['oneri', 'diger']);
  assert.doesNotMatch(JSON.stringify(data), /Ban İtirazı|Hata Bildirimi/);
  assert.equal(controls[0].custom_id, panelId);
});

test('eski panellerde kaldırılan kategoriler yeni talep oluşturmaz', async () => {
  for (const value of ['itiraz', 'hata']) {
    const f = fixture();
    f.interaction.values = [value];
    await ticket.open(f.interaction);
    assert.equal(f.created.length, 0);
    assert.match(f.replies[0].content, /kategori kaldırıldı/);
  }
});

test('eksik emojiler için çalışan bir menü ve uyarı hazırlanır', async () => {
  const { container, missing } = await ticket.buildPanel({ emojis: { fetch: async () => new Collection() } }, roleId);
  assert.equal(missing.length, 3);
  assert.match(container.toJSON().components[0].content, /🎫 Lux Technologies/);
});

test('panel yetkisiz kullanıcıya ve everyone rolüyle kuruluma izin vermez', async () => {
  const f = fixture();
  f.interaction.memberPermissions = new PermissionsBitField();
  await ticket.execute(f.interaction);
  assert.match(f.replies[0].content, /Sunucuyu Yönet/);
  f.replies.length = 0;
  f.interaction.memberPermissions = new PermissionsBitField(PermissionFlagsBits.ManageGuild);
  f.interaction.options = { getRole: () => ({ id: guildId }), getChannel: () => null };
  await ticket.execute(f.interaction);
  assert.match(f.replies[1], /@everyone/);
  assert.equal(f.sent.length, 0);
});

test('yetkili paneli geçerli rol ile gönderir ve eksik emojiler bildirilir', async () => {
  const f = fixture();
  f.interaction.memberPermissions = new PermissionsBitField(PermissionFlagsBits.ManageGuild);
  f.interaction.options = { getRole: () => ({ id: roleId }), getChannel: () => null };
  f.interaction.channel = { send: async payload => f.sent.push(payload) };
  await ticket.execute(f.interaction);
  assert.equal(f.sent[0].flags, MessageFlags.IsComponentsV2);
  assert.deepEqual(f.sent[0].allowedMentions, { parse: [] });
  assert.match(f.replies[1], /baslik_destek/);
});

test('seçilen kategori kısmi veri olsa da sunucudan alınarak kontrol edilir', async () => {
  const f = fixture();
  f.interaction.memberPermissions = new PermissionsBitField(PermissionFlagsBits.ManageGuild);
  f.interaction.options = { getRole: () => ({ id: roleId }), getChannel: () => ({ id: categoryId }) };
  f.interaction.channel = { send: async payload => f.sent.push(payload) };
  await ticket.execute(f.interaction);
  assert.equal(f.sent.length, 1);
});

test('talep özel izinlerle açılır ve yalnızca talep sahibini etiketler', async () => {
  const f = fixture();
  await ticket.open(f.interaction);
  assert.equal(f.created.length, 1);
  const options = f.created[0];
  assert.equal(options.type, ChannelType.GuildText);
  assert.equal(options.parent, categoryId);
  assert.equal(options.topic, `lux-ticket:v1:open:${userId}:${roleId}`);
  assert.deepEqual(options.permissionOverwrites[0], { id: guildId, deny: [PermissionFlagsBits.ViewChannel] });
  assert.deepEqual(options.permissionOverwrites.slice(1).map(item => item.id), [userId, roleId, botId]);
  assert.deepEqual(f.sent[0].allowedMentions, { parse: [], users: [userId] });
  assert.equal(f.sent[0].components[0].toJSON().components[0].custom_id, ticket.CLOSE_ID);
  assert.match(f.replies[1], /oluşturuldu/);
});

test('açık bir talebi olan kullanıcıya ikinci kanal açılmaz', async () => {
  const existing = { topic: `lux-ticket:v1:open:${userId}:${roleId}`, toString: () => '<#existing>' };
  const f = fixture({ existing: [existing] });
  await ticket.open(f.interaction);
  assert.equal(f.created.length, 0);
  assert.match(f.replies[1], /zaten açık/i);
});

test('kapanmış talep yeni talep açılmasını engellemez', async () => {
  const f = fixture({ existing: [{ topic: `lux-ticket:v1:closed:${userId}:${roleId}` }] });
  await ticket.open(f.interaction);
  assert.equal(f.created.length, 1);
});

test('eşzamanlı talepler aynı kullanıcıya iki kanal açmaz', async () => {
  const f = fixture();
  let release;
  let created;
  const reached = new Promise(resolve => { created = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  f.guild.channels.create = async options => {
    f.created.push(options);
    created();
    await gate;
    return f.channel;
  };
  const first = ticket.open(f.interaction);
  await reached;
  const second = fixture();
  await ticket.open(second.interaction);
  assert.equal(second.created.length, 0);
  assert.match(second.replies[0].content, /oluşturuluyor/);
  release();
  await first;
  assert.equal(f.created.length, 1);
});

test('açılış mesajı başarısızsa yeni kanal temizlenir', async () => {
  const f = fixture();
  let deleted = false;
  f.channel.send = async () => { throw new Error('send failed'); };
  f.channel.delete = async () => { deleted = true; };
  const originalError = console.error;
  console.error = () => {};
  try {
    await ticket.open(f.interaction);
  } finally {
    console.error = originalError;
  }
  assert.equal(deleted, true);
  assert.match(f.replies[1], /oluşturulamadı/);
});

test('geçersiz panel, eksik rol ve eksik bot yetkisi kanal oluşturmaz', async () => {
  for (const settings of [
    { change: f => { f.interaction.customId = 'lux-ticket:open:bad'; } },
    { options: { role: null } },
    { options: { botPerms: new PermissionsBitField(PermissionFlagsBits.ManageChannels) } },
  ]) {
    const f = fixture(settings.options);
    settings.change?.(f);
    await ticket.open(f.interaction);
    assert.equal(f.created.length, 0);
  }
});

function closeFixture({ actorId = userId, staff = false, manager = false, failTopic = false } = {}) {
  const replies = [];
  const edits = [];
  const channel = {
    topic: `lux-ticket:v1:open:${userId}:${roleId}`,
    permissionOverwrites: { edit: async (id, value) => edits.push([id, value]) },
    setTopic: async value => { if (failTopic) throw new Error('topic failed'); channel.topic = value; },
    setName: async value => { channel.name = value; },
    send: async () => {},
  };
  const member = {
    roles: { cache: new Map(staff ? [[roleId, {}]] : []) },
    permissions: new PermissionsBitField(manager ? PermissionFlagsBits.ManageChannels : 0n),
  };
  const interaction = {
    channel, user: { id: actorId }, guild: { members: { fetch: async () => member } }, inGuild: () => true,
    reply: async payload => replies.push(payload), deferReply: async payload => replies.push(payload), editReply: async payload => replies.push(payload),
  };
  return { interaction, channel, replies, edits };
}

test('talep sahibi ve yetkili talebi kapatabilir; geçmiş kanalda kalır', async () => {
  for (const settings of [{}, { actorId: '888888888888888888', staff: true }]) {
    const f = closeFixture(settings);
    await ticket.close(f.interaction);
    assert.deepEqual(f.edits, [[userId, { ViewChannel: false }]]);
    assert.equal(f.channel.topic, `lux-ticket:v1:closed:${userId}:${roleId}`);
    assert.equal(f.channel.name, `kapali-${userId}`);
    assert.match(f.replies[1], /yetkililer için saklanıyor/);
  }
});

test('yetkisiz kullanıcı talebi kapatamaz', async () => {
  const f = closeFixture({ actorId: '888888888888888888' });
  await ticket.close(f.interaction);
  assert.equal(f.edits.length, 0);
  assert.match(f.replies[1], /yalnızca/);
});

test('kapatma kaydı başarısızsa kullanıcının erişimi geri yüklenir', async () => {
  const f = closeFixture({ failTopic: true });
  await assert.rejects(ticket.close(f.interaction), /topic failed/);
  assert.deepEqual(f.edits, [[userId, { ViewChannel: false }], [userId, { ViewChannel: true }]]);
});
