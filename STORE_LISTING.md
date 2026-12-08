# Chrome Web Store submission kit

Everything to paste into the Chrome Web Store Developer Dashboard, tab by tab. Upload the zip built from the `extension/` folder (see "Building the upload zip" in the README).

---

## Package tab

Upload `cairnkeep-<version>.zip`.

---

## Store listing tab

**Name** (comes from the manifest): `Cairnkeep`

**Summary** (comes from the manifest, max 132 characters):
> Keep your own copies of posts you like on bsky.app: original images, videos, GIFs and post text, saved to your computer.

**Description** (paste this):

```
Posts disappear. Accounts get deleted. Links go dead. Cairnkeep keeps your own copy of the posts you care about on bsky.app, saved straight to your computer.

WHAT IT DOES
• Adds a Save button next to Like on every post on bsky.app
• Optional: liking a post saves it automatically
• Saves the original uploaded images and videos, not the smaller copies shown in the feed
• Saves GIFs, and a small text file with each post: author, link, date, text and image descriptions (alt text)
• Organises everything into folders by author inside your Downloads folder, with file names you can customise
• "Back up my own likes" goes through everything you've already liked, at a gentle pace you can leave running, and picks up where it left off
• Already-saved posts show a ✓ so you can tell at a glance what's backed up
• Export or import your saved list to move it between computers

PRIVATE BY DESIGN
• No account, no login, no servers, no analytics, no ads
• Only reads public post data, the same data anyone can see
• Everything stays on your computer
• Open source: https://github.com/SmallerDragons/cairnkeep

BUILT FOR PERSONAL ARCHIVING
Cairnkeep saves one post at a time, or your own likes. It doesn't download whole profiles. Please respect creators: keep copies for yourself, and ask before reposting anyone's work.

Cairnkeep is an independent project and is not affiliated with, endorsed by, or sponsored by Bluesky Social PBC.
```

**Category:** Productivity → Tools (Lifestyle → Social Networking also fits)

**Language:** English

**Graphic assets:** ready in [`store-assets/`](store-assets):
- Store icon: `store-assets/store-icon-128.png`
- Screenshots, in this order: `store-assets/screenshots/01-save-button.png` … `05-settings.png` (all 1280×800)
- Small promo tile: `store-assets/promo-tile-440x280.png`

**Official URL:** none (leave empty unless you verify a domain)
**Homepage URL:** `https://github.com/SmallerDragons/cairnkeep`
**Support URL:** `https://github.com/SmallerDragons/cairnkeep/issues`

**Mature content:** No

---

## Privacy tab

**Single purpose description:**
> Cairnkeep saves copies of posts the user chooses on bsky.app (their images, videos, GIFs and text) to the user's own computer, either from a Save button on each post, when the user likes a post, or from a backup of the user's own likes.

**Permission justifications:**

| Permission | Justification to paste |
|---|---|
| `downloads` | Saves the images, videos, GIFs and a text record of each post the user chooses into the user's Downloads folder. This is the extension's core function. Also used to export the saved-post list and to show saved files in their folder. |
| `storage` | Stores the user's settings, the list of posts already saved (so they're marked "Saved"), recent saves for the toolbar pop-up, and likes-backup progress so it can resume. All data stays on the device. |
| `unlimitedStorage` | The list of saved posts grows by one entry per saved post. Users who back up thousands of likes can exceed the default 10 MB local storage quota. Without this, the list would be cut off and posts would show as unsaved. |
| Host permission: `https://bsky.app/*` (content script) | Adds the Save button to posts on bsky.app and detects clicks on the Like button (when the user enabled auto-save on Like). It runs on bsky.app only. |

**Are you using remote code?** No, I am not using remote code.

**Data usage — what user data do you collect?** Tick:
- ☑ **Website content**: reads post addresses on bsky.app to know which post to save
- ☑ **User activity**: notices clicks on the Like button, only to save that post when auto-save is on

Leave everything else unticked. (The handle typed for the likes backup is the user's own public username, used only to fetch their public likes. If you'd rather be extra cautious, also tick **Personally identifiable information**.)

**Certify all three:**
- ☑ I do not sell or transfer user data to third parties, outside of the approved use cases
- ☑ I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- ☑ I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** `https://github.com/SmallerDragons/cairnkeep/blob/main/PRIVACY.md`

---

## Distribution tab

- **Visibility:** Public, or **Unlisted** if you only want people with the link (your friends) to find it. Unlisted extensions can still be installed by anyone with the link. They just don't appear in search.
- **Regions:** All regions

---

## Account tab (one time)

- **Trader / non-trader:** Non-trader
- Publisher display name: whatever you want shown under the extension's name

---

## Notes for the reviewer (optional field, paste this)

```
To test: install, open https://bsky.app (no login needed to view public posts), open any profile or post, and click the teal "Save" button beside a post's Like button. Files appear in Downloads/Cairnkeep/@<author>/. The toolbar pop-up lists recent saves. All network requests go to public AT Protocol endpoints (public.api.bsky.app, plc.directory, the author's PDS, cdn.bsky.app); there is no developer backend.
```

---

## Image checklist (for future updates)

| Image | Size (px) | Format | Required? | Notes |
|---|---|---|---|---|
| **Store icon** | 128 × 128 | PNG | **Required**, and goes in the zip as `extension/icons/icon128.png` | Artwork about 96 × 96, centred, with 16 px transparent padding on every side. Must look right on light and dark backgrounds. No border. Avoid big drop shadows. Mostly dark icons get a subtle white outer glow. |
| Toolbar icon | 48 × 48 | PNG | Required in the zip (`icons/icon48.png`) | Same art, scaled. Shown on the extensions page. |
| Toolbar icon | 32 × 32 | PNG | Required in the zip (`icons/icon32.png`) | Toolbar on high-DPI screens. Simplify details if they blur. |
| Toolbar icon | 16 × 16 | PNG | Required in the zip (`icons/icon16.png`) | Toolbar and favicon. At this size, use a simplified silhouette. |
| **Screenshot 1–5** | 1280 × 800 (or 640 × 400) | JPEG, or PNG without transparency | **At least 1 required**, up to 5 | Square corners, no padding (full bleed). Shown downscaled to 640 × 400, so keep text big. Ideas: (1) a post with the Save button, (2) the green ✓ Saved state, (3) the folder of saved files plus an info .txt, (4) the toolbar pop-up, (5) the settings / likes backup page. |
| Small promo tile | 440 × 280 | JPEG, or PNG without transparency | Optional, but **strongly recommended** | Extensions without one are listed after those that have one. Avoid text, use saturated colours, fill the whole tile, and make sure it still reads at half size. |
| Marquee promo tile | 1400 × 560 | JPEG, or PNG without transparency | Optional | Only used if Google features the extension. Same style rules as the small tile. |
| Promo video | YouTube link | — | Optional | A 30-second screen recording of clicking Save works well. |

**Tip:** for screenshots of bsky.app, use posts from accounts that are fine with being shown (or your own), and blur other people's names and avatars. Don't show Bluesky's logo or name as if it were part of Cairnkeep's branding.
