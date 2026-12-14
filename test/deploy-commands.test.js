const test = require('node:test');
const assert = require('node:assert/strict');
const { Routes } = require('discord.js');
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
  assert.deepEqual(calls[1][2].body.map(command => command.name), ['duyuru', 'destek-paneli', 'link-engel', 'küfür-engel']);
});

test('verilen uygulama ve sunucu kimlikleri kullanılarak sunucuya kayıt yapılır', async () => {
  let target;
  const rest = {
    get: async () => assert.fail('Uygulama kimliği yeniden alınmamalı'),
    put: async route => { target = route; },
  };
  await deployCommands({ token: 'test-token', clientId: '123', guildId: '456' }, rest);
  assert.equal(target, Routes.applicationGuildCommands('123', '456'));
});

test('token olmadan kayıt başlatılmaz', async () => {
  await assert.rejects(deployCommands({}, {}), /DISCORD_TOKEN/);
});
