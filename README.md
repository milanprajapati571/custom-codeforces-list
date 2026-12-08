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

## How to Use

Make sure you are **logged in to Codeforces** for the sidebar and profile dashboard features to appear.

### 1. Save Problems & Notes from a Problem Page
1. Open any Codeforces problem (`/problemset/problem/...`, `/contest/.../problem/...`, or `/gym/.../problem/...`).
2. Look at the **Custom Lists** box in the right sidebar.
3. **Add to an existing list:** Check one or more lists in the checklist. Membership badges at the top update right away.
4. **Create a new list:** Type a name in **New list name...** and click **Create & Add**.
5. **Add or edit notes (up to 200 words):**
   - Notes are saved **per list**. If the problem is in multiple lists, pick which list's note to edit from the `Note for:` dropdown.
   - Check **Apply note to all checked lists** if you want the same note saved across every list containing that problem, then click **Save Note**.

### 2. Manage Lists & Track Progress on Your Profile
1. Open your own Codeforces profile (`/profile/<your-handle>`).
2. Scroll to the **My Custom Problem Lists** section:
   - **Progress:** Each list header shows `Solved / Total` counts and a progress bar synced from your Codeforces submissions. Click **↻ Sync Status** anytime to refresh.
   - **Quick-Add:** Enter a problem ID (like `1900A` or `1900C1`) or full Codeforces problem URL, choose a target list (or `[ + New list... ]`), and click **Add Problem**.
   - **Filter & Sort:** Search by title/URL/note, filter by `All Status` / `Unsolved Only` / `Solved Only`, and sort by date added, rating, or unsolved-first.
   - **Manage Lists & Items:** Click `✏️` to rename a list, `🗑️` on a header to delete a list, `📝` on a row to edit its note, `⇄` to move or copy a problem to another list, or `✕` to remove a problem.

### 3. Quick Access from the Toolbar Popup
1. Click the **Codeforces Custom Lists** icon in your browser toolbar from any tab (pin it for one-click access).
2. Filter by list or solved status, search problems/notes, or quick-add a problem by ID/URL.
3. Click **Random** to open a random unsolved problem from your current filter in a new tab.

### 4. Export, Share & Import Lists (JSON)
- **Export / Share:** Click **Export / Copy** on your profile page, select the lists you want, and either **Download `.json`** or **Copy JSON** to share with friends.
- **Import:** Click **Import JSON** on your profile page to upload a `.json` file or paste shared JSON directly.
  - Importing your own backup merges into your existing lists without duplicating problems.
  - Importing someone else's lists tags them as `[ imported from <username> ]` so your existing lists stay untouched.

### 5. Theme Toggle & Optional Cloud Sync
- **Light / Dark Theme:** The extension defaults to a clean white theme. Click **🌙 Dark** / **☀️ Light** in the sidebar, profile header, or popup to switch anytime—your choice syncs across all tabs.
- **Cloud Sync:** Check **Cloud Sync** (or **Sync** in the popup) to store lists in your browser's `storage.sync` (within the ~100 KB browser sync quota). Uncheck it to keep lists in local browser storage only.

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
