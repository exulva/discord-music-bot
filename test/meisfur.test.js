const test = require('node:test');
const assert = require('node:assert/strict');
const { ChannelType, Collection, PermissionFlagsBits: P, PermissionsBitField, Role } = require('discord.js');
const { setup, handle, COMMAND_USER, roleSpecs } = require('../src/meisfur');

function fixture() {
  const roles = new Collection(); const channels = new Collection(); let next = 1;
  const changes = [];
  const botRole = { position: 100, comparePositionTo: other => 100 - other.position };
  const makeRole = (name, position = 0) => ({ id: `r${next++}`, name, position, managed: false,
    comparePositionTo(other) { return this.position - other.position; } });
  const guild = { id: 'guild', members: { fetchMe: async () => ({ permissions: new PermissionsBitField(P.Administrator), roles: { highest: botRole } }) },
    roles: {
      fetch: async () => roles,
      create: async data => { changes.push(['createRole', data]); const role = makeRole(data.name, roles.size + 1); roles.set(role.id, role); return role; },
      edit: async (id, data) => { changes.push(['editRole', id, data]); Object.assign(roles.get(id), data); return roles.get(id); },
      setPositions: async entries => { changes.push(['positions', entries]); for (const entry of entries) roles.get(entry.role).position = entry.position; },
    },
    channels: {
      fetch: async () => channels,
      create: async data => { changes.push(['createChannel', data]); const channel = makeChannel(data.name, data.type, data.parent, data.permissionOverwrites); channels.set(channel.id, channel); return channel; },
    },
  };
  function makeChannel(name, type, parentId, overwrites = []) {
    const channel = { id: `c${next++}`, name, type, parentId, overwrites, permissionsLocked: false,
      permissionOverwrites: { set: async values => { changes.push(['overwrite', name, values]); channel.overwrites = values; channel.permissionsLocked = false; } },
      lockPermissions: async () => { changes.push(['lock', name]); channel.overwrites = channels.get(parentId).overwrites; channel.permissionsLocked = true; },
    };
    return channel;
  }
  return { guild, roles, channels, changes, makeRole, makeChannel };
}

test('yalnızca belirtilen kullanıcı komutu çalıştırabilir', async () => {
  const f = fixture(); let sent = false;
  const message = { guild: f.guild, author: { id: 'other' }, content: '.meisfur', channel: { send: async () => { sent = true; } } };
  assert.equal(await handle(message), false);
  assert.equal(f.changes.length, 0);
  assert.equal(sent, false);
  assert.equal(COMMAND_USER, '1552310470071943290');
});

test('yetkili kullanıcı komutu çalıştırır ve sonuç embedini alır', async () => {
  const f = fixture(); const sent = [];
  const message = { guild: f.guild, author: { id: COMMAND_USER }, content: '.meisfur', client: { user: { id: 'bot' } }, channel: { send: async value => sent.push(value) } };
  assert.equal(await handle(message), true);
  assert.equal(f.roles.size, 10);
  assert.equal(f.channels.size, 23);
  assert.equal(sent[0].embeds[0].toJSON().fields.find(field => field.name === 'Başarısız işlemler').value, 'Yok');
  assert.deepEqual(sent[0].allowedMentions.parse, []);
});

