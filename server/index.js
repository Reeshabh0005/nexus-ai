import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Minimal .env loader (no extra dependency). On Render the variables come from the dashboard instead.
try {
  const envText = fs.readFileSync(new URL("../.env", import.meta.url), "utf8");
  for (const line of envText.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {}

const PORT = process.env.PORT || 3001;
const KEY = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "";
const IS_PROD = process.env.NODE_ENV === "production";

// Limit 1: how many different visitors may open the website per hour
const VISITOR_LIMIT = Number(process.env.VISITOR_LIMIT || 25);
const VISITOR_WINDOW_HOURS = Number(process.env.VISITOR_WINDOW_HOURS || 1);
const VISITOR_WINDOW_MS = VISITOR_WINDOW_HOURS * 3600_000;

// Limit 2: how many analyses each visitor may run
const LIMIT = Number(process.env.ANALYSIS_LIMIT || 25);
const WINDOW_HOURS = Number(process.env.LIMIT_WINDOW_HOURS || 24);
const WINDOW_MS = WINDOW_HOURS * 3600_000;

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "dist");

const SCHEMA = `Return ONLY valid JSON with exactly this shape:
{
  "title": string,
  "summary": string (2-4 sentences),
  "problems": [string],
  "recommendations": [{"title": string, "detail": string, "priority": "high" | "medium" | "low"}],
  "solutions": [{"title": string, "detail": string}],
  "impact": string (environmental impact considerations),
  "findings": [{"label": string, "value": string}],
  "flow": [string] (an ordered list of 4-7 short step names for a pathway diagram),
  "disclaimer": string
}
Everything you produce is an AI-generated concept or estimate, never a measured value. State this in "disclaimer".
If information is missing, state your assumptions in "summary". Do not invent precise numeric measurements.`;

const ENGINES = {
  nature: {
    image: "required",
    role: `You are NATURE CODE, a biomimicry intelligence engine. Look at the image. Identify the organism, structure or natural pattern shown and explain the mechanism behind it. Propose biomimicry-inspired design, architectural and engineering concepts. "findings" should cover the organism/feature, its key mechanism and application ideas. "flow" should go from natural principle to a finished product concept.`,
  },
  material: {
    image: "required",
    role: `You are MATERIAL TIME MACHINE, a circular-materials engine. Look at the image. Identify the object, its likely materials and its apparent condition. Give repair recommendations, reuse and upcycling ideas, recycling pathways and material recovery suggestions. "flow" must be a circular-economy pathway (for example Use, Repair, Reuse, Recycle, Recover).`,
  },
  resource: {
    image: "optional",
    role: `You are RESOURCE TWIN, a resource-matching engine. Using the surplus and demand described, find matches between them, explain compatibility, availability and logistics considerations, and recommend circular resource flows. "findings" should list matches (label = surplus to demand, value = why it fits). "flow" is the circular resource flow.`,
  },
  thermal: {
    image: "optional",
    role: `You are THERMAL EARTH, a passive-cooling and climate-responsive design engine. Using the site information, give climate and thermal analysis, passive cooling recommendations, building orientation suggestions, natural ventilation strategies and shading analysis. All of this is a generated concept based on general principles, NOT measured sensor data. Say so clearly in "summary" and "disclaimer". "flow" is a sequence of passive-cooling strategy steps.`,
  },
  ecosystem: {
    image: "optional",
    role: `You are ECOSYSTEM REBIRTH, an ecological restoration engine. Using the ecosystem information, give restoration analysis, biodiversity recommendations, native vegetation suggestions and regeneration strategies. Recommend verifying species lists with local ecologists. "flow" is the restoration pathway from assessment to long-term monitoring.`,
  },
};

function buildPrompt(engineId, inputs) {
  const e = ENGINES[engineId];
  const lines = Object.entries(inputs || {})
    .filter(([, v]) => typeof v === "string" && v.trim())
    .map(([k, v]) => `- ${k}: ${v.trim().slice(0, 4000)}`)
    .join("\n");
  return `${e.role}\n\nUser input:\n${lines || "(no text provided)"}\n\n${SCHEMA}`;
}

async function callGemini(prompt, image) {
  const parts = [{ text: prompt }];
  if (image?.data) {
    parts.push({ inline_data: { mime_type: image.mimeType || "image/jpeg", data: image.data } });
  }
  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.7 },
      }),
    }
  );
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data?.error?.message || `Gemini request failed (${r.status})`);
  const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
  if (!text) throw new Error("Gemini returned an empty response.");
  try {
    return JSON.parse(text.replace(/^```json\s*|```\s*$/g, "").trim());
  } catch {
    throw new Error("Gemini returned a response that could not be parsed.");
  }
}

