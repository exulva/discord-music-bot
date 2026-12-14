const test = require('node:test');
const assert = require('node:assert/strict');
const { Collection, PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const { SystemStatus, STATUS_MARKER, INTERVAL_MS } = require('../src/system-status');

function fixture() {
  const events = [];
  let sequence = 1000;
  const messages = [];
  const bot = { id: 'bot' };
  const permissions = new PermissionsBitField([
    PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks,
  ]);
  const scheduler = {
    setInterval: (callback, delay) => { scheduler.callback = callback; scheduler.delay = delay; return 1; },
    clearInterval: id => { scheduler.cleared = id; },
  };
  function addMessage({ author = 'bot', marker = null } = {}) {
    const message = {
      id: String(++sequence), author: { id: author }, embeds: marker ? [{ footer: { text: marker } }] : [],
      delete: async () => {
        events.push(['delete', message.id]);
        const index = messages.indexOf(message);
        if (index < 0) throw Object.assign(new Error('Unknown Message'), { code: 10008 });
        messages.splice(index, 1);
      },
    };
    messages.unshift(message);
    return message;
  }
  const channel = {
    guild: { name: 'Lux Technologies', members: { fetchMe: async () => bot }, emojis: { fetch: async () => new Collection() } },
    isTextBased: () => true,
    permissionsFor: () => permissions,
    messages: {
      fetch: async ({ limit, before }) => {
        const start = before ? messages.findIndex(message => message.id === before) + 1 : 0;
        return new Collection(messages.slice(start, start + limit).map(message => [message.id, message]));
      },
    },
    send: async payload => {
      const embed = payload.embeds[0].toJSON();
      events.push(['send', embed.title]);
      const message = addMessage({ marker: embed.footer.text });
      message.embeds = [embed];
      return message;
    },
  };
  const client = { user: bot, channels: { fetch: async () => channel } };
  return { client, channel, messages, events, scheduler, addMessage, permissions };
}

test('sunucudaki active_lux ve lux_logo emojileri durum kartında kullanılır', async () => {
  const f = fixture();
  const requestedExtensions = [];
  let fetchCount = 0;
  f.channel.guild.emojis.fetch = async () => { fetchCount++; return new Collection([
    ['1', { id: '123456789012345671', name: 'active_lux', available: true, animated: true }],
    ['2', { id: '123456789012345672', name: 'lux_logo', available: true, animated: false,
      imageURL: options => { requestedExtensions.push(options.extension); return 'https://cdn.discordapp.com/emojis/123456789012345672.png'; } }],
  ]); };
  const status = new SystemStatus(f.client, { scheduler: f.scheduler });
  await status.start();
  assert.equal(f.messages[0].embeds[0].description, '<a:active_lux:123456789012345671> Sistem başarıyla başlatıldı!');
  assert.equal(f.messages[0].embeds[0].author.icon_url, 'https://cdn.discordapp.com/emojis/123456789012345672.png');
  assert.deepEqual(requestedExtensions, ['png']);
  await status.publish('active');
  assert.match(f.messages[0].embeds[0].description, /^<a:active_lux:123456789012345671>/);
  await status.stop();
  assert.equal(f.messages[0].embeds[0].description, '🔴 Sistem kapatılıyor.');
  assert.equal(f.messages[0].embeds[0].author.icon_url, 'https://cdn.discordapp.com/emojis/123456789012345672.png');
  assert.equal(fetchCount, 2);
  assert.equal(f.messages.length, 1);
});

test('emoji listesi alınamazsa durum mesajı varsayılan simgeyle çalışmaya devam eder', async t => {
  const f = fixture();
  f.channel.guild.emojis.fetch = async () => { throw new Error('unavailable'); };
  t.mock.method(console, 'error', () => {});
  const status = new SystemStatus(f.client, { scheduler: f.scheduler });
  await status.start();
  assert.match(f.messages[0].embeds[0].description, /^🟢/);
  assert.equal(f.messages[0].embeds[0].author.name, 'LUX TECHNOLOGIES');
});

test('hareketli logo ve sabit aktif emojisi doğru biçimde kullanılır', async () => {
  const f = fixture();
  f.channel.guild.emojis.fetch = async () => new Collection([
    ['1', { id: '123456789012345671', name: 'active_lux', available: true, animated: false }],
    ['2', { id: '123456789012345672', name: 'lux_logo', available: true, animated: true,
      imageURL: options => `https://cdn.discordapp.com/emojis/123456789012345672.${options.extension}` }],
  ]);
  const status = new SystemStatus(f.client, { scheduler: f.scheduler });
  await status.start();
  assert.match(f.messages[0].embeds[0].description, /^<:active_lux:123456789012345671>/);
  assert.equal(f.messages[0].embeds[0].author.icon_url, 'https://cdn.discordapp.com/emojis/123456789012345672.gif');
});

test('emoji bilgileri beklenirken önceki durum kartı kanalda kalır', async () => {
  const f = fixture();
  const status = new SystemStatus(f.client, { scheduler: f.scheduler });
  await status.start();
  const old = f.messages[0];
  let release;
  let reached;
  const gate = new Promise(resolve => { release = resolve; });
  const fetching = new Promise(resolve => { reached = resolve; });
  f.channel.guild.emojis.fetch = async () => { reached(); await gate; return new Collection(); };
  const next = status.publish('active');
  await fetching;
  assert.equal(f.messages.includes(old), true);
  release();
  await next;
  assert.equal(f.messages.includes(old), false);
  assert.equal(f.messages.length, 1);
});

test('açılış geçmişteki yalnızca kendi durum kartlarını siler ve yeni kart gönderir', async () => {
  const f = fixture();
  const old = f.addMessage({ marker: STATUS_MARKER });
  const unrelated = f.addMessage();
  const otherBot = f.addMessage({ author: 'other', marker: STATUS_MARKER });
  for (let i = 0; i < 105; i++) f.addMessage({ author: 'person' });
  const status = new SystemStatus(f.client, { scheduler: f.scheduler });
  await status.start();
  assert.equal(f.scheduler.delay, INTERVAL_MS);
  assert.equal(f.messages.includes(old), false);
  assert.equal(f.messages.includes(unrelated), true);
  assert.equal(f.messages.includes(otherBot), true);
  assert.deepEqual(f.events.slice(-2), [['delete', old.id], ['send', 'AÇILIŞ']]);
  assert.equal(f.messages[0].embeds[0].fields[0].value, 'AKTİF');
});

test('15 dakikalık güncelleme ve kapanış önce eski kartı siler', async () => {
  const f = fixture();
  const status = new SystemStatus(f.client, { scheduler: f.scheduler });
  await status.start();
  const opening = f.messages[0];
  f.scheduler.callback();
  await status.queue;
  assert.equal(f.messages.includes(opening), false);
  assert.equal(f.messages[0].embeds[0].title, 'SİSTEM DURUMU');
  const active = f.messages[0];
  await status.stop();
  assert.equal(f.scheduler.cleared, 1);
  assert.equal(f.messages.includes(active), false);
  assert.equal(f.messages.length, 1);
  assert.equal(f.messages[0].embeds[0].title, 'KAPANIŞ');
  assert.equal(f.messages[0].embeds[0].fields[0].value, 'KAPATILIYOR');
});

test('yeni süreç önceki sürecin kartını bulup değiştirir', async () => {
  const f = fixture();
  const first = new SystemStatus(f.client, { scheduler: f.scheduler });
  await first.start();
  await first.stop();
  const old = f.messages[0];
  const next = new SystemStatus(f.client, { scheduler: f.scheduler });
  await next.start();
  assert.equal(f.messages.includes(old), false);
  assert.equal(f.messages.length, 1);
  assert.equal(f.messages[0].embeds[0].title, 'AÇILIŞ');
});

test('güncelleme sürerken kapanış istenirse son kart kapanış olarak kalır', async () => {
  const f = fixture();
  const status = new SystemStatus(f.client, { scheduler: f.scheduler });
  await status.start();
  const send = f.channel.send;
  let release;
  let reached;
  const gate = new Promise(resolve => { release = resolve; });
  const sending = new Promise(resolve => { reached = resolve; });
  f.channel.send = async payload => {
    if (payload.embeds[0].toJSON().title === 'SİSTEM DURUMU') { reached(); await gate; }
    return send(payload);
  };
  f.scheduler.callback();
  await sending;
  const stopping = status.stop();
  release();
  await stopping;
  assert.equal(f.messages.length, 1);
  assert.equal(f.messages[0].embeds[0].title, 'KAPANIŞ');
});

test('önceki kart elle silindiyse yeni kart yine gönderilir', async () => {
  const f = fixture();
  const status = new SystemStatus(f.client, { scheduler: f.scheduler });
  await status.start();
  await f.messages[0].delete();
  await status.publish('active');
  assert.equal(f.messages.length, 1);
  assert.equal(f.messages[0].embeds[0].title, 'SİSTEM DURUMU');
});

test('eski kart silinemezse ikinci kart gönderilmez, sonraki deneme toparlanır', async () => {
  const f = fixture();
  const old = f.addMessage({ marker: STATUS_MARKER });
  const remove = old.delete;
  old.delete = async () => { throw new Error('missing access'); };
  const status = new SystemStatus(f.client, { scheduler: f.scheduler });
  await assert.rejects(status.start(), /missing access/);
  assert.equal(f.messages.length, 1);
  old.delete = remove;
  await status.publish('active');
  assert.equal(f.messages.length, 1);
  assert.equal(f.messages[0].embeds[0].title, 'SİSTEM DURUMU');
});

test('geçmiş okuma yetkisi yoksa mevcut mesajlara dokunulmaz', async () => {
  const f = fixture();
  const old = f.addMessage({ marker: STATUS_MARKER });
  f.permissions.remove(PermissionFlagsBits.ReadMessageHistory);
  const status = new SystemStatus(f.client, { scheduler: f.scheduler });
  await assert.rejects(status.start(), /yetkileri gerekli/);
  assert.deepEqual(f.messages, [old]);
  assert.equal(f.events.length, 0);
});
