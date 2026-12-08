(function () {
    'use strict';

    const CF = globalThis.CFLists;
    if (!CF) return;

    const listFilter = document.getElementById('popup-list-filter');
    const statusFilter = document.getElementById('popup-status-filter');
    const searchInput = document.getElementById('popup-search');
    const randomBtn = document.getElementById('popup-random-btn');
    const quickAddInput = document.getElementById('popup-quickadd-input');
    const quickAddBtn = document.getElementById('popup-quickadd-btn');
    const syncToggle = document.getElementById('popup-sync-toggle');
    const popupThemeToggle = document.getElementById('popup-theme-toggle');
    const msgEl = document.getElementById('popup-msg');
    const listContainer = document.getElementById('popup-list');
    const summaryEl = document.getElementById('popup-summary');
    const copyJsonBtn = document.getElementById('popup-copy-json');
    const openCfBtn = document.getElementById('popup-open-cf');

    let cachedSolvedSet = null;
    let currentFiltered = [];

    function showMsg(text, isError) {
        msgEl.textContent = text;
        msgEl.className = 'cf-cl-msg ' + (isError ? 'cf-cl-msg-err' : 'cf-cl-msg-ok');
        msgEl.style.display = 'block';
        if (!isError) {
            setTimeout(() => {
                msgEl.style.display = 'none';
            }, 2500);
        }
    }

    function openTab(url) {
        const safe = CF.sanitizeUrl(url);
        if (!safe) return;
        const api = CF.getExtApi();
        if (api && api.tabs && api.tabs.create) {
            api.tabs.create({ url: safe });
        } else {
            window.open(safe, '_blank', 'noopener,noreferrer');
        }
    }

    async function loadAnyCachedSolved() {
        try {
            const allLocal = await CF.storageCall('local', 'get', null);
            let latestEntry = null;
            for (const [k, v] of Object.entries(allLocal || {})) {
                if (k.startsWith('cfSolvedCache_') && v && Array.isArray(v.keys)) {
                    if (!latestEntry || (v.updatedAt || 0) > (latestEntry.updatedAt || 0)) {
                        latestEntry = v;
                    }
                }
            }
            cachedSolvedSet = latestEntry ? new Set(latestEntry.keys) : null;
        } catch (e) {
            cachedSolvedSet = null;
        }
    }

    function isSolved(url) {
        if (!cachedSolvedSet) return null;
        const key = CF.getProblemKeyFromUrl(url);
        return key ? cachedSolvedSet.has(key) : false;
    }

    async function render() {
        try {
            const lists = await CF.getLists();
            const names = Object.keys(lists);

            const prevList = listFilter.value || '__ALL__';
            listFilter.textContent = '';

            const allOpt = document.createElement('option');
            allOpt.value = '__ALL__';
            allOpt.textContent = `All Lists (${names.length})`;
            listFilter.appendChild(allOpt);

            names.forEach((name) => {
                const opt = document.createElement('option');
                opt.value = name;
                opt.textContent = `${name} (${lists[name].length})`;
                listFilter.appendChild(opt);
            });

            if (prevList === '__ALL__' || names.includes(prevList)) {
                listFilter.value = prevList;
            } else {
                listFilter.value = '__ALL__';
            }

            const query = searchInput.value.trim().toLowerCase();
            const wantedStatus = statusFilter.value;
            const targetNames = listFilter.value === '__ALL__' ? names : [listFilter.value];

            currentFiltered = [];
            targetNames.forEach((listName) => {
                (lists[listName] || []).forEach((p) => {
                    if (query) {
                        const hay = `${p.title || ''} ${p.note || ''} ${listName}`.toLowerCase();
                        if (!hay.includes(query)) return;
                    }
                    const solved = isSolved(p.url);
                    if (wantedStatus === 'solved' && solved !== true) return;
                    if (wantedStatus === 'unsolved' && solved === true) return;
                    currentFiltered.push({ listName, p, solved });
                });
            });

            listContainer.textContent = '';
            if (currentFiltered.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'cf-cl-empty-panel';
                empty.textContent = names.length === 0
                    ? 'No lists yet. Quick-add a problem above or visit Codeforces!'
                    : 'No matching problems found.';
                listContainer.appendChild(empty);
            } else {
                currentFiltered.forEach(({ listName, p, solved }) => {
                    const row = document.createElement('div');
                    row.className = 'cf-cl-popup-item';

                    const main = document.createElement('div');
                    main.className = 'cf-cl-popup-item-main';

                    const a = document.createElement('a');
                    a.href = CF.sanitizeUrl(p.url) || '#';
                    a.textContent = p.title || p.url;
                    a.addEventListener('click', (e) => {
                        e.preventDefault();
                        openTab(p.url);
                    });
                    main.appendChild(a);

                    const sub = document.createElement('div');
                    sub.className = 'cf-cl-popup-sub';
                    const parts = [listName];
                    if (p.note && p.note.trim()) parts.push(p.note.trim());
                    sub.textContent = parts.join(' • ');
                    main.appendChild(sub);

                    const meta = document.createElement('div');
                    meta.style.display = 'flex';
                    meta.style.alignItems = 'center';
                    meta.style.gap = '6px';
                    meta.style.flexShrink = '0';

                    if (solved !== null) {
                        const badge = document.createElement('span');
                        badge.className = 'cf-cl-status-pill ' + (solved ? 'cf-cl-status-solved' : 'cf-cl-status-unsolved');
                        badge.style.minWidth = 'auto';
                        badge.textContent = solved ? '✓' : '•';
                        badge.title = solved ? 'Solved' : 'Unsolved (from last profile sync)';
                        meta.appendChild(badge);
                    }

                    if (p.rating) {
                        const r = document.createElement('span');
                        r.className = 'cf-cl-rating';
                        r.style.minWidth = 'auto';
                        r.style.color = CF.getRatingColor(p.rating);
                        r.textContent = p.rating.replace('*', '');
                        meta.appendChild(r);
                    }

                    row.appendChild(main);
                    row.appendChild(meta);
                    listContainer.appendChild(row);
                });
            }

            summaryEl.textContent = `${currentFiltered.length} problem(s)`;
        } catch (err) {
            showMsg(err.message || 'Failed to load lists.', true);
        }
    }

    randomBtn.addEventListener('click', () => {
        if (currentFiltered.length === 0) {
            showMsg('No problems available to open.', true);
            return;
        }
        const unsolved = currentFiltered.filter((x) => x.solved !== true);
        const pool = unsolved.length > 0 ? unsolved : currentFiltered;
        const pick = pool[Math.floor(Math.random() * pool.length)];
        openTab(pick.p.url);
    });

    async function handleQuickAdd() {
        const parsed = CF.parseProblemInput(quickAddInput.value);
        if (!parsed) {
            showMsg('Enter a valid ID (e.g. 1900A) or CF problem URL.', true);
            return;
        }
        try {
            const lists = await CF.getLists();
            const names = Object.keys(lists);
            let target = listFilter.value !== '__ALL__' ? listFilter.value : (names[0] || 'My List');
            if (!lists[target]) lists[target] = [];
            if (lists[target].some((p) => CF.isSameProblem(p, parsed))) {
                showMsg(`Already in "${target}".`, true);
                return;
            }
            lists[target].push(parsed);
            await CF.saveLists(lists);
            quickAddInput.value = '';
            showMsg(`Added "${parsed.title}" to "${target}".`, false);
            await render();
        } catch (err) {
            showMsg(err.message || 'Could not add problem.', true);
        }
    }

    quickAddBtn.addEventListener('click', handleQuickAdd);
    quickAddInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleQuickAdd();
        }
    });

    listFilter.addEventListener('change', render);
    statusFilter.addEventListener('change', render);
    searchInput.addEventListener('input', render);

    CF.getSyncEnabled().then((enabled) => {
        syncToggle.checked = enabled;
    });
    syncToggle.addEventListener('change', async () => {
        const want = syncToggle.checked;
        try {
            await CF.setSyncEnabled(want);
            showMsg(want ? 'Cloud Sync enabled.' : 'Cloud Sync disabled.', false);
            await render();
        } catch (err) {
            syncToggle.checked = !want;
            showMsg(err.message || 'Failed to toggle sync.', true);
        }
    });

    copyJsonBtn.addEventListener('click', async () => {
        try {
            const lists = await CF.getLists();
            const json = JSON.stringify({ exportedAt: new Date().toISOString(), lists }, null, 2);
            await CF.copyText(json);
            showMsg('JSON copied to clipboard!', false);
        } catch (err) {
            showMsg('Could not copy to clipboard.', true);
        }
    });

    openCfBtn.addEventListener('click', () => {
        openTab('https://codeforces.com/problemset');
    });

    popupThemeToggle.addEventListener('click', async () => {
        await CF.toggleTheme();
        await CF.syncTheme(document.body, popupThemeToggle);
    });

    CF.onStorageChanged((changes) => {
        if (changes && changes.cfTheme) {
            CF.syncTheme(document.body, popupThemeToggle);
            return;
        }
        render();
    });

    CF.syncTheme(document.body, popupThemeToggle);
    loadAnyCachedSolved().then(render);
})();
