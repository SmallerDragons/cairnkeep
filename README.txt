BLUESKY SAVER - one-click local backups of Bluesky posts
==========================================================

WHAT IT DOES
- Puts a blue "Save" button on every post on bsky.app.
- Clicking Like also saves the post (you can turn this off).
- Saves the ORIGINAL uploaded image or video, not the smaller copy shown in the app.
- Saves GIFs, plus an "-info.txt" file with each post: author, link, date, text, alt text.
- Button colors: blue = not saved, grey = saving, GREEN = saved, red = failed (click to retry).
  Hover over the button to see the file names.

WHERE FILES GO
  Downloads / Bluesky / @dem0npaws / dem0npaws-3lbx7kq2a4c2s-01.jpg
                                     dem0npaws-3lbx7kq2a4c2s-02.jpg
                                     dem0npaws-3lbx7kq2a4c2s-info.txt
  The long code (3lbx7kq2a4c2s) is the post's ID, the last part of its link.


INSTALL (one time, about 2 minutes)
-----------------------------------
1. Unzip "bluesky-saver.zip". Put the "bluesky-saver" folder somewhere it can STAY
   (for example Documents). Don't delete or move it later: the browser loads it from there.

2. Open the extensions page. Type this in the address bar and press Enter:
     Chrome:  chrome://extensions
     Vivaldi: vivaldi://extensions

3. Turn on "Developer mode" (a switch in the top-right corner).

4. Click "Load unpacked" (top-left). Pick the "bluesky-saver" folder
   (the one that has manifest.json inside it) and click Select Folder.

5. A settings page opens. Type your Bluesky handle in the backup box if you
   want to save your old likes, then go to bsky.app and refresh the page (F5).
   You should see blue "Save" buttons next to the Like buttons.

Optional: click the puzzle-piece icon in the toolbar and pin "Bluesky Saver".
Clicking its icon opens the settings and the "back up my old likes" tool.


BACKING UP YOUR OLD LIKES
-------------------------
Open the settings page (toolbar icon), type your handle, press "Start backup".
Keep that tab open. It skips anything already saved, so Stop / Start anytime.
Posts that are already deleted can't be recovered and are counted as "gone".


IF SOMETHING GOES WRONG
-----------------------
- No buttons on Bluesky:   refresh bsky.app (F5). After installing or updating the
                           extension, open Bluesky tabs need one refresh.
- Button turns red:        hover it to read why, click to try again.
- A "Save as" box pops up  for every file: turn off "Ask where to save each file"
                           in your browser's download settings.
- Want a different folder: the browser can only save inside your Downloads folder.
                           To use another drive, change the browser's download folder
                           in its settings (Chrome: Settings > Downloads).
- Moved the folder by accident: go to the extensions page and Load unpacked again.

Your browser keeps a list of what was saved (so it can show green buttons).
Deleting files from your disk does not remove them from that list. To re-save,
just click the green button.

Nothing is sent anywhere except to Bluesky's own public servers to fetch the posts.
No login or password is needed. It only reads public posts.
