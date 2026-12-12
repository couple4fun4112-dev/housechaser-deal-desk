import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const html = fs.readFileSync('index.html', 'utf8');
const scriptMatch = html.match(/<script>([\\s\\S]*?)<\\/script>/i);
if (!scriptMatch) throw new Error('No inline application script found.');

const ids = [...html.matchAll(/\\bid=["']([^"']+)["']/g)].map(m => m[1]);
const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
if (duplicates.length) throw new Error('Duplicate HTML IDs: ' + [...new Set(duplicates)].join(', '));

const requiredBuyerFields = [
  'b_name','b_market','b_type','b_max','b_min','b_minAcres','b_maxAcres',
  'b_status','b_minUnits','b_maxUnits','b_minPads','b_maxPads',
  'b_strategy','b_assignment','b_pof','b_lastVerified',
  'b_contact','b_criteria','b_verified','b_vnote'
];
for (const id of requiredBuyerFields) {
  if (!ids.includes(id)) throw new Error('Missing Buyer Vault control: ' + id);
}

const temp = path.join(os.tmpdir(), 'housechaser-inline-check.js');
fs.writeFileSync(temp, scriptMatch[1], 'utf8');
const check = spawnSync(process.execPath, ['--check', temp], { encoding: 'utf8' });
fs.rmSync(temp, { force: true });
if (check.status !== 0) {
  process.stderr.write(check.stderr || check.stdout);
  process.exit(check.status || 1);
}
console.log('HouseChaser smoke checks passed: inline JavaScript parses and Buyer Vault controls are present with unique HTML IDs.');