test('belirtilen roller ve kanallar kurulup güvenli izinler uygulanır; tekrarında çoğaltılmaz', async () => {
  const f = fixture();
  const result = await setup(f.guild, 'bot');
  assert.deepEqual(result.errors, []);
  assert.equal(result.roles.length, 10);
  assert.equal(result.categories.length, 5);
  assert.equal(result.channels.length, 18);
  const byName = name => [...f.roles.values()].find(role => role.name === name);
  assert.equal(byName('♡ meisfur').permissions, 0n);
  assert.equal(byName('♡ meisfur').colors.primaryColor, 0xff69b4);
  assert.equal(byName('♡ owner').permissions, P.Administrator);
  assert.equal(byName('♡ co-owner').permissions, P.Administrator);
  assert.ok(byName('♡ owner').position > byName('♡ co-owner').position);
  const privateCategory = [...f.channels.values()].find(channel => channel.name === 'OUR SPACE');
  assert.ok(privateCategory.overwrites.find(overwrite => overwrite.id === f.guild.id).deny.includes(P.ViewChannel));
  assert.deepEqual(privateCategory.overwrites.filter(overwrite => overwrite.id.startsWith('r')).map(overwrite => overwrite.id), [byName('♡ meisfur').id, byName('♡ owner').id]);
  const again = await setup(f.guild, 'bot');
  assert.deepEqual(again.errors, []);
  assert.deepEqual(again.roles, []);
  assert.deepEqual(again.categories, []);
  assert.deepEqual(again.channels, []);
  assert.equal(f.changes.filter(change => change[0] === 'lock').length, 6);
  assert.equal(f.roles.size, roleSpecs.length);
});

test('roller zaten doğru sıralanmışsa Discord rol sıralamasına dokunmadan kanalları kurar', async () => {
  const f = fixture();
  const create = f.guild.roles.create;
  f.guild.roles.create = async data => {
    const role = await create(data);
    role.position = 100 - f.roles.size;
    return role;
  };
  f.guild.roles.setPositions = async () => { throw Object.assign(new Error('Missing Permissions'), { code: 50013, status: 403 }); };
  const result = await setup(f.guild, 'bot');
  assert.deepEqual(result.errors, []);
  assert.equal(result.categories.length, 5);
  assert.equal(result.channels.length, 18);
  assert.equal(result.permissions.length, 28);
});

test('discord.js eşit ham konumlu rollerin kimliğe göre doğru sırasını korur', async () => {
  const f = fixture();
  f.guild.roles.cache = f.roles;
  f.guild.roles.comparePositions = (first, second) => first.position - second.position;
  const createReal = (id, name) => new Role({}, { id: String(id), name, position: 1, permissions: '0', managed: false }, f.guild);
  const botRole = createReal(100000000000000000n, 'bot');
  f.roles.set(botRole.id, botRole);
  for (const [index, spec] of roleSpecs.entries()) {
    const role = createReal(100000000000000100n + BigInt(index), spec.name);
    f.roles.set(role.id, role);
  }
  f.guild.members.fetchMe = async () => ({ permissions: new PermissionsBitField(P.Administrator), roles: { highest: botRole } });
  f.guild.roles.setPositions = async () => { throw Object.assign(new Error('Missing Permissions'), { code: 50013 }); };
  const result = await setup(f.guild, 'bot');
  assert.deepEqual(result.errors, []);
  assert.equal(result.roles.length, 0);
  assert.equal(result.categories.length, 5);
  assert.equal(result.channels.length, 18);
});

test('sıralama reddedilirse kanallar açılmaz ve bot rolünün taşınması açıklanır', async () => {
  const f = fixture();
  f.guild.roles.setPositions = async () => { throw Object.assign(new Error('Missing Permissions'), { code: 50013, status: 403 }); };
  const result = await setup(f.guild, 'bot');
  assert.equal(result.roles.length, 10);
  assert.deepEqual(result.categories, []);
  assert.match(result.errors[0], /botun rolünü bu rollerin üzerine taşıyıp tekrar deneyin/);
});

test('yeniden sıralama mevcut rol konumlarıyla sınırlı kalır', async () => {
  const f = fixture();
  roleSpecs.forEach((spec, index) => { const role = f.makeRole(spec.name, 20 + index * 2); f.roles.set(role.id, role); });
  const result = await setup(f.guild, 'bot');
  assert.deepEqual(result.errors, []);
  const positions = f.changes.find(change => change[0] === 'positions')[1].map(entry => entry.position);
  assert.deepEqual(positions, [38, 36, 34, 32, 30, 28, 26, 24, 22, 20]);
});

