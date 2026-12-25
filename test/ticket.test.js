const test = require('node:test');
const assert = require('node:assert/strict');
const { Collection, ChannelType, ComponentType, EmbedBuilder, MessageFlags, OverwriteType, PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const ticket = require('../src/ticket');

const guildId = '111111111111111111';
const userId = '222222222222222222';
const roleId = '333333333333333333';
const categoryId = '444444444444444444';
const botId = '555555555555555555';
const starterId = '777777777777777777';
const panelId = `${ticket.PANEL_PREFIX}${roleId}:${categoryId}`;
const modalId = `${ticket.MODAL_PREFIX}${roleId}:${categoryId}:oneri`;
const botPermissions = new PermissionsBitField([
  PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles, PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks,
]);

function fixture({ existing = [], role = { id: roleId, mentionable: true }, botPerms = botPermissions, isGuild = true, description = 'Sorunumu anlatıyorum' } = {}) {
  const replies = [];
  const created = [];
  const sent = [];
  const bot = { id: botId, permissions: botPerms };
  const parent = { id: categoryId, type: ChannelType.GuildCategory, permissionsFor: () => botPerms };
  const channel = {
    id: '666666666666666666',
    send: async message => { sent.push(message); return { id: starterId }; },
    setTopic: async value => { channel.topic = value; },
    toString: () => '<#666666666666666666>',
  };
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
    customId: modalId,
    values: ['oneri'],
    fields: { getTextInputValue: () => description },
    user: { id: userId },
    guild,
    inGuild: () => isGuild,
    reply: async payload => replies.push(payload),
    deferReply: async payload => replies.push(payload),
    editReply: async payload => replies.push(payload),
  };
  return { interaction, guild, channel, replies, created, sent };
}

test('panel istenen özel emojileri ve üç kategoriyi içerir, bağlantı düğmesi içermez', async () => {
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
  assert.deepEqual(controls[0].options.map(option => option.value), ['meisfur', 'diger', 'oneri']);
  assert.deepEqual(controls[0].options.map(option => option.label), ['Meisfur’a Ulaş', 'Genel Sorular', 'Öneri / Talep']);
  assert.doesNotMatch(JSON.stringify(data), /Ban İtirazı|Hata Bildirimi/);
  assert.equal(controls[0].custom_id, panelId);
});

test('panelden açılan talepler yalnızca ilgili role yönlendirilir', async () => {
  const meisfurId = '888888888888888888';
  for (const [selection, target, direct] of [
    ['meisfur', meisfurId, true], ['diger', roleId, true], ['oneri', roleId, true], ['meisfur', roleId, false],
  ]) {
    const f = fixture();
    const panel = fixture();
    panel.interaction.memberPermissions = new PermissionsBitField(PermissionFlagsBits.ManageGuild);
    panel.interaction.options = {
      getRole: name => name === 'yetkili' ? { id: roleId } : direct ? { id: meisfurId } : null,
      getChannel: () => null,
    };
    panel.interaction.channel = panel.channel;
    await ticket.execute(panel.interaction);
    const menu = panel.sent[0].components[0].toJSON().components.at(-1).components[0];
    f.interaction.customId = menu.custom_id;
    f.interaction.values = [selection];
    f.interaction.showModal = async modal => {
      f.interaction.customId = modal.toJSON().custom_id;
      if (!direct) assert.match(modal.toJSON().title, /Destek ekibi/);
    };
    await ticket.open(f.interaction);
    f.guild.roles.fetch = async id => ({ id, mentionable: true });
    await ticket.submit(f.interaction);
    assert.deepEqual(f.created[0].permissionOverwrites.map(entry => entry.id), [guildId, userId, target, botId]);
    assert.deepEqual(f.sent[0].allowedMentions.roles, [target]);
    assert.ok(f.sent[0].components[0].toJSON().components[0].content.endsWith(menu.options.find(option => option.value === selection).label));
  }
});

