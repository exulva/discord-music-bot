const { setTimeout: delay } = require('node:timers/promises');

function installShutdown({ client, activeTasks, processRef = process, graceMs = 5000 }) {
  let stopping = false;
  async function shutdown() {
    if (stopping) return;
    stopping = true;
    await Promise.race([Promise.allSettled([...activeTasks]), delay(graceMs)]);
    client.destroy();
    processRef.exit(0);
  }
  processRef.on('SIGTERM', shutdown);
  processRef.on('SIGINT', shutdown);
  return { isStopping: () => stopping };
}

module.exports = { installShutdown };
