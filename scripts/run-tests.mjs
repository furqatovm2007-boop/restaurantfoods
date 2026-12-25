// Runs every tests/*.test.cjs suite (real SQLite via node:sqlite) and the Python schema check.
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';

const suites = readdirSync('tests').filter((f) => f.endsWith('.test.cjs')).sort();
const failed = [];
// Each suite is its own process with its own in-memory database, so they run side by side (one per core).
const results = new Map();
const queue = [...suites];
const runOne = (file) =>
  new Promise((done) => {
    const p = spawn(process.execPath, ['--no-warnings', 'tests/' + file]);
    let stdout = '',
      stderr = '';
    p.stdout.setEncoding('utf8').on('data', (d) => (stdout += d));
    p.stderr.setEncoding('utf8').on('data', (d) => (stderr += d));
    p.on('close', (status) => (results.set(file, { status, stdout, stderr }), done()));
  });
await Promise.all(
  Array.from({ length: Math.max(1, availableParallelism()) }, async () => {
    for (let file = queue.shift(); file; file = queue.shift()) await runOne(file);
  }),
);
for (const file of suites) {
  const run = results.get(file);
  const last = (run.stdout + run.stderr).trim().split('\n').pop();
  if (run.status === 0) console.log('✓', file, '—', last.slice(0, 140));
  else {
    failed.push(file);
    console.error('✗', file + '\n' + run.stdout + run.stderr);
  }
}
const py = spawnSync('python3', ['tests/database.py'], { encoding: 'utf8' });
if (py.error) console.log('- tests/database.py skipped (python3 not found)');
else if (py.status === 0) console.log('✓ tests/database.py');
else {
  failed.push('database.py');
  console.error('✗ tests/database.py\n' + py.stdout + py.stderr);
}
console.log(`\n${suites.length + 1 - failed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
