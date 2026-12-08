// Cairnkeep - shared logic used by the background worker, the popup and the settings page.
//
// How it gets ORIGINAL quality files:
//   Every account on the network lives on a "PDS" (personal data server). The image/video you
//   see in the app is a re-compressed copy from the CDN. The PDS keeps the actual
//   uploaded file (a "blob"). We look up the author's PDS and download the blob directly.
//   If that fails, we fall back to the CDN's "fullsize" copy.
//
// Only public, read-only endpoints are used. No login, no tokens, no developer server.

const APPVIEW = 'https://public.api.bsky.app/xrpc';

export const DEFAULT_SETTINGS = {
  autoOnLike: true,        // clicking Like also saves the post
  saveVideos: true,        // videos and GIFs
  saveText: true,          // the "-info.txt" file next to the media
  textOnlyPosts: true,     // save the info file even when a post has no media
  includeQuoted: true,     // also save media from a post that is being quoted
  folder: 'Cairnkeep/@{handle}',
  file: '{handle}-{postid}-{n}',
  myHandle: '',
  backupSpeed: 'gentle'
};

// Pauses between posts during "back up my likes". There is deliberately no faster option.
export const BACKUP_SPEEDS = {
  gentle:   { label: 'Gentle',   delayMs: 3000 },
  standard: { label: 'Standard', delayMs: 1500 },
  quick:    { label: 'Quick',    delayMs: 700 }
};
export const SPEED_ORDER = ['quick', 'standard', 'gentle'];

export async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...DEFAULT_SETTINGS, ...(settings || {}) };
}

// ---------- network helpers ----------

export class HttpError extends Error {
  constructor(status, detail, retryAfterSec) {
    super(`${status} ${detail || ''}`.trim());
    this.status = status;
    this.detail = detail;
    this.retryAfterSec = retryAfterSec;
  }
}

function retryAfterFrom(res) {
  const ra = res.headers.get('retry-after');
  if (ra && /^\d+$/.test(ra)) return Number(ra);
  const reset = res.headers.get('ratelimit-reset'); // unix seconds
  if (reset && /^\d+$/.test(reset)) return Math.max(5, Number(reset) - Math.floor(Date.now() / 1000));
  return null;
}

async function fetchJSON(url) {
  let res;
  try {
    res = await fetch(url);
  } catch (e) {
    const err = new Error('No connection (are you offline?)');
    err.offline = true;
    throw err;
  }
  if (!res.ok) {
    let detail = '';
    try { const j = await res.json(); detail = j.message || j.error || ''; } catch (_) {}
    throw new HttpError(res.status, detail, res.status === 429 ? (retryAfterFrom(res) ?? 60) : null);
  }
  return res.json();
}

const didCache = new Map();     // did -> { pds, handle }
const handleCache = new Map();  // handle -> did
const nameCache = new Map();    // did -> display name

