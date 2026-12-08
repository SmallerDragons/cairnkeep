import {
  DEFAULT_SETTINGS, BACKUP_SPEEDS, SPEED_ORDER, getSettings, savePost, getLikesPage, isSaved,
  parseAtUri, resolveHandle, cleanHandle, exportSaved, importSaved, clearSaved
} from './lib/core.js';

const $ = id => document.getElementById(id);
const CHECKS = ['autoOnLike', 'saveVideos', 'saveText', 'textOnlyPosts', 'includeQuoted'];
const TEXTS = ['folder', 'file', 'myHandle'];

let settings = await getSettings();
$('ver').textContent = 'v' + chrome.runtime.getManifest().version;
if (location.hash === '#welcome') $('welcome').hidden = false;

// ---------- settings ----------

function fillForm() {
  for (const k of CHECKS) $(k).checked = !!settings[k];
  for (const k of TEXTS) $(k).value = settings[k] || '';
  const speed = BACKUP_SPEEDS[settings.backupSpeed] ? settings.backupSpeed : 'gentle';
  document.querySelector(`input[name=speed][value=${speed}]`).checked = true;
  updatePreview();
}

function updatePreview() {
  const vars = { handle: 'username', fullhandle: 'username.bsky.social', postid: 'postid', n: '01', hash: 'filehash', date: 'YYYY-MM-DD', did: 'accountid' };
  const fill = t => t.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
  const folder = fill($('folder').value || DEFAULT_SETTINGS.folder);
  const file = fill($('file').value || DEFAULT_SETTINGS.file);
  const info = fill(($('file').value || DEFAULT_SETTINGS.file).replace('{n}', 'info'));
  $('preview').textContent = `Example:\nDownloads/${folder}/${file}.jpg\nDownloads/${folder}/${info}.txt`;
}

let noteTimer;
async function persist() {
  for (const k of CHECKS) settings[k] = $(k).checked;
  for (const k of TEXTS) settings[k] = $(k).value.trim();
  settings.backupSpeed = document.querySelector('input[name=speed]:checked')?.value || 'gentle';
  if (!settings.folder) settings.folder = DEFAULT_SETTINGS.folder;
  if (!settings.file) settings.file = DEFAULT_SETTINGS.file;
  await chrome.storage.local.set({ settings });
  $('savedNote').classList.add('show');
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => $('savedNote').classList.remove('show'), 1500);
}

for (const k of CHECKS) $(k).addEventListener('change', persist);
for (const k of TEXTS) {
  $(k).addEventListener('input', updatePreview);
  $(k).addEventListener('change', persist);
}
for (const r of document.querySelectorAll('input[name=speed]')) r.addEventListener('change', () => { persist(); if (running) speedKey = r.value; });
$('resetNames').addEventListener('click', () => {
  $('folder').value = DEFAULT_SETTINGS.folder;
  $('file').value = DEFAULT_SETTINGS.file;
  updatePreview();
  persist();
});
// Keep the pop-up's "save on Like" switch and this page in step
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings && !running) { settings = { ...DEFAULT_SETTINGS, ...changes.settings.newValue }; fillForm(); }
  if (area === 'local' && changes.health) showHealth(changes.health.newValue);
});
fillForm();

// ---------- "the site changed" warning ----------

function showHealth(h) {
  const el = $('healthWarn');
  if (h && h.state === 'broken') {
    el.hidden = false;
    el.innerHTML = `<b>Save buttons aren't showing on bsky.app right now.</b> The site's layout seems to have changed (noticed ${new Date(h.at).toLocaleString()}). Your saved files are safe and the likes backup below still works. Check <a href="https://github.com/SmallerDragons/cairnkeep" target="_blank" rel="noopener">for an update</a>, or <a href="https://github.com/SmallerDragons/cairnkeep/issues" target="_blank" rel="noopener">report it</a>.`;
  } else el.hidden = true;
}
chrome.storage.local.get('health').then(r => showHealth(r.health));

// ---------- back up my own likes ----------

let running = false;
let stopping = false;
let speedKey = 'gentle';
let extraDelay = 0;      // added after the server asks to slow down while already at Gentle
let counts = { checked: 0, saved: 0, skipped: 0, gone: 0, failed: 0 };
const sleep = ms => new Promise(r => setTimeout(r, ms));

