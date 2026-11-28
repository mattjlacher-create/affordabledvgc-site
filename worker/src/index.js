/**
 * adv-leads: lead intake for affordabledvgc.com.
 *
 * Receives the site's lead form POST (urlencoded or multipart), filters spam,
 * verifies the Cloudflare Turnstile token, emails the lead to Nick via Resend, and
 * 303s the visitor to the thank-you page. If Resend fails, the lead is forwarded to
 * FormSubmit so it is never dropped. See ../README.md.
 *
 * Turnstile: token from `cf-turnstile-response`, checked with siteverify.
 *   - TURNSTILE_SECRET unset (local wrangler dev): check skipped, logged.
 *   - Token missing/empty/too long, success !== true, wrong action or hostname: dropped.
 *   - siteverify unreachable / non-2xx / non-JSON: fail open (lead is sent, error logged).
 * A non-empty Message with no Latin letters at all is dropped as spam.
 *
 * Secrets (env): RESEND_API_KEY, TURNSTILE_SECRET.
 */

const SITE_HOSTS = ["www.affordabledvgc.com", "affordabledvgc.com", "affordabledvgc-site.onrender.com"];
const DEV_HOSTS = ["localhost", "127.0.0.1"];
const DEFAULT_THANK_YOU = "https://www.affordabledvgc.com/thank-you/";
const THANK_YOU_PATHS = ["/thank-you/", "/thank-you/index.html"];

const MAIL_FROM = "Affordable DVGC Website <leads@mail.affordabledvgc.com>";
const MAIL_TO = "affordabledvgc@gmail.com";
const FORMSUBMIT_URL = "https://formsubmit.co/affordabledvgc@gmail.com";

const MIN_FILL_MS = 3000; // faster than this = bot
const MAX_FUTURE_MS = 2 * 60 * 1000; // client clock ahead by more than this = forged
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // tab left open a week is still a real person; older = replayed token
const MAX_BODY_BYTES = 100 * 1024;
const MAX_LINKS_IN_MESSAGE = 2; // 3+ links = link spam

const RESEND_TIMEOUT_MS = 8000;
const TURNSTILE_TIMEOUT_MS = 8000;
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const TURNSTILE_ACTION = "lead";
const TURNSTILE_HOSTS = ["affordabledvgc.com", "www.affordabledvgc.com"];
const MAX_TOKEN_LEN = 2048;
const FALLBACK_TIMEOUT_MS = 6000;

const EMAIL_RE = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[A-Za-z]{2,}$/;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const devMode = DEV_HOSTS.includes(url.hostname);
    const origin = request.headers.get("Origin");
    const corsOrigin = allowedCorsOrigin(origin, devMode);

    if (request.method === "OPTIONS") {
      if (!corsOrigin) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: corsHeaders(corsOrigin, true) });
    }
    if (request.method === "GET" || request.method === "HEAD") {
      return new Response(request.method === "HEAD" ? null : "ok", {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
    if (request.method !== "POST") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD, POST, OPTIONS" } });
    }

    let wantsJson = (request.headers.get("Accept") || "").includes("application/json");
    let redirect = DEFAULT_THANK_YOU;

    const respond = () => {
      if (wantsJson) {
        const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
        if (corsOrigin) Object.assign(headers, corsHeaders(corsOrigin, false));
        return new Response(JSON.stringify({ ok: true, redirect }), { status: 200, headers });
      }
      return new Response(null, { status: 303, headers: { Location: redirect, "Cache-Control": "no-store" } });
    };

    // Request source: Origin first, Referer as a fallback. Neither = reject.
    const sourceHost = requestSourceHost(request);
    if (!sourceHost || !isAllowedHost(sourceHost, devMode)) {
      console.log("drop: origin", sourceHost || "(none)");
      return respond();
    }

    const len = Number(request.headers.get("Content-Length") || 0);
    if (len > MAX_BODY_BYTES) {
      console.log("drop: body too large", len);
      return respond();
    }

    let form;
    try {
      form = await request.formData(); // handles urlencoded and multipart
    } catch (err) {
      console.log("drop: unparsable body", String(err));
      return respond();
    }

    if (str(form.get("_format")).toLowerCase() === "json") wantsJson = true;
    redirect = safeRedirect(str(form.get("_next")), devMode);

    const lead = readLead(form);
    const reason = spamReason(form, lead);
    if (reason) {
      console.log("drop:", reason);
      return respond();
    }

    // Turnstile last, so obvious spam never costs a siteverify call. Never emails on failure.
    const tsReason = await turnstileReason(env, form, request, devMode);
    if (tsReason) {
      console.log("drop:", tsReason);
      return respond();
    }

    // Email: Resend first, FormSubmit if that fails. Errors are logged, never shown.
    try {
      await sendResend(env, lead);
    } catch (err) {
      console.log("resend failed, using FormSubmit fallback:", String(err));
      try {
        await sendFormSubmit(lead, request);
      } catch (err2) {
        console.log("LEAD LOST? FormSubmit fallback failed too:", String(err2));
      }
    }

    return respond();
  },
};

