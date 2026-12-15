const test = require('node:test');
const assert = require('node:assert/strict');
const { ChannelType, Collection, PermissionFlagsBits: P, PermissionsBitField, ApplicationFlags: AF, GatewayIntentBits, Routes } = require('discord.js');
const { Automations, commands, STORE_TOPIC } = require('../src/automations');
const { fromFlags, detect } = require('../src/automation-intents');

const ID = { guild: '111111111111111111', bot: '222222222222222222', host: '333333333333333333',
  text: '444444444444444444', log: '555555555555555555', voice: '666666666666666666',
  role: '777777777777777777', user: '888888888888888888', store: '999999999999999999' };
function fixture(capabilities = { members: true, content: true }) {
  let seq = 800000000000000000n; let time = 1000000000000; let timerId = 0;
  const timers = new Map(); const tasks = []; const replies = []; const channelCreations = [];
  const scheduler = { setTimeout: (fn, delay) => { timers.set(++timerId, { fn, delay }); return timerId; }, clearTimeout: id => timers.delete(id) };
  const perms = new PermissionsBitField([P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.EmbedLinks, P.ManageChannels, P.ManageRoles]);
  const bot = { id: ID.bot, permissions: perms };
  function channel(id, type = ChannelType.GuildText, topic = '') {
    const messages = new Collection();
    return { id, name: 'test', type, topic, sent: messages, permissionsFor: () => perms,
      isTextBased: () => type === ChannelType.GuildText || type === ChannelType.GuildAnnouncement,
      setName: async function(name) { this.name = name; this.renames = (this.renames || 0) + 1; },
      messages: { fetch: async ({ limit, before }) => {
        const all = [...messages.values()].reverse(); const offset = before ? all.findIndex(x => x.id === before) + 1 : 0;
        return new Collection(all.slice(offset, offset + limit).map(x => [x.id, x]));
      } },
      send: async body => {
        const m = { id: String(++seq), author: { id: ID.bot }, embeds: (body.embeds || []).map(e => e.toJSON()), payload: body,
          edit: async next => { m.embeds = next.embeds.map(e => e.toJSON()); m.payload = next; return m; }, delete: async () => messages.delete(m.id) };
        messages.set(m.id, m); return m;
      },
    };
  }
  const channels = new Collection([[ID.text, channel(ID.text)], [ID.log, channel(ID.log)], [ID.voice, channel(ID.voice, ChannelType.GuildVoice)]]);
  const role = { id: ID.role, name: 'Üye', managed: false, editable: true, permissions: new PermissionsBitField(), comparePositionTo: () => -1 };
  const roles = new Collection([[role.id, role]]);
  const guild = { id: ID.guild, name: 'Lux Technologies', available: true, memberCount: 10, ownerId: ID.host,
    members: { fetchMe: async () => bot }, roles: { fetch: async id => roles.get(id), cache: roles },
    channels: { fetch: async id => id ? channels.get(id) : channels,
      create: async options => { channelCreations.push(options); const item = channel(ID.store, options.type, options.topic); channels.set(ID.store, item); return item; } },
  };
  for (const item of channels.values()) item.guild = guild;
  const client = { user: { id: ID.bot }, guilds: { cache: new Collection([[ID.guild, guild]]) } };
  const instance = () => new Automations(client, { ...capabilities, scheduler, now: () => time, track: p => tasks.push(p) });
  const interaction = (command, values = {}) => ({ commandName: command, guild, user: { id: ID.host }, inGuild: () => true,
    member: { roles: { highest: {} } }, memberPermissions: new PermissionsBitField([P.ManageGuild, P.ManageRoles]),
    options: { getString: name => values[name] ?? null, getRole: () => values.rol || null, getChannel: () => values.kanal || null, getSubcommand: () => values.sub },
    deferReply: async () => {}, editReply: async value => { replies.push(value); }, reply: async value => { replies.push(value); },
  });
  return { guild, client, roles, role, channels, bot, perms, replies, timers, tasks, scheduler, channelCreations, instance, interaction, setTime: n => { time = n; } };
}
function description(value) { return value.embeds[0].toJSON().description; }

