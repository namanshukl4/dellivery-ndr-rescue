import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

test('server starts when invoked as a script on the current platform', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rescue-startup-'));
  const entry = fileURLToPath(new URL('../src/server.js', import.meta.url));
  const child = spawn(process.execPath, [entry], {
    cwd: dir, env: { ...process.env, NODE_ENV:'production', OPS_TOKEN:'test-only',
      TMS_API_KEY:'', DB_PATH:join(dir,'test.sqlite'), HOST:'127.0.0.1', PORT:'0' },
    stdio:['ignore','pipe','pipe']
  });
  try {
    const output = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Startup timed out')), 10000);
      child.stdout.on('data', data => {
        if (data.toString().includes('listening on port')) { clearTimeout(timer); resolve(data.toString()); }
      });
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('exit', code => { clearTimeout(timer); reject(new Error('Server exited early: ' + code)); });
    });
    assert.match(output, /listening on port/);
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }
    rmSync(dir, { recursive:true, force:true });
  }
});
