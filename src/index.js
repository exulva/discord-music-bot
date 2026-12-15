require('dotenv').config({ quiet: true });
const { Client, Events, GatewayIntentBits, MessageFlags } = require('discord.js');
const duyuru = require('./duyuru');
const ticket = require('./ticket');
const moderation = require('./moderation');
const enforcement = require('./enforcement');
const { Giveaways, JOIN_PREFIX } = require('./giveaway');
const { SystemStatus } = require('./system-status');
const { installShutdown } = require('./lifecycle');

if (!process.env.DISCORD_TOKEN) {
  console.error('DISCORD_TOKEN belirtilmedi. .env dosyasını kontrol edin.');
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages] });
const status = new SystemStatus(client, { channelId: process.env.SYSTEM_STATUS_CHANNEL_ID || undefined });
const activeTasks = new Set();
const giveaways = new Giveaways(client, { track });
const lifecycle = installShutdown({ client, status, activeTasks });

function track(work) {
  activeTasks.add(work);
  void work.then(() => activeTasks.delete(work), () => activeTasks.delete(work));
}

client.once(Events.ClientReady, readyClient => {
  console.log(`${readyClient.user.tag} olarak giriş yapıldı.`);
  status.start().catch(error => console.error('Açılış durumu gönderilemedi:', error));
  track(giveaways.recover());
  for (const guild of readyClient.guilds.cache.values()) syncModerationRoles(guild);
});

function syncModerationRoles(guild) {
  const work = moderation.syncRoles(guild, client.user.id).catch(error => console.error('Moderasyon muafiyetleri güncellenemedi:', error));
  track(work);
}
for (const event of [Events.GuildRoleCreate, Events.GuildRoleUpdate, Events.GuildRoleDelete]) {
  client.on(event, (...roles) => {
    if (!lifecycle.isStopping()) syncModerationRoles(roles[0].guild);
  });
}

client.on(Events.MessageCreate, message => {
  if (!lifecycle.isStopping()) track(handleMessage(message));
});

async function handleMessage(message) {
  try {
    await ticket.claim(message);
  } catch (error) {
    console.error('Talep üstlenen bilgisi güncellenemedi:', error);
  }
}

client.on(Events.InteractionCreate, interaction => {
  if (!lifecycle.isStopping()) track(handleInteraction(interaction));
});

async function handleInteraction(interaction) {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === duyuru.data.name) await duyuru.execute(interaction);
      else if (interaction.commandName === ticket.data.name) await ticket.execute(interaction);
      else if (moderation.definitions[interaction.commandName]) await moderation.execute(interaction);
      else if (interaction.commandName === 'çekiliş') await giveaways.create(interaction);
      else if (interaction.commandName === 'blacklist') await enforcement.blacklist(interaction);
      else if (['lock', 'unlock'].includes(interaction.commandName)) await enforcement.channelLock(interaction);
    } else if (interaction.isStringSelectMenu() && interaction.customId.startsWith(ticket.PANEL_PREFIX)) {
      await ticket.open(interaction);
    } else if (interaction.isModalSubmit() && interaction.customId.startsWith(ticket.MODAL_PREFIX)) {
      await ticket.submit(interaction);
    } else if (interaction.isUserSelectMenu() && [ticket.ADD_MEMBER_ID, ticket.REMOVE_MEMBER_ID].includes(interaction.customId)) {
      await ticket.changeMember(interaction);
    } else if (interaction.isButton() && interaction.customId.startsWith(JOIN_PREFIX)) {
      await giveaways.join(interaction);
    } else if (interaction.isButton() && interaction.customId.startsWith(enforcement.PARDON_PREFIX)) {
      await enforcement.pardon(interaction);
    } else if (interaction.isButton() && interaction.customId === ticket.MEMBERS_ID) {
      await ticket.manageMembers(interaction);
    } else if (interaction.isButton() && [ticket.CLOSE_ID, ticket.CONFIRM_CLOSE_ID].includes(interaction.customId)) {
      await ticket.close(interaction);
    }
  } catch (error) {
    console.error('Komut işlenemedi:', error);
    const response = { content: 'Komut işlenirken bir hata oluştu.', flags: MessageFlags.Ephemeral };
    try {
      if (interaction.deferred || interaction.replied) await interaction.editReply(response.content);
      else await interaction.reply(response);
    } catch (replyError) {
      console.error('Hata yanıtı gönderilemedi:', replyError);
    }
  }
}

client.login(process.env.DISCORD_TOKEN).catch(error => {
  console.error('Discord giriş yapılamadı:', error);
  process.exitCode = 1;
});
