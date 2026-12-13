require('dotenv').config({ quiet: true });
const { Client, Events, GatewayIntentBits, MessageFlags } = require('discord.js');
const duyuru = require('./duyuru');
const ticket = require('./ticket');

if (!process.env.DISCORD_TOKEN) {
  console.error('DISCORD_TOKEN belirtilmedi. .env dosyasını kontrol edin.');
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages] });

client.once(Events.ClientReady, readyClient => {
  console.log(`${readyClient.user.tag} olarak giriş yapıldı.`);
});

client.on(Events.MessageCreate, async message => {
  try {
    await ticket.claim(message);
  } catch (error) {
    console.error('Talep üstlenen bilgisi güncellenemedi:', error);
  }
});

client.on(Events.InteractionCreate, async interaction => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === duyuru.data.name) await duyuru.execute(interaction);
      else if (interaction.commandName === ticket.data.name) await ticket.execute(interaction);
    } else if (interaction.isStringSelectMenu() && interaction.customId.startsWith(ticket.PANEL_PREFIX)) {
      await ticket.open(interaction);
    } else if (interaction.isModalSubmit() && interaction.customId.startsWith(ticket.MODAL_PREFIX)) {
      await ticket.submit(interaction);
    } else if (interaction.isUserSelectMenu() && [ticket.ADD_MEMBER_ID, ticket.REMOVE_MEMBER_ID].includes(interaction.customId)) {
      await ticket.changeMember(interaction);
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
});

client.login(process.env.DISCORD_TOKEN).catch(error => {
  console.error('Discord giriş yapılamadı:', error);
  process.exitCode = 1;
});
