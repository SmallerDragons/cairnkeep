import { DEFAULT_SETTINGS, postLink } from './lib/core.js';

const $ = id => document.getElementById(id);

function ago(t) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(t).toLocaleDateString();
}

async function render() {
  const { settings, recent = [], health, backup } = await chrome.storage.local.get(['settings', 'recent', 'health', 'backup']);
  const s = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  $('autoOnLike').checked = !!s.autoOnLike;

  // Is it working on the site?
  const st = $('status');
  if (health?.state === 'broken') {
    st.className = 'status broken';
    st.textContent = 'Save buttons aren\'t showing on bsky.app right now. The site may have changed; an update should fix it. Your files are safe.';
  } else if (health?.state === 'ok') {
    st.className = 'status ok';
    st.textContent = 'Working on bsky.app';
  } else {
    st.className = 'status idle';
    st.textContent = 'Open bsky.app to start saving.';
  }

  // Likes backup running (or paused)?
  const b = $('backup');
  if (backup && backup.running && Date.now() - backup.updatedAt < 60000) {
    b.hidden = false;
    b.innerHTML = `<b>Backing up your likes…</b><br>${(backup.counts?.saved || 0).toLocaleString()} saved, ${(backup.counts?.checked || 0).toLocaleString()} checked. <a id="openBackup">View</a>`;
  } else if (backup && !backup.finished && backup.counts?.checked) {
    b.hidden = false;
    b.innerHTML = `Likes backup paused at ${backup.counts.checked.toLocaleString()} checked. <a id="openBackup">Continue</a>`;
  } else {
    b.hidden = true;
  }
  const ob = document.getElementById('openBackup');
  if (ob) ob.addEventListener('click', () => openSettings('#backup'));

  // Recent saves
  const ul = $('recent');
  ul.textContent = '';
  $('empty').hidden = recent.length > 0;
  for (const r of recent.slice(0, 8)) {
    const li = document.createElement('li');
    const what = document.createElement('div');
    what.className = 'what';
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = '@' + r.handle;
    const meta = document.createElement('span');
    meta.className = 'meta';
    meta.textContent = `${r.media ? `${r.media} file${r.media === 1 ? '' : 's'}` : 'text only'} · ${ago(r.at)}${r.partial ? ' · some failed' : ''}`;
    what.append(who, meta);

    const view = document.createElement('button');
    view.className = 'secondary';
    view.textContent = 'Post';
    view.title = 'Open the post';
    view.addEventListener('click', () => chrome.tabs.create({ url: postLink(r.handle, r.rkey) }));

    const folder = document.createElement('button');
    folder.className = 'secondary';
    folder.textContent = 'Folder';
    folder.title = 'Show the saved files';
    folder.addEventListener('click', async () => {
      const [item] = r.downloadId != null ? await chrome.downloads.search({ id: r.downloadId }) : [];
      if (item && item.exists !== false) chrome.downloads.show(r.downloadId);
      else chrome.downloads.showDefaultFolder();
    });

    li.append(what, view, folder);
    ul.appendChild(li);
  }
}

function openSettings(hash = '') {
  chrome.tabs.create({ url: chrome.runtime.getURL('options.html' + hash) });
  window.close();
}

$('autoOnLike').addEventListener('change', async () => {
  const { settings } = await chrome.storage.local.get('settings');
  await chrome.storage.local.set({ settings: { ...DEFAULT_SETTINGS, ...(settings || {}), autoOnLike: $('autoOnLike').checked } });
});
$('openFolder').addEventListener('click', () => chrome.downloads.showDefaultFolder());
$('settings').addEventListener('click', () => openSettings());

chrome.storage.onChanged.addListener((_c, area) => { if (area === 'local') render(); });
render();
