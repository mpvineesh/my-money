// Live mutual-fund NAV sourced from AMFI via the app API server. Keeping the
// provider request server-side avoids relying on the provider's browser CORS headers.
import { getAiServerUrl } from './aiServer';

const BASE = `${getAiServerUrl()}/api/nav`;
const LIST_CACHE_KEY = 'mf-scheme-list-v1';
const LIST_TTL_MS = 24 * 60 * 60 * 1000; // the full scheme list changes rarely

let listPromise = null;

// The provider sends dd-mm-yyyy; the app stores and compares YYYY-MM-DD.
export function toIsoNavDate(value) {
  const text = String(value || '').trim();
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(text);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : text;
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// The NAV server sleeps when idle (free hosting) and its first reply can be slow or
// fail. Retry a couple of times with a short back-off before giving up.
async function fetchWithRetry(url, attempts = 3) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok || (response.status >= 400 && response.status < 500)) return response;
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    if (attempt < attempts - 1) await sleep(2500 * (attempt + 1));
  }
  throw lastError || new Error('NAV request failed');
}

// Fire-and-forget request that wakes the NAV server so the first real lookup is fast.
let warmed = false;
export function warmNavServer() {
  if (warmed) return;
  warmed = true;
  fetch(`${getAiServerUrl()}/api/health`).catch(() => {});
}

// The full scheme list is large, so fetch it at most once per day (memory + localStorage).
export async function getSchemeList() {
  try {
    const cached = JSON.parse(localStorage.getItem(LIST_CACHE_KEY) || 'null');
    if (cached && Array.isArray(cached.list) && Date.now() - cached.at < LIST_TTL_MS) return cached.list;
  } catch { /* ignore bad cache */ }

  if (!listPromise) {
    listPromise = fetchWithRetry(`${BASE}/schemes`)
      .then(async (response) => {
        if (!response.ok) throw new Error(`NAV scheme list request failed (HTTP ${response.status}).`);
        return response.json();
      })
      .then((list) => {
        try { localStorage.setItem(LIST_CACHE_KEY, JSON.stringify({ at: Date.now(), list })); } catch { /* ignore */ }
        return list;
      })
      .catch((err) => { listPromise = null; throw err; });
  }
  return listPromise;
}

export async function searchSchemes(query, limit = 25) {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 3) return [];
  const list = await getSchemeList();
  const out = [];
  for (const scheme of list) {
    if (String(scheme.schemeName).toLowerCase().includes(q)) {
      out.push({ schemeCode: String(scheme.schemeCode), schemeName: scheme.schemeName });
      if (out.length >= limit) break;
    }
  }
  return out;
}

// NAV on a specific date (nearest published NAV on/before isoDate, YYYY-MM-DD).
// Used when recording a SIP so units are bought at that day's NAV. Returns { nav, date }.
export async function fetchNavOnDate(schemeCode, isoDate) {
  const r = await fetchWithRetry(`${BASE}/${encodeURIComponent(schemeCode)}`);
  if (!r.ok) throw new Error(`NAV history fetch failed (HTTP ${r.status}).`);
  const data = await r.json();
  const rows = data?.data || []; // dd-mm-yyyy, latest first
  const toIso = (ddmmyyyy) => {
    const [d, m, y] = String(ddmmyyyy).split('-');
    return `${y}-${m}-${d}`;
  };
  for (const row of rows) {
    const iso = toIso(row.date);
    if (iso <= isoDate) {
      const nav = Number(row.nav);
      if (Number.isFinite(nav)) return { nav, date: iso };
    }
  }
  const oldest = rows[rows.length - 1];
  const nav = Number(oldest?.nav);
  if (oldest && Number.isFinite(nav)) return { nav, date: toIso(oldest.date) };
  throw new Error('No NAV data');
}

// Latest NAV for a scheme: { schemeCode, schemeName, nav, date }.
export async function fetchLatestNav(schemeCode) {
  const r = await fetchWithRetry(`${BASE}/${encodeURIComponent(schemeCode)}/latest`);
  if (!r.ok) throw new Error(`NAV fetch failed (HTTP ${r.status}).`);
  const data = await r.json();
  const latest = data?.data?.[0];
  const nav = Number(latest?.nav);
  if (!latest || !Number.isFinite(nav)) throw new Error('No NAV data');
  return { schemeCode: String(schemeCode), schemeName: data?.meta?.scheme_name || '', nav, date: toIsoNavDate(latest.date) };
}
