require('dotenv').config({ quiet: true });
const { REST, Routes } = require('discord.js');
const duyuru = require('./duyuru');
const ticket = require('./ticket');
const moderation = require('./moderation');
const enforcement = require('./enforcement');
const giveaway = require('./giveaway');
const automations = require('./automations');
const management = require('./management');

async function deployCommands({ token, clientId, guildId }, rest) {
  if (!token) throw new Error('DISCORD_TOKEN ortam değişkeninde veya .env dosyasında belirtilmelidir.');

  const api = rest ?? new REST({ version: '10' }).setToken(token);
  const applicationId = clientId || (await api.get(Routes.currentApplication())).id;

  const route = guildId
    ? Routes.applicationGuildCommands(applicationId, guildId)
    : Routes.applicationCommands(applicationId);
  const body = [duyuru.data, ticket.data, giveaway.data, ...moderation.commands, ...automations.commands, ...enforcement.commands, ...management.commands].map(command => {
    const data = command.toJSON();
    if (guildId) delete data.contexts;
    return data;
  });
  await api.put(route, { body });
  console.log(guildId ? 'Komutlar sunucuya kaydedildi.' : 'Komutlar global olarak kaydedildi. Görünmeleri biraz zaman alabilir.');
}

if (require.main === module) {
  const { DISCORD_TOKEN: token, CLIENT_ID: clientId, GUILD_ID: guildId } = process.env;
  deployCommands({ token, clientId, guildId }).catch(error => {
    console.error('Komut kaydedilemedi:', error);
    process.exitCode = 1;
  });
}

module.exports = { deployCommands };