/* ---------------- request checks ---------------- */

function hostOf(value) {
  if (!value || value === "null") return "";
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function requestSourceHost(request) {
  return hostOf(request.headers.get("Origin")) || hostOf(request.headers.get("Referer"));
}

function isAllowedHost(host, devMode) {
  return SITE_HOSTS.includes(host) || (devMode && DEV_HOSTS.includes(host));
}

function allowedCorsOrigin(origin, devMode) {
  if (!origin || origin === "null") return "";
  try {
    const u = new URL(origin);
    if (SITE_HOSTS.includes(u.hostname) && u.protocol === "https:") return u.origin;
    if (devMode && DEV_HOSTS.includes(u.hostname)) return u.origin;
  } catch {}
  return "";
}

function corsHeaders(origin, preflight) {
  const h = { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
  if (preflight) {
    h["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    h["Access-Control-Allow-Headers"] = "Content-Type, Accept";
    h["Access-Control-Max-Age"] = "86400";
  }
  return h;
}

/** Only ever redirect to a thank-you page on our own hosts. */
function safeRedirect(next, devMode) {
  if (!next) return DEFAULT_THANK_YOU;
  try {
    const u = new URL(next);
    const okHost = (u.protocol === "https:" && SITE_HOSTS.includes(u.hostname)) ||
      (devMode && DEV_HOSTS.includes(u.hostname) && (u.protocol === "http:" || u.protocol === "https:"));
    if (okHost && !u.username && !u.password && THANK_YOU_PATHS.includes(u.pathname)) {
      return u.origin + u.pathname;
    }
  } catch {}
  return DEFAULT_THANK_YOU;
}

/* ---------------- lead parsing ---------------- */

function str(v) {
  return typeof v === "string" ? v.trim() : "";
}

function oneLine(s, max) {
  return s.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, max);
}

function readLead(form) {
  // "Service Needed" may arrive as repeated checkbox values (no JS) or one combined
  // "A, B" value (site.js). Handle both, and dedupe.
  const services = [];
  for (const v of form.getAll("Service Needed")) {
    for (const part of str(v).split(",")) {
      const p = oneLine(part, 80);
      if (p && !services.includes(p)) services.push(p);
    }
  }
  const phoneRaw = oneLine(str(form.get("Phone")), 40);
  const email = oneLine(str(form.get("email") || form.get("Email")), 200);
  return {
    name: oneLine(str(form.get("Name")), 120),
    phoneRaw,
    phoneE164: normalizePhone(phoneRaw),
    email,
    emailValid: EMAIL_RE.test(email),
    town: oneLine(str(form.get("Address/Town")), 200),
    services,
    message: str(form.get("Message")).replace(/\r\n?/g, "\n").slice(0, 5000),
    page: oneLine(str(form.get("Page")), 300),
    subjectPosted: oneLine(str(form.get("_subject")), 250),
    next: str(form.get("_next")),
    template: str(form.get("_template")),
  };
}

/** US 10-digit (or 1 + 10) -> +1XXXXXXXXXX; other 11-15 digit numbers -> +digits; else "". */
function normalizePhone(raw) {
  const d = raw.replace(/\D/g, "");
  if (d.length === 10) return "+1" + d;
  if (d.length === 11 && d[0] === "1") return "+" + d;
  if (raw.trim().startsWith("+") && d.length >= 11 && d.length <= 15) return "+" + d;
  return "";
}

function displayPhone(lead) {
  const p = lead.phoneE164;
  if (p.startsWith("+1") && p.length === 12) return `(${p.slice(2, 5)}) ${p.slice(5, 8)}-${p.slice(8)}`;
  return p || lead.phoneRaw;
}

function serviceText(lead) {
  return lead.services.join(", ") || "General inquiry";
}

function countLinks(s) {
  return (s.match(/https?:\/\/|www\.|\[url|<a\s/gi) || []).length;
}

function spamReason(form, lead) {
  if (str(form.get("_honey"))) return "honeypot";

  const ts = str(form.get("_ts"));
  if (ts) {
    // Missing _ts (no JS, stale cache) is fine; a present-but-bad one is not.
    if (!/^\d{12,14}$/.test(ts)) return "ts unparsable";
    const age = Date.now() - Number(ts);
    if (-age > MAX_FUTURE_MS) return "ts in future";
    // Negative age within the skew window: client clock is a bit fast, can't judge speed, let it through.
    if (age >= 0 && age < MIN_FILL_MS) return "too fast";
    if (age > MAX_AGE_MS) return "ts too old";
  }

  if (!lead.phoneE164 && !lead.emailValid) return "no phone or email";
  if (countLinks(lead.message) > MAX_LINKS_IN_MESSAGE) return "link spam";
  if (countLinks(lead.name) > 0 || countLinks(lead.town) > 0) return "link in name/town";
  // Message is optional; a non-empty one written with no Latin letters at all is spam here.
  if (lead.message && !/[A-Za-z]/.test(lead.message)) return "no latin letters";
  return "";
}

/* ---------------- Cloudflare Turnstile ---------------- */

/** Returns a drop reason, or "" to let the lead through. */
async function turnstileReason(env, form, request, devMode) {
  const secret = typeof env.TURNSTILE_SECRET === "string" ? env.TURNSTILE_SECRET.trim() : "";
  if (!secret) {
    console.log("turnstile: TURNSTILE_SECRET not set, check skipped");
    return "";
  }

  const raw = form.get("cf-turnstile-response");
  const token = typeof raw === "string" ? raw.trim() : "";
  if (!token || token.length > MAX_TOKEN_LEN) return "turnstile missing/invalid token";

  const body = new URLSearchParams();
  body.set("secret", secret);
  body.set("response", token);
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) body.set("remoteip", ip);

  let data;
  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(TURNSTILE_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`siteverify HTTP ${res.status}`);
    data = await res.json();
    if (!data || typeof data !== "object") throw new Error("siteverify: not a JSON object");
  } catch (err) {
    // Fail open: don't lose a real customer because Cloudflare was briefly unreachable.
    console.log("turnstile: siteverify error, failing open:", String(err));
    return "";
  }

  if (data.success !== true) {
    return "turnstile failed " + JSON.stringify(data["error-codes"] || []);
  }
  if (data.action && data.action !== TURNSTILE_ACTION) return "turnstile action " + String(data.action).slice(0, 50);
  if (data.hostname) {
    const h = String(data.hostname).toLowerCase();
    if (!TURNSTILE_HOSTS.includes(h) && !(devMode && DEV_HOSTS.includes(h))) {
      return "turnstile hostname " + h.slice(0, 100);
    }
  }
  return "";
}

/* ---------------- email (Resend) ---------------- */

function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function subjectFor(lead) {
  if (lead.subjectPosted.startsWith("New Lead:")) return lead.subjectPosted;
  return `New Lead: ${lead.name} - ${serviceText(lead)} (affordabledvgc.com)`;
}

function easternTime() {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date()) + " ET";
}

