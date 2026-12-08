# Cairnkeep Privacy Policy

**Effective date:** December 8, 2026

Cairnkeep is a browser extension that saves copies of posts you choose on bsky.app (images, videos, GIFs and post text) to your own computer. This policy explains what data Cairnkeep touches, where it goes, and what stays on your device.

**The short version:** Cairnkeep has no servers, no accounts, no analytics and no ads. Nothing is sent to the developer. Everything it saves or remembers stays on your computer.

## What Cairnkeep reads

- **Pages on bsky.app.** On bsky.app only, Cairnkeep looks at the posts on the page to work out each post's address. It uses that to add a Save button. If "Save when I Like a post" is turned on, it also notices when you click Like so it can save that post. It does not read your messages, your login or session, or any other website.
- **Public post data.** When you save a post, Cairnkeep asks public servers for that post's data and files: the text, the images or video, the author's handle and display name. It uses the same public data anyone can see without logging in.
- **The handle you type** (optional). If you use "Back up my own likes", you type your handle. Cairnkeep uses it to fetch your public list of likes.

## What Cairnkeep stores, and where

Everything below is stored only in your browser's local extension storage, on your device:

- your settings (what to save, folder and file-name patterns, backup speed, the handle you typed)
- a list of posts you've saved (account ID + post ID + time), used to show "✓ Saved"
- the last 25 saves, shown in the toolbar pop-up
- progress of a likes backup, so it can resume
- whether Save buttons are currently working on bsky.app

The files you save go into your browser's **Downloads** folder.

None of this is sent to the developer or to anyone else. You can export, import or clear the saved list on the settings page. Removing the extension deletes all of its stored data. Your downloaded files stay on your disk until you delete them yourself.

## Who Cairnkeep talks to

To fetch public post data, Cairnkeep connects directly from your browser to these services, and nowhere else:

| Service | Why |
|---|---|
| `public.api.bsky.app` | Look up a handle, a display name, or a post |
| `plc.directory` | Find which server hosts an account |
| The author's own data server (usually `*.bsky.network`) | Download the original post and files |
| `cdn.bsky.app` | Backup copy of an image if the original can't be reached |
| `media.tenor.com` | GIFs that were posted from the app's GIF picker |

As with any web request, those services see your IP address and the post being requested. Their own privacy policies apply to that. Cairnkeep sends no cookies, login details or identifiers of its own. All connections use HTTPS.

## What Cairnkeep does not do

- No analytics, tracking, telemetry or advertising
- No selling, sharing or transferring of your data to anyone
- No use of your data for anything other than saving the posts you ask it to save
- No reading of other websites, your browsing history, or your bsky.app login
- No remote code. Everything Cairnkeep runs is included in the extension.

## Children

Cairnkeep is not directed at children and does not knowingly collect any personal information.

## Changes

If this policy changes, the new version will be posted at this address with a new effective date. The full history of changes is visible in this repository.

## Contact

Questions or concerns: open an issue at <https://github.com/SmallerDragons/cairnkeep/issues>.

*Cairnkeep is an independent project. It is not affiliated with, endorsed by, or sponsored by Bluesky Social PBC.*
