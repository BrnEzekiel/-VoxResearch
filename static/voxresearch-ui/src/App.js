import React, { useState, useEffect } from 'react';
import { invoke, view, router } from '@forge/bridge';

// ---------- rich text: headings, quotes, bullets, tables, bold, links ----------

function Inline({ text }) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g);
  return (
    <>
      {parts.map((p, i) => {
        let m = /^\*\*([^*]+)\*\*$/.exec(p);
        if (m) return <strong key={i}>{m[1]}</strong>;
        m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(p);
        if (m) {
          return (
            <a
              key={i}
              href="#"
              onClick={(e) => { e.preventDefault(); router.open(m[2]).catch(() => {}); }}
            >
              {m[1]}
            </a>
          );
        }
        return <span key={i}>{p}</span>;
      })}
    </>
  );
}

function isTableRow(line) {
  return /^\s*\|.*\|\s*$/.test(line);
}
function isTableSep(line) {
  return /^\s*\|?[\s\-|:]+\|?\s*$/.test(line) && line.includes('-');
}
function splitRow(line) {
  return line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
}

function Rich({ text }) {
  const lines = String(text || '').split('\n');
  const blocks = [];
  let quote = [];
  const flushQuote = () => {
    if (quote.length) {
      blocks.push(
        <div key={blocks.length} style={{ borderLeft: '3px solid #f97316', paddingLeft: 10, margin: '8px 0', color: '#5e6c84', fontStyle: 'italic' }}>
          {quote.map((q, i) => <div key={i}><Inline text={q} /></div>)}
        </div>
      );
      quote = [];
    }
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (/^>\s?/.test(line)) {
      quote.push(line.replace(/^>\s?/, ''));
      continue;
    }
    flushQuote();
    if (!line) {
      blocks.push(<div key={blocks.length} style={{ height: 8 }} />);
      continue;
    }
    if (isTableRow(line)) {
      const rows = [];
      while (i < lines.length && isTableRow(lines[i].trim())) {
        if (!isTableSep(lines[i].trim())) rows.push(splitRow(lines[i].trim()));
        i++;
      }
      i--;
      if (rows.length >= 1) {
        blocks.push(
          <table key={blocks.length} style={{ borderCollapse: 'collapse', margin: '8px 0', fontSize: 13, width: '100%' }}>
            <thead>
              <tr>{rows[0].map((h, j) => (
                <th key={j} style={{ borderBottom: '2px solid #dfe1e6', textAlign: 'left', padding: '4px 8px' }}>
                  <Inline text={h} />
                </th>
              ))}</tr>
            </thead>
            <tbody>
              {rows.slice(1).map((r, ri) => (
                <tr key={ri}>{r.map((c, j) => (
                  <td key={j} style={{ borderBottom: '1px solid #ebecf0', padding: '4px 8px' }}>
                    <Inline text={c} />
                  </td>
                ))}</tr>
              ))}
            </tbody>
          </table>
        );
        continue;
      }
    }
    const hm = /^(#{1,3})\s+(.+)$/.exec(line);
    if (hm) {
      blocks.push(
        <div key={blocks.length} style={{ fontWeight: 700, fontSize: hm[1].length === 1 ? 17 : 15, margin: '12px 0 4px', color: '#172b4d' }}>
          <Inline text={hm[2]} />
        </div>
      );
      continue;
    }
    const bm = /^[-*•]\s+(.+)$/.exec(line);
    if (bm) {
      blocks.push(
        <div key={blocks.length} style={{ paddingLeft: 16, textIndent: -12, margin: '2px 0' }}>
          <span style={{ color: '#f97316', fontWeight: 700 }}>• </span>
          <Inline text={bm[1]} />
        </div>
      );
      continue;
    }
    const nm = /^(\d+)[.)]\s+(.+)$/.exec(line);
    if (nm) {
      blocks.push(
        <div key={blocks.length} style={{ paddingLeft: 20, textIndent: -14, margin: '2px 0' }}>
          <span style={{ color: '#f97316', fontWeight: 700 }}>{nm[1]}. </span>
          <Inline text={nm[2]} />
        </div>
      );
      continue;
    }
    blocks.push(<div key={blocks.length} style={{ margin: '4px 0' }}><Inline text={line} /></div>);
  }
  flushQuote();
  return <>{blocks}</>;
}

// ---------- styles ----------

