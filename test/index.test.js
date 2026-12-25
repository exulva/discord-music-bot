const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { Events, Partials, MessageFlags, GatewayIntentBits } = require('discord.js');

async function fixture({ content = true, failDetection = false, ensureRules } = {}) {
  const calls = []; let client; let options;
  class Client {
    constructor(opts) { options = opts; client = this; this.handlers = new Map(); this.user = { id: 'bot', tag: 'Bot' }; this.guilds = { cache: new Map([['existing', { id: 'existing' }]]) }; }
    once(event, fn) { this.on(event, fn); }
    on(event, fn) { if (!this.handlers.has(event)) this.handlers.set(event, []); this.handlers.get(event).push(fn); }
    async login() { calls.push('login'); }
    emit(event, ...args) { for (const fn of this.handlers.get(event) || []) fn(...args); }
  }
  const modules = {
    dotenv: { config() {} }, 'discord.js': { Client, Events, Partials, MessageFlags, GatewayIntentBits },
    './duyuru': { data: { name: 'duyuru' }, execute: async () => calls.push('duyuru') },
    './ticket': { data: { name: 'destek-paneli' }, claim: async () => calls.push('ticket-claim'), execute: async () => calls.push('ticket') },
    './moderation': { ensureRules: ensureRules ?? (async (guild, botId) => calls.push(['moderation', guild.id, botId])) },
    './lock': { data: { name: 'lock' }, execute: async () => calls.push('lock') },
    './welcome': { data: { name: 'hosgeldin-kur' }, execute: async () => calls.push('hosgeldin-kur'), send: async () => calls.push('welcome') },
    './greetings': { respond: async () => calls.push('greetings') },
    './notifications': { data: { name: 'notications-panel' }, messageData: { name: 'notications-mesaj' }, BUTTON: 'owo:', Notifications: class {
      async onMessage() { calls.push('owo-message'); }
      async execute() { calls.push('owo-panel'); }
      async configureMessage() { calls.push('owo-configure'); }
      async toggle() { calls.push('owo-toggle'); }
    } },
    './meisfur': { handle: async () => calls.push('meisfur') },
    './message-content': {
      detect: async () => { if (failDetection) throw new Error('unavailable'); return { content, intents: content ? [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent] : [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages] }; },
      intentsFromFlags: () => ({ content: false, intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages] }),
    },
    './giveaway': { Giveaways: class { async recover() { calls.push('recover'); } async create() { calls.push('giveaway'); } }, JOIN_PREFIX: 'join:' },
    './lifecycle': { installShutdown: () => ({ isStopping: () => false }) },
  };
  const source = fs.readFileSync(require.resolve('../src/index.js'), 'utf8');
  vm.runInNewContext(source, { require: name => { assert.ok(modules[name], name); return modules[name]; },
    process: { env: { DISCORD_TOKEN: 'test-token' }, exitCode: 0 }, console: { log() {}, warn() {}, error() {} }, Promise });
  await new Promise(resolve => setImmediate(resolve));
  return { client, options, calls };
}

test('başlangıçta ve yeni sunucuda filtreler kurulur; çekiliş, duyuru ve destek çalışır', async () => {
  const f = await fixture();
  assert.deepEqual(Array.from(f.options.intents), [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]);
  f.client.emit(Events.ClientReady, f.client);
  f.client.emit(Events.GuildCreate, { id: 'new' });
  f.client.emit(Events.GuildRoleUpdate, { guild: { id: 'updated' } });
  f.client.emit(Events.MessageCreate, {});
  f.client.emit(Events.GuildMemberAdd, {});
  for (const commandName of ['duyuru', 'destek-paneli', 'çekiliş', 'lock', 'hosgeldin-kur', 'notications-panel', 'notications-mesaj']) f.client.emit(Events.InteractionCreate, { isChatInputCommand: () => true, commandName });
  f.client.emit(Events.InteractionCreate, { isChatInputCommand: () => false, isStringSelectMenu: () => false, isModalSubmit: () => false, isUserSelectMenu: () => false, isButton: () => true, customId: 'owo:enabled' });
  await new Promise(resolve => setImmediate(resolve));
  for (const id of ['existing', 'new', 'updated']) assert.ok(f.calls.some(call => Array.isArray(call) && call[0] === 'moderation' && call[1] === id && call[2] === 'bot'));
  for (const expected of ['recover', 'ticket-claim', 'meisfur', 'duyuru', 'ticket', 'giveaway', 'lock', 'welcome', 'hosgeldin-kur', 'greetings', 'owo-message', 'owo-panel', 'owo-toggle', 'owo-configure']) assert.ok(f.calls.includes(expected), expected);
  assert.equal(f.client.handlers.has(Events.MessageDelete), false);
});

test('mesaj içeriği izni okunamazsa mevcut bot komutları temel izinlerle başlar', async () => {
  const f = await fixture({ failDetection: true });
  assert.deepEqual(Array.from(f.options.intents), [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]);
  assert.ok(f.calls.includes('login'));
});

test('aynı sunucudaki eşzamanlı rol değişiklikleri korumaları bir kez daha günceller', async () => {
  let release; let calls = 0;
  const f = await fixture({ ensureRules: async () => {
    calls++;
    if (calls === 1) await new Promise(resolve => { release = resolve; });
  } });
  const role = { guild: { id: 'guild' } };
  f.client.emit(Events.GuildRoleUpdate, role);
  for (let i = 0; i < 10; i++) f.client.emit(Events.GuildRoleCreate, role);
  assert.equal(calls, 1);
  release();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 2);
});
