/**
 * The quick checks, about a minute: every map's navigation, a walk to every point, and a short run of the bot ladder.
 * The long versions are ladder.ts, fair.ts, player.ts and browser.ts.
 */
import { spawn } from 'node:child_process';
const run = (name: string, args: string[]) => new Promise<boolean>((done) => {
  const t = performance.now(), p = spawn(process.execPath, args, { env: { ...process.env, WORKERS: '2' } }); let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('close', (c) => { const ok = c === 0 && !/\bBAD\b/.test(out); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (${((performance.now() - t) / 1000).toFixed(0)}s)${ok ? '' : '\n' + out.slice(-1500)}`); done(ok); });
});
const maps = ['steelworks', 'oldtown', 'dyeyard', 'highrise', 'longpier', 'deepmine', 'presshall', 'yard', 'range'];
const jobs: [string, string[]][] = [
  ['ladder: each level beats the one below', ['tools/ladder.ts', '8', 'steelworks,oldtown,dyeyard', String(1000 + Math.floor(Math.random() * 1e6))]],
  ['every campaign match can be won on Easy by a beginner', ['tools/campaign.ts', '6', '1', 'newcomer']],
  ['the warm-up can be finished on every map', ['tools/warmup.ts']],
  ...maps.map((m): [string, string[]] => [`navigation on ${m}`, ['tools/nav-check.ts', m]]),
  ...maps.map((m): [string, string[]] => [`walking all of ${m}`, ['tools/walk.ts', m, String(1 + Math.floor(Math.random() * 1e6))]]),
];
let ok = true; const next = jobs.slice(); await Promise.all([0, 1, 2].map(async () => { for (let j = next.shift(); j; j = next.shift()) ok = (await run(...j)) && ok; }));
console.log(ok ? 'All checks passed.' : 'Some checks failed.'); process.exit(ok ? 0 : 1);