function buildEmail(lead) {
  const when = easternTime();
  const phoneShown = displayPhone(lead);
  const rows = [
    ["Name", lead.name || "(not given)", null],
    ["Phone", phoneShown || "(not given)", lead.phoneE164 ? `tel:${lead.phoneE164}` : null],
    ["Email", lead.email || "(not given)", lead.emailValid ? `mailto:${lead.email}` : null],
    ["Service Needed", serviceText(lead), null],
    ["Address/Town", lead.town || "(not given)", null],
    ["Message", lead.message || "(none)", null],
    ["Page", lead.page || "(unknown)", null],
    ["Received", when, null],
  ];

  const td = "padding:8px 12px;border-bottom:1px solid #e5e5e5;vertical-align:top;";
  const htmlRows = rows.map(([label, value, href]) => {
    let v = esc(value).replace(/\n/g, "<br>");
    if (href) {
      const big = label === "Phone" ? "font-size:20px;font-weight:bold;" : "";
      v = `<a href="${esc(href)}" style="color:#c2410c;${big}">${v}</a>`;
    }
    return `<tr><th align="left" style="${td}color:#555;font-weight:600;white-space:nowrap;">${esc(label)}</th><td style="${td}color:#111;">${v}</td></tr>`;
  }).join("");

  const html = `<!DOCTYPE html><html><body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.4;background:#fff;">
<h2 style="margin:0 0 12px;font-size:18px;color:#111;">New website lead</h2>
<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;max-width:600px;">${htmlRows}</table>
</body></html>`;

  const text = rows.map(([label, value]) => {
    if (label === "Phone" && lead.phoneE164) return `Phone: ${phoneShown} (tel:${lead.phoneE164})`;
    if (label === "Message" && value.includes("\n")) return `Message:\n${value}`;
    return `${label}: ${value}`;
  }).join("\n");

  return { subject: subjectFor(lead), html, text };
}

