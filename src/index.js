require('dotenv').config({ quiet: true });
const { Client, Events, MessageFlags, Partials } = require('discord.js');
const duyuru = require('./duyuru');
const ticket = require('./ticket');
const moderation = require('./moderation');
const enforcement = require('./enforcement');
const management = require('./management');
const { Automations, kinds } = require('./automations');
const { detect, fromFlags } = require('./automation-intents');
const { Giveaways, JOIN_PREFIX } = require('./giveaway');
const { SystemStatus } = require('./system-status');
const { installShutdown } = require('./lifecycle');

if (!process.env.DISCORD_TOKEN) {
  console.error('DISCORD_TOKEN belirtilmedi. .env dosyasını kontrol edin.');
  process.exit(1);
}

async function start() {
let automationOptions;
try { automationOptions = await detect(process.env.DISCORD_TOKEN); }
catch (error) {
  console.warn('Otomasyon izinleri okunamadı; bot temel izinlerle başlayacak:', error.code ?? error.message);
  automationOptions = fromFlags();
}
const client = new Client({ intents: automationOptions.intents, partials: [Partials.Message, Partials.Channel, Partials.GuildMember] });
const status = new SystemStatus(client, { channelId: process.env.SYSTEM_STATUS_CHANNEL_ID || undefined });
const activeTasks = new Set();
const giveaways = new Giveaways(client, { track });
const automations = new Automations(client, { ...automationOptions, track });
const lifecycle = installShutdown({ client, status, activeTasks });

function track(work) {
  activeTasks.add(work);
  void work.then(() => activeTasks.delete(work), () => activeTasks.delete(work));
}

client.once(Events.ClientReady, readyClient => {
  console.log(`${readyClient.user.tag} olarak giriş yapıldı.`);
  status.start().catch(error => console.error('Açılış durumu gönderilemedi:', error));
  track(giveaways.recover());
  track(automations.recover());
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

function dispatch(method, ...args) {
  if (!lifecycle.isStopping()) track(Promise.resolve().then(() => automations[method](...args)).catch(error => {
    console.warn('Otomasyon olayı işlenemedi:', method, error.code ?? error.message);
  }));
}
client.on(Events.GuildMemberAdd, member => dispatch('onMemberAdd', member));
client.on(Events.GuildMemberRemove, member => dispatch('onMemberRemove', member));
client.on(Events.GuildMemberUpdate, (oldMember, newMember) => dispatch('onMemberUpdate', oldMember, newMember));
client.on(Events.GuildRoleCreate, role => dispatch('onRole', role, true));
client.on(Events.GuildRoleDelete, role => dispatch('onRole', role, false));
client.on(Events.ChannelCreate, channel => dispatch('onChannel', channel, true));
client.on(Events.ChannelDelete, channel => dispatch('onChannel', channel, false));
client.on(Events.GuildBanAdd, ban => dispatch('onBan', ban, true));
client.on(Events.GuildBanRemove, ban => dispatch('onBan', ban, false));
client.on(Events.MessageDelete, message => dispatch('onMessageDelete', message));
client.on(Events.MessageUpdate, (before, after) => dispatch('onMessageUpdate', before, after));
client.on(Events.MessageCreate, message => {
  if (!lifecycle.isStopping()) { track(handleMessage(message)); dispatch('onMessage', message); }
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
      else if (Object.hasOwn(management.specs, interaction.commandName)) await management.execute(interaction);
      else if (kinds[interaction.commandName] || interaction.commandName === 'otomatik-cevap') await automations.execute(interaction);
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

await client.login(process.env.DISCORD_TOKEN);
}
start().catch(error => {
  console.error('Discord giriş yapılamadı:', error.code ?? error.message);
  process.exitCode = 1;
});
