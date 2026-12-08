# Codeforces Custom Lists

A lightweight, cross-browser **Manifest V3** extension that lets you organize Codeforces problems into custom lists, track your solved progress, attach per-list notes, and export/share or sync your sheets across browsers.

Repository: https://github.com/milanprajapati571/custom-codeforces-list

---

## Features

- **Problem Page Sidebar**
  - Save any problem (problemset, contest, or gym) into one or more custom lists using a multi-list checklist and membership badges.
  - Create new lists inline without leaving the problem page.
  - Attach per-list notes (up to 200 words) or apply a note across all checked lists for that problem.
- **Profile Page Dashboard (`/profile/<your-handle>`)**
  - **Progress tracking**: Shows `Solved / Total` counts and a progress bar per list by checking your Codeforces submissions (`/api/user.status`), with short-lived caching.
  - **Search, Filter & Sort**: Filter by `All`, `Unsolved Only`, or `Solved Only`, search titles/URLs/notes, and sort by date added, rating, or unsolved-first.
  - **Full List Management**: Rename lists, delete lists (with confirmation), move/copy problems between lists, and quick-add problems by ID (e.g. `1900A`, `1900C1`) or full URL.
  - **Import / Export & Share**: Export selected lists as `.json` or copy shareable JSON directly to your clipboard; import from a `.json` file or pasted JSON (automatically merges your own backups and tags lists imported from other handles).
- **Toolbar Popup**
  - Browse lists, search problems, quick-add by ID/URL, copy JSON, or jump to a **Random** unsolved problem from any browser tab.
- **Theme Toggle (Light Default)**
  - Defaults to a clean white theme matching Codeforces, with a synced **Light / Dark** toggle in the sidebar, profile dashboard, and popup.
- **Optional Cloud Sync**
  - Toggle **Cloud Sync** to store lists in browser `storage.sync` (with automatic item chunking under the ~100 KB sync quota) or keep everything in `storage.local`.

---

## Supported Browsers

Works in any modern WebExtension-compatible browser:
- **Chromium**: Google Chrome, Microsoft Edge, Brave, Opera, Vivaldi
- **Firefox**: Firefox 109+ (includes `browser_specific_settings.gecko` in `manifest.json`)

---

## Installation (Unpacked / Developer Mode)

### Chrome / Edge / Brave / Opera / Vivaldi
1. Clone or download this repository:
   ```bash
   git clone https://github.com/milanprajapati571/custom-codeforces-list.git
   ```
2. Open your browser's extensions page (`chrome://extensions`, `edge://extensions`, or `brave://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the cloned `custom-codeforces-list` folder.

### Firefox
1. Clone or download this repository.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on...** and select `manifest.json` inside the folder.

---

## Privacy & Security

- **Minimal permissions**: Only requests `storage` permission.
- **No external servers**: Data stays in your browser (`storage.local` or your browser's own `storage.sync`), and solved-status checks only query `codeforces.com/api/user.status`.
- **Safe import handling**: Imported JSON is validated, sanitized (`http:` / `https:` URLs only), and rendered without unsafe HTML injection.

---

## Development & Tests

Run syntax checks and unit tests with Node.js (v18+):

```bash
node --check shared.js
node --check content_problem.js
node --check content_profile.js
node --check popup.js
node tests/test_shared.js
```

---

## License

[MIT](LICENSE)
