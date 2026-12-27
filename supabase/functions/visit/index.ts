// Records one page view of bomikwon.com in public.visits.
// Secret used: IPGEOLOCATION_API_KEY (Supabase secrets). SUPABASE_* values are built in.

const ALLOWED_ORIGINS = ["https://bomikwon.com", "https://www.bomikwon.com"];
const MAX_BODY_BYTES = 2048;
const MAX_FIELD_LENGTH = 300;
const GEO_TIMEOUT_MS = 2000;

// Set by the Cloudflare edge in front of Supabase. Tested 2026-12-27 with forged requests: a forged
// cf-connecting-ip is refused (403), and a forged x-forwarded-for is replaced by the real address.
// true-client-ip and forwarded arrive unchanged from the visitor, so never read those.
const IP_HEADER = "cf-connecting-ip";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SECRET_KEY = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")!)["default"];

function clean(value: unknown): string | null {
  if (typeof value !== "string") return null;
  // Postgres rejects NUL characters and halves of a cut emoji
  return value.replaceAll("\0", "").slice(0, MAX_FIELD_LENGTH).toWellFormed() || null;
}

// Stops reading as soon as the limit is passed; Content-Length alone could be missing or wrong.
async function readBody(req: Request): Promise<string | null> {
  if (!req.body) return "";
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for await (const chunk of req.body) {
    size += chunk.byteLength;
    if (size > MAX_BODY_BYTES) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

async function db(method: string, path: string, body: unknown): Promise<Response> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: { apikey: SECRET_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`database ${res.status}: ${await res.text()}`);
  return res;
}

async function addLocation(id: number, ip: string): Promise<void> {
  try {
    const url = new URL("https://api.ipgeolocation.io/v3/ipgeo");
    url.searchParams.set("apiKey", Deno.env.get("IPGEOLOCATION_API_KEY") ?? "");
    url.searchParams.set("ip", ip);
    const res = await fetch(url, { signal: AbortSignal.timeout(GEO_TIMEOUT_MS) });
    if (!res.ok) {
      console.warn("location lookup failed:", res.status);
      return;
    }
    const { location } = await res.json();
    await db("PATCH", `visits?id=eq.${id}`, {
      country: clean(location?.country_name),
      city: clean(location?.city),
    });
  } catch (err) {
    // name only: a fetch error message can contain the URL, and with it the API key
    console.warn("location lookup failed:", err instanceof Error ? err.name : "unknown");
  }
}

Deno.serve(async (req) => {
  const reply = (status: number) => new Response(null, { status });

  if (req.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  if (!ALLOWED_ORIGINS.includes(req.headers.get("origin") ?? "")) return reply(403);

  const ip = req.headers.get(IP_HEADER)?.trim();
  if (!ip) {
    console.error("no client IP header");
    return reply(400);
  }

  let data;
  try {
    const text = await readBody(req);
    if (text === null) return reply(413);
    data = JSON.parse(text);
  } catch {
    return reply(400);
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return reply(400);

  try {
    const res = await db("POST", "rpc/record_visit", {
      p_ip: ip,
      p_timezone: clean(data.timezone),
      p_path: clean(data.path),
      p_referrer: clean(data.referrer),
      p_user_agent: clean(req.headers.get("user-agent")),
    });
    const id = await res.json();
    if (id === null) return reply(429);
    // The visit is saved; the location is filled in afterwards, or stays empty.
    EdgeRuntime.waitUntil(addLocation(id, ip));
    return reply(204);
  } catch (err) {
    console.error(err instanceof Error ? err.message : "unknown error");
    return reply(500);
  }
});
