const { setTimeout: delay } = require('node:timers/promises');

function installShutdown({ client, status, activeTasks, processRef = process, graceMs = 5000 }) {
  let stopping = false;
  async function shutdown() {
    if (stopping) return;
    stopping = true;
    await Promise.race([Promise.allSettled([...activeTasks]), delay(graceMs)]);
    if (client.isReady()) {
      try { await status.stop(); } catch (error) { console.error('Kapanış durumu gönderilemedi:', error); }
    }
    client.destroy();
    processRef.exit(0);
  }
  processRef.on('SIGTERM', shutdown);
  processRef.on('SIGINT', shutdown);
  return { isStopping: () => stopping };
}

module.exports = { installShutdown };
