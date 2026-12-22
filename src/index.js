import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { createHash } from 'crypto';

const META_BASE = 'https://api.meta.ai/v1';
const ANSWER_TTL_MS = 7 * 24 * 3600 * 1000;
const HOURLY_CAP = 60;
const BURST_GAP_MS = 4000;

function answerKey(query, language, length, context) {
  const norm = String(query || '').toLowerCase().trim().replace(/\s+/g, ' ');
  const ch = createHash('sha256').update(String(context || '')).digest('hex').slice(0, 16);
  return `ans3-${createHash('sha256').update(`${language}|${length}|${norm}|${ch}`).digest('hex')}`;
}

async function callMeta(input) {
  const key = process.env.META_API_KEY || '';
  if (!key) return { error: 'Server is missing its API key.' };
  const resp = await fetch(`${META_BASE}/responses`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'muse-spark-1.3',
      input,
      tools: [{ type: 'web_search' }],
      include: ['web_search_call.action.sources'],
    }),
  });
  if (!resp.ok) return { error: `Research service error (${resp.status}).` };
  const data = await resp.json();
  let text = '';
  const seen = new Set();
  const citations = [];
  for (const item of data.output || []) {
    // The model sometimes skips annotations; the search tool's own
    // open_page URLs are a reliable fallback citation source.
    if (item.type === 'web_search_call') {
      const a = item.action || {};
      if (a.url && !seen.has(a.url)) {
        seen.add(a.url);
        citations.push({ title: titleFromUrl(a.url), url: a.url });
      }
      for (const s of a.sources || []) {
        if (s.url && !seen.has(s.url)) {
          seen.add(s.url);
          citations.push({ title: titleFromUrl(s.url), url: s.url });
        }
      }
      continue;
    }
    if (item.type !== 'message') continue;
    for (const c of item.content || []) {
      if (c.type === 'output_text') {
        text = c.text || '';
        for (const a of c.annotations || []) {
          if (!a.url || seen.has(a.url)) continue;
          seen.add(a.url);
          citations.push({ title: a.title || a.url, url: a.url });
        }
      }
    }
  }
  if (!text) return { error: 'Empty answer from research service.' };
  return { text, citations };
}

function titleFromUrl(u) {
  try {
    const p = new URL(u);
    const segs = p.pathname.split('/').filter(Boolean);
    let slug = segs.length ? decodeURIComponent(segs[segs.length - 1]) : '';
    slug = slug.replace(/\.(html?|php|aspx?)$/i, '').replace(/[-_+]+/g, ' ').trim();
    if (!slug) return p.hostname.replace(/^www\./, '');
    return slug.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1)).slice(0, 120);
  } catch {
    return u;
  }
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function escHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const resolver = new Resolver();

resolver.define('research', async (req) => {
  const { query = '', context = '', language = 'English', length = 'Detailed', contentId = '', macroId = '' } = (req && req.payload) || {};
  const q = String(query).trim();
  if (!q) return { error: 'Ask a question first.' };
  if (q.length > 4000) return { error: 'Question too long (max 4000 characters).' };

  // Global answer cache: anyone's repeat is free for everyone on this site.
  const aKey = answerKey(q, language, length, context);
  try {
    const hit = await kvs.get(aKey);
    if (hit && hit.text && Date.now() - (hit.ts || 0) < ANSWER_TTL_MS) {
      return { text: hit.text, citations: hit.cites || [], cached: true };
    }
  } catch (e) {}

  // Burst guard: one live generation per macro every few seconds.
  if (contentId) {
    const bKey = `rl-burst-${contentId}-${macroId || 'shared'}`;
    try {
      const last = await kvs.get(bKey);
      if (last && Date.now() - last < BURST_GAP_MS) {
        return { error: 'One answer at a time — try again in a few seconds.' };
      }
      await kvs.set(bKey, Date.now());
    } catch (e) {}
  }

  // Hourly installation cap: shared credit protection.
  try {
    const hour = new Date().toISOString().slice(0, 13).replace(/[^0-9]/g, '');
    const hKey = `rl-hour-${hour}`;
    const count = (await kvs.get(hKey)) || 0;
    if (count >= HOURLY_CAP) {
      return { error: 'The site research budget is spent for this hour — try again later.' };
    }
    await kvs.set(hKey, count + 1);
  } catch (e) {}

  const cap = length === 'Brief' ? 150 : 350;
  const lang = language && language !== 'English'
    ? `You MUST reply entirely in ${language}. Do not use any other language.\n\n`
    : '';
  const fullInput = `${lang}You MUST call web_search before answering. Never answer from memory. Answer with cited facts in under ${cap} words. Every answer MUST include at least 2 source citations attached to the facts they support.\n\nQuestion: ${q}${context ? `\n\nContext:\n${String(context).slice(0, 2000)}` : ''}`;
  const out = await callMeta(fullInput);
  if (out && out.text) {
    // Never bank a citation-less answer.
    if (out.citations && out.citations.length > 0) {
      try {
        await kvs.set(aKey, { text: out.text, cites: out.citations || [], ts: Date.now() });
      } catch (e) {}
    }
    out.cached = false;
  }
  return out;
});

