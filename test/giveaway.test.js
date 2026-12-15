const test = require('node:test');
const assert = require('node:assert/strict');
const { ChannelType, Collection, PermissionFlagsBits, PermissionsBitField, MessageFlags } = require('discord.js');
const { Giveaways, parseDuration, JOIN_PREFIX, RECORD_PREFIX, STORE_TOPIC } = require('../src/giveaway');

const ID = {
  guild: '111111111111111111', bot: '222222222222222222', host: '333333333333333333',
  public: '444444444444444444', storage: '555555555555555555',
  a: '666666666666666666', b: '777777777777777777',
};
function fixture() {
  let sequence = 800000000000000000n;
  let now = 1000000000000;
  const nextId = () => String(++sequence);
  const bot = { id: ID.bot, permissions: new PermissionsBitField(PermissionFlagsBits.ManageChannels) };
  const full = new PermissionsBitField([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.EmbedLinks]);
  const scheduled = new Map();
  let timerId = 0;
  const scheduler = { setTimeout: (fn, delay) => { scheduled.set(++timerId, { fn, delay }); return timerId; }, clearTimeout: id => scheduled.delete(id) };
  function makeChannel(id, type, topic) {
    const messages = new Collection();
    return {
      id, type, topic, storedMessages: messages, permissionsFor: () => full,
      messages: { fetch: async arg => {
        if (typeof arg === 'string') { const result = messages.get(arg); if (!result) throw new Error('Unknown message'); return result; }
        const list = [...messages.values()].reverse();
        const start = arg.before ? list.findIndex(m => m.id === arg.before) + 1 : 0;
        return new Collection(list.slice(start, start + arg.limit).map(m => [m.id, m]));
      } },
      send: async payload => {
        const msg = { id: nextId(), author: { id: ID.bot }, content: payload.content || '', payload,
          edit: async next => { msg.content = next.content ?? msg.content; msg.payload = next; return msg; },
          delete: async () => { messages.delete(msg.id); },
        };
        messages.set(msg.id, msg);
        return msg;
      },
    };
  }
  const publicChannel = makeChannel(ID.public, ChannelType.GuildText, '');
  const channels = new Collection([[ID.public, publicChannel]]);
  const guild = { id: ID.guild, available: true, members: { fetchMe: async () => bot },
    emojis: { fetch: async () => new Collection([['emoji', { name: 'lux_cekilis', id: '999999999999999999', animated: true }]]) },
    channels: {
      fetch: async id => id ? channels.get(id) : channels,
      create: async options => { guild.createdOptions = options; const c = makeChannel(ID.storage, options.type, options.topic); channels.set(ID.storage, c); return c; },
    },
  };
  const client = { user: { id: ID.bot }, guilds: { cache: new Collection([[guild.id, guild]]) } };
  const service = () => new Giveaways(client, { now: () => now, pick: () => 0, scheduler });
  let prize = 'Discord Nitro';
  let duration = '10sn';
  let winnerCount = 1;
  const replies = [];
  const interaction = { guild, channel: publicChannel, user: { id: ID.host }, memberPermissions: new PermissionsBitField(PermissionFlagsBits.ManageMessages),
    inGuild: () => true, options: { getString: name => name === 'ödül' ? prize : duration, getInteger: () => winnerCount },
    deferReply: async () => {}, editReply: async text => { replies.push(text); }, reply: async p => { replies.push(p); },
  };
  const join = (userId, message) => ({ guild, user: { id: userId, bot: false }, inGuild: () => true,
    customId: message.payload.components[0].toJSON().components[0].custom_id, message, channelId: ID.public,
    deferReply: async () => {}, editReply: async text => { replies.push(text); }, reply: async p => { replies.push(p); },
  });
  return { client, guild, channels, publicChannel, scheduler, scheduled, service, interaction, join, replies,
    setNow: value => { now = value; }, setDuration: value => { duration = value; }, setPrize: value => { prize = value; }, setWinnerCount: value => { winnerCount = value; }, bot, full };
}

