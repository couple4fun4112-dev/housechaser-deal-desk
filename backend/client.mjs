const RECORD_TYPES = new Set(["deal", "buyer", "interest", "offer", "transaction"]);

export class HouseChaserAPI {
  constructor({ baseUrl, tenantId = "", fetchImpl = globalThis.fetch } = {}) {
    if (!baseUrl) throw new Error("HouseChaser API base URL is required");
    const parsed = new URL(baseUrl);
    if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") {
      throw new Error("HouseChaser API must use HTTPS");
    }
    if (typeof fetchImpl !== "function") throw new Error("Fetch is unavailable in this environment");
    this.baseUrl = parsed.href.replace(/\/$/, "");
    this.tenantId = tenantId;
    this.fetchImpl = fetchImpl;
  }

  setTenant(tenantId) {
    this.tenantId = String(tenantId || "");
  }

  async request(path, { method = "GET", body, headers = {} } = {}) {
    const requestHeaders = new Headers(headers);
    if (body !== undefined) requestHeaders.set("content-type", "application/json");
    if (this.tenantId) requestHeaders.set("x-housechaser-tenant", this.tenantId);
    const response = await this.fetchImpl(this.baseUrl + path, {
      method,
      headers: requestHeaders,
      credentials: "include",
      cache: "no-store",
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    let result = {};
    try { result = await response.json(); }
    catch { result = { error: "The HouseChaser API returned an unreadable response." }; }
    if (!response.ok) {
      const error = new Error(result.error || "HouseChaser API request failed");
      error.status = response.status;
      error.details = result;
      throw error;
    }
    return result;
  }

  identity() {
    return this.request("/api/me");
  }

  list(type) {
    this.assertType(type);
    return this.request("/api/records/" + type);
  }

  get(type, id) {
    this.assertType(type);
    return this.request("/api/records/" + type + "/" + encodeURIComponent(id));
  }

  create(type, payload, id) {
    this.assertType(type);
    const body = { payload };
    if (id) body.id = id;
    return this.request("/api/records/" + type, { method: "POST", body });
  }

  update(type, id, payload, version) {
    this.assertType(type);
    return this.request("/api/records/" + type + "/" + encodeURIComponent(id), {
      method: "PATCH",
      body: { payload, version }
    });
  }

  remove(type, id) {
    this.assertType(type);
    return this.request("/api/records/" + type + "/" + encodeURIComponent(id), { method: "DELETE" });
  }

  assertType(type) {
    if (!RECORD_TYPES.has(type)) throw new Error("Unsupported HouseChaser record type");
  }
}