async function sendResend(env, lead) {
  if (!env.RESEND_API_KEY) throw new Error("RESEND_API_KEY not set");
  const { subject, html, text } = buildEmail(lead);
  const payload = { from: MAIL_FROM, to: [MAIL_TO], subject, html, text };
  if (lead.emailValid) payload.reply_to = lead.email;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
  });
  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`Resend ${res.status}: ${detail}`);
  }
}

/* ---------------- fallback (FormSubmit) ---------------- */

async function sendFormSubmit(lead, request) {
  const body = new URLSearchParams();
  body.set("Name", lead.name);
  body.set("Phone", lead.phoneRaw);
  body.set("email", lead.email);
  body.set("Address/Town", lead.town);
  body.set("Service Needed", lead.services.join(", "));
  body.set("Message", lead.message);
  body.set("Page", lead.page);
  body.set("_subject", subjectFor(lead));
  body.set("_next", DEFAULT_THANK_YOU);
  body.set("_template", lead.template || "box");
  body.set("_captcha", "false");

  // FormSubmit ties submissions to the referring site; pass the (already allowlisted) page through.
  const referer = request.headers.get("Referer") || "https://www.affordabledvgc.com/";
  const res = await fetch(FORMSUBMIT_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Referer: referer, Origin: "https://www.affordabledvgc.com" },
    body,
    redirect: "manual",
    signal: AbortSignal.timeout(FALLBACK_TIMEOUT_MS),
  });
  if (res.status >= 400) throw new Error(`FormSubmit ${res.status}`);
  console.log("FormSubmit fallback accepted:", res.status);
}