test('Discord uygulama bayrakları yalnızca izin verilen privileged intentleri açar', async () => {
  const basic = fromFlags(0); assert.equal(basic.members, false); assert.equal(basic.content, false);
  assert.ok(!basic.intents.includes(GatewayIntentBits.GuildMembers));
  const all = await detect('unused', { get: async route => { assert.equal(route, Routes.currentApplication()); return { flags: AF.GatewayGuildMembersLimited | AF.GatewayMessageContentLimited }; } });
  assert.ok(all.members && all.content);
  assert.ok(all.intents.includes(GatewayIntentBits.GuildMembers));
  assert.ok(all.intents.includes(GatewayIntentBits.MessageContent));
  assert.ok(all.intents.includes(GatewayIntentBits.GuildModeration));
});

test('beş komut sunucu yöneticisi için aç/kapat ve cevap seçeneklerini içerir', () => {
  assert.deepEqual(commands.map(x => x.toJSON().name), ['otorol', 'hoşgeldin', 'sayaç', 'log-kanalı', 'otomatik-cevap']);
  for (const cmd of commands) assert.equal(cmd.toJSON().default_member_permissions, String(P.ManageGuild));
  assert.deepEqual(commands[4].toJSON().options.map(x => x.name), ['ekle', 'sil', 'liste']);
});

test('özel kayıt kanalı oluşturulur, ayarlar embed olur ve yeniden başlatmada korunur', async () => {
  const f = fixture(); const a = f.instance();
  await a.execute(f.interaction('otorol', { durum: 'ac', rol: f.role }));
  await a.execute(f.interaction('hoşgeldin', { durum: 'ac', kanal: f.channels.get(ID.text) }));
  await a.execute(f.interaction('log-kanalı', { durum: 'ac', kanal: f.channels.get(ID.log) }));
  assert.equal(f.channelCreations.length, 1);
  assert.equal(f.channelCreations[0].topic, STORE_TOPIC);
  assert.ok(f.channelCreations[0].permissionOverwrites[0].deny.includes(P.ViewChannel));
  const saved = f.channels.get(ID.store).sent.first();
  assert.equal(saved.embeds[0].title, '⚙️ Otomasyon Ayarları');
  assert.deepEqual(saved.payload.allowedMentions.parse, []);
  const b = f.instance(); const state = await b.settings(f.guild);
  assert.equal(state.config.otorol, ID.role);
  assert.equal(state.config['hoşgeldin'], ID.text);
  assert.equal(state.config['log-kanalı'], ID.log);
  await b.execute(f.interaction('hoşgeldin', { durum: 'kapat' }));
  assert.equal(state.config['hoşgeldin'], null);
});

test('yönetim yetkili, yönetilen veya hiyerarşide yüksek rol otorol olamaz', async () => {
  const f = fixture(); const a = f.instance(); f.role.permissions.add(P.Administrator);
  await a.execute(f.interaction('otorol', { durum: 'ac', rol: f.role }));
  assert.match(description(f.replies.at(-1)), /Yönetim yetkisi olmayan/);
  assert.equal(f.channels.has(ID.store), false);
  f.role.permissions.remove(P.Administrator); f.role.managed = true;
  await a.execute(f.interaction('otorol', { durum: 'ac', rol: f.role }));
  assert.equal(f.channels.has(ID.store), false);
  f.role.managed = false; f.role.comparePositionTo = () => 1;
  const request = f.interaction('otorol', { durum: 'ac', rol: f.role }); request.user.id = ID.user;
  await a.execute(request); assert.equal(f.channels.has(ID.store), false);
});