function clientIp(req) {
  return (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket.remoteAddress || "unknown";
}

const isLocal = (ip) => ip === "::1" || ip === "127.0.0.1" || ip === "::ffff:127.0.0.1";

/* ---------- Limit 1: 25 different visitors per hour ---------- */
// Each visitor is let in once and keeps access for VISITOR_WINDOW_HOURS from their first visit.
const visitors = new Map(); // ip -> time first admitted

function pruneVisitors() {
  const now = Date.now();
  for (const [ip, t] of visitors) if (now - t >= VISITOR_WINDOW_MS) visitors.delete(ip);
}

// Returns { ok: true } or { ok: false, waitMinutes }
function admit(ip) {
  if (isLocal(ip)) return { ok: true };
  pruneVisitors();
  if (visitors.has(ip)) return { ok: true };
  if (visitors.size < VISITOR_LIMIT) {
    visitors.set(ip, Date.now());
    return { ok: true };
  }
  const oldest = Math.min(...visitors.values());
  const waitMs = Math.max(0, oldest + VISITOR_WINDOW_MS - Date.now());
  return { ok: false, waitMinutes: Math.max(1, Math.ceil(waitMs / 60000)) };
}

/* ---------- Limit 2: analyses per person ---------- */
const hits = new Map();

function recentHits(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  hits.set(ip, recent);
  return recent;
}
const isLimited = (ip) => recentHits(ip).length >= LIMIT;
const recordUse = (ip) => recentHits(ip).push(Date.now());

setInterval(() => {
  for (const ip of hits.keys()) if (recentHits(ip).length === 0) hits.delete(ip);
  pruneVisitors();
}, 600_000).unref();

/* ---------- Helpers ---------- */
function send(res, status, body, extra = {}) {
  const headers = { "Content-Type": "application/json", ...extra };
  if (!IS_PROD) {
    headers["Access-Control-Allow-Origin"] = "*";
  } else if (ALLOWED_ORIGIN) {
    headers["Access-Control-Allow-Origin"] = ALLOWED_ORIGIN;
  }
  headers["Access-Control-Allow-Headers"] = "Content-Type";
  headers["Access-Control-Allow-Methods"] = "GET,POST,OPTIONS";
  res.writeHead(status, headers);
  res.end(JSON.stringify(body));
}

function fullPage(res, waitMinutes) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NEXUS AI – At capacity</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(circle at 20% 0%,#0b2218,#050B09 60%);color:#F0FFF5;font-family:system-ui,sans-serif;padding:1rem}
.box{max-width:480px;text-align:center;padding:2rem;border:1px solid rgba(85,255,154,.25);border-radius:18px;background:rgba(16,35,26,.6);box-shadow:0 0 40px rgba(85,255,154,.12)}
h1{margin:.2rem 0 1rem;letter-spacing:.12em;color:#55FF9A}p{color:#b9d3c3;line-height:1.6}strong{color:#F0FFF5}
</style></head><body><div class="box"><div style="font-size:2.4rem;color:#55FF9A">&#9672;</div><h1>NEXUS AI</h1>
<p>The platform is at capacity right now. Only ${VISITOR_LIMIT} visitors can use it per hour.</p>
<p>Please try again in about <strong>${waitMinutes} minute${waitMinutes === 1 ? "" : "s"}</strong>.</p></div></body></html>`;
  res.writeHead(503, { "Content-Type": "text/html; charset=utf-8", "Retry-After": String(waitMinutes * 60), "Cache-Control": "no-store" });
  res.end(html);
}

function readBody(req, limit = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error("Request too large."));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2",
  ".woff": "font/woff", ".txt": "text/plain", ".map": "application/json",
};

function serveStatic(req, res) {
  if (!fs.existsSync(DIST)) {
    res.writeHead(200, { "Content-Type": "text/plain" });
    return res.end("NEXUS AI API is running. The website has not been built yet (run: npm run build).");
  }
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  let file = path.normalize(path.join(DIST, urlPath));
  if (!file.startsWith(DIST)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, "index.html");
  const ext = path.extname(file).toLowerCase();
  const headers = { "Content-Type": MIME[ext] || "application/octet-stream" };
  headers["Cache-Control"] = file.includes(`${path.sep}assets${path.sep}`)
    ? "public, max-age=31536000, immutable"
    : "no-cache";
  res.writeHead(200, headers);
  fs.createReadStream(file).pipe(res);
}

http
  .createServer(async (req, res) => {
    if (req.method === "OPTIONS") return send(res, 204, {});
    try {
      // Health check is always open so Render can see the server is alive
      if (req.method === "GET" && req.url === "/api/health") {
        return send(res, 200, { ok: true, geminiConfigured: Boolean(KEY), model: MODEL });
      }

      const ip = clientIp(req);
      const gate = admit(ip);
      if (!gate.ok) {
        if (req.url.startsWith("/api/")) {
          return send(
            res,
            503,
            { error: `NEXUS AI is at capacity (${VISITOR_LIMIT} visitors per hour). Please try again in about ${gate.waitMinutes} minute(s).` },
            { "Retry-After": String(gate.waitMinutes * 60) }
          );
        }
        return fullPage(res, gate.waitMinutes);
      }

      if (req.method === "POST" && req.url === "/api/analyze") {
        if (!KEY) return send(res, 500, { error: "The server is missing its Gemini API key." });

        if (isLimited(ip)) {
          return send(res, 429, {
            error: `You have used all ${LIMIT} analyses allowed in ${WINDOW_HOURS} hours. Please come back later.`,
          });
        }

        const body = JSON.parse((await readBody(req)) || "{}");
        const engine = ENGINES[body.engine];
        if (!engine) return send(res, 400, { error: "Unknown engine." });
        if (engine.image === "required" && !body.image?.data) {
          return send(res, 400, { error: "This engine needs an image." });
        }

        const result = await callGemini(buildPrompt(body.engine, body.inputs), body.image);
        recordUse(ip); // only successful analyses count
        return send(res, 200, { result, remaining: Math.max(0, LIMIT - recentHits(ip).length) });
      }
      if (req.method === "GET" || req.method === "HEAD") return serveStatic(req, res);
      send(res, 404, { error: "Not found." });
    } catch (err) {
      console.error("[server]", err.message);
      send(res, 500, { error: err.message || "Server error." });
    }
  })
  .listen(PORT, () =>
    console.log(
      `NEXUS AI running at http://localhost:${PORT} (${VISITOR_LIMIT} visitors per ${VISITOR_WINDOW_HOURS}h, ${LIMIT} analyses per ${WINDOW_HOURS}h per person)`
    )
  );