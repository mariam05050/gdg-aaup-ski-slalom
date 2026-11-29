import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

// Use a fresh, disposable database; never test against booth scores.
const state = mkdtempSync(join(tmpdir(), 'slalom-d1-'));
function run(script,args) {
  const p=spawnSync(process.execPath,[script,...args],{stdio:'inherit',env:{...process.env,SKI_D1_STATE:state}});
  if(p.status!==0) throw new Error(`Test command failed: ${args.join(' ')}`);
}
try {
  run('node_modules/wrangler/bin/wrangler.js',['d1','migrations','apply','DB','--local','--persist-to',state]);
  run('node_modules/@playwright/test/cli.js',['test','--config','playwright.worker.config.js']);
} finally { rmSync(state,{recursive:true,force:true,maxRetries:5}); }