test('katılan üyeye rol verilir, hoş geldin ve katılım logu gönderilir', async () => {
  const f = fixture(); const a = f.instance();
  await a.execute(f.interaction('otorol', { durum: 'ac', rol: f.role }));
  await a.execute(f.interaction('hoşgeldin', { durum: 'ac', kanal: f.channels.get(ID.text) }));
  await a.execute(f.interaction('log-kanalı', { durum: 'ac', kanal: f.channels.get(ID.log) }));
  const assigned = []; const member = { id: ID.user, guild: f.guild, user: { id: ID.user, bot: false }, roles: { add: async role => assigned.push(role.id) } };
  await a.onMemberAdd(member); await a.onMemberRemove(member);
  assert.deepEqual(assigned, [ID.role]);
  assert.match(f.channels.get(ID.text).sent.last().embeds[0].title, /Hoş Geldin/);
  assert.deepEqual([...f.channels.get(ID.log).sent.values()].map(x => x.embeds[0].title), ['📥 Üye Katıldı', '📤 Üye Ayrıldı']);
  f.role.permissions.add(P.ManageRoles); await a.onMemberAdd(member); assert.deepEqual(assigned, [ID.role]);
});

test('otomatik cevap kaydı güncellenir, çalışır, bildirim oluşturmaz ve silinir', async () => {
  const f = fixture(); const a = f.instance();
  await a.execute(f.interaction('otomatik-cevap', { sub: 'ekle', tetikleyici: 'Selam', cevap: 'Merhaba @everyone' }));
  await a.execute(f.interaction('otomatik-cevap', { sub: 'ekle', tetikleyici: 'SELAM', cevap: 'Hoş geldin' }));
  const restarted = f.instance(); const state = await restarted.settings(f.guild);
  assert.equal(state.replies.size, 1);
  const channel = f.channels.get(ID.text);
  await restarted.onMessage({ guild: f.guild, author: { id: ID.user, bot: false }, channel, content: 'SELAM arkadaşlar' });
  assert.equal(channel.sent.last().payload.content, 'Hoş geldin');
  assert.deepEqual(channel.sent.last().embeds, []);
  assert.deepEqual(channel.sent.last().payload.allowedMentions.parse, []);
  await restarted.onMessage({ guild: f.guild, author: { bot: true }, channel, content: 'selam' }); assert.equal(channel.sent.size, 1);
  await restarted.execute(f.interaction('otomatik-cevap', { sub: 'sil', tetikleyici: 'selam' }));
  await restarted.onMessage({ guild: f.guild, author: { bot: false }, channel, content: 'selam' }); assert.equal(channel.sent.size, 1);
});

test('eksik intent varken komut bunu söyler ve temel intentlerle bot başlayabilir', async () => {
  const f = fixture({ members: false, content: false }); const a = f.instance();
  await a.execute(f.interaction('hoşgeldin', { durum: 'ac', kanal: f.channels.get(ID.text) }));
  assert.match(description(f.replies.at(-1)), /Server Members Intent/);
  await a.execute(f.interaction('otomatik-cevap', { sub: 'ekle', tetikleyici: 'test', cevap: 'tamam' }));
  assert.match(description(f.replies.at(-1)), /Message Content Intent/);
  const channel = f.channels.get(ID.text); await a.onMessage({ guild: f.guild, author: { bot: false }, channel, content: 'test' });
  assert.equal(channel.sent.size, 0);
});

test('mesaj, rol, kanal ve ban olayları seçilen log kanalına embed olarak yazılır', async () => {
  const f = fixture(); const a = f.instance();
  await a.execute(f.interaction('log-kanalı', { durum: 'ac', kanal: f.channels.get(ID.log) }));
  const message = { guild: f.guild, author: { id: ID.user, bot: false }, channelId: ID.text, content: 'selam' };
  await a.onMessageDelete(message);
  await a.onMessageUpdate(message, { ...message, content: 'düzenlendi' });
  await a.onMemberUpdate({ roles: { cache: new Collection() }, nickname: null }, { id: ID.user, guild: f.guild, roles: { cache: new Collection([[ID.role, f.role]]) }, nickname: null });
  await a.onChannel({ guild: f.guild, id: ID.text, name: 'sohbet' }, true);
  await a.onChannel({ guild: f.guild, id: ID.text, name: 'sohbet' }, false);
  await a.onRole({ guild: f.guild, id: ID.role, name: 'Üye' }, true);
  await a.onBan({ guild: f.guild, user: { id: ID.user } }, true);
  const output = [...f.channels.get(ID.log).sent.values()];
  assert.deepEqual(output.map(x => x.embeds[0].title), ['🗑️ Mesaj Silindi', '✏️ Mesaj Düzenlendi', '👤 Üye Güncellendi', '📁 Kanal Oluşturuldu', '🗑️ Kanal Silindi', '🏷️ Rol Oluşturuldu', '🔨 Üye Yasaklandı']);
  for (const msg of output) assert.deepEqual(msg.payload.allowedMentions.parse, []);
  await a.onMemberUpdate({ partial: true }, { ...message, id: ID.user });
  assert.equal(f.channels.get(ID.log).sent.size, 7);
});

