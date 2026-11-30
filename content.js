// Bluesky Saver - runs on bsky.app. Adds a Save button to every post and
// (optionally) saves a post automatically when you click Like.
(() => {
  const POST_SEL = '[data-testid^="feedItem-by-"], [data-testid^="postThreadItem-by-"]';
  const POST_LINK = /^\/profile\/([^/]+)\/post\/([^/?#]+)/;
  const settings = { autoOnLike: true };

  chrome.storage.local.get('settings').then(r => Object.assign(settings, r.settings || {})).catch(() => {});

  const keyFor = (who, rkey) => `s:${who.toLowerCase()}/${rkey}`;

  // Work out which post a feed/thread element is: { who, rkey }
  function postInfo(el) {
    const author = el.dataset.testid.replace(/^(feedItem|postThreadItem)-by-/, '').toLowerCase();
    for (const a of el.querySelectorAll('a[href*="/post/"]')) {
      const m = POST_LINK.exec(a.getAttribute('href') || '');
      if (m && m[1].toLowerCase() === author) return { who: m[1], rkey: m[2] };
    }
    // The main post on a post's own page may have no link to itself: use the page address
    if (el.dataset.testid.startsWith('postThreadItem')) {
      const m = POST_LINK.exec(location.pathname);
      if (m && (m[1].toLowerCase() === author || m[1].startsWith('did:'))) return { who: m[1], rkey: m[2] };
    }
    return null;
  }

  function setState(btn, state, detail) {
    btn.dataset.state = state;
    const label = {
      idle: '⬇ Save',
      saving: 'Saving…',
      saved: '✓ Saved',
      partial: '⚠ Partly saved',
      error: '⚠ Retry'
    }[state];
    btn.textContent = label;
    btn.title = detail || {
      idle: 'Save this post\'s images, video and text to your Downloads folder',
      saving: 'Saving…',
      saved: 'Saved. Click to save again.',
      partial: 'Some files failed. Click to try again.',
      error: 'Saving failed. Click to try again.'
    }[state];
  }

  async function doSave(btn, force) {
    if (btn.dataset.state === 'saving') return;
    const { who, rkey } = btn.dataset;
    setState(btn, 'saving');
    try {
      const resp = await chrome.runtime.sendMessage({ type: 'save', who, rkey, force });
      if (!resp) throw new Error('No answer from the extension');
      if (!resp.ok) throw new Error(resp.error);
      const r = resp.result;
      if (r.skipped) return setState(btn, 'saved', 'Already saved earlier. Click to save again.');
      if (r.partial) return setState(btn, 'partial', 'Some files failed:\n' + r.failures.join('\n') + '\n\nClick to try again.');
      const names = r.files.map(f => f.split('/').pop()).join('\n');
      setState(btn, 'saved', `Saved ${r.files.length} file(s) to Downloads/${r.files[0] ? r.files[0].split('/').slice(0, -1).join('/') : ''}\n${names}\n\nClick to save again.`);
    } catch (e) {
      const msg = String(e.message || e);
      if (/context invalidated/i.test(msg)) {
        setState(btn, 'error', 'The extension was updated or reloaded. Refresh this page (F5) and try again.');
      } else {
        setState(btn, 'error', `Saving failed: ${msg}\n\nClick to try again.`);
      }
    }
  }

  function makeButton(info) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bsk-save';
    btn.dataset.who = info.who;
    btn.dataset.rkey = info.rkey;
    btn.dataset.key = keyFor(info.who, info.rkey);
    setState(btn, 'idle');
    // Stop the click from also opening the post
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'keydown']) {
      btn.addEventListener(ev, e => e.stopPropagation());
    }
    btn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      doSave(btn, btn.dataset.state === 'saved');
    });
    return btn;
  }

  function placeButton(el, btn) {
    const like = el.querySelector('[data-testid="likeBtn"]');
    if (!like) return false;
    const reply = el.querySelector('[data-testid="replyBtn"]');
    // Find the row that holds Reply / Repost / Like, and put Save right after it
    let row = like.parentElement;
    while (row && row !== el && reply && !row.contains(reply)) row = row.parentElement;
    if (!row || row === el) row = like.parentElement;
    row.insertAdjacentElement('afterend', btn);
    return true;
  }

  const pendingChecks = new Set();

  function scan() {
    for (const el of document.querySelectorAll(POST_SEL)) {
      const info = postInfo(el);
      if (!info) continue;
      const existing = el.querySelector('.bsk-save');
      if (existing && existing.dataset.rkey === info.rkey) continue;
      if (existing) existing.remove(); // element was reused for another post
      const btn = makeButton(info);
      if (placeButton(el, btn)) pendingChecks.add(btn);
    }
    if (pendingChecks.size) checkSaved();
  }

  // Show "Saved" on posts you already saved before
  async function checkSaved() {
    const btns = [...pendingChecks];
    pendingChecks.clear();
    try {
      const found = await chrome.storage.local.get(btns.map(b => b.dataset.key));
      for (const b of btns) if (found[b.dataset.key] && b.dataset.state === 'idle') setState(b, 'saved', 'Already saved earlier. Click to save again.');
    } catch (_) {}
  }

  // Auto-save when you Like something
  document.addEventListener('click', e => {
    if (!settings.autoOnLike) return;
    const like = e.target.closest && e.target.closest('[data-testid="likeBtn"]');
    if (!like) return;
    if (like.getAttribute('aria-pressed') === 'true') return; // this click is an Unlike
    const el = like.closest(POST_SEL);
    if (!el) return;
    let btn = el.querySelector('.bsk-save');
    if (!btn) {
      const info = postInfo(el);
      if (!info) return;
      btn = makeButton(info);
      if (!placeButton(el, btn)) return;
    }
    if (btn.dataset.state !== 'saved') doSave(btn, false);
  }, true);

  // Keep buttons in sync when something is saved from another tab or the backup page
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.settings) Object.assign(settings, changes.settings.newValue || {});
    for (const [k, c] of Object.entries(changes)) {
      if (!k.startsWith('s:') || !c.newValue) continue;
      for (const b of document.querySelectorAll(`.bsk-save[data-key="${CSS.escape(k)}"]`)) {
        if (b.dataset.state === 'idle' || b.dataset.state === 'error') setState(b, 'saved', 'Saved. Click to save again.');
      }
    }
  });

  let timer = null;
  new MutationObserver(() => {
    if (timer) return;
    timer = setTimeout(() => { timer = null; scan(); }, 250);
  }).observe(document.body, { childList: true, subtree: true });
  scan();
})();
