const test = require('node:test');
const assert = require('node:assert/strict');
const { respond } = require('../src/greetings');

test('selam çeşitlerine yalnızca düz as mesajı gönderilir', async () => {
  for (const content of ['Sa', 'sa', 'SELAM', 'selamün aleyküm', 'SELAMÜN ALEYKÜM', 'selamun aleykum', '  Selamun   Aleykum  ']) {
    const messages = [];
    await respond({ guild: {}, author: { bot: false }, content, channel: { send: async payload => messages.push(payload) } });
    assert.deepEqual(messages, [{ content: 'as', allowedMentions: { parse: [] } }], content);
  }
});

test('diğer mesajlar, botlar, webhooklar ve özel mesajlar cevaplanmaz', async () => {
  let sends = 0;
  const message = { guild: {}, author: { bot: false }, content: 'sa', channel: { send: async () => sends++ } };
  for (const override of [{ content: 'sana merhaba' }, { content: 'selam herkese' }, { content: '' },
    { author: { bot: true } }, { webhookId: 'hook' }, { guild: null }]) {
    await respond({ ...message, ...override });
  }
  assert.equal(sends, 0);
});