test('üye sayacı değişiklikleri en fazla 10 dakikada bir günceller ve kapatılabilir', async () => {
  const f = fixture(); const a = f.instance(); const voice = f.channels.get(ID.voice);
  await a.execute(f.interaction('sayaç', { durum: 'ac', kanal: voice }));
  const timer = [...f.timers.values()].at(-1); assert.equal(timer.delay, 0); timer.fn(); await Promise.all(f.tasks.splice(0));
  assert.equal(voice.name, '👥 Üye Sayısı: 10');
  f.guild.memberCount = 11; a.queueCounter(f.guild); a.queueCounter(f.guild);
  assert.equal([...f.timers.values()].at(-1).delay, 600000);
  f.setTime(1000000600000); [...f.timers.values()].at(-1).fn(); await Promise.all(f.tasks.splice(0));
  assert.equal(voice.name, '👥 Üye Sayısı: 11');
  await a.execute(f.interaction('sayaç', { durum: 'kapat' }));
  assert.equal((await a.settings(f.guild)).config['sayaç'], null);
});

test('yetkisiz kişi ayar değiştiremez ve olmayan kayıt kanalı tekrar tekrar aranmaz', async () => {
  const f = fixture(); const a = f.instance(); let fetches = 0; const get = f.guild.channels.fetch;
  f.guild.channels.fetch = async id => { if (!id) fetches++; return get(id); };
  const message = { guild: f.guild, author: { bot: false }, channel: f.channels.get(ID.text), content: 'hello' };
  await a.onMessage(message); await a.onMessage(message); assert.equal(fetches, 1);
  const req = f.interaction('otorol', { durum: 'ac', rol: f.role }); req.memberPermissions = new PermissionsBitField();
  await a.execute(req); assert.equal(f.channelCreations.length, 0);
  assert.match(description(f.replies.at(-1)), /Sunucuyu Yönet/);
  await a.execute(f.interaction('otorol', { durum: 'ac', rol: f.role }));
  assert.equal(f.channelCreations.length, 1);
});


test('sa tetikleyicisi yalnızca kayıtlı as cevabını düz metin gönderir', async () => {
  const f = fixture(); const a = f.instance();
  await a.execute(f.interaction('otomatik-cevap', { sub: 'ekle', tetikleyici: 'sa', cevap: 'as' }));
  const channel = f.channels.get(ID.text);
  await a.onMessage({ guild: f.guild, author: { id: ID.user, bot: false }, channel, content: 'sa' });
  const sent = channel.sent.last().payload;
  assert.deepEqual(sent, { content: 'as', allowedMentions: { parse: [] } });
  assert.equal(channel.sent.last().embeds.length, 0);
});

test('düz cevap etiket içerse bile otomatik bildirim oluşturmaz', async () => {
  const f = fixture(); const a = f.instance();
  await a.execute(f.interaction('otomatik-cevap', { sub: 'ekle', tetikleyici: 'duyuru', cevap: '@everyone <@888888888888888888>' }));
  const channel = f.channels.get(ID.text);
  await a.onMessage({ guild: f.guild, author: { id: ID.user, bot: false }, channel, content: 'duyuru' });
  assert.deepEqual(channel.sent.last().payload, { content: '@everyone <@888888888888888888>', allowedMentions: { parse: [] } });
});
