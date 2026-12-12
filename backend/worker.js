const ALLOWED_TYPES = new Set(["deal", "buyer", "interest", "offer", "transaction"]);
const MAX_BODY = 1024 * 1024;
const jwksCache = new Map();

function json(data, status = 200, origin = "") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET,POST,PATCH,DELETE,OPTIONS",
      "access-control-allow-headers": "content-type,cf-access-jwt-assertion,x-housechaser-tenant",
      "access-control-allow-credentials": "true",
      "vary": "Origin"
    }
  });
}
function b64urlToBytes(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
function decodePart(value) {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(value)));
}
async function accessKey(env, kid) {
  const domain = String(env.ACCESS_TEAM_DOMAIN || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (!domain || domain.includes("REPLACE_")) throw new Error("Cloudflare Access issuer is not configured");
  const cacheKey = domain + ":" + kid;
  if (jwksCache.has(cacheKey)) return jwksCache.get(cacheKey);
  const response = await fetch("https://" + domain + "/cdn-cgi/access/certs");
  if (!response.ok) throw new Error("Unable to retrieve Access signing keys");
  const jwks = await response.json();
  const jwk = (jwks.keys || []).find(key => key.kid === kid && key.kty === "RSA");
  if (!jwk) throw new Error("Access signing key not found");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  jwksCache.set(cacheKey, key);
  return key;
}
async function authenticate(request, env) {
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!token) throw new Response("Cloudflare Access identity required", { status: 401 });
  const parts = token.split(".");
  if (parts.length !== 3) throw new Response("Invalid identity token", { status: 401 });
  let header, claims;
  try { header = decodePart(parts[0]); claims = decodePart(parts[1]); }
  catch { throw new Response("Invalid identity token", { status: 401 }); }
  const domain = String(env.ACCESS_TEAM_DOMAIN || "").replace(/^https?:\/\//, "").replace(/\/$/, "");
  const issuer = "https://" + domain;
  const aud = String(env.ACCESS_AUD || "");
  const now = Math.floor(Date.now() / 1000);
  if (!aud || aud.includes("REPLACE_") || claims.iss !== issuer ||
      !Array.isArray(claims.aud) || !claims.aud.includes(aud) ||
      !claims.exp || claims.exp <= now || (claims.nbf && claims.nbf > now) ||
      !claims.email || header.alg !== "RS256" || !header.kid) {
    throw new Response("Identity token claims are invalid", { status: 401 });
  }
  let key;
  try { key = await accessKey(env, header.kid); }
  catch { throw new Response("Unable to validate identity token", { status: 401 }); }
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5", key,
    b64urlToBytes(parts[2]),
    new TextEncoder().encode(parts[0] + "." + parts[1])
  );
  if (!valid) throw new Response("Identity token signature is invalid", { status: 401 });
  const email = String(claims.email).trim().toLowerCase();
  const requestedTenant = request.headers.get("x-housechaser-tenant");
  let member;
  if (requestedTenant) {
    member = await env.DATA_DB.prepare(`
      SELECT u.id AS user_id, u.email, u.display_name, m.tenant_id, m.role, t.name AS tenant_name
      FROM users u JOIN memberships m ON m.user_id=u.id
      JOIN tenants t ON t.id=m.tenant_id
      WHERE lower(u.email)=? AND m.tenant_id=? AND u.status='active' AND t.status='active'
    `).bind(email, requestedTenant).first();
  } else {
    member = await env.DATA_DB.prepare(`
      SELECT u.id AS user_id, u.email, u.display_name, m.tenant_id, m.role, t.name AS tenant_name
      FROM users u JOIN memberships m ON m.user_id=u.id
      JOIN tenants t ON t.id=m.tenant_id
      WHERE lower(u.email)=? AND u.status='active' AND t.status='active'
      ORDER BY m.created_at LIMIT 1
    `).bind(email).first();
  }
  if (!member) throw new Response("This account has no active membership in the requested HouseChaser workspace", { status: 403 });
  return member;
}
async function readBody(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY) throw new Response("Request body is too large", { status: 413 });
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Response("Request body is too large", { status: 413 });
  try { return JSON.parse(text); } catch { throw new Response("Request body must be valid JSON", { status: 400 }); }
}
function makeId() { return crypto.randomUUID(); }
async function audit(env, user, action, type = null, id = null, details = {}) {
  await env.DATA_DB.prepare(`
    INSERT INTO audit_log (id,tenant_id,user_id,action,record_type,record_id,details)
    VALUES (?,?,?,?,?,?,?)
  `).bind(makeId(), user.tenant_id, user.user_id, action, type, id, JSON.stringify(details)).run();
}
function canWrite(role) { return ["owner", "admin", "member"].includes(role); }
async function handle(request, env, user) {
  const url = new URL(request.url);
  if (url.pathname === "/api/me" && request.method === "GET") {
    return json({ user: { id:user.user_id, email:user.email, name:user.display_name, role:user.role }, tenant: { id:user.tenant_id, name:user.tenant_name } }, 200, env.APP_ORIGIN);
  }
  const match = url.pathname.match(/^\/api\/records\/(deal|buyer|interest|offer|transaction)(?:\/([A-Za-z0-9_-]{1,100}))?$/);
  if (!match) return json({ error:"Not found" }, 404, env.APP_ORIGIN);
  const type = match[1], id = match[2] || null;
  if (!ALLOWED_TYPES.has(type)) return json({ error:"Unsupported record type" }, 400, env.APP_ORIGIN);
  if (request.method === "GET") {
    if (id) {
      const row = await env.DATA_DB.prepare("SELECT id,payload,version,created_at,updated_at FROM records WHERE tenant_id=? AND record_type=? AND id=?")
        .bind(user.tenant_id,type,id).first();
      return row ? json({ record:{ ...row, payload:JSON.parse(row.payload) } },200,env.APP_ORIGIN) : json({ error:"Record not found" },404,env.APP_ORIGIN);
    }
    const rows = await env.DATA_DB.prepare("SELECT id,payload,version,created_at,updated_at FROM records WHERE tenant_id=? AND record_type=? ORDER BY updated_at DESC LIMIT 500")
      .bind(user.tenant_id,type).all();
    return json({ records:(rows.results || []).map(row=>({ ...row, payload:JSON.parse(row.payload) })) },200,env.APP_ORIGIN);
  }
  if (!canWrite(user.role)) return json({ error:"Your role is read-only" },403,env.APP_ORIGIN);
  if (request.method === "POST" && !id) {
    const body = await readBody(request);
    if (!body || typeof body !== "object" || Array.isArray(body) || !body.payload || typeof body.payload !== "object" || Array.isArray(body.payload))
      return json({ error:"Send a JSON object in payload" },400,env.APP_ORIGIN);
    const recordId = typeof body.id === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(body.id) ? body.id : makeId();
    const now = new Date().toISOString();
    await env.DATA_DB.prepare(`
      INSERT INTO records(id,tenant_id,record_type,payload,created_by,updated_by,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?)
    `).bind(recordId,user.tenant_id,type,JSON.stringify(body.payload),user.user_id,user.user_id,now,now).run();
    await audit(env,user,"record.created",type,recordId);
    return json({ id:recordId, version:1 },201,env.APP_ORIGIN);
  }
  if (request.method === "PATCH" && id) {
    const body = await readBody(request);
    if (!body || !body.payload || typeof body.payload !== "object" || Array.isArray(body.payload))
      return json({ error:"Send a JSON object in payload" },400,env.APP_ORIGIN);
    const current = await env.DATA_DB.prepare("SELECT payload,version FROM records WHERE tenant_id=? AND record_type=? AND id=?")
      .bind(user.tenant_id,type,id).first();
    if (!current) return json({ error:"Record not found" },404,env.APP_ORIGIN);
    if (body.version !== undefined && Number(body.version) !== current.version)
      return json({ error:"Version conflict. Reload before saving.", currentVersion:current.version },409,env.APP_ORIGIN);
    const merged = { ...JSON.parse(current.payload), ...body.payload };
    const now = new Date().toISOString();
    await env.DATA_DB.prepare("UPDATE records SET payload=?,version=version+1,updated_by=?,updated_at=? WHERE tenant_id=? AND record_type=? AND id=? AND version=?")
      .bind(JSON.stringify(merged),user.user_id,now,user.tenant_id,type,id,current.version).run();
    await audit(env,user,"record.updated",type,id,{ version:current.version+1 });
    return json({ id, version:current.version+1 },200,env.APP_ORIGIN);
  }
  if (request.method === "DELETE" && id) {
    if (!["owner","admin"].includes(user.role)) return json({ error:"Only tenant admins can delete records" },403,env.APP_ORIGIN);
    const result = await env.DATA_DB.prepare("DELETE FROM records WHERE tenant_id=? AND record_type=? AND id=?")
      .bind(user.tenant_id,type,id).run();
    if (!result.meta?.changes) return json({ error:"Record not found" },404,env.APP_ORIGIN);
    await audit(env,user,"record.deleted",type,id);
    return json({ deleted:true,id },200,env.APP_ORIGIN);
  }
  return json({ error:"Method not allowed" },405,env.APP_ORIGIN);
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      if (origin !== env.APP_ORIGIN) return new Response(null,{status:403});
      return new Response(null,{status:204,headers:{
        "access-control-allow-origin":origin,
        "access-control-allow-methods":"GET,POST,PATCH,DELETE,OPTIONS",
        "access-control-allow-headers":"content-type,cf-access-jwt-assertion,x-housechaser-tenant",
        "access-control-allow-credentials":"true",
        "access-control-max-age":"86400","vary":"Origin"
      }});
    }
    if (origin && origin !== env.APP_ORIGIN) return json({error:"Origin not allowed"},403,env.APP_ORIGIN);
    if (new URL(request.url).pathname === "/health") return json({ok:true,service:"housechaser-data-api"},200,env.APP_ORIGIN);
    try {
      if (!env.DATA_DB) return json({error:"Database binding is missing"},503,env.APP_ORIGIN);
      const user = await authenticate(request,env);
      return await handle(request,env,user);
    } catch (error) {
      if (error instanceof Response) return json({error:await error.text()},error.status,env.APP_ORIGIN);
      return json({error:"Internal server error"},500,env.APP_ORIGIN);
    }
  }
};