function render(text) {
  $('cChecked').textContent = counts.checked.toLocaleString();
  $('cSaved').textContent = counts.saved.toLocaleString();
  $('cSkipped').textContent = counts.skipped.toLocaleString();
  $('cGone').textContent = counts.gone.toLocaleString();
  $('cFailed').textContent = counts.failed.toLocaleString();
  if (text !== undefined) $('status').textContent = text;
}

function log(line) {
  const el = $('log');
  el.textContent = (line + '\n' + el.textContent).slice(0, 20000);
}

async function saveState(state) {
  await chrome.storage.local.set({ backup: { ...state, counts, speed: speedKey, running, updatedAt: Date.now() } });
}

async function showResumeOption(describe = true) {
  const { backup } = await chrome.storage.local.get('backup');
  const canResume = backup && !backup.finished && backup.did && (backup.counts?.checked || backup.cursor);
  $('resume').hidden = !canResume;
  if (!describe) return;
  if (canResume) {
    counts = { ...counts, ...backup.counts };
    render(`Last backup of @${backup.handle} stopped after ${counts.checked.toLocaleString()} likes. Press "Continue where I left off" to carry on.`);
  } else if (backup?.finished) {
    counts = { ...counts, ...backup.counts };
    render(`Last backup finished ${new Date(backup.updatedAt).toLocaleString()}. Run it again any time to pick up new likes.`);
  }
}

// Waits out a pause, showing a countdown. Returns early if Stop is pressed.
async function countdown(seconds, message) {
  for (let s = Math.ceil(seconds); s > 0 && !stopping; s--) {
    render(message.replace('{s}', s));
    await sleep(1000);
  }
}

function slowDown() {
  const i = SPEED_ORDER.indexOf(speedKey);
  if (i < SPEED_ORDER.length - 1) speedKey = SPEED_ORDER[i + 1];
  else extraDelay = Math.min(extraDelay + 2000, 10000);
  const radio = document.querySelector(`input[name=speed][value=${speedKey}]`);
  if (radio) radio.checked = true;
}

// Runs fn, patiently waiting through "slow down" answers and lost connections.
async function patiently(fn) {
  let serverErrors = 0;
  for (;;) {
    try {
      return await fn();
    } catch (e) {
      if (stopping) throw e;
      if (e.status === 429) {
        slowDown();
        log(`server asked to slow down: now ${BACKUP_SPEEDS[speedKey].label}${extraDelay ? ` +${extraDelay / 1000}s` : ''}`);
        await countdown(Math.max(30, e.retryAfterSec || 60), 'Taking a short break the server asked for. Continuing in {s}s at a gentler speed…');
      } else if (e.offline) {
        await countdown(30, 'No internet connection. Trying again in {s}s…');
      } else if (e.status >= 500 && serverErrors < 5) {
        serverErrors += 1;
        await countdown(20 * serverErrors, 'The server is having trouble. Trying again in {s}s…');
      } else {
        throw e;
      }
    }
  }
}

