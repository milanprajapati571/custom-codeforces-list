(function () {
    'use strict';

    const CF = globalThis.CFLists;
    if (!CF) return;

    const loggedInUser = CF.getLoggedInUser();
    const pathParts = window.location.pathname.split('/').filter(Boolean);
    const profileViewed = pathParts[0] === 'profile' ? pathParts[1] : null;

    if (!loggedInUser || !profileViewed || loggedInUser.toLowerCase() !== profileViewed.toLowerCase()) {
        return;
    }

    const profileContent = document.querySelector('#pageContent');
    if (!profileContent) return;

    const activityFrame =
        document.querySelector('._UserActivityFrame_frame') ||
        document.querySelector('.user-activity') ||
        document.querySelector('.roundbox');

    const listsContainer = document.createElement('div');
    listsContainer.className = 'roundbox cf-cl-root cf-cl-profile-box';

    listsContainer.innerHTML = `
        <div class="roundbox-lt">&nbsp;</div>
        <div class="roundbox-rt">&nbsp;</div>
        <div class="caption titled cf-cl-profile-caption">
            <span>My Custom Problem Lists</span>
            <div class="cf-cl-header-actions">
                <label class="cf-cl-sync-label" title="Sync lists across browsers (~100 KB limit)">
                    <input type="checkbox" id="cf-sync-toggle" />
                    <span>Cloud Sync</span>
                </label>
                <button type="button" id="cf-profile-theme-toggle" class="cf-cl-btn cf-cl-btn-sm">🌙 Dark</button>
                <button type="button" id="cf-refresh-solved" class="cf-cl-btn cf-cl-btn-sm" title="Refresh solved status from Codeforces">↻ Sync Status</button>
                <button type="button" id="cf-export" class="cf-cl-btn cf-cl-btn-sm">Export / Copy</button>
                <button type="button" id="cf-import-btn" class="cf-cl-btn cf-cl-btn-sm">Import JSON</button>
            </div>
            <div class="top-links"></div>
        </div>
        <div class="cf-cl-toolbar">
            <div class="cf-cl-quickadd-row">
                <input type="text" id="cf-quickadd-input" class="cf-cl-input" placeholder="Quick-add problem (e.g. 1900A or CF URL)..." />
                <select id="cf-quickadd-list" class="cf-cl-select"></select>
                <input type="text" id="cf-quickadd-newlist" class="cf-cl-input" placeholder="New list name..." style="display: none;" maxlength="80" />
                <button type="button" id="cf-quickadd-btn" class="cf-cl-btn">Add Problem</button>
            </div>
            <div class="cf-cl-filter-row">
                <input type="text" id="cf-search-input" class="cf-cl-input" placeholder="Search title, URL, or notes..." />
                <select id="cf-status-filter" class="cf-cl-select">
                    <option value="all">All Status</option>
                    <option value="unsolved">Unsolved Only</option>
                    <option value="solved">Solved Only</option>
                </select>
                <select id="cf-sort-by" class="cf-cl-select">
                    <option value="added_desc">Added (Newest)</option>
                    <option value="added_asc">Added (Oldest)</option>
                    <option value="rating_asc">Rating (Low → High)</option>
                    <option value="rating_desc">Rating (High → Low)</option>
                    <option value="unsolved_first">Unsolved First</option>
                </select>
            </div>
            <div id="cf-profile-msg" class="cf-cl-msg" style="display: none;"></div>
        </div>
        <div id="cf-lists-content" class="cf-cl-lists-content"></div>
    `;

    if (activityFrame) {
        activityFrame.after(listsContainer);
    } else {
        profileContent.prepend(listsContainer);
    }

    // Export & Import Modals (static markup, safe)
    const modalRoot = document.createElement('div');
    modalRoot.className = 'cf-cl-root';
    modalRoot.innerHTML = `
        <div id="cf-modal-overlay" class="cf-cl-overlay" style="display: none;"></div>
        <div id="cf-export-modal" class="cf-cl-modal" style="display: none;">
            <h3 class="cf-cl-modal-title">Export / Share Custom Lists</h3>
            <div id="cf-export-list-options" class="cf-cl-modal-options"></div>
            <div id="cf-export-msg" class="cf-cl-msg" style="display: none;"></div>
            <div class="cf-cl-modal-actions">
                <button type="button" id="cf-export-cancel" class="cf-cl-btn">Cancel</button>
                <button type="button" id="cf-export-copy" class="cf-cl-btn">Copy JSON</button>
                <button type="button" id="cf-export-confirm" class="cf-cl-btn cf-cl-btn-primary">Download .json</button>
            </div>
        </div>
        <div id="cf-import-modal" class="cf-cl-modal" style="display: none;">
            <h3 class="cf-cl-modal-title">Import Custom Lists (JSON)</h3>
            <div class="cf-cl-import-section">
                <input type="file" id="cf-import-file" accept=".json,application/json" style="display: none;" />
                <button type="button" id="cf-import-choose-file" class="cf-cl-btn" style="width: 100%;">Choose .json File</button>
            </div>
            <div class="cf-cl-import-divider">— or paste shared JSON below —</div>
            <textarea id="cf-import-paste" class="cf-cl-textarea" placeholder='Paste JSON here...'></textarea>
            <div id="cf-import-msg" class="cf-cl-msg" style="display: none;"></div>
            <div class="cf-cl-modal-actions">
                <button type="button" id="cf-import-cancel" class="cf-cl-btn">Cancel</button>
                <button type="button" id="cf-import-paste-btn" class="cf-cl-btn cf-cl-btn-primary">Import Pasted JSON</button>
            </div>
        </div>
    `;
    document.body.appendChild(modalRoot);

    const contentDiv = listsContainer.querySelector('#cf-lists-content');
    const syncToggle = listsContainer.querySelector('#cf-sync-toggle');
    const profileThemeToggle = listsContainer.querySelector('#cf-profile-theme-toggle');
    const refreshBtn = listsContainer.querySelector('#cf-refresh-solved');
    const quickAddInput = listsContainer.querySelector('#cf-quickadd-input');
    const quickAddListSelect = listsContainer.querySelector('#cf-quickadd-list');
    const quickAddNewListInput = listsContainer.querySelector('#cf-quickadd-newlist');
    const quickAddBtn = listsContainer.querySelector('#cf-quickadd-btn');
    const searchInput = listsContainer.querySelector('#cf-search-input');
    const statusFilterSelect = listsContainer.querySelector('#cf-status-filter');
    const sortBySelect = listsContainer.querySelector('#cf-sort-by');
    const profileMsg = listsContainer.querySelector('#cf-profile-msg');

    const overlay = modalRoot.querySelector('#cf-modal-overlay');
    const exportModal = modalRoot.querySelector('#cf-export-modal');
    const exportOptionsDiv = modalRoot.querySelector('#cf-export-list-options');
    const exportMsg = modalRoot.querySelector('#cf-export-msg');
    const importModal = modalRoot.querySelector('#cf-import-modal');
    const importFileInput = modalRoot.querySelector('#cf-import-file');
    const importPasteArea = modalRoot.querySelector('#cf-import-paste');
    const importMsg = modalRoot.querySelector('#cf-import-msg');

    let openLists = new Set();
    let solvedProblems = new Set();
    let apiStatus = 'loading'; // 'loading' | 'ok' | 'error'

    function showBannerMsg(el, text, isError) {
        el.textContent = text;
        el.className = 'cf-cl-msg ' + (isError ? 'cf-cl-msg-err' : 'cf-cl-msg-ok');
        el.style.display = 'block';
        if (!isError) {
            setTimeout(() => {
                el.style.display = 'none';
            }, 3500);
        }
    }

    function handleStorageError(err) {
        if (CF.isContextInvalidated(err)) {
            alert('The extension was updated in the background. Please refresh this page!');
        } else {
            showBannerMsg(profileMsg, err.message || 'Storage error.', true);
        }
    }

    function isProblemSolved(problemUrl) {
        if (apiStatus !== 'ok') return false;
        const key = CF.getProblemKeyFromUrl(problemUrl);
        return Boolean(key && solvedProblems.has(key));
    }

    function populateQuickAddDropdown(lists) {
        const names = Object.keys(lists);
        const prev = quickAddListSelect.value;
        quickAddListSelect.textContent = '';

        names.forEach((name) => {
            const opt = document.createElement('option');
            opt.value = name;
            opt.textContent = name;
            quickAddListSelect.appendChild(opt);
        });

        const newOpt = document.createElement('option');
        newOpt.value = '__NEW__';
        newOpt.textContent = '[ + New list... ]';
        quickAddListSelect.appendChild(newOpt);

        if (prev && (names.includes(prev) || prev === '__NEW__')) {
            quickAddListSelect.value = prev;
        } else if (names.length > 0) {
            quickAddListSelect.value = names[0];
        } else {
            quickAddListSelect.value = '__NEW__';
        }
        quickAddNewListInput.style.display = quickAddListSelect.value === '__NEW__' ? 'block' : 'none';
    }

    quickAddListSelect.addEventListener('change', () => {
        quickAddNewListInput.style.display = quickAddListSelect.value === '__NEW__' ? 'block' : 'none';
    });

    function getFilteredSortedProblems(problems) {
        const query = searchInput.value.trim().toLowerCase();
        const statusFilter = statusFilterSelect.value;
        const sortBy = sortBySelect.value;

        const withIdx = problems.map((p, origIdx) => ({ p, origIdx }));

        const filtered = withIdx.filter(({ p }) => {
            if (query) {
                const hay = `${p.title || ''} ${p.url || ''} ${p.note || ''}`.toLowerCase();
                if (!hay.includes(query)) return false;
            }
            if (statusFilter === 'solved' && !isProblemSolved(p.url)) return false;
            if (statusFilter === 'unsolved' && (apiStatus === 'ok' ? isProblemSolved(p.url) : false)) return false;
            return true;
        });

        filtered.sort((a, b) => {
            if (sortBy === 'added_desc') {
                return (b.p.addedAt || b.origIdx) - (a.p.addedAt || a.origIdx);
            }
            if (sortBy === 'added_asc') {
                return (a.p.addedAt || a.origIdx) - (b.p.addedAt || b.origIdx);
            }
            if (sortBy === 'rating_asc') {
                const ra = CF.parseNumericRating(a.p.rating) ?? 99999;
                const rb = CF.parseNumericRating(b.p.rating) ?? 99999;
                return ra - rb;
            }
            if (sortBy === 'rating_desc') {
                const ra = CF.parseNumericRating(a.p.rating) ?? -1;
                const rb = CF.parseNumericRating(b.p.rating) ?? -1;
                return rb - ra;
            }
            if (sortBy === 'unsolved_first') {
                const sa = isProblemSolved(a.p.url) ? 1 : 0;
                const sb = isProblemSolved(b.p.url) ? 1 : 0;
                return sa - sb;
            }
            return 0;
        });

        return filtered;
    }

    async function renderLists() {
        try {
            const lists = await CF.getLists();
            populateQuickAddDropdown(lists);
            contentDiv.textContent = '';

            const listNames = Object.keys(lists);
            if (listNames.length === 0) {
                const p = document.createElement('p');
                p.className = 'cf-cl-muted-text';
                p.textContent = 'No custom lists yet. Visit any Codeforces problem page or use Quick-Add above!';
                contentDiv.appendChild(p);
                return;
            }

            const hasActiveFilter = Boolean(searchInput.value.trim()) || statusFilterSelect.value !== 'all';

            listNames.forEach((listName) => {
                const problems = lists[listName];
                const solvedCount = apiStatus === 'ok'
                    ? problems.filter((p) => isProblemSolved(p.url)).length
                    : 0;
                const filteredItems = getFilteredSortedProblems(problems);

                const wrapper = document.createElement('div');
                wrapper.className = 'cf-cl-list-card';

                // Accordion Header
                const headerBtn = document.createElement('div');
                headerBtn.className = 'accordion cf-cl-accordion-header';
                headerBtn.setAttribute('role', 'button');
                headerBtn.setAttribute('tabindex', '0');

                const titleWrap = document.createElement('div');
                titleWrap.className = 'cf-cl-accordion-title';

                const nameSpan = document.createElement('span');
                nameSpan.className = 'cf-cl-list-name';
                nameSpan.textContent = listName;

                const progressBadge = document.createElement('span');
                progressBadge.className = 'cf-cl-progress-badge';
                if (apiStatus === 'ok') {
                    progressBadge.textContent = `${solvedCount} / ${problems.length} solved`;
                } else {
                    progressBadge.textContent = `${problems.length} problems`;
                }

                titleWrap.appendChild(nameSpan);
                titleWrap.appendChild(progressBadge);

                if (hasActiveFilter) {
                    const matchBadge = document.createElement('span');
                    matchBadge.className = 'cf-cl-filter-count';
                    matchBadge.textContent = `(${filteredItems.length} shown)`;
                    titleWrap.appendChild(matchBadge);
                }

                // Mini progress bar
                if (apiStatus === 'ok' && problems.length > 0) {
                    const barTrack = document.createElement('span');
                    barTrack.className = 'cf-cl-progress-track';
                    const barFill = document.createElement('span');
                    barFill.className = 'cf-cl-progress-fill';
                    barFill.style.width = `${Math.round((solvedCount / problems.length) * 100)}%`;
                    barTrack.appendChild(barFill);
                    titleWrap.appendChild(barTrack);
                }

                const listActions = document.createElement('div');
                listActions.className = 'cf-cl-list-actions';

                const renameBtn = document.createElement('button');
                renameBtn.type = 'button';
                renameBtn.className = 'cf-cl-icon-btn';
                renameBtn.title = 'Rename list';
                renameBtn.textContent = '✏️';
                renameBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    const nextName = prompt('Enter new name for this list:', listName);
                    if (!nextName) return;
                    const trimmed = nextName.trim();
                    if (!trimmed || trimmed === listName) return;
                    try {
                        const latest = await CF.getLists();
                        if (Object.prototype.hasOwnProperty.call(latest, trimmed)) {
                            showBannerMsg(profileMsg, `List "${trimmed}" already exists.`, true);
                            return;
                        }
                        const updated = {};
                        for (const [k, v] of Object.entries(latest)) {
                            updated[k === listName ? trimmed : k] = v;
                        }
                        if (openLists.has(listName)) {
                            openLists.delete(listName);
                            openLists.add(trimmed);
                        }
                        await CF.saveLists(updated);
                        showBannerMsg(profileMsg, `Renamed list to "${trimmed}".`, false);
                        await renderLists();
                    } catch (err) {
                        handleStorageError(err);
                    }
                });

                const deleteBtn = document.createElement('button');
                deleteBtn.type = 'button';
                deleteBtn.className = 'cf-cl-icon-btn cf-cl-icon-danger';
                deleteBtn.title = 'Delete entire list';
                deleteBtn.textContent = '🗑️';
                deleteBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (!confirm(`Delete list "${listName}" (${problems.length} problems)?`)) return;
                    try {
                        const latest = await CF.getLists();
                        delete latest[listName];
                        openLists.delete(listName);
                        await CF.saveLists(latest);
                        showBannerMsg(profileMsg, `Deleted "${listName}".`, false);
                        await renderLists();
                    } catch (err) {
                        handleStorageError(err);
                    }
                });

                listActions.appendChild(renameBtn);
                listActions.appendChild(deleteBtn);
                headerBtn.appendChild(titleWrap);
                headerBtn.appendChild(listActions);

                const panel = document.createElement('div');
                panel.className = 'panel cf-cl-panel';

                const isOpen = openLists.has(listName);
                if (isOpen) {
                    headerBtn.classList.add('active');
                    panel.style.display = 'block';
                }

                const toggleAccordion = () => {
                    const opening = panel.style.display !== 'block';
                    headerBtn.classList.toggle('active', opening);
                    panel.style.display = opening ? 'block' : 'none';
                    if (opening) openLists.add(listName);
                    else openLists.delete(listName);
                };
                headerBtn.addEventListener('click', toggleAccordion);
                headerBtn.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleAccordion();
                    }
                });

                // Render problem rows safely
                if (filteredItems.length === 0) {
                    const emptyRow = document.createElement('div');
                    emptyRow.className = 'cf-cl-empty-panel';
                    emptyRow.textContent = problems.length === 0
                        ? 'This list is empty.'
                        : 'No problems match the current filter.';
                    panel.appendChild(emptyRow);
                } else {
                    const ul = document.createElement('ul');
                    ul.className = 'cf-cl-prob-list';

                    filteredItems.forEach(({ p, origIdx }) => {
                        const li = document.createElement('li');
                        li.className = 'cf-cl-prob-row';

                        const leftDiv = document.createElement('div');
                        leftDiv.className = 'cf-cl-prob-title';
                        const safeHref = CF.sanitizeUrl(p.url) || '#';
                        const link = document.createElement('a');
                        link.href = safeHref;
                        link.target = '_blank';
                        link.rel = 'noopener noreferrer';
                        link.textContent = p.title || safeHref;
                        leftDiv.appendChild(link);

                        if (p.note && p.note.trim()) {
                            const notePreview = document.createElement('div');
                            notePreview.className = 'cf-cl-note-preview';
                            notePreview.textContent = p.note.trim();
                            leftDiv.appendChild(notePreview);
                        }

                        const rightDiv = document.createElement('div');
                        rightDiv.className = 'cf-cl-prob-meta';

                        // Solved status badge
                        const statusSpan = document.createElement('span');
                        statusSpan.className = 'cf-cl-status-pill';
                        if (apiStatus === 'loading') {
                            statusSpan.textContent = '...';
                            statusSpan.classList.add('cf-cl-status-loading');
                        } else if (apiStatus === 'error') {
                            statusSpan.textContent = 'API ?';
                            statusSpan.title = 'Could not reach Codeforces API';
                            statusSpan.classList.add('cf-cl-status-loading');
                        } else if (isProblemSolved(p.url)) {
                            statusSpan.textContent = 'Solved';
                            statusSpan.classList.add('cf-cl-status-solved');
                        } else {
                            statusSpan.textContent = 'Unsolved';
                            statusSpan.classList.add('cf-cl-status-unsolved');
                        }

                        // Rating badge
                        const ratingSpan = document.createElement('span');
                        ratingSpan.className = 'cf-cl-rating';
                        ratingSpan.textContent = (p.rating || '').replace('*', '');
                        ratingSpan.style.color = CF.getRatingColor(p.rating);
                        ratingSpan.title = 'Difficulty';

                        // Note toggle button
                        const noteBtn = document.createElement('button');
                        noteBtn.type = 'button';
                        noteBtn.className = 'cf-cl-icon-btn';
                        noteBtn.title = 'Add/Edit Note';
                        noteBtn.textContent = '📝';

                        // Move/Copy toggle button
                        const moveBtn = document.createElement('button');
                        moveBtn.type = 'button';
                        moveBtn.className = 'cf-cl-icon-btn';
                        moveBtn.title = 'Move or Copy to another list';
                        moveBtn.textContent = '⇄';

                        // Remove button
                        const removeBtn = document.createElement('button');
                        removeBtn.type = 'button';
                        removeBtn.className = 'cf-cl-icon-btn cf-cl-icon-danger';
                        removeBtn.title = 'Remove from list';
                        removeBtn.textContent = '✕';

                        rightDiv.appendChild(statusSpan);
                        rightDiv.appendChild(ratingSpan);
                        rightDiv.appendChild(noteBtn);
                        rightDiv.appendChild(moveBtn);
                        rightDiv.appendChild(removeBtn);

                        li.appendChild(leftDiv);
                        li.appendChild(rightDiv);
                        ul.appendChild(li);

                        // Inline Note Editor
                        const noteDrawer = document.createElement('div');
                        noteDrawer.className = 'cf-cl-drawer';
                        noteDrawer.style.display = 'none';

                        const noteArea = document.createElement('textarea');
                        noteArea.className = 'cf-cl-textarea';
                        noteArea.placeholder = `Add your notes here (max ${CF.MAX_NOTE_WORDS} words)...`;
                        noteArea.value = p.note || '';

                        const saveNoteBtn = document.createElement('button');
                        saveNoteBtn.type = 'button';
                        saveNoteBtn.className = 'cf-cl-btn cf-cl-btn-sm';
                        saveNoteBtn.textContent = 'Save Note';

                        noteDrawer.appendChild(noteArea);
                        noteDrawer.appendChild(saveNoteBtn);
                        ul.appendChild(noteDrawer);

                        // Inline Move/Copy Drawer
                        const moveDrawer = document.createElement('div');
                        moveDrawer.className = 'cf-cl-drawer cf-cl-move-drawer';
                        moveDrawer.style.display = 'none';

                        const targetSelect = document.createElement('select');
                        targetSelect.className = 'cf-cl-select';
                        const otherLists = listNames.filter((n) => n !== listName);
                        if (otherLists.length === 0) {
                            const opt = document.createElement('option');
                            opt.value = '';
                            opt.textContent = 'No other lists yet';
                            targetSelect.appendChild(opt);
                        } else {
                            otherLists.forEach((n) => {
                                const opt = document.createElement('option');
                                opt.value = n;
                                opt.textContent = n;
                                targetSelect.appendChild(opt);
                            });
                        }

                        const copyActionBtn = document.createElement('button');
                        copyActionBtn.type = 'button';
                        copyActionBtn.className = 'cf-cl-btn cf-cl-btn-sm';
                        copyActionBtn.textContent = 'Copy';
                        copyActionBtn.disabled = otherLists.length === 0;

                        const moveActionBtn = document.createElement('button');
                        moveActionBtn.type = 'button';
                        moveActionBtn.className = 'cf-cl-btn cf-cl-btn-sm cf-cl-btn-primary';
                        moveActionBtn.textContent = 'Move';
                        moveActionBtn.disabled = otherLists.length === 0;

                        moveDrawer.appendChild(targetSelect);
                        moveDrawer.appendChild(copyActionBtn);
                        moveDrawer.appendChild(moveActionBtn);
                        ul.appendChild(moveDrawer);

                        // Wire actions
                        noteBtn.addEventListener('click', () => {
                            moveDrawer.style.display = 'none';
                            noteDrawer.style.display = noteDrawer.style.display === 'none' ? 'block' : 'none';
                        });

                        moveBtn.addEventListener('click', () => {
                            noteDrawer.style.display = 'none';
                            moveDrawer.style.display = moveDrawer.style.display === 'none' ? 'flex' : 'none';
                        });

                        saveNoteBtn.addEventListener('click', async () => {
                            const val = noteArea.value.trim();
                            if (CF.countWords(val) > CF.MAX_NOTE_WORDS) {
                                alert(`Notes are limited to ${CF.MAX_NOTE_WORDS} words. Please shorten your note.`);
                                return;
                            }
                            try {
                                const latest = await CF.getLists();
                                if (latest[listName] && latest[listName][origIdx]) {
                                    latest[listName][origIdx].note = val;
                                    await CF.saveLists(latest);
                                    noteDrawer.style.display = 'none';
                                    noteBtn.textContent = '✅';
                                    setTimeout(() => {
                                        noteBtn.textContent = '📝';
                                        renderLists();
                                    }, 800);
                                }
                            } catch (err) {
                                handleStorageError(err);
                            }
                        });

                        const transferProblem = async (removeFromSource) => {
                            const dest = targetSelect.value;
                            if (!dest) return;
                            try {
                                const latest = await CF.getLists();
                                const srcList = latest[listName] || [];
                                const item = srcList[origIdx];
                                if (!item) return;
                                if (!latest[dest]) latest[dest] = [];
                                if (!latest[dest].some((x) => CF.isSameProblem(x, item))) {
                                    latest[dest].push({ ...item });
                                }
                                if (removeFromSource) {
                                    srcList.splice(origIdx, 1);
                                }
                                await CF.saveLists(latest);
                                showBannerMsg(
                                    profileMsg,
                                    `${removeFromSource ? 'Moved' : 'Copied'} "${item.title}" to "${dest}".`,
                                    false
                                );
                                await renderLists();
                            } catch (err) {
                                handleStorageError(err);
                            }
                        };

                        copyActionBtn.addEventListener('click', () => transferProblem(false));
                        moveActionBtn.addEventListener('click', () => transferProblem(true));

                        removeBtn.addEventListener('click', async () => {
                            try {
                                const latest = await CF.getLists();
                                if (!latest[listName]) return;
                                latest[listName].splice(origIdx, 1);
                                if (latest[listName].length === 0) {
                                    delete latest[listName];
                                    openLists.delete(listName);
                                }
                                await CF.saveLists(latest);
                                await renderLists();
                            } catch (err) {
                                handleStorageError(err);
                            }
                        });
                    });

                    panel.appendChild(ul);
                }

                wrapper.appendChild(headerBtn);
                wrapper.appendChild(panel);
                contentDiv.appendChild(wrapper);
            });
        } catch (err) {
            handleStorageError(err);
        }
    }

    async function fetchSolvedStatus(forceRefresh = false) {
        if (!forceRefresh) {
            const cached = await CF.getCachedSolved(loggedInUser);
            if (cached) {
                solvedProblems = cached.keys;
                apiStatus = 'ok';
                await renderLists();
                if (cached.fresh) return;
            }
        }
        try {
            const res = await fetch(`/api/user.status?handle=${encodeURIComponent(loggedInUser)}`);
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const data = await res.json();
            if (data.status === 'OK') {
                solvedProblems = CF.extractSolvedKeysFromSubmissions(data.result);
                apiStatus = 'ok';
                await CF.setCachedSolved(loggedInUser, solvedProblems);
            } else {
                apiStatus = 'error';
            }
        } catch (err) {
            console.error('Failed to fetch CF API:', err);
            if (apiStatus !== 'ok') apiStatus = 'error';
        }
        await renderLists();
    }

    // Quick-add handler
    async function handleQuickAdd() {
        const parsed = CF.parseProblemInput(quickAddInput.value);
        if (!parsed) {
            showBannerMsg(profileMsg, 'Enter a valid Codeforces problem ID (e.g. 1900A) or problem URL.', true);
            return;
        }
        let targetList = quickAddListSelect.value;
        if (targetList === '__NEW__') {
            targetList = quickAddNewListInput.value.trim();
            if (!targetList) {
                showBannerMsg(profileMsg, 'Please enter a name for the new list.', true);
                return;
            }
        }
        try {
            const lists = await CF.getLists();
            if (!lists[targetList]) lists[targetList] = [];
            if (lists[targetList].some((p) => CF.isSameProblem(p, parsed))) {
                showBannerMsg(profileMsg, `"${parsed.title}" is already in "${targetList}".`, true);
                return;
            }
            lists[targetList].push(parsed);
            await CF.saveLists(lists);
            quickAddInput.value = '';
            quickAddNewListInput.value = '';
            openLists.add(targetList);
            showBannerMsg(profileMsg, `Added "${parsed.title}" to "${targetList}".`, false);
            await renderLists();
        } catch (err) {
            handleStorageError(err);
        }
    }

    quickAddBtn.addEventListener('click', handleQuickAdd);
    quickAddInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleQuickAdd();
        }
    });

    // Filters & sorting
    searchInput.addEventListener('input', () => renderLists());
    statusFilterSelect.addEventListener('change', () => renderLists());
    sortBySelect.addEventListener('change', () => renderLists());
    refreshBtn.addEventListener('click', () => fetchSolvedStatus(true));

    // Sync toggle
    CF.getSyncEnabled().then((enabled) => {
        syncToggle.checked = enabled;
    });
    syncToggle.addEventListener('change', async () => {
        const wantSync = syncToggle.checked;
        try {
            await CF.setSyncEnabled(wantSync);
            showBannerMsg(
                profileMsg,
                wantSync ? 'Cloud Sync enabled (browser sync storage).' : 'Cloud Sync disabled (using local storage).',
                false
            );
            await renderLists();
        } catch (err) {
            syncToggle.checked = !wantSync;
            handleStorageError(err);
        }
    });

    // Modals helpers
    function closeModals() {
        overlay.style.display = 'none';
        exportModal.style.display = 'none';
        importModal.style.display = 'none';
        exportMsg.style.display = 'none';
        importMsg.style.display = 'none';
    }
    overlay.addEventListener('click', closeModals);

    // Export Modal
    listsContainer.querySelector('#cf-export').addEventListener('click', async () => {
        try {
            const lists = await CF.getLists();
            const listNames = Object.keys(lists);
            if (listNames.length === 0) {
                showBannerMsg(profileMsg, 'No custom lists available to export.', true);
                return;
            }
            exportOptionsDiv.textContent = '';
            listNames.forEach((name) => {
                const label = document.createElement('label');
                label.className = 'cf-cl-export-option';

                const cb = document.createElement('input');
                cb.type = 'checkbox';
                cb.className = 'cf-export-checkbox';
                cb.value = name;
                cb.checked = true;

                const span = document.createElement('span');
                span.textContent = ` ${name} (${lists[name].length} problems)`;

                label.appendChild(cb);
                label.appendChild(span);
                exportOptionsDiv.appendChild(label);
            });
            overlay.style.display = 'block';
            exportModal.style.display = 'block';
        } catch (err) {
            handleStorageError(err);
        }
    });

    modalRoot.querySelector('#cf-export-cancel').addEventListener('click', closeModals);

    async function buildSelectedExportJson() {
        const selectedNames = Array.from(exportOptionsDiv.querySelectorAll('.cf-export-checkbox:checked')).map((cb) => cb.value);
        if (selectedNames.length === 0) {
            showBannerMsg(exportMsg, 'Please select at least one list.', true);
            return null;
        }
        const allLists = await CF.getLists();
        const listsToExport = {};
        selectedNames.forEach((name) => {
            if (allLists[name]) listsToExport[name] = allLists[name];
        });
        return JSON.stringify(
            {
                username: loggedInUser,
                exportedAt: new Date().toISOString(),
                lists: listsToExport
            },
            null,
            2
        );
    }

    modalRoot.querySelector('#cf-export-copy').addEventListener('click', async () => {
        try {
            const jsonStr = await buildSelectedExportJson();
            if (!jsonStr) return;
            await CF.copyText(jsonStr);
            showBannerMsg(exportMsg, 'Shareable JSON copied to clipboard!', false);
        } catch (err) {
            showBannerMsg(exportMsg, 'Failed to copy JSON.', true);
        }
    });

    modalRoot.querySelector('#cf-export-confirm').addEventListener('click', async () => {
        try {
            const jsonStr = await buildSelectedExportJson();
            if (!jsonStr) return;
            const blob = new Blob([jsonStr], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `custom_lists_${loggedInUser}.json`;
            a.click();
            URL.revokeObjectURL(url);
            closeModals();
        } catch (err) {
            handleStorageError(err);
        }
    });

    // Import Modal
    listsContainer.querySelector('#cf-import-btn').addEventListener('click', () => {
        importPasteArea.value = '';
        importMsg.style.display = 'none';
        overlay.style.display = 'block';
        importModal.style.display = 'block';
    });

    modalRoot.querySelector('#cf-import-cancel').addEventListener('click', closeModals);
    modalRoot.querySelector('#cf-import-choose-file').addEventListener('click', () => {
        importFileInput.click();
    });

    async function processImportText(rawText) {
        let parsed;
        try {
            parsed = JSON.parse(rawText);
        } catch (e) {
            showBannerMsg(importMsg, 'Invalid JSON syntax.', true);
            return;
        }
        try {
            const existing = await CF.getLists();
            const res = CF.validateAndMergeImport(parsed, existing, loggedInUser);
            if (!res.ok) {
                showBannerMsg(importMsg, res.error, true);
                return;
            }
            await CF.saveLists(res.merged);
            closeModals();
            showBannerMsg(
                profileMsg,
                `Imported ${res.importedListCount} list(s), ${res.addedProblems} new problem(s).`,
                false
            );
            await renderLists();
        } catch (err) {
            showBannerMsg(importMsg, err.message || 'Import failed.', true);
        }
    }

    importFileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            processImportText(ev.target.result);
            e.target.value = '';
        };
        reader.readAsText(file);
    });

    modalRoot.querySelector('#cf-import-paste-btn').addEventListener('click', () => {
        const text = importPasteArea.value.trim();
        if (!text) {
            showBannerMsg(importMsg, 'Paste JSON text or choose a file first.', true);
            return;
        }
        processImportText(text);
    });

    profileThemeToggle.addEventListener('click', async () => {
        await CF.toggleTheme();
        await CF.syncTheme([listsContainer, modalRoot], profileThemeToggle);
    });

    CF.onStorageChanged((changes) => {
        if (changes && changes.cfTheme) {
            CF.syncTheme([listsContainer, modalRoot], profileThemeToggle);
            return;
        }
        CF.getSyncEnabled().then((enabled) => {
            syncToggle.checked = enabled;
        });
        renderLists();
    });

    CF.syncTheme([listsContainer, modalRoot], profileThemeToggle);
    renderLists();
    fetchSolvedStatus(false);
})();
