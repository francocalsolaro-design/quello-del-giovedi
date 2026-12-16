// Mini-server che imita le API di Supabase (Auth, REST, Storage) sopra un
// PostgreSQL locale, SOLO per i test end-to-end. Ogni richiesta REST gira
// con il ruolo e le credenziali dell'utente (come PostgREST), quindi le
// regole RLS del database vengono verificate davvero.
//
// Uso: DATABASE_URL=postgres:///qdg_e2e PORT=54321 node tests/e2e/fake-supabase.mjs
import http from "node:http";
import crypto from "node:crypto";
import pg from "pg";

const PORT = Number(process.env.PORT ?? 54321);
const SECRET = process.env.JWT_SECRET ?? "test-secret-solo-per-e2e";
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL ?? "postgres:///qdg_e2e" });
const files = new Map(); // storage in memoria: "bucket/path" -> {type, data}

/* ------------------------------- JWT ---------------------------------- */
const b64u = (b) => Buffer.from(b).toString("base64url");
function sign(payload) {
  const head = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64u(JSON.stringify(payload));
  const sig = crypto.createHmac("sha256", SECRET).update(`${head}.${body}`).digest("base64url");
  return `${head}.${body}.${sig}`;
}
function verify(token) {
  if (!token) return null;
  const [h, b, s] = token.split(".");
  if (!s) return null;
  const exp = crypto.createHmac("sha256", SECRET).update(`${h}.${b}`).digest("base64url");
  if (exp !== s) return null;
  const claims = JSON.parse(Buffer.from(b, "base64url").toString());
  if (claims.exp && claims.exp * 1000 < Date.now()) return null;
  return claims;
}
export const ANON_KEY = sign({ role: "anon", iss: "fake-supabase", iat: 1700000000, exp: 4102444800 });

/* ------------------------------ helpers ------------------------------- */
function send(res, status, body, headers = {}) {
  const isJson = body !== undefined && typeof body !== "string" && !Buffer.isBuffer(body);
  res.writeHead(status, {
    "Content-Type": isJson ? "application/json" : headers["Content-Type"] ?? "text/plain",
    "Access-Control-Allow-Origin": "*",
    ...headers,
  });
  res.end(body === undefined ? "" : isJson ? JSON.stringify(body) : body);
}
async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}
const qi = (id) => `"${String(id).replace(/"/g, '""')}"`;

function claimsFrom(req) {
  const auth = req.headers.authorization?.replace(/^Bearer /, "");
  const c = verify(auth);
  return c && c.role === "authenticated" ? c : { role: "anon" };
}

async function asRole(claims, fn) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(`set local role ${claims.role === "authenticated" ? "authenticated" : "anon"}`);
    await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    if (claims.sub) await client.query("select set_config('request.jwt.claim.sub', $1, true)", [claims.sub]);
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

function pgError(res, e) {
  const status = e.code === "42501" ? 403 : e.code === "P0002" ? 404 : e.code?.startsWith("23") ? 409 : 400;
  send(res, status, { code: e.code, message: e.message, details: e.detail ?? null, hint: e.hint ?? null });
}

/* ------------------------------ filtri REST --------------------------- */
function parseValue(v) {
  if (v === "null") return null;
  if (v === "true") return true;
  if (v === "false") return false;
  return v;
}
function buildWhere(params, values) {
  const conds = [];
  for (const [key, raw] of params) {
    if (["select", "order", "limit", "offset", "columns", "on_conflict"].includes(key)) continue;
    const m = /^(not\.)?(eq|neq|gt|gte|lt|lte|in|is|like|ilike)\.(.*)$/s.exec(raw);
    if (!m) throw Object.assign(new Error(`Filtro non supportato: ${key}=${raw}`), { code: "PGRST100" });
    const [, not, op, val] = m;
    const col = qi(key);
    let sql;
    if (op === "in") {
      const items = val.replace(/^\(|\)$/g, "").split(",").filter(Boolean).map((s) => s.replace(/^"|"$/g, ""));
      values.push(items);
      sql = `${col}::text = any($${values.length}::text[])`;
    } else if (op === "is") {
      sql = `${col} is ${val === "null" ? "null" : val === "true" ? "true" : "false"}`;
    } else {
      const ops = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=", like: "like", ilike: "ilike" };
      values.push(parseValue(val));
      sql = `${col}::text ${ops[op]} $${values.length}::text`;
      if (["gt", "gte", "lt", "lte"].includes(op)) sql = `${col} ${ops[op]} $${values.length}`;
    }
    conds.push(not ? `not (${sql})` : sql);
  }
  return conds.length ? ` where ${conds.join(" and ")}` : "";
}
function buildOrder(order) {
  if (!order) return "";
  return (
    " order by " +
    order
      .split(",")
      .map((part) => {
        const [col, ...mods] = part.split(".");
        let s = qi(col);
        if (mods.includes("desc")) s += " desc";
        if (mods.includes("nullsfirst")) s += " nulls first";
        if (mods.includes("nullslast")) s += " nulls last";
        return s;
      })
      .join(", ")
  );
}
function buildSelect(select) {
  if (!select || select === "*") return "*";
  return select
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => (c === "*" ? "*" : qi(c)))
    .join(", ");
}

