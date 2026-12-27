// Runs lint, type-check, unit tests and the production build side by side, and reports each one.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const jobs = [['Lint', 'lint'], ['Type-check', 'typecheck'], ['Unit tests', 'test'], ['Build', 'build']];

const results = await Promise.all(jobs.map(([name, script]) => new Promise((resolve) => {
  const started = Date.now();
  let output = '';
  // One fixed command string: npm is a .cmd file on Windows, which only a shell can start.
  const child = spawn(`npm run ${script} -w web`, { cwd: root, shell: true });
  child.stdout.on('data', (d) => { output += d; });
  child.stderr.on('data', (d) => { output += d; });
  child.on('error', (e) => { output += e.message; });
  child.on('close', (code) => {
    console.log(`${code === 0 ? 'ok    ' : 'FAILED'} ${name} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
    resolve({ name, code, output });
  });
})));

const failed = results.filter((r) => r.code !== 0);
for (const { name, output } of failed) console.log(`\n===== ${name} =====\n${output.trim()}`);
process.exit(failed.length ? 1 : 0);
