const test = require('node:test');
const assert = require('node:assert/strict');
const { ApplicationFlags, GatewayIntentBits, Routes } = require('discord.js');
const { detect, intentsFromFlags } = require('../src/message-content');

test('mesaj içeriği yalnızca Discord uygulamasında izin verilmişse etkinleştirilir', async () => {
  const none = intentsFromFlags();
  assert.equal(none.content, false);
  assert.deepEqual(none.intents, [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]);
  for (const flags of [ApplicationFlags.GatewayMessageContent, ApplicationFlags.GatewayMessageContentLimited]) {
    const options = await detect('test', { get: async route => { assert.equal(route, Routes.currentApplication()); return { flags }; } });
    assert.equal(options.content, true);
    assert.ok(options.intents.includes(GatewayIntentBits.MessageContent));
  }
});

test('üye katılımı intenti yalnızca Discord uygulamasında izin verilmişse etkinleştirilir', () => {
  assert.equal(intentsFromFlags().members, false);
  for (const flag of [ApplicationFlags.GatewayGuildMembers, ApplicationFlags.GatewayGuildMembersLimited]) {
    const options = intentsFromFlags(flag);
    assert.equal(options.members, true);
    assert.ok(options.intents.includes(GatewayIntentBits.GuildMembers));
  }
});
