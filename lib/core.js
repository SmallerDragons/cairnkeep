// Bluesky Saver - shared logic used by the background worker and the backup page.
//
// How it gets ORIGINAL quality files:
//   Every Bluesky account lives on a "PDS" (personal data server). The image/video you
//   see in the app is a re-compressed copy from Bluesky's CDN. The PDS keeps the actual
//   uploaded file (a "blob"). We look up the author's PDS and download the blob directly.
//   If that fails, we fall back to the CDN's "fullsize" copy.

const APPVIEW = 'https://public.api.bsky.app/xrpc';

export const DEFAULT_SETTINGS = {
  autoOnLike: true,        // clicking Like also saves the post
  saveVideos: true,        // videos and GIFs
  saveText: true,          // the "-info.txt" file next to the media
  textOnlyPosts: true,     // save the info file even when a post has no media
  includeQuoted: true,     // also save media from a post that is being quoted
  folder: 'Bluesky/@{handle}',
  file: '{handle}-{postid}-{n}',
  myHandle: ''
};

export async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return { ...DEFAULT_SETTINGS, ...(settings || {}) };
}

// ---------- network helpers ----------

async function fetchJSON(url) {
  const res = await fetch(url);
  if (!res.ok) {
    let detail = '';
    try { const j = await res.json(); detail = j.message || j.error || ''; } catch (_) {}
    const err = new Error(`${res.status} ${detail}`.trim());
    err.status = res.status;
    err.detail = detail;
    throw err;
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
  if (s && !s.includes('.')) s += '.bsky.social'; // typed just "speakdevil"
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

export async function resolveDid(did) {
  if (didCache.has(did)) return didCache.get(did);
  let docUrl;
  if (did.startsWith('did:plc:')) docUrl = `https://plc.directory/${did}`;
  else if (did.startsWith('did:web:')) docUrl = `https://${decodeURIComponent(did.slice(8))}/.well-known/did.json`;
  else throw new Error(`Unsupported account id ${did}`);
  const doc = await fetchJSON(docUrl);
  const svc = (doc.service || []).find(s => s.id === '#atproto_pds' || s.id === `${did}#atproto_pds` || s.type === 'AtprotoPersonalDataServer');
  if (!svc) throw new Error('Could not find the account\'s server');
  const aka = (doc.alsoKnownAs || []).find(a => a.startsWith('at://'));
  const info = { pds: svc.serviceEndpoint.replace(/\/$/, ''), handle: aka ? aka.slice(5) : did };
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
  try {
    return await fetchJSON(`${pds}/xrpc/com.atproto.repo.getRecord?repo=${encodeURIComponent(did)}&collection=app.bsky.feed.post&rkey=${encodeURIComponent(rkey)}`);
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
  } else if (t === 'app.bsky.embed.external') {
    const ext = embed.external || {};
    out.external = { uri: ext.uri, title: ext.title, description: ext.description };
    try {
      const u = new URL(ext.uri);
      // GIFs picked from Bluesky's GIF search are Tenor links
      if (/(^|\.)tenor\.com$/.test(u.hostname) && /\.(gif|webp|mp4)$/i.test(u.pathname)) {
        const ext2 = u.pathname.split('.').pop().toLowerCase();
        out.media.push({ kind: 'gif', url: `${u.origin}${u.pathname}`, mime: ext2 === 'mp4' ? 'video/mp4' : `image/${ext2}`, alt: ext.title || '' });
      }
    } catch (_) {}
  } else if (t === 'app.bsky.embed.gallery') {
    for (const item of embed.items || []) {
      const blob = item.image || item.video;
      const cid = blobCid(blob);
      if (!cid) continue;
      const isVideo = !!item.video || /^video\//.test(blob.mimeType || '');
      out.media.push({ kind: isVideo ? 'video' : 'image', cid, mime: blob.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg'), alt: item.alt || '' });
    }
  } else if (t === 'app.bsky.embed.record') {
    out.quotedUri = embed.record?.uri || null;
  } else if (t === 'app.bsky.embed.recordWithMedia') {
    const inner = extractEmbed(embed.media);
    out.media = inner.media;
    out.external = inner.external;
    out.quotedUri = embed.record?.record?.uri || null;
  } else {
    // A kind of post layout this version doesn't know yet: grab any image/video files in it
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

function postLink(handle, rkey) {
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
 * @param {object} opts  { force: re-save even if already saved, depth: internal }
 * @returns {{ ok, skipped, files: string[], handle, rkey, quoted? }}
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
      urls.push(`${pds}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${encodeURIComponent(m.cid)}`);
      if (m.kind === 'image') urls.push(`https://cdn.bsky.app/img/feed_fullsize/plain/${did}/${m.cid}@${m.mime === 'image/png' ? 'png' : 'jpeg'}`);
    }
    let lastErr = null;
    let okUrl = null;
    for (const url of urls) {
      try { await downloadAndWait(url, path); okUrl = url; break; } catch (e) { lastErr = e; }
    }
    if (okUrl) files.push({ path, m, fromCdn: okUrl.includes('cdn.bsky.app') });
    else failures.push(`${path}: ${lastErr?.message || 'failed'}`);
  }

  const hasMedia = wanted.length > 0;
  if (settings.saveText && (hasMedia || settings.textOnlyPosts)) {
    const name = await getDisplayName(did);
    const lines = [
      'Bluesky post (saved by Bluesky Saver)',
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
      await downloadAndWait(textDataUrl(lines.join('\r\n')), infoPath);
      files.push({ path: infoPath });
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
      quoted = { ok: false, error: e.message };
    }
  }

  if (failures.length && hasMedia && !files.some(f => f.m)) {
    throw new Error(failures.join('\n'));
  }
  // Only remember it as "saved" when everything worked, so a partial save can be retried
  if (!failures.length) await markSaved([savedKey(did, rkey), savedKey(handle, rkey), savedKey(who, rkey)]);
  return { ok: failures.length === 0, partial: failures.length > 0, failures, files: files.map(f => f.path), handle, rkey, quoted };
}

// ---------- backing up past likes ----------

export async function* listLikes(handleOrDid) {
  const did = await resolveHandle(handleOrDid);
  const { pds } = await resolveDid(did);
  let cursor = '';
  do {
    const url = `${pds}/xrpc/com.atproto.repo.listRecords?repo=${encodeURIComponent(did)}&collection=app.bsky.feed.like&limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
    const page = await fetchJSON(url);
    for (const r of page.records || []) {
      const uri = r.value?.subject?.uri;
      if (uri && uri.includes('/app.bsky.feed.post/')) yield { uri, likedAt: r.value.createdAt };
    }
    cursor = page.cursor && (page.records || []).length ? page.cursor : '';
  } while (cursor);
}
