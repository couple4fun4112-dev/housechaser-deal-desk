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

function syntaxCheck(source, filename) {
  const temp = path.join(os.tmpdir(), filename);
  fs.writeFileSync(temp, source, 'utf8');
  const result = spawnSync(process.execPath, ['--check', temp], { encoding: 'utf8' });
  fs.rmSync(temp, { force: true });
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout);
    process.exit(result.status || 1);
  }
}
syntaxCheck(appScript, 'housechaser-inline-check.js');
for (const required of ['function evalUnits(b,d)', 'function evalPads(b,d)', 'function evalYearBuilt(b,d)', 'function evalOccupancy(b,d)', 'function evalCapRate(b,d)', 'function readUW()', 'function buyerPackageText(d,b)', 'function applyBuyerScoutFilters()', 'targetBuyerId:scoutTargetBuyerId', 'function normOffer(o)', 'function offerDraftText(d,o)', 'function saveOfferDraft(copyAfter)', 'function approveOfferDraft()', 'function buyerPackageText(d,b)', 'function copyDispositionPackage()', 'function recordMarketingAuthorization()', 'const DISPO_STAGES=', "d.dispositionAuthorized=true", "d.sourceStatus!=='active"]) {
  if (!appScript.includes(required)) throw new Error('Missing buyer-first acquisition feature: ' + required);
}
if (!appScript.includes("version:3,exportedAt:new Date().toISOString(),deals,buyers,interest,meta")) throw new Error('Backup export must preserve metadata.');
if (!appScript.includes("meta=(data.meta&&typeof data.meta==='object'&&!Array.isArray(data.meta))?data.meta:{}")) throw new Error('Backup import must restore metadata safely.');
const worker = fs.readFileSync('backend/worker.js', 'utf8');
syntaxCheck(worker, 'housechaser-data-worker-check.mjs');
for (const required of ['async function authenticate(request, env)', 'claims.iss !== issuer', 'claims.aud.includes(aud)', 'WHERE tenant_id=? AND record_type=?', 'function canWrite(role)', 'record.created', 'record.updated', 'record.deleted', 'x-housechaser-tenant', 'requestedTenant', 'access-control-allow-credentials']) {
  if (!worker.includes(required)) throw new Error('Missing shared-data API security feature: ' + required);
}
const client = fs.readFileSync('backend/client.mjs', 'utf8');
syntaxCheck(client, 'housechaser-api-client-check.mjs');
for (const required of ['export class HouseChaserAPI', 'credentials: \'include\'', 'x-housechaser-tenant', 'async request(path', 'update(type, id, payload, version)', 'assertType(type)']) {
  if (!client.includes(required)) throw new Error('Missing shared API client safeguard: ' + required);
}
const schema = fs.readFileSync('backend/schema.sql', 'utf8');
for (const required of ['CREATE TABLE IF NOT EXISTS tenants', 'CREATE TABLE IF NOT EXISTS memberships', 'CREATE TABLE IF NOT EXISTS records', 'CREATE TABLE IF NOT EXISTS audit_log', 'PRIMARY KEY (tenant_id, record_type, id)']) {
  if (!schema.includes(required)) throw new Error('Missing D1 schema component: ' + required);
}
console.log('HouseChaser checks passed: app JavaScript parses, HTML IDs are unique, acquisition features exist, data Worker parses, and tenant/auth/audit safeguards are present.');
