const { ApplicationFlags, GatewayIntentBits, REST, Routes } = require('discord.js');

function fromFlags(flags = 0) {
  const members = Boolean(flags & (ApplicationFlags.GatewayGuildMembers | ApplicationFlags.GatewayGuildMembersLimited));
  const content = Boolean(flags & (ApplicationFlags.GatewayMessageContent | ApplicationFlags.GatewayMessageContentLimited));
  return { members, content, intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.GuildModeration,
    ...(members ? [GatewayIntentBits.GuildMembers] : []), ...(content ? [GatewayIntentBits.MessageContent] : [])] };
}
async function detect(token, rest) {
  const api = rest ?? new REST({ version: '10' }).setToken(token);
  const app = await api.get(Routes.currentApplication());
  return fromFlags(app.flags || 0);
}
module.exports = { fromFlags, detect };
