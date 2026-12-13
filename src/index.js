require('dotenv').config({ quiet: true });
const { Client, Events, GatewayIntentBits, MessageFlags } = require('discord.js');
const duyuru = require('./duyuru');

if (!process.env.DISCORD_TOKEN) {
  console.error('DISCORD_TOKEN belirtilmedi. .env dosyasını kontrol edin.');
  process.exit(1);
}

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, readyClient => {
  console.log(`${readyClient.user.tag} olarak giriş yapıldı.`);
});

client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand() || interaction.commandName !== duyuru.data.name) return;
  try {
    await duyuru.execute(interaction);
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