test('eski panellerde kaldırılan kategoriler yeni talep oluşturmaz', async () => {
  for (const value of ['itiraz', 'hata']) {
    const f = fixture();
    f.interaction.customId = panelId;
    f.interaction.values = [value];
    await ticket.open(f.interaction);
    assert.equal(f.created.length, 0);
    assert.match(f.replies[0].content, /kategori kaldırıldı/);
  }
});

test('kategori seçimi en az beş karakter isteyen formu açar', async () => {
  const f = fixture();
  f.interaction.customId = panelId;
  let modal;
  f.interaction.showModal = async value => { modal = value.toJSON(); };
  await ticket.open(f.interaction);
  assert.equal(modal.custom_id, modalId);
  assert.equal(modal.components[0].components[0].label, 'Durumunuzu anlatınız');
  assert.equal(modal.components[0].components[0].min_length, 5);
  assert.equal(f.created.length, 0);
});

test('beş karakterden kısa veya yalnızca boşluk içeren form talep açmaz', async () => {
  for (const description of ['abc', '     ', '  dört  ']) {
    const f = fixture({ description });
    await ticket.submit(f.interaction);
    assert.equal(f.created.length, 0);
    assert.match(f.replies[0].content, /en az 5 karakter/);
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

test('talep özel izinlerle açılır, kategori kartını gösterir ve yetkiliyi etiketler', async () => {
  const f = fixture();
  await ticket.submit(f.interaction);
  assert.equal(f.created.length, 1);
  const options = f.created[0];
  assert.equal(options.type, ChannelType.GuildText);
  assert.equal(options.parent, categoryId);
  assert.equal(options.topic, `lux-ticket:v1:open:${userId}:${roleId}`);
  assert.deepEqual(options.permissionOverwrites[0], { id: guildId, deny: [PermissionFlagsBits.ViewChannel] });
  assert.deepEqual(options.permissionOverwrites.slice(1).map(item => item.id), [userId, roleId, botId]);
  assert.deepEqual(f.sent[0].allowedMentions, { parse: [], users: [userId], roles: [roleId] });
  assert.equal(f.sent[0].flags, MessageFlags.IsComponentsV2);
  const card = f.sent[0].components[0].toJSON();
  assert.match(card.components[0].content, /💡 Öneri \/ Talep/);
  assert.match(card.components[1].content, new RegExp(`<@${userId}>.*<t:\\d+:F>[\\s\\S]*<@&${roleId}>`));
  assert.equal(card.components[4].content, '• Sorun: Sorunumu anlatıyorum');
  assert.equal(card.components[5].content, '• Destek Durumu: Henüz üstlenilmedi');
  assert.equal(card.components[7].content, 'Eklenen kullanıcı yok.');
  assert.deepEqual(card.components[8].components.map(button => button.custom_id), [ticket.CLOSE_ID, ticket.MEMBERS_ID]);
  assert.doesNotMatch(JSON.stringify(card), /Kanıtlar/);
  assert.equal(f.channel.topic, `lux-ticket:v1:open:${userId}:${roleId}:${starterId}`);
  assert.match(f.replies[1], /oluşturuldu/);
});

test('öneri ve diğer talepler başlıkta ilgili sunucu emojisini kullanır', async () => {
  for (const [selection, name, emojiId] of [['oneri', 'ticket_simgesi', '777777777777777773'], ['diger', 'ticket_soru', '777777777777777772']]) {
    const f = fixture();
    f.interaction.customId = `${ticket.MODAL_PREFIX}${roleId}:${categoryId}:${selection}`;
    f.guild.emojis.fetch = async () => new Collection([[emojiId, { id: emojiId, name, animated: false, available: true }]]);
    await ticket.submit(f.interaction);
    assert.match(f.sent[0].components[0].toJSON().components[0].content, new RegExp(`<:${name}:${emojiId}>`));
  }
});

test('açık bir talebi olan kullanıcıya ikinci kanal açılmaz', async () => {
  const existing = { topic: `lux-ticket:v1:open:${userId}:${roleId}`, toString: () => '<#existing>' };
  const f = fixture({ existing: [existing] });
  await ticket.submit(f.interaction);
  assert.equal(f.created.length, 0);
  assert.match(f.replies[1], /zaten açık/i);
});

test('mesaj kimliği kaydedilmiş açık talep de ikinci kanal açılmasını engeller', async () => {
  const existing = { topic: `lux-ticket:v1:open:${userId}:${roleId}:${starterId}`, toString: () => '<#existing>' };
  const f = fixture({ existing: [existing] });
  await ticket.submit(f.interaction);
  assert.equal(f.created.length, 0);
  assert.match(f.replies[1], /zaten açık/i);
});

test('mesaj kimliği kaydedilemese de oluşturulan talep kullanıcıya bildirilir', async () => {
  const f = fixture();
  f.channel.setTopic = async () => { throw new Error('topic failed'); };
  const originalError = console.error;
  console.error = () => {};
  try { await ticket.submit(f.interaction); } finally { console.error = originalError; }
  assert.equal(f.created.length, 1);
  assert.match(f.replies[1], /oluşturuldu/);
});

test('kapanmış talep yeni talep açılmasını engellemez', async () => {
  const f = fixture({ existing: [{ topic: `lux-ticket:v1:closed:${userId}:${roleId}` }] });
  await ticket.submit(f.interaction);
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
  const first = ticket.submit(f.interaction);
  await reached;
  const second = fixture();
  await ticket.submit(second.interaction);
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
    await ticket.submit(f.interaction);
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
    await ticket.submit(f.interaction);
    assert.equal(f.created.length, 0);
  }
});

test('etiketlenemeyen rol için bot yetkisi yoksa talep açılmaz', async () => {
  const f = fixture({ role: { id: roleId, mentionable: false } });
  await ticket.submit(f.interaction);
  assert.equal(f.created.length, 0);
  assert.match(f.replies[1], /etiketlenebilir/);
});

test('botun everyone yetkisi varsa etiketlenemeyen rol için talep açılır', async () => {
  const perms = new PermissionsBitField(botPermissions).add(PermissionFlagsBits.MentionEveryone);
  const f = fixture({ role: { id: roleId, mentionable: false }, botPerms: perms });
  await ticket.submit(f.interaction);
  assert.equal(f.created.length, 1);
});

let claimChannelCounter = 0;
function claimFixture({ legacy = false, claimedBy, starterAuthor = botId } = {}) {
  const channelId = `9999999999999999${String(++claimChannelCounter).padStart(2, '0')}`;
  const edits = [];
  const embed = new EmbedBuilder()
    .setTitle('Lux Technologies')
    .addFields({ name: 'Talebi açan', value: `<@${userId}>` }, { name: 'Üstlenen', value: claimedBy ? `<@${claimedBy}>` : 'Henüz üstlenilmedi' })
    .toJSON();
  const starter = {
    id: starterId,
    author: { id: starterAuthor, bot: true },
    embeds: legacy ? [] : [embed],
    components: [{ components: [{ customId: ticket.CLOSE_ID }] }],
    edit: async payload => { edits.push(payload); starter.embeds = payload.embeds.map(value => value.toJSON()); },
  };
  const channel = {
    id: channelId,
    topic: `lux-ticket:v1:open:${userId}:${roleId}${legacy ? '' : `:${starterId}`}`,
    messages: { fetch: async query => typeof query === 'string' || query.message ? starter : new Collection([[starterId, starter]]) },
  };
  const message = { guild: { id: guildId }, channel, client: { user: { id: botId } }, author: { id: '888888888888888888', bot: false } };
  return { message, channel, starter, edits };
}

function v2Fixture({ actorId = userId, actorStaff = false, targetStaff = false } = {}) {
  const f = claimFixture();
  const raw = {
    type: ComponentType.Container,
    accent_color: 0x3b82f6,
    components: [
      { type: ComponentType.TextDisplay, content: '# 💡 Öneri / Talep' },
      { type: ComponentType.TextDisplay, content: `> <@${userId}> ve <@&${roleId}>` },
      { type: ComponentType.TextDisplay, content: '• Destek Durumu: Henüz üstlenilmedi' },
      { type: ComponentType.TextDisplay, content: '## İlgili Kullanıcılar' },
      { type: ComponentType.TextDisplay, content: 'Eklenen kullanıcı yok.' },
      { type: ComponentType.ActionRow, components: [{ type: ComponentType.Button, custom_id: ticket.CLOSE_ID }, { type: ComponentType.Button, custom_id: ticket.MEMBERS_ID }] },
    ],
  };
  f.starter.embeds = [];
  f.starter.components = [raw];
  f.starter.edit = async payload => { f.edits.push(payload); f.starter.components = payload.components; };
  const targetId = '888888888888888886';
  const cache = new Collection();
  const permissionEdits = [];
  const overwrite = (id, allowed) => ({ id, type: OverwriteType.Member, allow: new PermissionsBitField(allowed ? PermissionFlagsBits.ViewChannel : 0n), deny: new PermissionsBitField(allowed ? 0n : PermissionFlagsBits.ViewChannel) });
  f.channel.permissionOverwrites = {
    cache,
    edit: async (id, permissions) => { permissionEdits.push([id, permissions]); cache.set(id, overwrite(id, permissions.ViewChannel)); },
  };
  const actor = { roles: { cache: new Map(actorStaff ? [[roleId, {}]] : []) }, permissions: new PermissionsBitField() };
  const target = { roles: { cache: new Map(targetStaff ? [[roleId, {}]] : []) }, permissions: new PermissionsBitField() };
  const replies = [];
  const guild = {
    members: { fetch: async id => id === targetId ? target : actor },
    channels: { fetch: async () => f.channel },
  };
  const interaction = {
    customId: ticket.ADD_MEMBER_ID, values: [targetId], user: { id: actorId }, client: { user: { id: botId } }, channel: f.channel, guild,
    inGuild: () => true, reply: async payload => replies.push(payload), deferReply: async payload => replies.push(payload), editReply: async payload => replies.push(payload),
  };
  return { ...f, interaction, targetId, replies, permissionEdits };
}

test('yeni kartta ilk yanıt üstlenen alanını günceller ve diğer alanları korur', async () => {
  const f = v2Fixture();
  await ticket.claim(f.message);
  assert.equal(f.edits[0].components[0].components[2].content, '• Destek Durumu: <@888888888888888888> sahiplendi');
  assert.equal(f.edits[0].components[0].components[4].content, 'Eklenen kullanıcı yok.');
  assert.deepEqual(f.edits[0].allowedMentions, { parse: [] });
});

test('yeni kartta daha önce üstlenen kişi sonraki yanıtta değiştirilmez', async () => {
  const f = v2Fixture();
  f.starter.components[0].components[2].content = '• Destek Durumu: <@888888888888888887> sahiplendi';
  await ticket.claim(f.message);
  assert.equal(f.edits.length, 0);
});

test('kart düzenlemesi başarısız olursa üstlenme daha sonra tekrar denenebilir', async () => {
  const f = v2Fixture();
  const edit = f.starter.edit;
  f.starter.edit = async () => { throw new Error('edit failed'); };
  await assert.rejects(ticket.claim(f.message), /edit failed/);
  assert.equal(f.starter.components[0].components[2].content, '• Destek Durumu: Henüz üstlenilmedi');
  f.starter.edit = edit;
  await ticket.claim(f.message);
  assert.equal(f.starter.components[0].components[2].content, '• Destek Durumu: <@888888888888888888> sahiplendi');
});

test('talep sahibi özel kanala üye ekleyip çıkarabilir ve kart güncellenir', async () => {
  const f = v2Fixture();
  await ticket.changeMember(f.interaction);
  assert.match(f.replies[1], /eklendi/);
  assert.equal(f.starter.components[0].components[4].content, `<@${f.targetId}>`);
  f.replies.length = 0;
  f.interaction.customId = ticket.REMOVE_MEMBER_ID;
  await ticket.changeMember(f.interaction);
  assert.match(f.replies[1], /çıkarıldı/);
  assert.equal(f.starter.components[0].components[4].content, 'Eklenen kullanıcı yok.');
  assert.equal(f.channel.permissionOverwrites.cache.get(f.targetId).deny.has(PermissionFlagsBits.ViewChannel), true);
  assert.deepEqual(f.permissionEdits, [[f.targetId, { ViewChannel: true }], [f.targetId, { ViewChannel: false }]]);
});

test('yetkili rolündeki kullanıcı talebe üye ekleyebilir', async () => {
  const f = v2Fixture({ actorId: '888888888888888885', actorStaff: true });
  await ticket.changeMember(f.interaction);
  assert.match(f.replies[1], /eklendi/);
});

test('üye ekleme ve üstlenme aynı anda olunca iki bilgi de korunur', async () => {
  const f = v2Fixture();
  let release;
  let started;
  const reached = new Promise(resolve => { started = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  const edit = f.channel.permissionOverwrites.edit;
  f.channel.permissionOverwrites.edit = async (...args) => { started(); await gate; return edit(...args); };
  const addMember = ticket.changeMember(f.interaction);
  await reached;
  const claimTicket = ticket.claim(f.message);
  release();
  await Promise.all([addMember, claimTicket]);
  assert.equal(f.starter.components[0].components[2].content, '• Destek Durumu: <@888888888888888888> sahiplendi');
  assert.equal(f.starter.components[0].components[4].content, `<@${f.targetId}>`);
});

test('Discord önbelleği eski kaldığında birbirini izleyen kart değişiklikleri kaybolmaz', async () => {
  const f = v2Fixture();
  const stale = structuredClone(f.starter.components);
  let remote = structuredClone(stale);
  f.channel.messages.fetch = async query => {
    assert.equal(query.message, starterId);
    const snapshot = structuredClone(query.force ? remote : stale);
    return {
      id: starterId, author: { id: botId, bot: true }, components: snapshot,
      edit: async payload => { remote = structuredClone(payload.components); },
    };
  };
  await ticket.claim(f.message);
  await ticket.changeMember(f.interaction);
  assert.equal(remote[0].components[2].content, '• Destek Durumu: <@888888888888888888> sahiplendi');
  assert.equal(remote[0].components[4].content, `<@${f.targetId}>`);
});

test('yetkisiz kişi üyeleri yönetemez, yetkili veya talep sahibi çıkarılamaz', async () => {
  const unauthorized = v2Fixture({ actorId: '888888888888888885' });
  await ticket.changeMember(unauthorized.interaction);
  assert.match(unauthorized.replies[1], /yalnızca/);
  assert.equal(unauthorized.channel.permissionOverwrites.cache.size, 0);
  const protectedMember = v2Fixture({ targetStaff: true });
  await ticket.changeMember(protectedMember.interaction);
  assert.match(protectedMember.replies[1], /Yetkili üyelerin/);
  assert.equal(protectedMember.channel.permissionOverwrites.cache.size, 0);
  const owner = v2Fixture();
  owner.interaction.values = [userId];
  await ticket.changeMember(owner.interaction);
  assert.match(owner.replies[1], /Talep sahibi veya bot/);
});

test('üye yönetimi menüsünü sadece talep sahibi veya yetkili açabilir', async () => {
  const f = v2Fixture({ actorId: '888888888888888885', actorStaff: true });
  await ticket.manageMembers(f.interaction);
  assert.equal(f.replies[1].components.length, 2);
  assert.deepEqual(f.replies[1].components.map(row => row.toJSON().components[0].custom_id), [ticket.ADD_MEMBER_ID, ticket.REMOVE_MEMBER_ID]);
  const unauthorized = v2Fixture({ actorId: '888888888888888884' });
  await ticket.manageMembers(unauthorized.interaction);
  assert.match(unauthorized.replies[1], /yalnızca/);
});

test('açan kişi ve botların mesajları talebi üstlenmez', async () => {
  const f = claimFixture();
  f.message.author = { id: userId, bot: false };
  await ticket.claim(f.message);
  f.message.author = { id: '888888888888888888', bot: true };
  await ticket.claim(f.message);
  assert.equal(f.edits.length, 0);
});

test('ilk insan yanıtı üstlenen alanını günceller; sonraki mesajlar değiştirmez', async () => {
  const f = claimFixture();
  await ticket.claim(f.message);
  assert.equal(f.edits.length, 1);
  assert.deepEqual(f.edits[0].allowedMentions, { parse: [] });
  assert.equal(f.edits[0].embeds[0].toJSON().fields[1].value, '<@888888888888888888>');
  f.message.author.id = '888888888888888889';
  await ticket.claim(f.message);
  assert.equal(f.edits.length, 1);
});

test('embedde kayıtlı üstlenen yeniden başlatma sonrası değiştirilmez', async () => {
  const f = claimFixture({ claimedBy: '888888888888888887' });
  await ticket.claim(f.message);
  assert.equal(f.edits.length, 0);
});

test('eski ticket mesajı bulunarak üstlenen alanı eklenir', async () => {
  const f = claimFixture({ legacy: true });
  await ticket.claim(f.message);
  assert.equal(f.edits[0].embeds[0].toJSON().fields[1].value, '<@888888888888888888>');
});

test('ilk yanıt işlenirken ikinci yanıt üstleneni değiştirmez', async () => {
  const f = claimFixture();
  let release;
  let fetching;
  const reached = new Promise(resolve => { fetching = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  f.channel.messages.fetch = async () => { fetching(); await gate; return f.starter; };
  const first = ticket.claim(f.message);
  await reached;
  const other = { ...f.message, author: { id: '888888888888888889', bot: false } };
  await ticket.claim(other);
  release();
  await first;
  assert.equal(f.edits.length, 1);
  assert.equal(f.edits[0].embeds[0].toJSON().fields[1].value, '<@888888888888888888>');
});

test('açılış mesajı gönderilirken gelen ilk yetkili yanıtı kaybolmaz', async () => {
  const f = fixture();
  f.channel.topic = `lux-ticket:v1:open:${userId}:${roleId}`;
  const edits = [];
  let release;
  let sending;
  const reached = new Promise(resolve => { sending = resolve; });
  const gate = new Promise(resolve => { release = resolve; });
  f.channel.send = async payload => {
    sending();
    await gate;
    return {
      id: starterId,
      author: { id: botId, bot: true },
      embeds: [],
      components: [payload.components[0].toJSON()],
      edit: async value => edits.push(value),
    };
  };
  const opening = ticket.submit(f.interaction);
  await reached;
  const response = { guild: f.guild, channel: f.channel, client: { user: { id: botId } }, author: { id: '888888888888888888', bot: false } };
  const claiming = ticket.claim(response);
  release();
  await Promise.all([opening, claiming]);
  assert.equal(edits[0].components[0].components[5].content, '• Destek Durumu: <@888888888888888888> sahiplendi');
});

test('başkasına ait açılış mesajı düzenlenmez', async () => {
  const f = claimFixture({ starterAuthor: '888888888888888887' });
  await ticket.claim(f.message);
  assert.equal(f.edits.length, 0);
});

function closeFixture({ actorId = '888888888888888888', staff = true, manager = false, failDelete = false } = {}) {
  const replies = [];
  const deletions = [];
  const sent = [];
  const edits = [];
  const channel = {
    id: '666666666666666666',
    topic: `lux-ticket:v1:open:${userId}:${roleId}`,
    send: async payload => sent.push(payload),
    delete: async reason => { if (failDelete) throw new Error('delete failed'); deletions.push(reason); },
  };
  const member = {
    roles: { cache: new Map(staff ? [[roleId, {}]] : []) },
    permissions: new PermissionsBitField(manager ? PermissionFlagsBits.ManageChannels : 0n),
  };
  const interaction = {
    customId: ticket.CLOSE_ID, channel, user: { id: actorId }, client: { user: { id: botId } },
    message: { author: { id: botId }, edit: async payload => edits.push(payload) },
    guild: { members: { fetch: async () => member } }, inGuild: () => true,
    reply: async payload => replies.push(payload), deferReply: async payload => replies.push(payload), editReply: async payload => replies.push(payload),
  };
  return { interaction, channel, replies, deletions, sent, edits };
}

test('talep sahibi veya yetkili kapatmaya basınca kanal silinmeden onay istenir', async () => {
  for (const settings of [{}, { staff: false, manager: true }, { actorId: userId, staff: false }]) {
    const f = closeFixture(settings);
    f.channel.topic += `:${starterId}`;
    await ticket.close(f.interaction);
    assert.equal(f.deletions.length, 0);
    assert.equal(f.sent[0].flags, MessageFlags.IsComponentsV2);
    const card = f.sent[0].components[0].toJSON();
    assert.match(card.components[0].content, /Ticket Silme Onayı/);
    assert.equal(card.components.at(-1).components[0].custom_id, ticket.CONFIRM_CLOSE_ID);
    assert.match(f.replies[1], /onayı kanala gönderildi/);
  }
});

test('talep sahibi olmayan yetkisiz üye iki düğmeyi de kullanamaz', async () => {
  for (const id of [ticket.CLOSE_ID, ticket.CONFIRM_CLOSE_ID]) {
    const f = closeFixture({ staff: false });
    f.interaction.customId = id;
    await ticket.close(f.interaction);
    assert.equal(f.sent.length + f.edits.length + f.deletions.length, 0);
    assert.match(f.replies.at(-1), /yalnızca talep sahibi veya yetkililer/);
  }
});

test('talep sahibinin onayından 3 saniye sonra kanal bir kez silinir', async () => {
  const f = closeFixture({ actorId: userId, staff: false });
  f.interaction.customId = ticket.CONFIRM_CLOSE_ID;
  let showCountdown;
  const countdown = new Promise(resolve => { showCountdown = resolve; });
  f.interaction.message.edit = async payload => { f.edits.push(payload); showCountdown(); };
  const confirmation = ticket.close(f.interaction);
  await countdown;
  const startedAt = performance.now();
  await ticket.close(f.interaction);
  assert.equal(f.deletions.length, 0);
  assert.match(f.replies.at(-1), /zaten kapatılıyor/);
  const card = f.edits[0].components[0].toJSON();
  assert.match(card.components[1].content, /3 saniye/);
  assert.equal(card.components.some(component => component.type === ComponentType.ActionRow), false);
  await confirmation;
  assert.ok(performance.now() - startedAt >= 2990);
  assert.equal(f.deletions.length, 1);
});

test('kanal silinemediğinde onay düğmesi geri gelir', async t => {
  const f = closeFixture({ failDelete: true });
  f.interaction.customId = ticket.CONFIRM_CLOSE_ID;
  t.mock.method(console, 'error', () => {});
  await ticket.close(f.interaction);
  assert.equal(f.deletions.length, 0);
  assert.match(f.replies.at(-1), /silinemedi/);
  assert.equal(f.edits.at(-1).components[0].toJSON().components.at(-1).components[0].custom_id, ticket.CONFIRM_CLOSE_ID);
});
