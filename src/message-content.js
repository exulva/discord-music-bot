const { ApplicationFlags, GatewayIntentBits, REST, Routes } = require('discord.js');

function intentsFromFlags(flags = 0) {
  const content = Boolean(flags & (ApplicationFlags.GatewayMessageContent | ApplicationFlags.GatewayMessageContentLimited));
  const members = Boolean(flags & (ApplicationFlags.GatewayGuildMembers | ApplicationFlags.GatewayGuildMembersLimited));
  return { content, members, intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages,
    ...(content ? [GatewayIntentBits.MessageContent] : []), ...(members ? [GatewayIntentBits.GuildMembers] : [])] };
}
async function detect(token, rest) {
  const api = rest ?? new REST({ version: '10' }).setToken(token);
  const app = await api.get(Routes.currentApplication());
  return intentsFromFlags(app.flags || 0);
}
module.exports = { intentsFromFlags, detect };