async function runBackup(resume) {
  const handle = cleanHandle($('myHandle').value);
  if (!handle) { render('Type your handle first (for example yourname.bsky.social).'); return; }
  if (!$('ownAccount').checked) { render('Tick "These are my own likes" to continue. Cairnkeep only backs up your own account.'); return; }
  $('myHandle').value = handle;
  await persist();

  running = true;
  stopping = false;
  extraDelay = 0;
  speedKey = settings.backupSpeed || 'gentle';
  $('start').disabled = true;
  $('resume').hidden = true;
  $('stop').disabled = false;
  $('bar').className = 'bar running';

  let state = null;
  try {
    render('Looking up your account…');
    const did = await patiently(() => resolveHandle(handle));
    const { backup } = await chrome.storage.local.get('backup');
    if (resume && backup && backup.did === did && !backup.finished) {
      state = { did, handle, cursor: backup.cursor || '', startedAt: backup.startedAt };
      counts = { checked: 0, saved: 0, skipped: 0, gone: 0, failed: 0, ...backup.counts };
      log(`continuing from ${counts.checked.toLocaleString()} likes checked`);
    } else {
      state = { did, handle, cursor: '', startedAt: Date.now() };
      counts = { checked: 0, saved: 0, skipped: 0, gone: 0, failed: 0 };
      $('log').textContent = '';
    }
    // On resume we re-read the page we stopped in; posts already handled are skipped quickly,
    // so only count the ones that weren't checked before.
    let alreadyCounted = resume ? (counts.checked % 100) : 0;
    render('Going through your likes…');

    while (!stopping) {
      const page = await patiently(() => getLikesPage(did, state.cursor));
      for (const like of page.items) {
        if (stopping) break;
        let repo, rkey;
        try { ({ repo, rkey } = parseAtUri(like.uri)); } catch (_) { continue; }
        // Resuming: the first part of this page was already handled before the stop
        if (alreadyCounted > 0) { alreadyCounted -= 1; continue; }
        counts.checked += 1;
        if (await isSaved(repo, rkey)) {
          counts.skipped += 1;
        } else {
          try {
            const r = await patiently(() => savePost(repo, rkey, { settings }));
            if (r.skipped) counts.skipped += 1;
            else if (r.partial) { counts.failed += 1; log(`partly failed: ${like.uri}\n  ${r.failures.join('\n  ')}`); }
            else { counts.saved += 1; log(`saved @${r.handle}/${rkey} (${r.files.length} file${r.files.length === 1 ? "" : "s"})`); }
          } catch (e) {
            if (stopping) break;
            if (e.gone || /deleted|not found|could not locate|RecordNotFound|RepoNotFound|deactivated|takendown/i.test(e.message)) {
              counts.gone += 1;
              log(`gone: ${like.uri}`);
            } else {
              counts.failed += 1;
              log(`FAILED: ${like.uri}\n  ${e.message}`);
            }
          }
          render(`Saving at ${BACKUP_SPEEDS[speedKey].label} speed… now at likes from ${(like.likedAt || '').slice(0, 10)}`);
          await saveState(state);
          await sleep(BACKUP_SPEEDS[speedKey].delayMs + extraDelay);
        }
        render();
      }
      if (stopping) break;
      if (!page.nextCursor) { state.finished = true; break; }
      state.cursor = page.nextCursor;
      alreadyCounted = 0;
      await saveState(state);
    }
    running = false;
    await saveState(state);
    if (state.finished) {
      $('bar').className = 'bar done';
      render(`Done! All ${counts.checked.toLocaleString()} likes checked: ${counts.saved.toLocaleString()} newly saved.`);
    } else {
      $('bar').className = 'bar';
      render('Stopped. Press "Continue where I left off" to carry on later.');
    }
  } catch (e) {
    running = false;
    if (state) await saveState(state);
    $('bar').className = 'bar';
    render(`Something went wrong: ${e.message}. Press "Continue where I left off" to try again.`);
  } finally {
    running = false;
    $('start').disabled = false;
    $('stop').disabled = true;
    showResumeOption(false);
  }
}

window.addEventListener('beforeunload', e => {
  if (!running) return;
  e.preventDefault();
  e.returnValue = '';
});

$('stop').addEventListener('click', () => {
  stopping = true;
  $('stop').disabled = true;
  render('Stopping after the current post…');
});
$('start').addEventListener('click', () => runBackup(false));
$('resume').addEventListener('click', () => runBackup(true));
showResumeOption();

// ---------- saved list: export / import / clear ----------

async function showSavedCount() {
  const all = await chrome.storage.local.get(null);
  const n = Object.keys(all).filter(k => k.startsWith('s:did:')).length;
  $('savedCount').textContent = `It currently holds ${n.toLocaleString()} post${n === 1 ? '' : 's'}.`;
}
showSavedCount();

$('exportBtn').addEventListener('click', async () => {
  const data = await exportSaved();
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const name = `Cairnkeep/cairnkeep-saved-list-${new Date().toISOString().slice(0, 10)}.json`;
  await chrome.downloads.download({ url, filename: name, saveAs: false, conflictAction: 'uniquify' });
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  $('listStatus').textContent = `Exported to Downloads/${name}`;
});

$('importBtn').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', async () => {
  const f = $('importFile').files[0];
  $('importFile').value = '';
  if (!f) return;
  try {
    const n = await importSaved(JSON.parse(await f.text()));
    $('listStatus').textContent = `Imported ${n.toLocaleString()} entries. Posts in it will show as saved.`;
    showSavedCount();
  } catch (e) {
    $('listStatus').textContent = `Couldn't import: ${e.message}`;
  }
});

$('clearBtn').addEventListener('click', async () => {
  if (!confirm('Clear the saved list?\n\nCairnkeep will forget which posts you saved, so they will show a Save button again. Your saved files on disk are NOT deleted.')) return;
  const n = await clearSaved();
  $('listStatus').textContent = `Cleared. (${n.toLocaleString()} entries removed; your files are untouched.)`;
  showSavedCount();
});