const S = {
  wrap: { fontFamily: 'system-ui, sans-serif', maxWidth: 720, padding: '4px 2px', color: '#172b4d' },
  head: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 },
  logo: { width: 26, height: 26, borderRadius: 7, background: '#f97316', color: '#fff', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15 },
  title: { fontSize: 16, fontWeight: 700 },
  sub: { fontSize: 12, color: '#6b778c', marginBottom: 10 },
  row: { display: 'flex', gap: 8 },
  input: { flex: 1, minWidth: 0, border: '1px solid #dfe1e6', borderRadius: 8, padding: '8px 12px', fontSize: 14, outline: 'none' },
  select: { border: '1px solid #dfe1e6', borderRadius: 8, padding: '8px 6px', fontSize: 12, color: '#42526e', outline: 'none', background: '#fff' },
  btn: { flexShrink: 0, border: 0, borderRadius: 8, padding: '8px 16px', fontSize: 14, fontWeight: 600, background: '#f97316', color: '#fff', cursor: 'pointer' },
  btnOff: { opacity: 0.5, cursor: 'default' },
  mini: { border: '1px solid #dfe1e6', borderRadius: 8, padding: '5px 10px', fontSize: 12, color: '#42526e', background: '#fff', cursor: 'pointer' },
  card: { marginTop: 12, border: '1px solid #ebecf0', borderRadius: 10, padding: '12px 14px', background: '#fafbfc', fontSize: 14, lineHeight: 1.6 },
  err: { marginTop: 12, border: '1px solid #ffbdad', borderRadius: 10, padding: '10px 14px', background: '#fffae6', fontSize: 13, color: '#974f0c' },
  srcHead: { marginTop: 10, fontSize: 11, fontWeight: 700, letterSpacing: 1, color: '#6b778c' },
  src: { fontSize: 13, marginTop: 4 },
  foot: { marginTop: 10, fontSize: 11, color: '#97a0af' },
  tools: { display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 },
  sample: { border: '1px solid #ebecf0', borderRadius: 999, padding: '4px 12px', fontSize: 12, color: '#6b778c', background: '#fff', cursor: 'pointer' },
};

const SAMPLES = [
  'What causes lightning?',
  'Explain black holes simply',
  'Latest news in artificial intelligence',
];

// Device answer cache: repeats never leave the browser.
const DC_PREFIX = 'vox_ac2_';
const DC_TTL = 7 * 24 * 3600 * 1000;
const DC_MAX = 50;

function dcHash(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

function dcKey(query, language, length, context) {
  const norm = String(query || '').toLowerCase().trim().replace(/\s+/g, ' ');
  return DC_PREFIX + dcHash(`${language}|${length}|${norm}|${String(context || '').length}`);
}

function dcGet(query, language, length, context) {
  try {
    const raw = localStorage.getItem(dcKey(query, language, length, context));
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (!v || !v.answer || Date.now() - (v.ts || 0) > DC_TTL) return null;
    return v;
  } catch {
    return null;
  }
}

function dcSet(query, language, length, context, answer, citations) {
  if (!answer) return;
  try {
    localStorage.setItem(
      dcKey(query, language, length, context),
      JSON.stringify({ answer, citations: citations || [], ts: Date.now() })
    );
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(DC_PREFIX)) keys.push(k);
    }
    if (keys.length > DC_MAX) {
      const scored = keys.map((k) => {
        try { return [k, JSON.parse(localStorage.getItem(k)).ts || 0]; } catch { return [k, 0]; }
      }).sort((a, b) => a[1] - b[1]);
      for (let i = 0; i < scored.length - DC_MAX; i++) localStorage.removeItem(scored[i][0]);
    }
  } catch {}
}

// ---------- app ----------

