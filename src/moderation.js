const {
  AutoModerationActionType,
  AutoModerationRuleEventType,
  AutoModerationRuleTriggerType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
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

const commands = Object.entries(definitions).map(([name, def]) => new SlashCommandBuilder()
  .setName(name)
  .setDescription(`${def.label} özelliğini aç veya kapat`)
  .setDMPermission(false)
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addStringOption(option => option.setName('durum').setDescription('Korumayı aç veya kapat')
    .setRequired(true).addChoices({ name: 'Aç', value: 'ac' }, { name: 'Kapat', value: 'kapat' })));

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

async function setRule(guild, botId, definition, enabled) {
  return withGuildLock(guild.id, async () => {
    const rules = await guild.autoModerationRules.fetch();
    const existing = ownRule(rules, definition, botId);
    if (!enabled) {
      if (existing) await guild.autoModerationRules.edit(existing.id, { enabled: false, reason: 'Lux Technologies moderasyon kapatıldı' });
      return;
    }
    const roles = await exemptRoles(guild);
    const options = ruleOptions(definition, roles);
    if (existing) await guild.autoModerationRules.edit(existing.id, options);
    else await guild.autoModerationRules.create(options);
  });
}

async function execute(interaction) {
  const definition = definitions[interaction.commandName];
  if (!definition || !interaction.inGuild() || !interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    return interaction.reply({ content: 'Bu komut için Sunucuyu Yönet yetkisi gerekir.', flags: MessageFlags.Ephemeral });
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  try {
    const bot = await interaction.guild.members.fetchMe();
    if (!bot.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.editReply('Bana Sunucuyu Yönet yetkisi verildikten sonra tekrar deneyin.');
    }
    const enabled = interaction.options.getString('durum', true) === 'ac';
    await setRule(interaction.guild, interaction.client.user.id, definition, enabled);
    return interaction.editReply(`${definition.label} ${enabled ? 'açıldı' : 'kapatıldı'}.${enabled ? ' Mesajları Yönet yetkili roller muaftır.' : ''}`);
  } catch (error) {
    console.error('Moderasyon ayarı güncellenemedi:', error);
    if (error.message?.startsWith('Discord en fazla 20')) return interaction.editReply(error.message);
    if (error.code === 50035) return interaction.editReply('Discord filtre ayarlarını kabul etmedi (hata 50035).');
    if (error.code === 50013) return interaction.editReply('Botun Sunucuyu Yönet yetkisini kontrol edin (hata 50013).');
    return interaction.editReply('Ayar güncellenemedi. Sunucunun AutoMod kural sınırını ve bot yetkilerini kontrol edin.');
  }
}

async function syncRoles(guild, botId) {
  return withGuildLock(guild.id, async () => {
    const bot = await guild.members.fetchMe();
    if (!bot.permissions.has(PermissionFlagsBits.ManageGuild)) return;
    const rules = await guild.autoModerationRules.fetch();
    const managed = Object.values(definitions).map(def => ownRule(rules, def, botId)).filter(Boolean);
    if (!managed.length) return;
    const roles = await exemptRoles(guild);
    for (const rule of managed) {
      const old = [...rule.exemptRoles.keys()].sort();
      if (old.length !== roles.length || old.some((id, i) => id !== [...roles].sort()[i])) {
        await guild.autoModerationRules.edit(rule.id, { exemptRoles: roles, reason: 'Yetkili rol muafiyetlerini güncelle' });
      }
    }
  });
}

module.exports = { commands, definitions, execute, setRule, syncRoles, LINK_PATTERNS, PROFANITY_PATTERNS, PROFANITY_WORDS };
