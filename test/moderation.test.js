const test = require('node:test');
const assert = require('node:assert/strict');
const { Collection, PermissionsBitField, PermissionFlagsBits, AutoModerationRuleTriggerType, AutoModerationActionType } = require('discord.js');
const mod = require('../src/moderation');

function fixture() {
  const rules = new Collection();
  let seq = 0;
  const roles = new Collection([
    ['guild', { id: 'guild', permissions: new PermissionsBitField() }],
    ['staff', { id: 'staff', permissions: new PermissionsBitField(PermissionFlagsBits.ManageMessages) }],
    ['user', { id: 'user', permissions: new PermissionsBitField() }],
  ]);
  const guild = {
    id: 'guild', roles: { fetch: async () => roles },
    members: { fetchMe: async () => ({ permissions: new PermissionsBitField(PermissionFlagsBits.ManageGuild) }) },
    autoModerationRules: {
      fetch: async () => rules,
      create: async options => {
        const id = String(++seq);
        const rule = { id, creatorId: 'bot', ...options, exemptRoles: new Collection(options.exemptRoles.map(id => [id, roles.get(id)])) };
        rules.set(id, rule);
        return rule;
      },
      edit: async (id, options) => {
        const rule = rules.get(id);
        Object.assign(rule, options);
        if (options.exemptRoles) rule.exemptRoles = new Collection(options.exemptRoles.map(id => [id, roles.get(id)]));
        return rule;
      },
    },
  };
  return { guild, rules, roles };
}
function matches(patterns, value) {
  return patterns.some(pattern => new RegExp(pattern.replace(/^\(\?i\)/, ''), 'iu').test(value));
}

test('bağlantı filtresi adresleri, davetleri ve IP adreslerini yakalar', () => {
  for (const link of ['https://ornek.com/a', 'www.ornek.com', 'discord.gg/abcdef', 'ornek.com.tr/yol', 'http://localhost:1234', '192.168.1.1', 'HTTP://ABC.ORG', 'örnek.şirket', 'пример.рф', '例子.中国', 'https://a.co', 'ftp://foo']) {
    assert.equal(matches(mod.LINK_PATTERNS, link), true, link);
  }
  for (const text of ['Merhaba nasılsın?', 'Bu sayı 3.14', 'sürüm v1.2', 'ornek nokta com']) {
    assert.equal(matches(mod.LINK_PATTERNS, text), false, text);
  }
});

test('küfür listesi ve ayrılmış kısaltmalar filtrelenir', () => {
  for (const word of ['amk', 'aq', 'oç', 'orospu*', 'siktir*', 'yarrak*', 'pezevenk*', 'amına*']) assert.ok(mod.PROFANITY_WORDS.includes(word));
  for (const text of ['a.m.k', 'A M K', 'o.ç', 'a_q', 'o-Ç', 'a.m.q', 'a/m/k', 'a💢m💢k']) assert.ok(matches(mod.PROFANITY_PATTERNS, text), text);
  for (const text of ['tamam', 'sokak', 'selamlar', 'koç', 'büyük']) assert.equal(matches(mod.PROFANITY_PATTERNS, text), false, text);
});

test('mevcut devre dışı kural otomatik etkinleştirilir ve çoğaltılmaz', async () => {
  const { guild, rules } = fixture();
  const definition = mod.definitions['link-engel'];
  await mod.setRule(guild, 'bot', definition);
  const rule = rules.first();
  assert.equal(rules.size, 1);
  assert.equal(rule.enabled, true);
  assert.equal(rule.triggerType, AutoModerationRuleTriggerType.Keyword);
  assert.equal(rule.actions[0].type, AutoModerationActionType.BlockMessage);
  assert.deepEqual([...rule.exemptRoles.keys()], ['staff']);
  rule.enabled = false;
  assert.equal(rule.enabled, false);
  await mod.setRule(guild, 'bot', definition);
  assert.equal(rule.enabled, true);
  assert.equal(rules.size, 1);
});

test('eşzamanlı açma istekleri aynı kuralı oluşturur', async () => {
  const { guild, rules } = fixture();
  const definition = mod.definitions['küfür-engel'];
  await Promise.all([mod.setRule(guild, 'bot', definition), mod.setRule(guild, 'bot', definition)]);
  assert.equal(rules.size, 1);
});

test('kurallar hazırsa tekrar kurulum değişiklik yapmaz', async () => {
  const { guild, rules } = fixture();
  await mod.ensureRules(guild, 'bot');
  let edits = 0;
  const edit = guild.autoModerationRules.edit;
  guild.autoModerationRules.edit = async (...args) => { edits++; return edit(...args); };
  await mod.ensureRules(guild, 'bot');
  assert.equal(rules.size, 2);
  assert.equal(edits, 0);
});

test('başka bir botun kuralına dokunulmaz', async () => {
  const { guild, rules } = fixture();
  rules.set('foreign', { id: 'foreign', creatorId: 'other', name: mod.definitions['link-engel'].ruleName, triggerType: AutoModerationRuleTriggerType.Keyword, enabled: true });
  await mod.setRule(guild, 'bot', mod.definitions['link-engel']);
  assert.equal(rules.get('foreign').enabled, true);
  assert.equal(rules.size, 2);
});

test('rol yetkileri değişince her iki kuralın muafiyetleri güncellenir', async () => {
  const { guild, rules, roles } = fixture();
  await mod.ensureRules(guild, 'bot');
  roles.get('user').permissions.add(PermissionFlagsBits.ManageMessages);
  roles.get('staff').permissions.remove(PermissionFlagsBits.ManageMessages);
  await mod.ensureRules(guild, 'bot');
  for (const rule of rules.values()) assert.deepEqual([...rule.exemptRoles.keys()], ['user']);
});

test('20 muaf rol sınırı aşılırsa koruma eksik muafiyetle açılmaz', async () => {
  const { guild, rules, roles } = fixture();
  for (let i = 0; i < 20; i++) roles.set(String(i), { id: String(i), permissions: new PermissionsBitField(PermissionFlagsBits.ManageMessages) });
  await assert.rejects(mod.setRule(guild, 'bot', mod.definitions['link-engel']), /20 muaf role/);
  assert.equal(rules.size, 0);
});

test('botun yetkisi yoksa otomatik kural kurulmaz', async () => {
  const { guild, rules } = fixture();
  guild.members.fetchMe = async () => ({ permissions: new PermissionsBitField() });
  await assert.rejects(mod.ensureRules(guild, 'bot'), /Sunucuyu Yönet/);
  assert.equal(rules.size, 0);
});

test('bir kural hata verse bile diğer kural oluşturulur', async t => {
  const { guild, rules } = fixture();
  const create = guild.autoModerationRules.create;
  guild.autoModerationRules.create = async options => {
    if (options.name === mod.definitions['link-engel'].ruleName) throw Object.assign(new Error('Invalid Form Body'), { code: 50035 });
    return create(options);
  };
  t.mock.method(console, 'error', () => {});
  const results = await mod.ensureRules(guild, 'bot');
  assert.deepEqual(results.map(result => result.status), ['rejected', 'fulfilled']);
  assert.equal(rules.size, 1);
  assert.equal(rules.first().name, mod.definitions['küfür-engel'].ruleName);
});
