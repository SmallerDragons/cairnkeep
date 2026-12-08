# Cairnkeep

*Leave a marker. Keep what you find.*

![Cairnkeep adds a Save button next to Like on every post](store-assets/screenshots/01-save-button.png)

Cairnkeep is a small Chrome / Vivaldi extension for bsky.app that keeps **your own local copies** of the posts you care about. Your copies survive deleted posts, deleted accounts, or no internet.

- A **⬇ Save** button next to Like on every post
- **Liking** a post saves it too (can be switched off)
- Saves the **original uploaded files**: full-resolution images, videos and GIFs, not the compressed copies shown in the feed
- An `-info.txt` next to each post with author, link, date, text, alt text and the raw post data
- **Back up my own likes**: goes through everything you've liked at a gentle, throttled pace you can leave running, and resumes where it stopped
- Already-saved posts show **✓ Saved**. Export and import your saved list
- A toolbar pop-up with recent saves, a quick on/off for save-on-Like, and an "open folder" button
- Warns you if a site update stops the Save buttons from appearing

Files land in your Downloads folder, sorted by author:

```
Downloads/Cairnkeep/@username/username-postid-01.jpg
                              username-postid-02.jpg
                              username-postid-info.txt
```

`username` is the account name and `postid` is the last part of the post's link. The folder and file-name patterns can be changed in settings.

## Built for personal archiving, not scraping

Cairnkeep saves one post at a time, or your own likes. It has no "download this whole profile" feature, on purpose. The likes backup runs at a throttled pace (Gentle by default, and never faster than Quick). If the server asks it to slow down, it backs off on its own. Please respect creators: keep copies for yourself and ask before reposting anyone's work.

## Install

**From the Chrome Web Store:** *(link coming soon)*

**From source:**
1. Download this repository (green **Code** button → **Download ZIP**) and unzip it somewhere it can stay.
2. Open `chrome://extensions` (or `vivaldi://extensions`) and turn on **Developer mode**.
3. Click **Load unpacked** and select the **`extension`** folder inside it.
4. Refresh bsky.app.

## Privacy

No servers, no accounts, no analytics. Cairnkeep only reads public post data, and everything stays on your computer. See [PRIVACY.md](PRIVACY.md) and [TERMS.md](TERMS.md).

## How it works

Every account on the network lives on a PDS (personal data server). Cairnkeep looks up the author's PDS and downloads the original file with `com.atproto.sync.getBlob`. If that fails, it falls back to the full-size CDN copy. It uses only public, read-only endpoints and needs no "all websites" permission: just `downloads`, `storage`, and access to bsky.app.

| Path | What it does |
|---|---|
| `extension/content.js` / `content.css` | Adds the Save buttons, watches for Like clicks, and detects site changes |
| `extension/background.js` | Receives save requests and runs them |
| `extension/lib/core.js` | Looks up accounts and posts, works out the files, downloads them, writes the info file |
| `extension/popup.*` | Toolbar pop-up |
| `extension/options.*` | Settings, likes backup, saved-list export/import |
| `scripts/build-zip.sh` / `.ps1` | Builds the Chrome Web Store upload zip |
| `STORE_LISTING.md` | Everything to paste into the Web Store dashboard, plus the image checklist |
| `store-assets/` | Store icon, promo tile and the five 1280×800 screenshots |
| `PRIVACY.md` / `TERMS.md` | Privacy policy and terms of use |

## Building the upload zip

- **Easiest:** every push that changes `extension/` builds the zip automatically. Open the **Actions** tab, click the latest "Build store zip" run, and download **cairnkeep-store-zip** at the bottom.
- **Windows:** `powershell -ExecutionPolicy Bypass -File scripts\build-zip.ps1`
- **Mac / Linux:** `sh scripts/build-zip.sh`

Before each store update, bump `"version"` in `extension/manifest.json`.

## Changelog

**1.1.1**: New stacked-stone icons (with a subtle glow so they stay visible on dark toolbars). Store images added.

**1.1.0**: Ready for the Chrome Web Store.
- No more "all websites" permission: only downloads, storage, and bsky.app
- Toolbar pop-up with recent saves, a save-on-Like switch, and an "open folder" button
- Likes backup is limited to your own account, has Gentle / Standard / Quick speeds, backs off automatically when asked to slow down, and resumes after closing the browser
- Warns you if a site update stops the Save buttons from appearing
- Export, import, or clear your saved list
- Files now go to `Downloads/Cairnkeep/` by default
- Privacy policy and terms of use

**1.0**: First version. Save button, save on Like, original-quality images, videos and GIFs, info file per post, and likes backup.

---

Cairnkeep is an independent project. It is not affiliated with, endorsed by, or sponsored by Bluesky Social PBC.
