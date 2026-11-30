# Cairnkeep

*Leave a marker. Keep what you find.*

A small Chrome / Vivaldi extension for Bluesky that keeps **local copies** of Bluesky posts you care about, so they survive deleted posts, deleted accounts, or no internet.

- A blue **⬇ Save** button on every post on bsky.app
- **Liking** a post saves it too (can be turned off)
- Saves the **original uploaded files**: full-resolution images, videos and GIFs, not the compressed copies shown in the feed
- An `-info.txt` next to each post with author, link, date, text, alt text and the raw post data
- A **"back up all my old likes"** tool that you can stop and resume
- Buttons turn **green** for posts you already saved

Files land in your Downloads folder, sorted by author:

```
Downloads/Bluesky/@username/username-postid-01.jpg
                            username-postid-02.jpg
                            username-postid-info.txt
```

`username` is the account name and `postid` is the last part of the post's link. The folder and file name patterns can be changed on the settings page.

## Install

1. Click the green **Code** button on this page, then **Download ZIP**, and unzip it somewhere it can stay (or `git clone` it).
2. Open `chrome://extensions` (Chrome) or `vivaldi://extensions` (Vivaldi).
3. Turn on **Developer mode** (top-right).
4. Click **Load unpacked** and pick the folder that contains `manifest.json`.
5. Refresh bsky.app.

Click the extension's toolbar icon for settings and the likes backup.

**Updating:** replace the files in that folder, click the ↻ reload arrow on the extension's card, and refresh Bluesky.

## How it works

Every Bluesky account lives on a PDS (personal data server). The extension looks up the author's PDS and downloads the original blob with `com.atproto.sync.getBlob`. If that fails, it falls back to Bluesky's full-size CDN copy. It uses only public endpoints. No login, no password, and nothing is sent anywhere else.

| File | What it does |
|---|---|
| `content.js` / `content.css` | Adds the Save buttons and watches for Like clicks on bsky.app |
| `background.js` | Receives save requests and runs them |
| `lib/core.js` | Looks up accounts and posts, works out the files, downloads them, writes the info file |
| `options.html` / `options.js` | Settings page and the likes backup tool |

More troubleshooting is in `README.txt`.