/* ------------------------------ REST ---------------------------------- */
async function rest(req, res, url, body) {
  const claims = claimsFrom(req);
  const path = url.pathname.replace(/^\/rest\/v1\//, "");
  const params = [...url.searchParams.entries()];
  const accept = req.headers.accept ?? "";
  const prefer = req.headers.prefer ?? "";
  const wantObject = accept.includes("vnd.pgrst.object");

  try {
    if (path.startsWith("rpc/")) {
      const fn = path.slice(4);
      const args = body.length ? JSON.parse(body.toString()) : {};
      const out = await asRole(claims, async (c) => {
        const meta = await c.query(
          `select p.proretset, t.typname, t.typtype from pg_proc p join pg_type t on t.oid = p.prorettype
           join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = $1 limit 1`,
          [fn],
        );
        if (!meta.rows[0]) throw Object.assign(new Error(`Funzione ${fn} non trovata`), { code: "PGRST202" });
        const keys = Object.keys(args);
        const call = `public.${qi(fn)}(${keys.map((k, i) => `${qi(k)} => $${i + 1}`).join(", ")})`;
        const vals = keys.map((k) => (args[k] !== null && typeof args[k] === "object" ? JSON.stringify(args[k]) : args[k]));
        const { proretset, typname, typtype } = meta.rows[0];
        if (proretset || typtype === "c") {
          const r = await c.query(`select * from ${call}`, vals);
          return { rows: r.rows, set: true };
        }
        const r = await c.query(`select ${call} as v`, vals);
        return { value: r.rows[0]?.v ?? null, void: typname === "void" };
      });
      if (out.set) return send(res, 200, wantObject ? out.rows[0] ?? null : out.rows);
      if (out.void) return send(res, 204);
      return send(res, 200, JSON.stringify(out.value), { "Content-Type": "application/json" });
    }

    const table = qi(path);
    const values = [];
    const select = buildSelect(url.searchParams.get("select"));
    if (req.method === "GET" || req.method === "HEAD") {
      const where = buildWhere(params, values);
      let sql = `select ${select} from public.${table}${where}${buildOrder(url.searchParams.get("order"))}`;
      if (url.searchParams.get("limit")) sql += ` limit ${Number(url.searchParams.get("limit"))}`;
      if (url.searchParams.get("offset")) sql += ` offset ${Number(url.searchParams.get("offset"))}`;
      const { rows, count } = await asRole(claims, async (c) => {
        const r = await c.query(sql, values);
        let count = null;
        if (prefer.includes("count=")) {
          const cr = await c.query(`select count(*)::int as n from public.${table}${where}`, values);
          count = cr.rows[0].n;
        }
        return { rows: r.rows, count };
      });
      const headers = count !== null ? { "Content-Range": `0-${Math.max(0, rows.length - 1)}/${count}` } : {};
      if (req.method === "HEAD") return send(res, 200, undefined, headers);
      if (wantObject) {
        if (rows.length !== 1) return send(res, 406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `${rows.length} rows` });
        return send(res, 200, rows[0], headers);
      }
      return send(res, 200, rows, headers);
    }

    const returning = prefer.includes("return=representation") ? ` returning ${select}` : "";
    if (req.method === "POST") {
      const data = JSON.parse(body.toString() || "[]");
      const rowsIn = Array.isArray(data) ? data : [data];
      const cols = [...new Set(rowsIn.flatMap((r) => Object.keys(r)))];
      const tuples = rowsIn.map((r) => `(${cols.map((col) => {
        values.push(r[col] !== null && typeof r[col] === "object" && !Array.isArray(r[col]) ? JSON.stringify(r[col]) : r[col] ?? null);
        return r[col] === undefined ? "default" : `$${values.length}`;
      }).join(", ")})`);
      const sql = `insert into public.${table} (${cols.map(qi).join(", ")}) values ${tuples.join(", ")}${returning}`;
      const rows = await asRole(claims, async (c) => (await c.query(sql, values)).rows);
      if (!returning) return send(res, 201);
      return send(res, 201, wantObject ? rows[0] : rows);
    }
    if (req.method === "PATCH") {
      const data = JSON.parse(body.toString() || "{}");
      const sets = Object.keys(data).map((k) => {
        values.push(data[k]);
        return `${qi(k)} = $${values.length}`;
      });
      const where = buildWhere(params, values);
      const sql = `update public.${table} set ${sets.join(", ")}${where}${returning}`;
      const rows = await asRole(claims, async (c) => (await c.query(sql, values)).rows);
      if (!returning) return send(res, 204);
      return send(res, 200, wantObject ? rows[0] : rows);
    }
    if (req.method === "DELETE") {
      const where = buildWhere(params, values);
      const rows = await asRole(claims, async (c) => (await c.query(`delete from public.${table}${where}${returning}`, values)).rows);
      if (!returning) return send(res, 204);
      return send(res, 200, rows);
    }
    send(res, 405, { message: "Metodo non supportato" });
  } catch (e) {
    pgError(res, e);
  }
}

