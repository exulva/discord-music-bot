require('dotenv').config({ quiet: true });
const { Client, Events, MessageFlags, Partials } = require('discord.js');
const duyuru = require('./duyuru');
const ticket = require('./ticket');
const lock = require('./lock');
const welcome = require('./welcome');
const greetings = require('./greetings');
const { data: notificationsData, messageData: notificationsMessageData, Notifications, BUTTON: NOTIFICATIONS_BUTTON } = require('./notifications');
const moderation = require('./moderation');
const meisfur = require('./meisfur');
const messageContent = require('./message-content');
const { Giveaways, JOIN_PREFIX } = require('./giveaway');
const { installShutdown } = require('./lifecycle');

if (!process.env.DISCORD_TOKEN) {
  console.error('DISCORD_TOKEN belirtilmedi. .env dosyasını kontrol edin.');
  process.exit(1);
}

async function start() {
let capabilities;
try { capabilities = await messageContent.detect(process.env.DISCORD_TOKEN); }
catch (error) {
  console.warn('Mesaj içeriği izni okunamadı:', error.code ?? error.message);
  capabilities = messageContent.intentsFromFlags();
}
if (!capabilities.content) console.warn('.meisfur, selam cevabı ve OwO hatırlatması için Message Content Intent açılmalı.');
if (!capabilities.members) console.warn('Hoş geldin için Developer Portal üzerinde Server Members Intent açılmalı.');
const client = new Client({ intents: capabilities.intents, partials: [Partials.Message, Partials.Channel] });
const activeTasks = new Set();
const moderationTasks = new Map();
const giveaways = new Giveaways(client, { track });
const notifications = new Notifications(client, { track });
const lifecycle = installShutdown({ client, activeTasks });

function track(work) {
  activeTasks.add(work);
  void work.then(() => activeTasks.delete(work), () => activeTasks.delete(work));
}

client.once(Events.ClientReady, readyClient => {
  console.log(`${readyClient.user.tag} olarak giriş yapıldı.`);
  track(giveaways.recover());
  for (const guild of readyClient.guilds.cache.values()) ensureModeration(guild);
});

function ensureModeration(guild) {
  const existing = moderationTasks.get(guild.id);
  if (existing) { existing.dirty = true; return; }
  const state = { dirty: false };
  moderationTasks.set(guild.id, state);
  const work = (async () => {
    do {
      state.dirty = false;
      try { await moderation.ensureRules(guild, client.user.id); }
      catch (error) { console.error('Otomatik koruma kurulamadı:', guild.id, error.code ?? error.message); }
    } while (state.dirty && !lifecycle.isStopping());
  })().finally(() => moderationTasks.delete(guild.id));
  track(work);
}
client.on(Events.GuildCreate, guild => { if (!lifecycle.isStopping()) ensureModeration(guild); });
client.on(Events.GuildMemberAdd, member => {
  if (!lifecycle.isStopping()) track(welcome.send(member).catch(error =>
    console.error('Hoş geldin mesajı gönderilemedi:', error.code ?? error.message)));
});
for (const event of [Events.GuildRoleCreate, Events.GuildRoleUpdate, Events.GuildRoleDelete]) {
  client.on(event, (...roles) => {
    if (!lifecycle.isStopping()) ensureModeration(roles[0].guild);
  });
}

client.on(Events.MessageCreate, message => {
  if (!lifecycle.isStopping()) {
    track(handleMessage(message));
    track(notifications.onMessage(message).catch(error => console.error('OwO mesajı işlenemedi:', error.code ?? error.message)));
    track(greetings.respond(message).catch(error => console.error('Selam cevabı gönderilemedi:', error.code ?? error.message)));
    track(meisfur.handle(message).catch(error => console.error('Meisfur komutu işlenemedi:', error.code ?? error.message)));
  }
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
      else if (interaction.commandName === lock.data.name) await lock.execute(interaction);
      else if (interaction.commandName === welcome.data.name) await welcome.execute(interaction, capabilities.members);
      else if (interaction.commandName === notificationsData.name) await notifications.execute(interaction);
      else if (interaction.commandName === notificationsMessageData.name) await notifications.configureMessage(interaction);
      else if (interaction.commandName === 'çekiliş') await giveaways.create(interaction);
    } else if (interaction.isStringSelectMenu() && interaction.customId.startsWith(ticket.PANEL_PREFIX)) {
      await ticket.open(interaction);
    } else if (interaction.isModalSubmit() && interaction.customId.startsWith(ticket.MODAL_PREFIX)) {
      await ticket.submit(interaction);
    } else if (interaction.isUserSelectMenu() && [ticket.ADD_MEMBER_ID, ticket.REMOVE_MEMBER_ID].includes(interaction.customId)) {
      await ticket.changeMember(interaction);
    } else if (interaction.isButton() && interaction.customId.startsWith(NOTIFICATIONS_BUTTON)) {
      await notifications.toggle(interaction);
    } else if (interaction.isButton() && interaction.customId.startsWith(JOIN_PREFIX)) {
      await giveaways.join(interaction);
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
