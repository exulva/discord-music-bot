const test = require('node:test');
const assert = require('node:assert/strict');
const { Collection, ChannelType, PermissionFlagsBits: P, PermissionsBitField } = require('discord.js');
const welcome = require('../src/welcome');

function fixture() {
  const channels = new Collection();
  const target = { id: '222222222222222222', type: ChannelType.GuildText,
    permissionsFor: () => new PermissionsBitField([P.ViewChannel, P.SendMessages, P.EmbedLinks]),
    send: async message => sent.push(message) };
  const sent = [], replies = [];
  channels.set(target.id, target);
  const guild = {
    id: '111111111111111111', memberCount: 42,
    members: { fetchMe: async () => ({ id: '333333333333333333' }) },
    emojis: { fetch: async () => new Collection() },
    channels: {
      fetch: async id => id ? channels.get(id) : channels,
      create: async options => {
        const channel = { ...options, id: '444444444444444444',
          setTopic: async topic => { channel.topic = topic; } };
        channels.set(channel.id, channel);
        return channel;
      },
    },
  };
  const interaction = { guild, inGuild: () => true, memberPermissions: new PermissionsBitField(P.ManageGuild),
    user: { id: '555555555555555555' },
    options: { getChannel: () => target }, reply: async value => replies.push(value),
    deferReply: async () => {}, editReply: async value => replies.push(value) };
  return { guild, interaction, target, sent, replies, channels };
}

test('yetkili kanal seçer, kayıt yeniden başlatmadan sonra okunur ve yeni üye için mesaj gönderilir', async () => {
  const f = fixture();
  await welcome.execute(f.interaction);
  assert.equal(f.channels.size, 2);
  const setting = f.channels.get('444444444444444444');
  assert.equal(setting.permissionOverwrites[0].deny[0], P.ViewChannel);
  f.guild.emojis.fetch = async () => new Collection([
    ['1', { id: '123456789012345678', name: 'ayick', animated: false, available: true }],
    ['2', { id: '123456789012345679', name: 'mutlu_meis', animated: true, available: true }],
    ['3', { id: '123456789012345680', name: 'ayıcık', animated: false, available: true }],
  ]);
  await welcome.send({ guild: f.guild, id: '555555555555555555' });
  assert.equal(f.sent[0].content, undefined);
  assert.equal(f.sent[0].embeds[0].toJSON().description, '# Hoş Geldin, <@555555555555555555>!\n\n<:ayick:123456789012345678> Meisfur sunucusuna hoş geldin!\n\n<a:mutlu_meis:123456789012345679> Aramıza katıldığın için mutluyuz. Kurallara göz atmayı ve kendini tanıtmayı unutma.\n\n**Seninle burada güzel anılar biriktirmek dileğiyle.**\n\nÜye sayımız: 42');
  assert.deepEqual(f.sent[0].allowedMentions, { parse: [] });
});

test('kanal değiştirildiğinde yeni üye yalnızca yeni kanala gider', async () => {
  const f = fixture();
  await welcome.execute(f.interaction);
  const next = { ...f.target, id: '666666666666666666' };
  f.channels.set(next.id, next);
  f.interaction.options.getChannel = () => next;
  await welcome.execute(f.interaction);
  assert.equal(f.channels.size, 3);
  assert.equal(f.channels.get('444444444444444444').topic, 'lux-welcome:v1:666666666666666666');
});

test('yetkisiz kişi veya erişilemeyen kanal ayarları değiştiremez', async () => {
  const f = fixture();
  f.interaction.memberPermissions = new PermissionsBitField();
  await welcome.execute(f.interaction);
  assert.equal(f.channels.size, 1);
  f.interaction.memberPermissions = new PermissionsBitField(P.ManageGuild);
  f.target.permissionsFor = () => new PermissionsBitField([P.ViewChannel, P.SendMessages]);
  await welcome.execute(f.interaction);
  assert.equal(f.channels.size, 1);
  assert.match(f.replies[1], /bağlantı yerleştirme/);
});

test('emoji eksikse yedek emoji kullanılır, kapalı intent hakkında yönetici bilgilendirilir', async () => {
  const f = fixture();
  await welcome.execute(f.interaction, false);
  assert.match(f.replies[0], /Server Members Intent/);
  await welcome.send({ guild: f.guild, id: '555555555555555555' });
  assert.match(f.sent[0].embeds[0].toJSON().description, /🧸 Meisfur/);
  assert.match(f.sent[0].embeds[0].toJSON().description, /😊 Aramıza/);
});

test('ayar yoksa üye katıldığında mesaj gönderilmez', async () => {
  const f = fixture();
  await welcome.send({ guild: f.guild, id: '555555555555555555' });
  assert.equal(f.sent.length, 0);
});

test('yetkili deneme komutu tek mesajı kayıtlı kanala kendi adıyla gönderir', async () => {
  const f = fixture();
  await welcome.execute(f.interaction);
  f.replies.length = 0;
  await welcome.test(f.interaction);
  assert.equal(f.sent.length, 1);
  assert.equal(f.sent[0].content, undefined);
  assert.deepEqual(f.sent[0].allowedMentions, { parse: [] });
  assert.match(f.sent[0].embeds[0].toJSON().description, /^# Hoş Geldin, <@555555555555555555>!/);
  assert.equal(f.replies[0], 'Deneme mesajı gönderildi.');
});

test('deneme yetkisizse veya kanal ayarlı değilse mesaj gönderilmez', async () => {
  const f = fixture();
  f.interaction.memberPermissions = new PermissionsBitField();
  await welcome.test(f.interaction);
  assert.equal(f.sent.length, 0);
  f.interaction.memberPermissions = new PermissionsBitField(P.ManageGuild);
  await welcome.test(f.interaction);
  assert.equal(f.sent.length, 0);
  assert.match(f.replies[1], /kanalı bulunamadı/);
});
