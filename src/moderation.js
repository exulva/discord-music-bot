const {
  AutoModerationActionType,
  AutoModerationRuleEventType,
  AutoModerationRuleTriggerType,
  PermissionFlagsBits,
} = require('discord.js');

const LINK_RULE = 'Lux Technologies • Link Engel';
const PROFANITY_RULE = 'Lux Technologies • Küfür Engel';
// The domain pattern excludes ASCII punctuation while allowing non-ASCII hostnames;
// Unicode property classes exceed Discord's compiled Rust regex size limit.
const LINK_PATTERNS = [
  String.raw`(?:[hH][tT][tT][pP][sS]?|[fF][tT][pP])://[^ \t\r\n]+`,
  String.raw`(?:^|[^a-zA-Z0-9_])(?:[^\x00-\x2c\x2e-\x2f\x3a-\x40\x5b-\x5e\x60\x7b-\x7f]+\.)+[^\x00-\x40\x5b-\x60\x7b-\x7f]{2,}`,
  String.raw`(?:^|[^0-9])(?:[0-9]+\.){3}[0-9]+`,
];
const PROFANITY_WORDS = [
  'amk', 'amq', 'aq', 'a.q', 'a.q.', 'oç', 'oc', 'o.ç', 'o.c', 'mk', 'sg',
  'orospu*', 'orosp*', 'oruspu*', 'orosbu*', 'piç', 'piçler*', 'pic', 'picler*',
  'siktir*', 'sikeyim*', 'sikiyim*', 'sikim*', 'sikicem*', 'sikecem*', 'sikmiş*', 'sikmis*',
  'sikerim*', 'sikerm*', 'sikik*', 'sikm*', 'sikis*', 'sikiş*', 'yarrak*', 'yarak*',
  'yarram*', 'yavşak*', 'yavsak*', 'götveren*', 'gotveren*', 'götlek*', 'gotlek*',
  'amına*', 'amina*', 'amını*', 'amini*', 'amcık*', 'amcik*', 'pezevenk*',
  'ibne', 'ibneler*', 'gerizekalı*', 'gerizekali*', 'şerefsiz*', 'serefsiz*',
  'kahpe*', 'kahbe*', 'ananı sikeyim', 'anani sikeyim', 'ananı sikiyim', 'anani sikiyim',
];
// Split abbreviations into compact patterns to avoid Discord's compiled-size limit.
const PROFANITY_PATTERNS = [
  String.raw`(?:^|[^a-zA-Z0-9_çğıöşüÇĞİÖŞÜ])[aA][^a-zA-Z0-9çğıöşüÇĞİÖŞÜ]*[mM][^a-zA-Z0-9çğıöşüÇĞİÖŞÜ]*[kKqQ](?:$|[^a-zA-Z0-9_çğıöşüÇĞİÖŞÜ])`,
  String.raw`(?:^|[^a-zA-Z0-9_çğıöşüÇĞİÖŞÜ])[aA][^a-zA-Z0-9çğıöşüÇĞİÖŞÜ]*[qQ](?:$|[^a-zA-Z0-9_çğıöşüÇĞİÖŞÜ])`,
  String.raw`(?:^|[^a-zA-Z0-9_çğıöşüÇĞİÖŞÜ])[oO][^a-zA-Z0-9çğıöşüÇĞİÖŞÜ]*[çÇcC](?:$|[^a-zA-Z0-9_çğıöşüÇĞİÖŞÜ])`,
];
const definitions = {
  'link-engel': { ruleName: LINK_RULE, label: 'Link engel', triggerMetadata: { regexPatterns: LINK_PATTERNS } },
  'küfür-engel': { ruleName: PROFANITY_RULE, label: 'Küfür engel', triggerMetadata: { keywordFilter: PROFANITY_WORDS, regexPatterns: PROFANITY_PATTERNS } },
};

// Serialize operations so simultaneous commands or role updates cannot create duplicate rules.
const guildQueues = new Map();
function withGuildLock(guildId, task) {
  const prior = guildQueues.get(guildId) || Promise.resolve();
  const current = prior.catch(() => {}).then(task);
  guildQueues.set(guildId, current);
  return current.finally(() => { if (guildQueues.get(guildId) === current) guildQueues.delete(guildId); });
}

async function exemptRoles(guild) {
  const roles = await guild.roles.fetch();
  const exempt = roles.filter(role => role.id !== guild.id && role.permissions.has(PermissionFlagsBits.ManageMessages)).map(role => role.id);
  if (exempt.length > 20) throw new Error('Discord en fazla 20 muaf role izin veriyor; Mesajları Yönet yetkili rollerin sayısını azaltın.');
  return exempt;
}
function ownRule(rules, definition, botId) {
  return rules.find(rule => rule.name === definition.ruleName && rule.creatorId === botId && rule.triggerType === AutoModerationRuleTriggerType.Keyword);
}
function ruleOptions(definition, roles) {
  return {
    name: definition.ruleName,
    eventType: AutoModerationRuleEventType.MessageSend,
    triggerType: AutoModerationRuleTriggerType.Keyword,
    triggerMetadata: definition.triggerMetadata,
    actions: [{ type: AutoModerationActionType.BlockMessage, metadata: { customMessage: definition.label + ' açık.' } }],
    exemptRoles: roles,
    enabled: true,
    reason: 'Lux Technologies moderasyon ayarı',
  };
}

function sameItems(first = [], second = []) {
  return first.length === second.length && first.every((item, index) => item === second[index]);
}
function ruleMatches(rule, options) {
  const metadata = rule.triggerMetadata ?? {};
  return rule.enabled && rule.eventType === options.eventType &&
    sameItems(metadata.regexPatterns, options.triggerMetadata.regexPatterns) &&
    sameItems(metadata.keywordFilter, options.triggerMetadata.keywordFilter) &&
    sameItems(metadata.allowList, []) &&
    rule.actions?.length === 1 && rule.actions[0].type === AutoModerationActionType.BlockMessage &&
    rule.actions[0].metadata?.customMessage === options.actions[0].metadata.customMessage &&
    sameItems([...rule.exemptRoles.keys()].sort(), [...options.exemptRoles].sort());
}

async function setRule(guild, botId, definition) {
  return withGuildLock(guild.id, async () => {
    const rules = await guild.autoModerationRules.fetch();
    const existing = ownRule(rules, definition, botId);
    const roles = await exemptRoles(guild);
    const options = ruleOptions(definition, roles);
    if (existing && !ruleMatches(existing, options)) await guild.autoModerationRules.edit(existing.id, options);
    else if (existing) return;
    else await guild.autoModerationRules.create(options);
  });
}

async function ensureRules(guild, botId) {
  const bot = await guild.members.fetchMe();
  if (!bot.permissions.has(PermissionFlagsBits.ManageGuild)) throw new Error('Sunucuyu Yönet yetkisi eksik');
  const results = await Promise.allSettled(Object.values(definitions).map(definition => setRule(guild, botId, definition)));
  results.forEach((result, index) => {
    if (result.status === 'rejected') console.error('Otomatik koruma kurulamadı:', guild.id, Object.values(definitions)[index].label, result.reason.code ?? result.reason.message);
  });
  return results;
}

module.exports = { definitions, ensureRules, setRule, LINK_PATTERNS, PROFANITY_PATTERNS, PROFANITY_WORDS };
