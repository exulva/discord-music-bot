const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { Events, Partials, MessageFlags, GatewayIntentBits } = require('discord.js');

async function fixture() {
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
    './moderation': { ensureRules: async (guild, botId) => calls.push(['moderation', guild.id, botId]) },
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
  assert.deepEqual(Array.from(f.options.intents), [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]);
  f.client.emit(Events.ClientReady, f.client);
  f.client.emit(Events.GuildCreate, { id: 'new' });
  f.client.emit(Events.GuildRoleUpdate, { guild: { id: 'updated' } });
  f.client.emit(Events.MessageCreate, {});
  for (const commandName of ['duyuru', 'destek-paneli', 'çekiliş']) f.client.emit(Events.InteractionCreate, { isChatInputCommand: () => true, commandName });
  await new Promise(resolve => setImmediate(resolve));
  for (const id of ['existing', 'new', 'updated']) assert.ok(f.calls.some(call => Array.isArray(call) && call[0] === 'moderation' && call[1] === id && call[2] === 'bot'));
  for (const expected of ['recover', 'ticket-claim', 'duyuru', 'ticket', 'giveaway']) assert.ok(f.calls.includes(expected), expected);
  assert.equal(f.client.handlers.has(Events.MessageDelete), false);
});
