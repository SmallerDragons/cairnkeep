import { savePost } from './lib/core.js';

// Same post clicked twice quickly (Save + Like) -> only one save runs
const inFlight = new Map();

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== 'save') return false;
  const key = `${String(msg.who).toLowerCase()}/${msg.rkey}`;
  let job = inFlight.get(key);
  if (!job) {
    job = savePost(msg.who, msg.rkey, { force: !!msg.force })
      .finally(() => inFlight.delete(key));
    inFlight.set(key, job);
  }
  job
    .then(result => sendResponse({ ok: true, result }))
    .catch(err => sendResponse({ ok: false, error: err.message || String(err) }));
  return true; // answer comes later
});

// Clicking the toolbar icon opens the settings / backup page
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());

// First install: show the settings page once
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.runtime.openOptionsPage();
});
