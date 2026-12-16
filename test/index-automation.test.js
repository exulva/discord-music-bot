const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const { Events, Partials, MessageFlags, GatewayIntentBits } = require('discord.js');

async function startStub({ failDetection = false } = {}) {
  const calls = []; let client; let options;
  const features = { members: true, content: true, intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers, GatewayIntentBits.MessageContent] };
  const base = { members: false, content: false, intents: [GatewayIntentBits.Guilds] };
  class Client {
    constructor(opts) { options = opts; client = this; this.handlers = new Map(); this.user = { id: 'bot', tag: 'Bot' }; this.guilds = { cache: new Map() }; }
    once(event, fn) { this.on(event, fn); }
    on(event, fn) { if (!this.handlers.has(event)) this.handlers.set(event, []); this.handlers.get(event).push(fn); }
    async login() { calls.push('login'); }
    emit(event, ...args) { for (const fn of this.handlers.get(event) || []) fn(...args); }
  }
  class Automations {
    constructor(c, opts) { calls.push(['capabilities', opts.members, opts.content]); }
    async recover() { calls.push('recover'); }
    async onMemberAdd() { calls.push('member-add'); }
    async onMessage() { calls.push('auto-message'); }
    async onMessageDelete() { calls.push('message-delete'); }
    async onMemberUpdate() { calls.push('member-update'); }
    async onChannel(channel, created) { calls.push(created ? 'channel-create' : 'channel-delete'); }
    async execute() { calls.push('command'); }
  }
  const modules = {
    dotenv: { config() {} }, 'discord.js': { Client, Events, Partials, MessageFlags },
    './duyuru': { data: { name: 'duyuru' } },
    './ticket': { data: { name: 'destek-paneli' }, claim: async () => calls.push('ticket-claim') },
    './moderation': { definitions: {}, syncRoles: async () => {} },
    './enforcement': {}, './automations': { Automations, kinds: { otorol: {} } },
    './management': { specs: { 'sil': {} }, execute: async () => calls.push('management-command') },
    './automation-intents': { detect: async () => { if (failDetection) throw new Error('unavailable'); return features; }, fromFlags: () => base },
    './giveaway': { Giveaways: class { async recover() {} }, JOIN_PREFIX: 'join:' },
    './system-status': { SystemStatus: class { async start() {} } },
    './lifecycle': { installShutdown: () => ({ isStopping: () => false }) },
  };
  const source = fs.readFileSync(require.resolve('../src/index.js'), 'utf8');
  vm.runInNewContext(source, { require: name => { assert.ok(modules[name], name); return modules[name]; },
    process: { env: { DISCORD_TOKEN: 'test-token' }, exitCode: 0 }, console: { log() {}, warn() {}, error() {} }, Promise });
  await new Promise(resolve => setImmediate(resolve));
  return { client, options, calls, features, base };
}

test('bot başlangıcı etkin intentleri kullanır ve olaylarla komutu otomasyonlara bağlar', async () => {
  const f = await startStub();
  assert.deepEqual(f.options.intents, f.features.intents);
  assert.ok(f.options.partials.includes(Partials.Message));
  f.client.emit(Events.ClientReady, f.client);
  f.client.emit(Events.GuildMemberAdd, {});
  f.client.emit(Events.GuildMemberUpdate, {}, {});
  f.client.emit(Events.ChannelCreate, {});
  f.client.emit(Events.ChannelDelete, {});
  f.client.emit(Events.MessageDelete, {});
  f.client.emit(Events.MessageCreate, {});
  f.client.emit(Events.InteractionCreate, { isChatInputCommand: () => true, commandName: 'otorol' });
  f.client.emit(Events.InteractionCreate, { isChatInputCommand: () => true, commandName: 'sil' });
  await new Promise(resolve => setImmediate(resolve));
  for (const expected of ['recover', 'member-add', 'member-update', 'channel-create', 'channel-delete', 'message-delete', 'auto-message', 'ticket-claim', 'command', 'management-command']) assert.ok(f.calls.includes(expected), expected);
});

test('Discord uygulama bayrakları okunamazsa bot temel intentlerle giriş yapar', async () => {
  const f = await startStub({ failDetection: true });
  assert.deepEqual(f.options.intents, f.base.intents);
  assert.ok(f.calls.includes('login'));
  assert.ok(f.calls.some(x => Array.isArray(x) && x[0] === 'capabilities' && x[1] === false && x[2] === false));
});