test('tekrarlanan veya yanlış yerdeki kanallar hiçbir değişiklik yapılmadan bildirilir', async () => {
  const f = fixture();
  const outside = f.makeChannel('sana-özel', ChannelType.GuildText, 'outside');
  f.channels.set(outside.id, outside);
  const result = await setup(f.guild, 'bot');
  assert.match(result.errors[0], /başka bir kategoride/);
  assert.equal(f.changes.length, 0);
});

test('çakışan kanallar birlikte gösterilir ve adları ayrılınca kurulum tamamlanır', async () => {
  const f = fixture();
  const roller = f.makeChannel('roller', ChannelType.GuildText, null);
  const sohbet = f.makeChannel('sohbet', ChannelType.GuildText, null);
  f.channels.set(roller.id, roller);
  f.channels.set(sohbet.id, sohbet);
  const result = await setup(f.guild, 'bot');
  assert.match(result.errors[0], /roller.*WELCOME.*eski-.*meisfur/);
  assert.match(result.errors[1], /sohbet.*ses kanalı/);
  assert.equal(f.changes.length, 0);
  roller.name = 'eski-roller';
  sohbet.name = 'eski-sohbet';
  const retry = await setup(f.guild, 'bot');
  assert.deepEqual(retry.errors, []);
  assert.equal(retry.channels.length, 18);
  assert.equal(f.channels.get(roller.id), roller);
});

test('VIP ve Dost sohbet kanallarında yavaş modu atlar ve fotoğraf gönderebilir', async () => {
  const f = fixture();
  const result = await setup(f.guild, 'bot');
  assert.deepEqual(result.errors, []);
  for (const roleName of ['♡ vip', '♡ Dost']) {
    const role = [...f.roles.values()].find(item => item.name === roleName);
    assert.equal(role.permissions, 0n);
    for (const name of ['genel-sohbet', 'fotoğraflar', 'müzik', 'gece-sohbeti', 'anılarımız']) {
      const channel = [...f.channels.values()].find(item => item.name === name);
      const overwrite = channel.overwrites.find(item => item.id === role.id);
      assert.ok(overwrite.allow.includes(P.BypassSlowmode), name);
      assert.ok(overwrite.allow.includes(P.AttachFiles), name);
      assert.ok(!overwrite.allow.includes(P.ManageMessages), name);
      assert.ok(!overwrite.allow.includes(P.ManageChannels), name);
    }
  }
});

test('her iki STAFF kanalı belirtilen beş role açıktır', async () => {
  const f = fixture();
  assert.deepEqual((await setup(f.guild, 'bot')).errors, []);
  const roleId = name => [...f.roles.values()].find(role => role.name === name).id;
  const channel = name => [...f.channels.values()].find(item => item.name === name);
  const staff = channel('STAFF'); const chat = channel('staff-chat'); const log = channel('staff-log');
  assert.ok(staff.overwrites.find(item => item.id === f.guild.id).deny.includes(P.ViewChannel));
  assert.deepEqual(chat.overwrites, staff.overwrites);
  assert.deepEqual(log.overwrites, staff.overwrites);
  for (const name of ['♡ owner', '♡ co-owner', '♡ administrator', '♡ moderator', '♡ helper']) {
    for (const item of [chat, log]) assert.ok(item.overwrites.find(overwrite => overwrite.id === roleId(name)).allow.includes(P.ViewChannel), `${name}: ${item.name}`);
  }
  for (const name of ['♡ member', '♡ vip', '♡ Dost', '♡ newcomer']) {
    for (const item of [chat, log]) assert.ok(!item.overwrites.some(overwrite => overwrite.id === roleId(name)), `${name}: ${item.name}`);
  }
});

