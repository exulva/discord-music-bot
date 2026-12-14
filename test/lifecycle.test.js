const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

test('SIGTERM bekleyen işlemleri bitirip kapanış durumunu gönderdikten sonra çıkar', async () => {
  const source = `
    const { installShutdown } = require('./src/lifecycle');
    const task = new Promise(resolve => setTimeout(() => { console.log('TASK_DONE'); resolve(); }, 200));
    const client = { isReady: () => true, destroy: () => console.log('DESTROY') };
    const status = { stop: async () => console.log('CLOSING_SENT') };
    installShutdown({ client, status, activeTasks: new Set([task]) });
    console.log('READY');
    setInterval(() => {}, 1000);
  `;
  const child = spawn(process.execPath, ['-e', source], { cwd: path.join(__dirname, '..') });
  let output = '';
  let errorOutput = '';
  let signalled = false;
  child.stdout.on('data', chunk => {
    output += chunk.toString();
    if (!signalled && output.includes('READY')) { signalled = true; child.kill('SIGTERM'); }
  });
  child.stderr.on('data', chunk => { errorOutput += chunk.toString(); });
  const timeout = setTimeout(() => child.kill('SIGKILL'), 5000);
  const result = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code, signal) => resolve({ code, signal }));
  });
  clearTimeout(timeout);
  assert.equal(result.code, 0, errorOutput);
  assert.equal(result.signal, null);
  assert.match(output, /READY[\s\S]*TASK_DONE[\s\S]*CLOSING_SENT[\s\S]*DESTROY/);
});

test('workflow timeout Node sürecine kapanış sinyalini iletir', async () => {
  const source = `
    const { installShutdown } = require('./src/lifecycle');
    const client = { isReady: () => true, destroy: () => console.log('DESTROY') };
    const status = { stop: async () => console.log('CLOSING_SENT') };
    installShutdown({ client, status, activeTasks: new Set() });
    console.log('READY');
    setInterval(() => {}, 1000);
  `;
  const child = spawn('timeout', ['--signal=TERM', '--kill-after=2s', '1s', process.execPath, '-e', source], { cwd: path.join(__dirname, '..') });
  let output = '';
  let errorOutput = '';
  child.stdout.on('data', chunk => { output += chunk.toString(); });
  child.stderr.on('data', chunk => { errorOutput += chunk.toString(); });
  const watchdog = setTimeout(() => child.kill('SIGKILL'), 5000);
  const result = await new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code, signal) => resolve({ code, signal }));
  });
  clearTimeout(watchdog);
  assert.equal(result.code, 124, errorOutput);
  assert.equal(result.signal, null);
  assert.match(output, /READY[\s\S]*CLOSING_SENT[\s\S]*DESTROY/);
});