resolver.define('pageGet', async (req) => {
  const { contentId = '' } = (req && req.payload) || {};
  if (!contentId) return { error: 'No page context.' };
  try {
    const resp = await api.asApp().requestConfluence(
      route`/wiki/api/v2/pages/${contentId}?body-format=storage`,
      { headers: { Accept: 'application/json' } }
    );
    if (!resp.ok) {
      const detail = await resp.text().catch(() => '');
      console.log(`pageGet failed: status=${resp.status} body=${detail.slice(0, 300)}`);
      return { error: `Could not read page (${resp.status}).` };
    }
    const data = await resp.json();
    return {
      title: data.title || '',
      version: (data.version && data.version.number) || 0,
      text: stripHtml(data.body && data.body.storage && data.body.storage.value).slice(0, 4000),
    };
  } catch (e) {
    console.log(`pageGet exception: ${(e && e.message) || e}`);
    return { error: 'Could not read page.' };
  }
});

resolver.define('pageAppend', async (req) => {
  const { contentId = '', html = '', title = '' } = (req && req.payload) || {};
  if (!contentId || !html) return { error: 'Nothing to insert.' };
  try {
    const get = await api.asApp().requestConfluence(
      route`/wiki/api/v2/pages/${contentId}?body-format=storage`,
      { headers: { Accept: 'application/json' } }
    );
    if (!get.ok) return { error: `Could not read page (${get.status}).` };
    const data = await get.json();
    const oldBody = (data.body && data.body.storage && data.body.storage.value) || '';
    const pageTitle = title || data.title || 'Page';
    // html arrives pre-formatted (and pre-escaped) by the UI.
    const block = `<h3>VoxResearch answer</h3><blockquote>${html}</blockquote>`;
    const newVersion = ((data.version && data.version.number) || 1) + 1;
    const put = await api.asApp().requestConfluence(route`/wiki/api/v2/pages/${contentId}`, {
      method: 'PUT',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: contentId,
        status: 'current',
        title: pageTitle,
        body: { representation: 'storage', value: oldBody + block },
        version: { number: newVersion, message: 'VoxResearch answer inserted' },
      }),
    });
    if (!put.ok) {
      const detail = await put.text().catch(() => '');
      console.log(`pageAppend failed: status=${put.status} body=${detail.slice(0, 500)}`);
      return { error: `Could not update page (${put.status}): ${detail.slice(0, 200) || 'no details'}` };
    }
    return { ok: true };
  } catch (e) {
    console.log(`pageAppend exception: ${(e && e.message) || e}`);
    return { error: `Could not update page: ${String((e && e.message) || e).slice(0, 200)}` };
  }
});

resolver.define('macroSave', async (req) => {
  const { contentId = '', macroId = '', state = null } = (req && req.payload) || {};
  if (!contentId || !state) return { ok: false };
  try {
    await kvs.set(`macro-page-${contentId}-${macroId || 'shared'}`, {
      q: String(state.q || '').slice(0, 300),
      answer: String(state.answer || '').slice(0, 6000),
      cites: (state.cites || []).slice(0, 20),
      language: state.language || 'English',
      length: state.length || 'Detailed',
      ts: Date.now(),
    });
    return { ok: true };
  } catch (e) {
    return { ok: false };
  }
});

resolver.define('macroLoad', async (req) => {
  const { contentId = '', macroId = '' } = (req && req.payload) || {};
  if (!contentId) return { state: null };
  try {
    return { state: (await kvs.get(`macro-page-${contentId}-${macroId || 'shared'}`)) || null };
  } catch (e) {
    return { state: null };
  }
});

resolver.define('recentList', async () => {
  try {
    return { items: (await kvs.get('recent-questions')) || [] };
  } catch (e) {
    return { items: [] };
  }
});

resolver.define('recentAdd', async (req) => {
  const { query = '', answer = '' } = (req && req.payload) || {};
  if (!query) return { ok: false };
  try {
    const items = ((await kvs.get('recent-questions')) || [])
      .filter((i) => i.q !== query)
      .slice(0, 7);
    items.unshift({ q: String(query).slice(0, 120), a: String(answer).slice(0, 2000), ts: Date.now() });
    await kvs.set('recent-questions', items);
    return { ok: true };
  } catch (e) {
    return { ok: false };
  }
});

// Rovo action function (named export, wired via the action module).
export async function researchAction(payload) {
  const q = String((payload && payload.query) || '').trim();
  if (!q) return { error: 'Provide a query.' };
  if (q.length > 4000) return { error: 'Question too long (max 4000 characters).' };
  const context = String((payload && payload.context) || '');
  const aKey = answerKey(q, 'English', 'Detailed', context);
  try {
    const hit = await kvs.get(aKey);
    if (hit && hit.text && Date.now() - (hit.ts || 0) < ANSWER_TTL_MS) {
      return { text: hit.text, citations: hit.cites || [], cached: true };
    }
  } catch (e) {}
  const fullInput = `You MUST call web_search before answering. Never answer from memory. Answer with cited facts in under 350 words. Every answer MUST include at least 2 source citations attached to the facts they support.\n\nQuestion: ${q}${context ? `\n\nContext:\n${context.slice(0, 2000)}` : ''}`;
  const out = await callMeta(fullInput);
  if (out && out.text) {
    // Never bank a citation-less answer.
    if (out.citations && out.citations.length > 0) {
      try {
        await kvs.set(aKey, { text: out.text, cites: out.citations || [], ts: Date.now() });
      } catch (e) {}
    }
    out.cached = false;
  }
  return out;
}

export const handler = resolver.getDefinitions();
