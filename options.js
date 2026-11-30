import { DEFAULT_SETTINGS, getSettings, savePost, listLikes, isSaved, parseAtUri, resolveHandle, cleanHandle } from './lib/core.js';

const $ = id => document.getElementById(id);
const CHECKS = ['autoOnLike', 'saveVideos', 'saveText', 'textOnlyPosts', 'includeQuoted'];
const TEXTS = ['folder', 'file', 'myHandle'];

let settings = await getSettings();

function fillForm() {
  for (const k of CHECKS) $(k).checked = !!settings[k];
  for (const k of TEXTS) $(k).value = settings[k] || '';
  updatePreview();
}

function updatePreview() {
  const vars = { handle: 'dem0npaws', fullhandle: 'dem0npaws.bsky.social', postid: '3lbx7kq2a4c2s', n: '01', hash: 'xq7vzzbe', date: '2026-11-29', did: 'abc123xyz' };
  const fill = t => t.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
  const folder = fill($('folder').value || DEFAULT_SETTINGS.folder);
  const file = fill($('file').value || DEFAULT_SETTINGS.file);
  const info = fill(($('file').value || DEFAULT_SETTINGS.file).replace('{n}', 'info'));
  $('preview').textContent = `Example:\nDownloads/${folder}/${file}.jpg\nDownloads/${folder}/${info}.txt`;
  $('preview').style.whiteSpace = 'pre-wrap';
}

let noteTimer;
async function persist() {
  for (const k of CHECKS) settings[k] = $(k).checked;
  for (const k of TEXTS) settings[k] = $(k).value.trim();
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
$('resetNames').addEventListener('click', () => {
  $('folder').value = DEFAULT_SETTINGS.folder;
  $('file').value = DEFAULT_SETTINGS.file;
  updatePreview();
  persist();
});
fillForm();

// ---------- backup of past likes ----------

let stopping = false;
const counts = { checked: 0, saved: 0, skipped: 0, gone: 0, failed: 0 };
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

window.addEventListener('beforeunload', e => {
  if (!$('start').disabled) return;
  e.preventDefault();
  e.returnValue = '';
});

$('stop').addEventListener('click', () => {
  stopping = true;
  $('stop').disabled = true;
  render('Stopping after the current post…');
});

$('start').addEventListener('click', async () => {
  const handle = cleanHandle($('myHandle').value);
  if (!handle) { render('Type your handle first (for example yourname.bsky.social).'); return; }
  $('myHandle').value = handle; // show the cleaned-up handle
  await persist();
  Object.keys(counts).forEach(k => (counts[k] = 0));
  $('log').textContent = '';
  stopping = false;
  $('start').disabled = true;
  $('stop').disabled = false;
  $('bar').className = 'bar running';

  try {
    render('Looking up your account…');
    await resolveHandle(handle);
    render('Going through your likes…');
    for await (const like of listLikes(handle)) {
      if (stopping) break;
      counts.checked += 1;
      let repo, rkey;
      try { ({ repo, rkey } = parseAtUri(like.uri)); } catch (_) { counts.failed += 1; continue; }
      try {
        if (await isSaved(repo, rkey)) {
          counts.skipped += 1;
        } else {
          const r = await savePost(repo, rkey, { settings });
          if (r.skipped) counts.skipped += 1;
          else if (r.partial) { counts.failed += 1; log(`partly failed: ${like.uri}\n  ${r.failures.join('\n  ')}`); }
          else { counts.saved += 1; log(`saved @${r.handle}/${rkey} (${r.files.length} files)`); }
          await sleep(250); // be gentle with Bluesky's servers
        }
      } catch (e) {
        if (/deleted|not found|could not locate|RecordNotFound/i.test(e.message) || e.gone) {
          counts.gone += 1;
          log(`gone: ${like.uri}`);
        } else {
          counts.failed += 1;
          log(`FAILED: ${like.uri}\n  ${e.message}`);
          await sleep(1000);
        }
      }
      render(`Working… liked on ${(like.likedAt || '').slice(0, 10)}`);
    }
    render(stopping ? 'Stopped. Press Start again to continue where you left off.' : 'Done! Every like has been checked.');
  } catch (e) {
    render(`Something went wrong: ${e.message}`);
  } finally {
    $('bar').className = stopping ? 'bar' : 'bar done';
    $('start').disabled = false;
    $('stop').disabled = true;
  }
});