// Accepts anything a person might paste: "name.bsky.social", "@name.bsky.social",
// "https://bsky.app/profile/name.bsky.social", a post link, or a did:plc:... id
export function cleanHandle(input) {
  let s = String(input || '').trim();
  const m = /\/profile\/([^/?#\s]+)/i.exec(s);
  if (m) s = decodeURIComponent(m[1]);
  s = s.replace(/^https?:\/\//i, '').replace(/^at:\/\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '').trim();
  if (s.startsWith('did:')) return s;
  s = s.toLowerCase();
  if (s && !s.includes('.')) s += '.bsky.social'; // typed just "name"
  return s;
}

export async function resolveHandle(handleOrDid) {
  const h = cleanHandle(handleOrDid);
  if (!h) throw new Error('No handle given');
  if (h.startsWith('did:')) return h;
  if (handleCache.has(h)) return handleCache.get(h);
  const { did } = await fetchJSON(`${APPVIEW}/com.atproto.identity.resolveHandle?handle=${encodeURIComponent(h)}`);
  handleCache.set(h, did);
  return did;
}

// Returns { pds, handle }. pds is null when the account's server can't be looked up
// directly (rare self-hosted accounts); we then use the public AppView servers instead.
export async function resolveDid(did) {
  if (didCache.has(did)) return didCache.get(did);
  let info = null;
  try {
    let docUrl;
    if (did.startsWith('did:plc:')) docUrl = `https://plc.directory/${did}`;
    else if (did.startsWith('did:web:')) docUrl = `https://${decodeURIComponent(did.slice(8))}/.well-known/did.json`;
    if (docUrl) {
      const doc = await fetchJSON(docUrl);
      const svc = (doc.service || []).find(s => s.id === '#atproto_pds' || s.id === `${did}#atproto_pds` || s.type === 'AtprotoPersonalDataServer');
      const aka = (doc.alsoKnownAs || []).find(a => a.startsWith('at://'));
      if (svc) info = { pds: svc.serviceEndpoint.replace(/\/$/, ''), handle: aka ? aka.slice(5) : did };
    }
  } catch (e) {
    // A blocked lookup on a self-hosted account looks the same as being offline,
    // so only give up here on "slow down"; the next request tells us if we're really offline.
    if (e.status === 429) throw e;
  }
  if (!info) {
    let handle = did;
    try {
      handle = (await fetchJSON(`${APPVIEW}/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`)).handle || did;
    } catch (e) {
      if (e.status === 429 || e.offline) throw e;
    }
    info = { pds: null, handle };
  }
  didCache.set(did, info);
  return info;
}

async function getDisplayName(did) {
  if (nameCache.has(did)) return nameCache.get(did);
  let name = '';
  try { name = (await fetchJSON(`${APPVIEW}/app.bsky.actor.getProfile?actor=${encodeURIComponent(did)}`)).displayName || ''; } catch (_) {}
  nameCache.set(did, name);
  return name;
}

export function parseAtUri(uri) {
  const m = /^at:\/\/([^/]+)\/([^/]+)\/([^/?#]+)/.exec(uri);
  if (!m) throw new Error(`Not a post address: ${uri}`);
  return { repo: m[1], collection: m[2], rkey: m[3] };
}

async function getPostRecord(did, pds, rkey) {
  const base = pds ? `${pds}/xrpc` : APPVIEW;
  try {
    return await fetchJSON(`${base}/com.atproto.repo.getRecord?repo=${encodeURIComponent(did)}&collection=app.bsky.feed.post&rkey=${encodeURIComponent(rkey)}`);
  } catch (e) {
    if (e.status === 400 || e.status === 404) {
      const err = new Error('Post was deleted (or never existed)');
      err.gone = true;
      throw err;
    }
    throw e;
  }
}

// ---------- understanding a post ----------

function blobCid(b) {
  return b && (b.ref?.$link || b.cid || (typeof b.ref === 'string' ? b.ref : null));
}

// Returns { media: [...], quotedUri, external }
export function extractEmbed(embed) {
  const out = { media: [], quotedUri: null, external: null };
  if (!embed) return out;
  const t = embed.$type;
  if (t === 'app.bsky.embed.images') {
    for (const img of embed.images || []) {
      const cid = blobCid(img.image);
      if (cid) out.media.push({ kind: 'image', cid, mime: img.image.mimeType || 'image/jpeg', alt: img.alt || '' });
    }
  } else if (t === 'app.bsky.embed.video') {
    const cid = blobCid(embed.video);
    if (cid) out.media.push({ kind: 'video', cid, mime: embed.video.mimeType || 'video/mp4', alt: embed.alt || '' });
  } else if (t === 'app.bsky.embed.gallery') {
    for (const item of embed.items || []) {
      const blob = item.image || item.video;
      const cid = blobCid(blob);
      if (!cid) continue;
      const isVideo = !!item.video || /^video\//.test(blob.mimeType || '');
      out.media.push({ kind: isVideo ? 'video' : 'image', cid, mime: blob.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg'), alt: item.alt || '' });
    }
  } else if (t === 'app.bsky.embed.external') {
    const ext = embed.external || {};
    out.external = { uri: ext.uri, title: ext.title, description: ext.description };
    try {
      const u = new URL(ext.uri);
      // GIFs picked from the app's GIF search are Tenor links
      if (/(^|\.)tenor\.com$/.test(u.hostname) && /\.(gif|webp|mp4)$/i.test(u.pathname)) {
        const ext2 = u.pathname.split('.').pop().toLowerCase();
        out.media.push({ kind: 'gif', url: `${u.origin}${u.pathname}`, mime: ext2 === 'mp4' ? 'video/mp4' : `image/${ext2}`, alt: ext.title || '' });
      }
    } catch (_) {}
  } else if (t === 'app.bsky.embed.record') {
    out.quotedUri = embed.record?.uri || null;
  } else if (t === 'app.bsky.embed.recordWithMedia') {
    const inner = extractEmbed(embed.media);
    out.media = inner.media;
    out.external = inner.external;
    out.quotedUri = embed.record?.record?.uri || null;
  } else {
    // A post layout this version doesn't know yet: grab any image/video files in it
    const seen = new Set();
    const walk = (node, key) => {
      if (!node || typeof node !== 'object' || key === 'thumb') return;
      if (node.$type === 'blob' || (node.ref && node.mimeType)) {
        const cid = blobCid(node);
        if (cid && !seen.has(cid) && /^(image|video)\//.test(node.mimeType || '')) {
          seen.add(cid);
          out.media.push({ kind: node.mimeType.startsWith('video') ? 'video' : 'image', cid, mime: node.mimeType, alt: '' });
        }
        return;
      }
      for (const [k, v] of Object.entries(node)) walk(v, k);
    };
    walk(embed, '');
  }
  // Only quotes of posts count (not feeds/lists/starter packs)
  if (out.quotedUri && !out.quotedUri.includes('/app.bsky.feed.post/')) out.quotedUri = null;
  return out;
}

const MIME_EXT = {
  'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'image/gif': 'gif', 'image/heic': 'heic', 'image/heif': 'heif', 'image/avif': 'avif',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm', 'video/mpeg': 'mpeg'
};
const extFor = mime => MIME_EXT[(mime || '').toLowerCase()] || (mime || 'bin').split('/').pop().replace(/[^a-z0-9]/gi, '') || 'bin';

// ---------- filenames ----------

export function shortHandle(handle, did) {
  if (!handle || handle === 'handle.invalid' || handle.startsWith('did:')) return did.split(':').pop();
  return handle.replace(/\.bsky\.social$/i, '');
}

function cleanSegment(s) {
  return s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/[. ]+$/, '').replace(/^\.+/, '_').slice(0, 120) || '_';
}

function fill(template, vars) {
  return template.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}

function buildPath(settings, vars, ext) {
  const folder = fill(settings.folder || DEFAULT_SETTINGS.folder, vars).split(/[\\/]+/).filter(Boolean).map(cleanSegment);
  const name = cleanSegment(fill(settings.file || DEFAULT_SETTINGS.file, vars));
  return [...folder, `${name}.${ext}`].join('/');
}

// ---------- remembering what was saved ----------

export const savedKey = (who, rkey) => `s:${String(who).toLowerCase()}/${rkey}`;

async function markSaved(keys) {
  const now = Date.now();
  await chrome.storage.local.set(Object.fromEntries(keys.map(k => [k, now])));
}

export async function isSaved(who, rkey) {
  const k = savedKey(who, rkey);
  const r = await chrome.storage.local.get(k);
  return !!r[k];
}

const RECENT_MAX = 25;
async function addRecent(entry) {
  const { recent = [] } = await chrome.storage.local.get('recent');
  const list = [entry, ...recent.filter(r => !(r.did === entry.did && r.rkey === entry.rkey))].slice(0, RECENT_MAX);
  await chrome.storage.local.set({ recent: list });
}

// Export / import / clear the "already saved" list (settings page)
export async function exportSaved() {
  const all = await chrome.storage.local.get(null);
  const saved = Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith('s:')));
  return { app: 'cairnkeep', kind: 'saved-list', version: 1, exportedAt: new Date().toISOString(), count: Object.keys(saved).length, saved };
}

export async function importSaved(data) {
  if (!data || data.app !== 'cairnkeep' || typeof data.saved !== 'object') throw new Error('That file is not a Cairnkeep saved-list export');
  const entries = Object.entries(data.saved).filter(([k, v]) => /^s:[^/]+\/[^/]+$/.test(k) && typeof v === 'number');
  for (let i = 0; i < entries.length; i += 1000) await chrome.storage.local.set(Object.fromEntries(entries.slice(i, i + 1000)));
  return entries.length;
}

export async function clearSaved() {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter(k => k.startsWith('s:'));
  for (let i = 0; i < keys.length; i += 1000) await chrome.storage.local.remove(keys.slice(i, i + 1000));
  await chrome.storage.local.remove('recent');
  return keys.length;
}

// ---------- downloading ----------

function downloadAndWait(url, filename) {
  return new Promise((resolve, reject) => {
    let id = null;
    let done = false;
    const finish = (fn, v) => {
      if (done) return;
      done = true;
      chrome.downloads.onChanged.removeListener(listener);
      clearTimeout(timer);
      fn(v);
    };
    const listener = d => {
      if (d.id !== id) return;
      if (d.state?.current === 'complete') finish(resolve, id);
      else if (d.state?.current === 'interrupted') finish(reject, new Error(d.error?.current || 'Download interrupted'));
    };
    // Very large videos: stop waiting after 10 minutes, the browser keeps downloading
    const timer = setTimeout(() => finish(resolve, id), 10 * 60 * 1000);
    chrome.downloads.onChanged.addListener(listener);
    chrome.downloads.download({ url, filename, conflictAction: 'overwrite', saveAs: false })
      .then(async newId => {
        id = newId;
        const [item] = await chrome.downloads.search({ id });
        if (item?.state === 'complete') finish(resolve, id);
        else if (item?.state === 'interrupted') finish(reject, new Error(item.error || 'Download interrupted'));
      })
      .catch(e => finish(reject, e));
  });
}

function textDataUrl(text) {
  return 'data:text/plain;charset=utf-8,' + encodeURIComponent('﻿' + text);
}

export function postLink(handle, rkey) {
  return `https://bsky.app/profile/${handle}/post/${rkey}`;
}

function atToLink(uri) {
  try {
    const { repo, rkey } = parseAtUri(uri);
    return postLink(repo, rkey);
  } catch (_) { return uri; }
}

// ---------- the main job ----------

/**
 * Save one post.
 * @param {string} who   handle or DID of the author
 * @param {string} rkey  the post id (last part of the post link)
 * @param {object} opts  { force: re-save even if already saved, settings, depth: internal }
 * @returns {{ ok, skipped, partial, failures, files: string[], handle, rkey, quoted? }}
 */
export async function savePost(who, rkey, opts = {}) {
  const settings = opts.settings || await getSettings();
  const depth = opts.depth || 0;

  const did = await resolveHandle(who);
  if (!opts.force && (await isSaved(did, rkey))) {
    return { ok: true, skipped: true, files: [], rkey };
  }
  const { pds, handle } = await resolveDid(did);
  const rec = await getPostRecord(did, pds, rkey);
  const post = rec.value || {};
  const { media, quotedUri, external } = extractEmbed(post.embed);

  const short = shortHandle(handle, did);
  const baseVars = {
    handle: short,
    fullhandle: handle,
    did: did.split(':').pop(),
    postid: rkey,
    date: (post.createdAt || '').slice(0, 10) || 'undated'
  };

  const wanted = media.filter(m => m.kind === 'image' || settings.saveVideos);
  const files = [];
  const failures = [];
  let n = 0;
  for (const m of wanted) {
    n += 1;
    const vars = { ...baseVars, n: String(n).padStart(2, '0'), hash: (m.cid || '').slice(-8) || 'gif' };
    const path = buildPath(settings, vars, extFor(m.mime));
    const urls = [];
    if (m.url) urls.push(m.url);
    if (m.cid) {
      if (pds) urls.push(`${pds}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${encodeURIComponent(m.cid)}`);
      if (m.kind === 'image') urls.push(`https://cdn.bsky.app/img/feed_fullsize/plain/${did}/${m.cid}@${m.mime === 'image/png' ? 'png' : 'jpeg'}`);
    }
    let lastErr = urls.length ? null : new Error('original file not reachable');
    let okUrl = null;
    let id = null;
    for (const url of urls) {
      try { id = await downloadAndWait(url, path); okUrl = url; break; } catch (e) { lastErr = e; }
    }
    if (okUrl) files.push({ path, m, id, fromCdn: okUrl.includes('cdn.bsky.app') });
    else failures.push(`${path}: ${lastErr?.message || 'failed'}`);
  }

  const hasMedia = wanted.length > 0;
  if (settings.saveText && (hasMedia || settings.textOnlyPosts)) {
    const name = await getDisplayName(did);
    const lines = [
      'Post saved by Cairnkeep',
      '',
      `Author:   ${name ? name + ' ' : ''}@${handle}`,
      `Account:  ${did}`,
      `Link:     ${postLink(handle, rkey)}`,
      `Posted:   ${post.createdAt || 'unknown'}`,
      `Saved:    ${new Date().toISOString()}`
    ];
    if (post.reply?.parent?.uri) lines.push(`Reply to: ${atToLink(post.reply.parent.uri)}`);
    if (quotedUri) lines.push(`Quoting:  ${atToLink(quotedUri)}`);
    if (post.langs?.length) lines.push(`Language: ${post.langs.join(', ')}`);
    lines.push('', '--- Text ---', post.text || '(no text)');
    if (external) lines.push('', '--- Link card ---', external.title || '', external.uri || '', external.description || '');
    if (files.length || failures.length) {
      lines.push('', '--- Files ---');
      for (const f of files) {
        lines.push(`${f.path.split('/').pop()}${f.fromCdn ? '  (CDN copy, original unavailable)' : ''}`);
        if (f.m.alt) lines.push(`  alt text: ${f.m.alt}`);
      }
      for (const f of failures) lines.push(`FAILED: ${f}`);
    }
    lines.push('', '--- Raw record (for archives) ---', JSON.stringify(rec, null, 2), '');
    const infoPath = buildPath(settings, { ...baseVars, n: 'info', hash: 'info' }, 'txt');
    try {
      const id = await downloadAndWait(textDataUrl(lines.join('\r\n')), infoPath);
      files.push({ path: infoPath, id });
    } catch (e) {
      failures.push(`${infoPath}: ${e.message}`);
    }
  }

  // Quoted post (one level deep)
  let quoted = null;
  if (settings.includeQuoted && quotedUri && depth === 0) {
    try {
      const q = parseAtUri(quotedUri);
      quoted = await savePost(q.repo, q.rkey, { settings, depth: 1 });
    } catch (e) {
      if (e.status === 429 || e.offline) throw e;
      quoted = { ok: false, error: e.message };
    }
  }

  if (failures.length && hasMedia && !files.some(f => f.m)) {
    throw new Error(failures.join('\n'));
  }
  // Only remember it as "saved" when everything worked, so a partial save can be retried
  if (!failures.length) await markSaved([savedKey(did, rkey), savedKey(handle, rkey), savedKey(who, rkey)]);
  if (depth === 0 && files.length) {
    await addRecent({
      did, rkey, handle, at: Date.now(),
      files: files.length, media: files.filter(f => f.m).length,
      downloadId: (files.find(f => f.m) || files[0]).id,
      partial: failures.length > 0
    });
  }
  return { ok: failures.length === 0, partial: failures.length > 0, failures, files: files.map(f => f.path), handle, rkey, quoted };
}

// ---------- backing up past likes ----------

/**
 * One page (up to 100) of an account's likes, newest first.
 * Returns { items: [{ uri, likedAt }], nextCursor } — nextCursor is '' on the last page.
 * Kept page-by-page so the backup can wait and retry a page if the server asks it to slow down.
 */
export async function getLikesPage(did, cursor = '') {
  const { pds } = await resolveDid(did);
  const base = pds ? `${pds}/xrpc` : APPVIEW;
  const url = `${base}/com.atproto.repo.listRecords?repo=${encodeURIComponent(did)}&collection=app.bsky.feed.like&limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
  const page = await fetchJSON(url);
  const records = page.records || [];
  const items = [];
  for (const r of records) {
    const uri = r.value?.subject?.uri;
    if (uri && uri.includes('/app.bsky.feed.post/')) items.push({ uri, likedAt: r.value.createdAt });
  }
  return { items, nextCursor: page.cursor && records.length ? page.cursor : '' };
}
