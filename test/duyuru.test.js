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

function fixture({ everyone = false, userPermissions = normalPermissions, botPermissions = normalPermissions, type = ChannelType.GuildText, message = 'Sunucu güncellendi.', title = 'Duyuru', inGuild = true, roleId = '789', roleName = 'Yönetici' } = {}) {
  const sent = [];
  const replies = [];
  const member = { roles: { highest: { id: roleId, name: roleName } } };
  const channel = {
    id: '123', type,
    permissionsFor: target => new PermissionsBitField(target === member ? userPermissions : botPermissions),
    send: async payload => sent.push(payload),
    toString: () => '<#123>',
  };
  const interaction = {
    inGuild: () => inGuild,
    channelId: channel.id,
    user: { id: '456', username: 'duyuru-yetkilisi' },
    guild: {
      id: '999',
      channels: { fetch: async () => channel },
      members: { fetch: async () => member, fetchMe: async () => 'bot' },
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

test('duyuru başlık, ayraç ve yazar ile gönderilir; etiketler bildirim oluşturmaz', async () => {
  const { interaction, sent, replies } = fixture({ message: '@here <@123> <@&456> merhaba' });
  await execute(interaction);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].content, undefined);
  assert.deepEqual(sent[0].allowedMentions, { parse: [] });
  assert.equal(sent[0].flags, MessageFlags.IsComponentsV2);
  const components = sent[0].components[0].toJSON().components;
  assert.equal(components[0].content, '# <a:emoji_2:1581604523812585482> Duyuru');
  assert.equal(components[1].type, 14);
  assert.equal(components[2].content, '**@here <@123> <@&456> merhaba**');
  assert.equal(components[3].type, 14);
  assert.equal(components[4].content, '• <@456> (@duyuru-yetkilisi) | Yönetici');
  assert.equal(replies[0].flags, MessageFlags.Ephemeral);
  assert.match(replies[1], /gönderildi/);
});

test('herkes seçeneği kartta görünür ve bildirim için izin verir', async () => {
  const permissions = [...normalPermissions, PermissionFlagsBits.MentionEveryone];
  const { interaction, sent } = fixture({ everyone: true, userPermissions: permissions, botPermissions: permissions });
  await execute(interaction);
  assert.equal(sent[0].content, undefined);
  assert.match(sent[0].components[0].toJSON().components[2].content, /\n\n@everyone$/);
  assert.deepEqual(sent[0].allowedMentions, { parse: ['everyone'] });
});

test('metne yazılan everyone etiketini korur ve izinsiz here etiketini engeller', async () => {
  const permissions = [...normalPermissions, PermissionFlagsBits.MentionEveryone];
  const { interaction, sent } = fixture({ title: '@here başlık', message: '@everyone ve @here', userPermissions: permissions, botPermissions: permissions });
  await execute(interaction);
  const components = sent[0].components[0].toJSON().components;
  assert.equal(components[0].content, '# <a:emoji_2:1581604523812585482> @\u200bhere başlık');
  assert.equal(components[2].content, '**@everyone ve @\u200bhere**');
  assert.deepEqual(sent[0].allowedMentions, { parse: ['everyone'] });
});

test('başlığa yazılan etiketi de algılar ve seçenek açıkken ikinci etiket eklemez', async () => {
  const permissions = [...normalPermissions, PermissionFlagsBits.MentionEveryone];
  const { interaction, sent } = fixture({ everyone: true, title: '@everyone duyuru', userPermissions: permissions, botPermissions: permissions });
  await execute(interaction);
  const components = sent[0].components[0].toJSON().components;
  assert.equal(components[0].content, '# <a:emoji_2:1581604523812585482> @everyone duyuru');
  assert.equal(components[2].content, '**Sunucu güncellendi.**');
  assert.deepEqual(sent[0].allowedMentions, { parse: ['everyone'] });
});

test('herkes rolü dipnotta yer almaz ve rol adındaki etiketler bildirim oluşturmaz', async () => {
  const permissions = [...normalPermissions, PermissionFlagsBits.MentionEveryone];
  const defaultRole = fixture({ roleId: '999', roleName: '@everyone', everyone: true, userPermissions: permissions, botPermissions: permissions });
  await execute(defaultRole.interaction);
  assert.equal(defaultRole.sent[0].components[0].toJSON().components[4].content, '• <@456> (@duyuru-yetkilisi)');

  const namedRole = fixture({ roleName: '@here Yetkili', everyone: true, userPermissions: permissions, botPermissions: permissions });
  await execute(namedRole.interaction);
  assert.equal(namedRole.sent[0].components[0].toJSON().components[4].content, '• <@456> (@duyuru-yetkilisi) | @\u200bhere Yetkili');
});

test('en uzun mesajlar için embed kullanılarak mevcut uzunluk sınırı korunur', async () => {
  const permissions = [...normalPermissions, PermissionFlagsBits.MentionEveryone];
  const { interaction, sent } = fixture({ message: 'a'.repeat(4000), everyone: true, userPermissions: permissions, botPermissions: permissions });
  await execute(interaction);
  assert.equal(sent[0].content, '@everyone');
  assert.equal(sent[0].embeds[0].toJSON().description, 'a'.repeat(4000) + '\n\n@everyone');
});

test('uzun metindeki elle yazılmış everyone etiketi embed yedeğinde de bildirilir', async () => {
  const permissions = [...normalPermissions, PermissionFlagsBits.MentionEveryone];
  const message = `${'a'.repeat(3980)} @everyone`;
  const { interaction, sent } = fixture({ message, userPermissions: permissions, botPermissions: permissions });
  await execute(interaction);
  assert.equal(sent[0].content, '@everyone');
  assert.equal(sent[0].embeds[0].toJSON().description, message);
  assert.deepEqual(sent[0].allowedMentions, { parse: ['everyone'] });
});

test('herkes bildirimi için hem kullanıcının hem botun yetkisi gerekir', async () => {
  const withMention = [...normalPermissions, PermissionFlagsBits.MentionEveryone];
  for (const [userPermissions, botPermissions] of [[normalPermissions, withMention], [withMention, normalPermissions]]) {
    for (const mention of [{ everyone: true }, { message: '@everyone merhaba' }, { title: '@everyone duyuru' }]) {
      const { interaction, sent, replies } = fixture({ ...mention, userPermissions, botPermissions });
      await execute(interaction);
      assert.equal(sent.length, 0);
      assert.match(replies[1], /hem sizin hem de botun/);
    }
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
