import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const html = fs.readFileSync('index.html', 'utf8');
const openTag = html.indexOf('<script>');
const closeTag = html.indexOf('</script>', openTag + 8);
if (openTag < 0 || closeTag < 0) throw new Error('Could not locate the inline application script.');
const appScript = html.slice(openTag + 8, closeTag);

const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map(m => m[1]);
const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
if (duplicates.length) throw new Error('Duplicate HTML IDs: ' + [...new Set(duplicates)].join(', '));

const requiredBuyerFields = [
  'b_name','b_market','b_type','b_max','b_min','b_minAcres','b_maxAcres',
  'b_status','b_minUnits','b_maxUnits','b_minPads','b_maxPads',
  'b_strategy','b_assignment','b_pof','b_lastVerified','b_minYear','b_maxYear','b_minOccupancy','b_minCapRate','b_minCapRate',
  'b_contact','b_criteria','b_verified','b_vnote',
  'f_address','f_location','f_county','f_ask','f_acres','f_units','f_pads','f_type','f_sourceStatus','f_sourceDate','f_lastVerified','f_yearBuilt','f_occupancy','annualIncome','vacancyPct','annualExpenses','capRatePct','commercialResults'
];
for (const id of requiredBuyerFields) {
  if (!ids.includes(id)) throw new Error('Missing Buyer Vault control: ' + id);
}

const temp = path.join(os.tmpdir(), 'housechaser-inline-check.js');
fs.writeFileSync(temp, appScript, 'utf8');
const check = spawnSync(process.execPath, ['--check', temp], { encoding: 'utf8' });
fs.rmSync(temp, { force: true });
if (check.status !== 0) {
  process.stderr.write(check.stderr || check.stdout);
  process.exit(check.status || 1);
}
for (const required of ['function evalUnits(b,d)', 'function evalPads(b,d)', 'function evalYearBuilt(b,d)', 'function evalOccupancy(b,d)', 'function evalCapRate(b,d)', 'function readUW()', 'function buyerPackageText(d,b)', 'function applyBuyerScoutFilters()', 'targetBuyerId:scoutTargetBuyerId', 'function normOffer(o)', 'function offerDraftText(d,o)', 'function saveOfferDraft(copyAfter)', 'function approveOfferDraft()', 'function buyerPackageText(d,b)', 'function copyDispositionPackage()', 'function recordMarketingAuthorization()', 'const DISPO_STAGES=', "d.dispositionAuthorized=true", "d.sourceStatus!=='active"]) {
  if (!appScript.includes(required)) throw new Error('Missing buyer-first acquisition feature: ' + required);
}
console.log('HouseChaser smoke checks passed: inline JavaScript parses, HTML IDs are unique, and buyer/property acquisition controls and matching functions are present.');