function App() {
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);
  const [answer, setAnswer] = useState('');
  const [cites, setCites] = useState([]);
  const [error, setError] = useState('');
  const [language, setLanguage] = useState('English');
  const [length, setLength] = useState('Brief');
  const [follow, setFollow] = useState('');
  const [copied, setCopied] = useState('');
  const [recent, setRecent] = useState([]);
  const [showRecent, setShowRecent] = useState(false);
  const [selText, setSelText] = useState('');
  const [contentId, setContentId] = useState('');
  const [insertMsg, setInsertMsg] = useState('');
  const [lastQuery, setLastQuery] = useState('');
  const [wasCached, setWasCached] = useState(false);

  const [pageSamples, setPageSamples] = useState(null);

  const [macroId, setMacroId] = useState('');
  const [booted, setBooted] = useState(false);

  useEffect(() => {
    const safety = setTimeout(() => setBooted(true), 4000);
    view.getContext()
      .then((ctx) => {
        clearTimeout(safety);
        setBooted(true);
        const ext = (ctx && (ctx.extensionContext || ctx.extension)) || {};
        setSelText(ext.selectedText || ext.selectionText || '');
        const cid = (ext.content && ext.content.id) || ext.contentId || ext.pageId || '';
        const mid = (ctx && (ctx.localId || ctx.migratedForgeLocalId)) || '';
        setContentId(cid);
        setMacroId(mid);
        // Page-aware samples from the title AND body text.
        if (cid) {
          invoke('pageGet', { contentId: cid })
            .then((page) => {
              const title = (page && page.title) || '';
              const body = (page && page.text) || '';
              const stop = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'test', 'page', 'untitled', 'new', 'being', 'tested', 'your', 'you', 'are']);
              const freq = {};
              const order = [];
              (`${title} ${title} ${body}`.split(/[^A-Za-z]+/)).forEach((raw) => {
                const w = raw.toLowerCase();
                if (w.length < 4 || stop.has(w)) return;
                if (!freq[w]) { freq[w] = 0; order.push(raw); }
                freq[w] += 1;
              });
              const ranked = order.sort((a, b) => freq[b.toLowerCase()] - freq[a.toLowerCase()]);
              if (ranked.length > 0) {
                const kw = ranked[0];
                const kw2 = ranked[1] || kw;
                setPageSamples([
                  `What is ${kw}?`,
                  `Explain ${title && title.toLowerCase() !== 'test' ? title.slice(0, 60) : kw} simply`,
                  `How does ${kw2} relate to ${kw}?`,
                ]);
              }
            })
            .catch(() => {});
        }
        // Restore this macro's last answer so refresh/publish never wipes it.
        // Keyed per macro instance: a second macro on the page starts fresh.
        if (cid) {
          invoke('macroLoad', { contentId: cid, macroId: mid })
            .then((r) => {
              if (r && r.state && r.state.answer) {
                setLastQuery(r.state.q || '');
                setAnswer(r.state.answer);
                setCites(r.state.cites || []);
                if (r.state.language) setLanguage(r.state.language);
                if (r.state.length) setLength(r.state.length);
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
    invoke('recentList', {})
      .then((r) => r && r.items && setRecent(r.items))
      .catch(() => {});
  }, []);

  async function runResearch(query, context) {
    const ctx = context || '';
    // Device cache first: instant, free, offline-friendly.
    const hit = dcGet(query, language, length, ctx);
    if (hit) {
      setError('');
      setAnswer(hit.answer);
      setCites(hit.citations || []);
      setLastQuery(query);
      setWasCached(true);
      return;
    }
    setLoading(true);
    setError('');
    setAnswer('');
    setCites([]);
    setInsertMsg('');
    setWasCached(false);
    try {
      const res = await invoke('research', { query, context: ctx, language, length, contentId, macroId });
      if (!res || res.error) {
        setError((res && res.error) || 'Something went wrong.');
      } else {
        setAnswer(res.text || '');
        setCites(res.citations || []);
        setLastQuery(query);
        setWasCached(!!res.cached);
        dcSet(query, language, length, ctx, res.text || '', res.citations || []);
        invoke('recentAdd', { query, answer: res.text || '' }).catch(() => {});
        if (contentId) {
          invoke('macroSave', {
            contentId,
            macroId,
            state: { q: query, answer: res.text || '', cites: res.citations || [], language, length },
          }).catch(() => {});
        }
        invoke('recentList', {})
          .then((r) => r && r.items && setRecent(r.items))
          .catch(() => {});
      }
    } catch (e) {
      const msg = String((e && e.message) || e || '');
      setError(
        /timed?\s?out/i.test(msg)
          ? 'That answer is taking too long — try a shorter, more specific question.'
          : 'Could not reach the research service. Try again.'
      );
    }
    setLoading(false);
  }

  function ask() {
    const query = q.trim();
    if (!query || loading) return;
    runResearch(query, '');
  }

  function askFollow() {
    const f = follow.trim();
    if (!f || loading || !answer) return;
    runResearch(f, `Earlier question: ${lastQuery}\nEarlier answer:\n${answer.slice(0, 3000)}`);
    setFollow('');
  }

  async function summarizePage() {
    if (loading || !contentId) return;
    setLoading(true);
    setError('');
    setAnswer('');
    setCites([]);
    try {
      const page = await invoke('pageGet', { contentId });
      if (!page || page.error || !page.text) {
        setError((page && page.error) || 'Could not read this page.');
        setLoading(false);
        return;
      }
      setLoading(false);
      runResearch(
        `Summarize this Confluence page in 5 bullet points: ${page.title || ''}`,
        page.text
      );
    } catch (e) {
      setError('Could not read this page.');
      setLoading(false);
    }
  }

  function mdToHtml(md) {
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const inline = (t) => esc(t).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    let html = '';
    let inList = false;
    for (const raw of String(md || '').split('\n')) {
      const line = raw.trim();
      const bm = /^[-*•]\s+(.+)$/.exec(line);
      if (bm) {
        if (!inList) { html += '<ul>'; inList = true; }
        html += `<li>${inline(bm[1])}</li>`;
        continue;
      }
      if (inList) { html += '</ul>'; inList = false; }
      if (!line) continue;
      const hm = /^(#{1,3})\s+(.+)$/.exec(line);
      if (hm) {
        html += `<h4>${inline(hm[2])}</h4>`;
        continue;
      }
      html += `<p>${inline(line.replace(/^>\s?/, ''))}</p>`;
    }
    if (inList) html += '</ul>';
    return html;
  }

  async function insertIntoPage() {
    if (!answer || !contentId) return;
    setInsertMsg('Inserting…');
    try {
      const q = String(lastQuery || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const res = await invoke('pageAppend', {
        contentId,
        html: `<p><strong>Q: ${q}</strong></p>${mdToHtml(answer)}`,
      });
      setInsertMsg(res && res.ok ? '✓ Inserted below — refresh the page to see it.' : ((res && res.error) || 'Insert failed.'));
    } catch (e) {
      setInsertMsg('Insert failed — try again.');
    }
  }

  function copyText(t, which) {
    try {
      const ta = document.createElement('textarea');
      ta.value = t;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(which);
      setTimeout(() => setCopied(''), 1500);
    } catch (e) {}
  }

  function openLink(url) {
    router.open(url).catch(() => {});
  }

  // Instant skeleton so refresh never shows a dead blank box.
  if (!booted) {
    return (
      <div style={S.wrap}>
        <div style={S.head}>
          <div style={S.logo}>V</div>
          <div style={S.title}>VoxResearch</div>
        </div>
        <div style={{ height: 12, borderRadius: 6, background: '#ebecf0', width: '60%', marginBottom: 10 }} />
        <div style={{ height: 38, borderRadius: 8, background: '#f4f5f7', marginBottom: 8 }} />
        <div style={{ height: 12, borderRadius: 6, background: '#f4f5f7', width: '40%' }} />
      </div>
    );
  }

  // Context-menu dialog mode: act on the highlighted text.
  if (selText) {
    return (
      <div style={S.wrap}>
        <div style={S.head}>
          <div style={S.logo}>V</div>
          <div style={S.title}>VoxResearch</div>
        </div>
        <div style={{ ...S.card, marginTop: 0, fontStyle: 'italic', color: '#5e6c84' }}>
          “{selText.slice(0, 300)}{selText.length > 300 ? '…' : ''}”
        </div>
        <div style={S.tools}>
          <button style={S.mini} disabled={loading} onClick={() => runResearch(`Explain this simply: ${selText.slice(0, 1500)}`, '')}>
            {loading ? '…' : 'Explain'}
          </button>
          <button style={S.mini} disabled={loading} onClick={() => runResearch(`Fact-check this text. List each claim with verdict (correct/wrong/unverifiable): ${selText.slice(0, 1500)}`, '')}>
            {loading ? '…' : 'Fact-check'}
          </button>
          <button style={S.mini} disabled={loading} onClick={() => runResearch(`Simplify this text for a non-expert: ${selText.slice(0, 1500)}`, '')}>
            {loading ? '…' : 'Simplify'}
          </button>
        </div>
        {error && <div style={S.err}>{error}</div>}
        {answer && (
          <div style={S.card}>
            <Rich text={answer} />
            {cites.length > 0 && (
              <div>
                <div style={S.srcHead}>SOURCES</div>
                {cites.map((c, i) => (
                  <div key={i} style={S.src}>
                    {i + 1}.{' '}
                    <a href="#" onClick={(e) => { e.preventDefault(); openLink(c.url); }}>{c.title || c.url}</a>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const words = answer ? answer.split(/\s+/).filter(Boolean).length : 0;

  return (
    <div style={S.wrap}>
      <div style={S.head}>
        <div style={S.logo}>V</div>
        <div style={S.title}>VoxResearch</div>
      </div>
      <div style={S.sub}>Ask anything — answers arrive with live sources.</div>
      <div style={S.row}>
        <input
          style={S.input}
          placeholder="e.g. What causes lightning?"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && ask()}
        />
        <select style={S.select} value={language} onChange={(e) => setLanguage(e.target.value)} title="Answer language">
          {['English', 'Swahili', 'French', 'Spanish', 'German', 'Arabic', 'Hindi'].map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <select style={S.select} value={length} onChange={(e) => setLength(e.target.value)} title="Answer length">
          {['Brief', 'Detailed'].map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <button
          style={loading || !q.trim() ? { ...S.btn, ...{ opacity: 0.5, cursor: 'default' } } : S.btn}
          onClick={ask}
          disabled={loading || !q.trim()}
        >
          {loading ? 'Asking…' : 'Ask'}
        </button>
      </div>
      {!answer && !loading && (
        <div style={{ marginTop: 8 }}>
          <div style={{ fontSize: 11, color: '#97a0af', marginBottom: 4 }}>
            {pageSamples ? '⚡ Suggested for this page:' : '⚡ Try:'}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(pageSamples || SAMPLES).map((s) => (
            <button key={s} style={S.sample} onClick={() => { setQ(s); runResearch(s, ''); }}>
              ⚡ {s}
            </button>
          ))}
          </div>
        </div>
      )}
      <div style={S.tools}>
        {contentId && (
          <button style={S.mini} disabled={loading} onClick={summarizePage}>📄 Summarize this page</button>
        )}
        <button style={S.mini} onClick={() => setShowRecent((s) => !s)}>
          🕘 Recent ({recent.length})
        </button>
      </div>
      {showRecent && recent.length > 0 && (
        <div style={{ ...S.card, marginTop: 8 }}>
          {recent.map((r, i) => (
            <div
              key={i}
              style={{ fontSize: 13, padding: '4px 0', cursor: 'pointer', color: '#0052cc' }}
              onClick={() => { setQ(r.q); runResearch(r.q, ''); setShowRecent(false); }}
            >
              {r.q}
            </div>
          ))}
        </div>
      )}
      {error && <div style={S.err}>{error}</div>}
      {answer && (
        <div style={S.card}>
          <div style={{ fontSize: 11, color: '#97a0af', marginBottom: 6 }}>
            ⚡ muse-spark-1.3 · {words} words · {cites.length} source{cites.length === 1 ? '' : 's'}{wasCached ? ' · ⚡ instant (cached, free)' : ''}
          </div>
          <Rich text={answer} />
          {cites.length > 0 && (
            <div>
              <div style={S.srcHead}>SOURCES</div>
              {cites.map((c, i) => (
                <div key={i} style={S.src}>
                  {i + 1}.{' '}
                  <a href="#" onClick={(e) => { e.preventDefault(); openLink(c.url); }}>{c.title || c.url}</a>
                </div>
              ))}
            </div>
          )}
          <div style={S.tools}>
            <button style={S.mini} onClick={() => copyText(answer, 'a')}>{copied === 'a' ? 'Copied!' : 'Copy answer'}</button>
            <button style={S.mini} onClick={() => copyText(`Q: ${lastQuery}\n\n${answer}`, 'qa')}>{copied === 'qa' ? 'Copied!' : 'Copy Q&A'}</button>
            {contentId && (
              <button style={S.mini} onClick={insertIntoPage}>📥 Insert into page</button>
            )}
          </div>
          {insertMsg && <div style={{ fontSize: 12, color: '#006644', marginTop: 6 }}>{insertMsg}</div>}
          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
            <input
              style={{ ...S.input, fontSize: 13, padding: '6px 10px' }}
              placeholder="Ask a follow-up about this answer…"
              value={follow}
              onChange={(e) => setFollow(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && askFollow()}
            />
            <button style={{ ...S.mini, background: '#f97316', color: '#fff', border: 'none' }} onClick={askFollow}>
              Ask
            </button>
          </div>
        </div>
      )}
      <div style={S.foot}>Powered by VoxResearch · Meta Muse Spark with search grounding</div>
    </div>
  );
}

export default App;
