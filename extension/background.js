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
    .catch(err => sendResponse({ ok: false, error: err.status === 429 ? 'The server asked to slow down. Wait a minute and try again.' : (err.message || String(err)) }));
  return true; // answer comes later
});

// First install: show the settings page once, with the welcome note
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('options.html#welcome') });
});
