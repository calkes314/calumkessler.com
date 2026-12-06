# calumkessler.com

Source for Calum Kessler's personal website: https://calumkessler.com

Plain HTML and CSS, no build step. Open `index.html` locally to preview.

## Comments (invite-only)

`comments.js` / `comments.css` add an invite-only comment section; without an invite they do nothing.
The backend is a Cloudflare Worker in `comments/` (D1 database, KV for voice notes, Workers AI for transcription),
live at `comments.calumkessler.com`.

```bash
npm install
npm run dev       # site + comment backend at http://localhost:8787 (local database)
npm run invite -- "Name"   # print a local invite link; see comments/invite.mjs for more
```
