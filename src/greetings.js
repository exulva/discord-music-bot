const greetings = new Set(['sa', 'selam', 'selamün aleyküm', 'selamun aleykum']);

async function respond(message) {
  if (!message.guild || !message.author || message.author.bot || message.webhookId || typeof message.content !== 'string') return;
  const text = message.content.normalize('NFC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('tr');
  if (!greetings.has(text)) return;
  await message.channel.send({ content: 'as', allowedMentions: { parse: [] } });
}

module.exports = { respond };