test('mevcut STAFF kanalları kategoriyle eşitlenir ve önceki kısıt kaldırılır', async () => {
  const f = fixture();
  assert.deepEqual((await setup(f.guild, 'bot')).errors, []);
  const log = [...f.channels.values()].find(channel => channel.name === 'staff-log');
  log.overwrites = [{ id: f.guild.id, deny: [P.ViewChannel] }];
  log.permissionsLocked = false;
  const result = await setup(f.guild, 'bot');
  assert.deepEqual(result.errors, []);
  assert.equal(log.permissionsLocked, true);
  assert.deepEqual(log.overwrites, [...f.channels.values()].find(channel => channel.name === 'STAFF').overwrites);
});

test('eski special rolü korunup Dost olarak yeniden adlandırılır', async () => {
  const f = fixture();
  const old = f.makeRole('♡ special', 1); f.roles.set(old.id, old);
  const result = await setup(f.guild, 'bot');
  assert.deepEqual(result.errors, []);
  assert.equal(f.roles.get(old.id).name, '♡ Dost');
  assert.equal(result.roles.length, 9);
  assert.equal(f.roles.size, 10);
});

test('Dost rolü farklı harf büyüklüğüyle varsa yeniden kullanılır', async () => {
  const f = fixture();
  const old = f.makeRole('♡ dost', 1); f.roles.set(old.id, old);
  const result = await setup(f.guild, 'bot');
  assert.deepEqual(result.errors, []);
  assert.equal(f.roles.get(old.id).name, '♡ Dost');
  assert.equal(f.roles.size, 10);
});

test('hem Dost hem eski special rolü varsa hiçbir değişiklik yapılmaz', async () => {
  const f = fixture();
  for (const name of ['♡ Dost', '♡ special']) { const role = f.makeRole(name, 1); f.roles.set(role.id, role); }
  const result = await setup(f.guild, 'bot');
  assert.match(result.errors[0], /birlikte bulundu/);
  assert.equal(f.changes.length, 0);
});

test('aynı sunucuda eşzamanlı ikinci kurulum başlatılmaz', async () => {
  const f = fixture(); let release; const sent = [];
  const fetch = f.guild.members.fetchMe;
  f.guild.members.fetchMe = async () => { await new Promise(resolve => { release = resolve; }); f.guild.members.fetchMe = fetch; return fetch(); };
  const message = { guild: f.guild, author: { id: COMMAND_USER }, content: '.meisfur', client: { user: { id: 'bot' } }, channel: { send: async value => sent.push(value) } };
  const first = handle(message);
  await handle(message);
  assert.match(sent[0].embeds[0].toJSON().fields.find(field => field.name === 'Başarısız işlemler').value, /zaten sürüyor/);
  release();
  await first;
  assert.equal(f.roles.size, 10);
  assert.equal(sent.length, 2);
});

test('bot yönetici değilse ve yinelenen roller varsa işlem durur', async () => {
  const f = fixture();
  f.guild.members.fetchMe = async () => ({ permissions: new PermissionsBitField(), roles: { highest: { position: 100 } } });
  assert.match((await setup(f.guild, 'bot')).errors[0], /Administrator/);
  const g = fixture();
  for (let i = 0; i < 2; i++) { const role = g.makeRole('♡ owner'); g.roles.set(role.id, role); }
  assert.match((await setup(g.guild, 'bot')).errors[0], /Birden fazla/);
  assert.equal(g.changes.length, 0);
});

test('Discord bir kanalı reddederse başarısız işlem ve kısmi sonuç belirtilir', async () => {
  const f = fixture();
  const create = f.guild.channels.create;
  f.guild.channels.create = async data => {
    if (data.name === 'kurallar') throw new Error('Yetki eksik');
    return create(data);
  };
  const result = await setup(f.guild, 'bot');
  assert.deepEqual(result.channels, ['welcome']);
  assert.match(result.errors[0], /kurallar kanalı: Yetki eksik/);
  assert.ok(result.roles.includes('♡ owner'));
  assert.ok(![...f.channels.values()].some(channel => channel.name === 'duyurular'));
});