/* ------------------------------ AUTH ---------------------------------- */
function session(user) {
  const now = Math.floor(Date.now() / 1000);
  const access = sign({
    sub: user.id, email: user.email, role: "authenticated", aud: "authenticated",
    iat: now, exp: now + 3600, session_id: crypto.randomUUID(),
    user_metadata: user.raw_user_meta_data ?? {}, app_metadata: { provider: "email" },
  });
  return {
    access_token: access, token_type: "bearer", expires_in: 3600, expires_at: now + 3600,
    refresh_token: Buffer.from(`${user.id}:${crypto.randomUUID()}`).toString("base64url"),
    user: userJson(user),
  };
}
function userJson(u) {
  return {
    id: u.id, aud: "authenticated", role: "authenticated", email: u.email,
    email_confirmed_at: u.created_at, confirmed_at: u.created_at, created_at: u.created_at, updated_at: u.created_at,
    user_metadata: u.raw_user_meta_data ?? {}, app_metadata: { provider: "email", providers: ["email"] }, identities: [],
  };
}
const hash = (pw) => crypto.createHash("sha256").update(`qdg:${pw}`).digest("hex");

async function auth(req, res, url, body) {
  const p = url.pathname.replace(/^\/auth\/v1/, "");
  const data = body.length ? JSON.parse(body.toString()) : {};
  try {
    if (p === "/signup" && req.method === "POST") {
      if (!data.password || data.password.length < 6) return send(res, 422, { code: "weak_password", msg: "Password should be at least 6 characters", error_code: "weak_password" });
      const exists = await pool.query("select 1 from auth.users where lower(email) = lower($1)", [data.email]);
      if (exists.rowCount) return send(res, 422, { code: "user_already_exists", msg: "User already registered", error_code: "user_already_exists" });
      const r = await pool.query(
        "insert into auth.users (email, raw_user_meta_data, password_hash) values ($1, $2, $3) returning *",
        [data.email, JSON.stringify(data.data ?? {}), hash(data.password)],
      );
      return send(res, 200, session(r.rows[0]));
    }
    if (p === "/token") {
      const grant = url.searchParams.get("grant_type");
      if (grant === "password") {
        const r = await pool.query("select * from auth.users where lower(email) = lower($1)", [data.email]);
        const u = r.rows[0];
        if (!u || u.password_hash !== hash(data.password)) {
          return send(res, 400, { code: "invalid_credentials", error: "invalid_grant", error_description: "Invalid login credentials", msg: "Invalid login credentials", error_code: "invalid_credentials" });
        }
        return send(res, 200, session(u));
      }
      if (grant === "refresh_token") {
        const id = Buffer.from(data.refresh_token ?? "", "base64url").toString().split(":")[0];
        const r = await pool.query("select * from auth.users where id::text = $1", [id]);
        if (!r.rows[0]) return send(res, 400, { error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" });
        return send(res, 200, session(r.rows[0]));
      }
    }
    const claims = verify(req.headers.authorization?.replace(/^Bearer /, ""));
    if (p === "/user" && req.method === "GET") {
      if (!claims?.sub) return send(res, 401, { code: "bad_jwt", msg: "invalid JWT", error_code: "bad_jwt" });
      const r = await pool.query("select * from auth.users where id = $1", [claims.sub]);
      if (!r.rows[0]) return send(res, 403, { error_code: "user_not_found", msg: "User not found" });
      return send(res, 200, userJson(r.rows[0]));
    }
    if (p === "/user" && req.method === "PUT") {
      if (!claims?.sub) return send(res, 401, { msg: "invalid JWT" });
      if (data.password) await pool.query("update auth.users set password_hash = $2 where id = $1", [claims.sub, hash(data.password)]);
      const r = await pool.query("select * from auth.users where id = $1", [claims.sub]);
      return send(res, 200, userJson(r.rows[0]));
    }
    if (p === "/logout") return send(res, 204);
    if (p === "/recover") return send(res, 200, {});
    if (p === "/settings") return send(res, 200, { external: { email: true }, disable_signup: false, mailer_autoconfirm: true });
    send(res, 404, { msg: `Auth endpoint non simulato: ${p}` });
  } catch (e) {
    send(res, 500, { msg: e.message });
  }
}

/* ------------------------------ STORAGE ------------------------------- */
async function storage(req, res, url, body) {
  const claims = claimsFrom(req);
  const p = decodeURIComponent(url.pathname.replace(/^\/storage\/v1/, ""));
  const isAdmin = async () =>
    claims.sub ? (await asRole(claims, (c) => c.query("select public.is_admin() as a"))).rows[0].a : false;
  const isMember = async () =>
    claims.sub ? (await asRole(claims, (c) => c.query("select public.is_member() as a"))).rows[0].a : false;

  let m;
  if ((m = /^\/object\/sign\/([^/]+)$/.exec(p)) && req.method === "POST") {
    if (!(await isMember())) return send(res, 403, { message: "Unauthorized" });
    const { paths } = JSON.parse(body.toString());
    return send(res, 200, paths.map((path) => ({
      path, error: files.has(`${m[1]}/${path}`) ? null : "not found",
      signedURL: `/object/sign/${m[1]}/${path}?token=${sign({ path, exp: Math.floor(Date.now() / 1000) + 3600 })}`,
    })));
  }
  if ((m = /^\/object\/sign\/([^/]+)\/(.+)$/.exec(p)) && req.method === "GET") {
    const f = files.get(`${m[1]}/${m[2]}`);
    if (!f || !verify(url.searchParams.get("token"))) return send(res, 404, "not found");
    return send(res, 200, f.data, { "Content-Type": f.type });
  }
  if ((m = /^\/object\/([^/]+)\/(.+)$/.exec(p)) && req.method === "GET") {
    if (!(await isMember())) return send(res, 403, { message: "Unauthorized" });
    const f = files.get(`${m[1]}/${m[2]}`);
    if (!f) return send(res, 404, { message: "Object not found" });
    return send(res, 200, f.data, { "Content-Type": f.type });
  }
  if ((m = /^\/object\/([^/]+)\/(.+)$/.exec(p)) && req.method === "POST") {
    if (!(await isAdmin())) return send(res, 403, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" });
    files.set(`${m[1]}/${m[2]}`, { type: req.headers["content-type"] ?? "application/octet-stream", data: body });
    return send(res, 200, { Key: `${m[1]}/${m[2]}`, Id: crypto.randomUUID() });
  }
  if ((m = /^\/object\/([^/]+)$/.exec(p)) && req.method === "DELETE") {
    if (!(await isAdmin())) return send(res, 403, { message: "Unauthorized" });
    const { prefixes } = JSON.parse(body.toString());
    prefixes.forEach((x) => files.delete(`${m[1]}/${x}`));
    return send(res, 200, prefixes.map((name) => ({ name })));
  }
  send(res, 404, { message: `Storage endpoint non simulato: ${p}` });
}

/* ------------------------------ server -------------------------------- */
http
  .createServer(async (req, res) => {
    if (req.method === "OPTIONS") {
      return send(res, 204, undefined, {
        "Access-Control-Allow-Headers": "*",
        "Access-Control-Allow-Methods": "GET,POST,PATCH,PUT,DELETE,HEAD,OPTIONS",
      });
    }
    const url = new URL(req.url, `http://localhost:${PORT}`);
    const body = await readBody(req);
    if (process.env.DEBUG) console.log(req.method, url.pathname + url.search);
    if (url.pathname.startsWith("/rest/v1/")) return rest(req, res, url, body);
    if (url.pathname.startsWith("/auth/v1/")) return auth(req, res, url, body);
    if (url.pathname.startsWith("/storage/v1/")) return storage(req, res, url, body);
    send(res, 404, { message: "not found" });
  })
  .listen(PORT, () => {
    console.log(`fake-supabase su http://localhost:${PORT}`);
    console.log(`ANON_KEY=${ANON_KEY}`);
  });