test('süre biçimi ve izin sınırları doğrulanır', () => {
  assert.equal(parseDuration('30sn'), 30000);
  assert.equal(parseDuration('1saat'), 3600000);
  assert.equal(parseDuration('10dk'), 600000);
  assert.equal(parseDuration('1gün'), 86400000);
  for (const value of ['9sn', '31gün', '0dk', '2 hafta', '999999999999999999999999gün']) assert.equal(parseDuration(value), null);
});

test('çekiliş özel kayıt kanalı, istenen emoji ve katılım düğmesiyle oluşturulur', async () => {
  const f = fixture(); const bot = f.service();
  await bot.create(f.interaction);
  assert.equal(f.guild.createdOptions.topic, STORE_TOPIC);
  assert.deepEqual(f.guild.createdOptions.permissionOverwrites[0].deny, [PermissionFlagsBits.ViewChannel]);
  const msg = f.publicChannel.storedMessages.last();
  const embed = msg.payload.embeds[0].toJSON();
  assert.match(embed.title, /<a:lux_cekilis:999999999999999999>/);
  assert.match(embed.description, /Discord Nitro/);
  assert.deepEqual(msg.payload.allowedMentions.parse, []);
  assert.match(msg.payload.components[0].toJSON().components[0].custom_id, /^lux-giveaway:join:/);
  assert.equal(f.replies.at(-1), 'Çekiliş başlatıldı!');
  assert.equal(f.scheduled.size, 1);
});

test('katılım kalıcıdır, eşzamanlı tekrarlar ve yabancı mesaj düğmeleri reddedilir', async () => {
  const f = fixture(); const bot = f.service(); await bot.create(f.interaction);
  const msg = f.publicChannel.storedMessages.last();
  await Promise.all([bot.join(f.join(ID.a, msg)), bot.join(f.join(ID.a, msg)), bot.join(f.join(ID.b, msg))]);
  const entries = [...f.channels.get(ID.storage).storedMessages.values()].filter(m => m.content.includes('"type":"entry"'));
  assert.equal(entries.length, 2);
  assert.ok(f.replies.includes('Bu çekilişe zaten katıldın.'));
  assert.match(msg.payload.embeds[0].toJSON().description, /Katılan:\*\* 2/);
  const other = f.join('888888888888888888', msg); other.channelId = '999999999999999998';
  await bot.join(other);
  assert.match(f.replies.at(-1), /bulunamadı/);
});

test('yeniden başlatmada katılımlar geri yüklenir ve süre dolunca kazanan yalnızca bir kez seçilir', async () => {
  const f = fixture(); const first = f.service(); await first.create(f.interaction);
  const msg = f.publicChannel.storedMessages.last();
  await first.join(f.join(ID.a, msg)); await first.join(f.join(ID.b, msg));
  const drawId = msg.payload.components[0].toJSON().components[0].custom_id.slice(JOIN_PREFIX.length);
  f.setNow(1000000011000);
  const restarted = f.service(); await restarted.recover();
  const draw = restarted.guilds.get(ID.guild).draws.get(drawId);
  assert.deepEqual([...draw.participants].sort(), [ID.a, ID.b].sort());
  await restarted.finish(f.guild, drawId);
  const result = msg.payload.embeds[0].toJSON();
  const saved = JSON.parse(draw.message.content.slice(RECORD_PREFIX.length));
  assert.equal(saved.phase, 'done');
  assert.equal(saved.winners.length, 1);
  assert.match(result.title, /Çekiliş Sonucu/);
  assert.match(result.description, new RegExp(saved.winners[0]));
  assert.equal(msg.payload.components[0].toJSON().components[0].disabled, true);
  await restarted.finish(f.guild, drawId);
  assert.deepEqual(JSON.parse(draw.message.content.slice(RECORD_PREFIX.length)).winners, saved.winners);
  await restarted.join(f.join('888888888888888888', msg));
  assert.match(f.replies.at(-1), /sona ermiş/);
});

