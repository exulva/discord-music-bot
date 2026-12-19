require('dotenv').config({ quiet: true });
const { Client, Events, GatewayIntentBits, MessageFlags, Partials } = require('discord.js');
const duyuru = require('./duyuru');
const ticket = require('./ticket');
const moderation = require('./moderation');
const { Giveaways, JOIN_PREFIX } = require('./giveaway');
const { installShutdown } = require('./lifecycle');

if (!process.env.DISCORD_TOKEN) {
  console.error('DISCORD_TOKEN belirtilmedi. .env dosyasını kontrol edin.');
  process.exit(1);
}

async function start() {
const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages], partials: [Partials.Message, Partials.Channel] });
const activeTasks = new Set();
const giveaways = new Giveaways(client, { track });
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
  const work = moderation.ensureRules(guild, client.user.id).catch(error => console.error('Otomatik koruma kurulamadı:', guild.id, error.code ?? error.message));
  track(work);
}
client.on(Events.GuildCreate, guild => { if (!lifecycle.isStopping()) ensureModeration(guild); });
for (const event of [Events.GuildRoleCreate, Events.GuildRoleUpdate, Events.GuildRoleDelete]) {
  client.on(event, (...roles) => {
    if (!lifecycle.isStopping()) ensureModeration(roles[0].guild);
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
      else if (interaction.commandName === 'çekiliş') await giveaways.create(interaction);
    } else if (interaction.isStringSelectMenu() && interaction.customId.startsWith(ticket.PANEL_PREFIX)) {
      await ticket.open(interaction);
    } else if (interaction.isModalSubmit() && interaction.customId.startsWith(ticket.MODAL_PREFIX)) {
      await ticket.submit(interaction);
    } else if (interaction.isUserSelectMenu() && [ticket.ADD_MEMBER_ID, ticket.REMOVE_MEMBER_ID].includes(interaction.customId)) {
      await ticket.changeMember(interaction);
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
