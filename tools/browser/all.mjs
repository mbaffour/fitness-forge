// Every browser check at phone and desktop width, two at a time (or JOBS=n).
import { spawn } from 'child_process'; import fs from 'fs'; import path from 'path';
const here = path.dirname(new URL(import.meta.url).pathname), names = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(here).filter((f) => f.endsWith('.mjs') && !['all.mjs', 'lib.mjs'].includes(f)).map((f) => f.slice(0, -4));
const jobs = names.flatMap((n) => [[n, 390], [n, 1100]]), bad = [];
const run = ([n, w]) => new Promise((done) => { const c = spawn('node', [path.join(here, `${n}.mjs`)], { env: { ...process.env, W: String(w) } }); let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (code) => { console.log(code ? out.trim() : out.trim().split('\n').at(-1)); if (code) bad.push(`${n} ${w}`); done(); }); });
await import('./lib.mjs').then((l) => l.b.close());   // makes the sample history once
const loop = async () => { while (jobs.length) await run(jobs.shift()); };
await Promise.all(Array.from({ length: +(process.env.JOBS || 3) }, loop)); console.log(bad.length ? `FAILED: ${bad.join(', ')}` : 'all passed'); process.exit(bad.length ? 1 : 0);