test('sonuç mesajı düzenlenemezse seçilen kazanan yeniden seçilmeden tekrar denenir', async () => {
  const f = fixture(); const bot = f.service(); await bot.create(f.interaction);
  const msg = f.publicChannel.storedMessages.last(); await bot.join(f.join(ID.a, msg));
  const id = msg.payload.components[0].toJSON().components[0].custom_id.slice(JOIN_PREFIX.length);
  const edit = msg.edit; msg.edit = async () => { throw new Error('network'); };
  f.setNow(1000000011000);
  await assert.rejects(bot.finish(f.guild, id), /network/);
  const draw = bot.guilds.get(ID.guild).draws.get(id);
  assert.equal(draw.record.phase, 'ending');
  assert.deepEqual(draw.record.winners, [ID.a]);
  msg.edit = edit;
  await bot.finish(f.guild, id);
  assert.equal(draw.record.phase, 'done');
  assert.deepEqual(draw.record.winners, [ID.a]);
});

test('kayıt yanıtı kaybolursa tekrar katılım aynı üyeyi ikinci kez saymaz', async () => {
  const f = fixture(); const bot = f.service(); await bot.create(f.interaction);
  const msg = f.publicChannel.storedMessages.last(); const storage = f.channels.get(ID.storage);
  const send = storage.send; let first = true;
  storage.send = async payload => { const result = await send(payload); if (first) { first = false; throw new Error('response lost'); } return result; };
  const original = console.error; console.error = () => {};
  try { await bot.join(f.join(ID.a, msg)); await bot.join(f.join(ID.a, msg)); } finally { console.error = original; }
  assert.match(f.replies.at(-1), /zaten katıldın/);
  assert.equal([...storage.storedMessages.values()].filter(m => m.content.includes('"type":"entry"')).length, 1);
});

test('yetkisiz kullanım ve geçersiz süre özel yanıtla reddedilir', async () => {
  const f = fixture(); const bot = f.service();
  f.interaction.memberPermissions = new PermissionsBitField();
  await bot.create(f.interaction);
  assert.equal(f.replies.at(-1).flags, MessageFlags.Ephemeral);
  f.interaction.memberPermissions.add(PermissionFlagsBits.ManageMessages);
  f.setDuration('0dk'); await bot.create(f.interaction);
  assert.match(f.replies.at(-1).content, /geçerli süre/);
  assert.equal(f.publicChannel.storedMessages.size, 0);
});

test('zamanlayıcı yeterli katılımcı yokken mevcut katılımcıları birer kez kazanan yapar', async () => {
  const f = fixture(); const tasks = [];
  f.setWinnerCount(3);
  const bot = new Giveaways(f.client, { now: () => 1000000000000, pick: () => 0, scheduler: f.scheduler, track: work => tasks.push(work) });
  await bot.create(f.interaction);
  const msg = f.publicChannel.storedMessages.last(); await bot.join(f.join(ID.a, msg)); await bot.join(f.join(ID.b, msg));
  const id = msg.payload.components[0].toJSON().components[0].custom_id.slice(JOIN_PREFIX.length);
  const restart = new Giveaways(f.client, { now: () => 1000000011000, pick: () => 0, scheduler: f.scheduler, track: work => tasks.push(work) });
  await restart.recover();
  const expired = [...f.scheduled.values()].find(timer => timer.delay === 0);
  assert.ok(expired);
  expired.fn();
  await Promise.all(tasks);
  const draw = restart.guilds.get(ID.guild).draws.get(id);
  assert.equal(draw.record.phase, 'done');
  assert.deepEqual(new Set(draw.record.winners), new Set([ID.a, ID.b]));
  assert.equal(draw.record.winners.length, 2);
});

test('katılım olmayan çekiliş sonuçta açıkça belirtilir', async () => {
  const f = fixture(); const bot = f.service(); await bot.create(f.interaction);
  const msg = f.publicChannel.storedMessages.last();
  const id = msg.payload.components[0].toJSON().components[0].custom_id.slice(JOIN_PREFIX.length);
  f.setNow(1000000011000); await bot.finish(f.guild, id);
  assert.match(msg.payload.embeds[0].toJSON().description, /Yeterli katılım olmadı/);
});
