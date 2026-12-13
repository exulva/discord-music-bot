const test = require('node:test');
const assert = require('node:assert/strict');
const { ChannelType, MessageFlags, PermissionFlagsBits, PermissionsBitField } = require('discord.js');
const { data, execute } = require('../src/duyuru');

const normalPermissions = [
  PermissionFlagsBits.ViewChannel,
  PermissionFlagsBits.ManageMessages,
  PermissionFlagsBits.SendMessages,
  PermissionFlagsBits.EmbedLinks,
];

function fixture({ everyone = false, userPermissions = normalPermissions, botPermissions = normalPermissions, type = ChannelType.GuildText, message = 'Sunucu güncellendi.', title = 'Duyuru', inGuild = true } = {}) {
  const sent = [];
  const replies = [];
  const channel = {
    id: '123', type,
    permissionsFor: member => new PermissionsBitField(member === 'member' ? userPermissions : botPermissions),
    send: async payload => sent.push(payload),
    toString: () => '<#123>',
  };
  const interaction = {
    inGuild: () => inGuild,
    channelId: channel.id,
    user: { id: '456' },
    guild: {
      channels: { fetch: async () => channel },
      members: { fetch: async () => 'member', fetchMe: async () => 'bot' },
    },
    options: {
      getChannel: () => null,
      getBoolean: () => everyone,
      getString: name => name === 'baslik' ? title : message,
    },
    deferReply: async options => replies.push(options),
    reply: async options => replies.push(options),
    editReply: async text => replies.push(text),
  };
  return { interaction, sent, replies };
}

test('komut gerekli alanları ve varsayılan yönetim yetkisini tanımlar', () => {
  const command = data.toJSON();
  assert.equal(command.name, 'duyuru');
  assert.equal(command.default_member_permissions, String(PermissionFlagsBits.ManageMessages));
  assert.deepEqual(command.options.map(option => [option.name, !!option.required]), [
    ['baslik', true], ['mesaj', true], ['herkes', false], ['kanal', false],
  ]);
});

test('duyuru embed olarak gönderilir ve metindeki etiketler bildirim oluşturmaz', async () => {
  const { interaction, sent, replies } = fixture({ message: '@everyone <@123> <@&456> merhaba' });
  await execute(interaction);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].content, undefined);
  assert.deepEqual(sent[0].allowedMentions, { parse: [] });
  assert.equal(sent[0].embeds[0].toJSON().description, '@everyone <@123> <@&456> merhaba');
  assert.equal(replies[0].flags, MessageFlags.Ephemeral);
  assert.match(replies[1], /gönderildi/);
});

test('herkes seçeneği hem embedde görünür hem de mesajda bildirimi tetikler', async () => {
  const permissions = [...normalPermissions, PermissionFlagsBits.MentionEveryone];
  const { interaction, sent } = fixture({ everyone: true, userPermissions: permissions, botPermissions: permissions });
  await execute(interaction);
  assert.equal(sent[0].content, '@everyone');
  assert.match(sent[0].embeds[0].toJSON().description, /^@everyone\n\n/);
  assert.deepEqual(sent[0].allowedMentions, { parse: ['everyone'] });
});

test('herkes bildirimi için hem kullanıcının hem botun yetkisi gerekir', async () => {
  const withMention = [...normalPermissions, PermissionFlagsBits.MentionEveryone];
  for (const [userPermissions, botPermissions] of [[normalPermissions, withMention], [withMention, normalPermissions]]) {
    const { interaction, sent, replies } = fixture({ everyone: true, userPermissions, botPermissions });
    await execute(interaction);
    assert.equal(sent.length, 0);
    assert.match(replies[1], /hem sizin hem de botun/);
  }
});

test('hedef kanalın kullanıcı ve bot yetkileri kontrol edilir', async () => {
  for (const settings of [
    { userPermissions: [PermissionFlagsBits.ManageMessages] },
    { botPermissions: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
  ]) {
    const { interaction, sent, replies } = fixture(settings);
    await execute(interaction);
    assert.equal(sent.length, 0);
    assert.match(replies[1], /yetki/);
  }
});

test('seçilen kanalın yetkileri kullanılır ve duyuru o kanala gönderilir', async () => {
  const { interaction, sent } = fixture();
  interaction.options.getChannel = () => ({ id: 'target' });
  const fetchChannel = interaction.guild.channels.fetch;
  interaction.guild.channels.fetch = async id => {
    assert.equal(id, 'target');
    return fetchChannel(id);
  };
  await execute(interaction);
  assert.equal(sent.length, 1);
});

test('boş duyurular, desteklenmeyen kanallar ve özel mesajlar reddedilir', async () => {
  for (const settings of [{ message: '  ' }, { title: '  ' }, { type: ChannelType.PublicThread }, { inGuild: false }]) {
    const { interaction, sent } = fixture(settings);
    await execute(interaction);
    assert.equal(sent.length, 0);
  }
});
