const test = require('node:test');
const assert = require('node:assert/strict');
const { Routes, InteractionContextType } = require('discord.js');
const { deployCommands } = require('../src/deploy-commands');

test('uygulama kimliği verilmediğinde Discord üzerinden alınıp komut kaydedilir', async () => {
  const calls = [];
  const rest = {
    get: async route => { calls.push(['get', route]); return { id: '123' }; },
    put: async (route, options) => { calls.push(['put', route, options]); },
  };
  await deployCommands({ token: 'test-token' }, rest);
  assert.equal(calls[0][1], Routes.currentApplication());
  assert.equal(calls[1][1], Routes.applicationCommands('123'));
  const body = calls[1][2].body;
  assert.deepEqual(body.map(command => command.name), ['duyuru', 'destek-paneli', 'çekiliş', 'link-engel', 'küfür-engel', 'otorol', 'hoşgeldin', 'sayaç', 'log-kanalı', 'otomatik-cevap', 'blacklist', 'lock', 'unlock', 'sustur', 'sil', 'yavaş-mod', 'rol-ver', 'rol-al', 'kullanıcı-bilgi']);
  for (const command of body.slice(-9)) assert.deepEqual(command.contexts, [InteractionContextType.Guild]);
});

test('verilen uygulama ve sunucu kimlikleri kullanılarak sunucuya kayıt yapılır', async () => {
  let target;
  let body;
  const rest = {
    get: async () => assert.fail('Uygulama kimliği yeniden alınmamalı'),
    put: async (route, options) => { target = route; body = options.body; },
  };
  await deployCommands({ token: 'test-token', clientId: '123', guildId: '456' }, rest);
  assert.equal(target, Routes.applicationGuildCommands('123', '456'));
  for (const command of body) assert.equal(Object.hasOwn(command, 'contexts'), false);
});

test('token olmadan kayıt başlatılmaz', async () => {
  await assert.rejects(deployCommands({}, {}), /DISCORD_TOKEN/);
});
