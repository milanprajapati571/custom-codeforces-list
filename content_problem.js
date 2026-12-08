(function () {
    'use strict';

    const CF = globalThis.CFLists;
    if (!CF) return;

    const loggedInUser = CF.getLoggedInUser();
    if (!loggedInUser) return;

    const problemTitleEl = document.querySelector('.problem-statement .title') || document.querySelector('.title');
    const problemTitle = problemTitleEl ? problemTitleEl.innerText.trim() : document.title;
    const problemUrl = CF.normalizeProblemUrl(window.location.href) || window.location.href;

    let rating = '';
    const diffTag = document.querySelector('.tag-box[title="Difficulty"]');
    if (diffTag) {
        rating = diffTag.innerText.trim();
    }

    // Find insertion point: before "Virtual participation" or fallback to #sidebar
    const sideboxes = document.querySelectorAll('.roundbox.sidebox');
    let virtualBox = null;
    for (const box of sideboxes) {
        if (box.innerText && box.innerText.toLowerCase().includes('virtual participation')) {
            virtualBox = box;
            break;
        }
    }
    const sidebar = document.querySelector('#sidebar');
    if (!virtualBox && !sidebar) return;

    const customBox = document.createElement('div');
    customBox.className = 'roundbox sidebox cf-cl-root cf-cl-problem-box';

    customBox.innerHTML = `
        <div class="roundbox-lt">&nbsp;</div>
        <div class="roundbox-rt">&nbsp;</div>
        <div class="caption titled">
            &rarr; Custom Lists
            <div class="top-links">
                <button type="button" id="cf-problem-theme-toggle" class="cf-cl-btn cf-cl-btn-sm" style="font-size: 11px; padding: 1px 6px;">🌙 Dark</button>
            </div>
        </div>
        <div class="cf-cl-problem-body">
            <div class="cf-cl-section-label">Saved in:</div>
            <div id="cf-saved-badges" class="cf-cl-badges"></div>

            <div id="cf-lists-checklist" class="cf-cl-checklist"></div>

            <div class="cf-cl-create-row">
                <input type="text" id="cf-new-list-input" class="cf-cl-input" placeholder="New list name..." maxlength="80" />
                <button type="button" id="cf-create-list-btn" class="cf-cl-btn">Create &amp; Add</button>
            </div>
            <div id="cf-list-msg-box" class="cf-cl-msg" style="display: none;"></div>
        </div>
        <div class="cf-cl-note-section">
            <div class="cf-cl-note-header">
                <strong>Notes</strong>
                <span class="cf-cl-hint">(per-list, max 200 words)</span>
            </div>
            <select id="cf-note-list-select" class="cf-cl-select" style="display: none;"></select>
            <textarea id="cf-problem-note" class="cf-cl-textarea" placeholder="Add your notes (max 200 words)..."></textarea>
            <label id="cf-apply-all-wrap" class="cf-cl-checkbox-inline" style="display: none;">
                <input type="checkbox" id="cf-apply-all-notes" />
                <span>Apply note to all checked lists</span>
            </label>
            <div class="cf-cl-note-actions">
                <button type="button" id="cf-save-note-btn" class="cf-cl-btn">Save Note</button>
            </div>
            <div id="cf-note-msg-box" class="cf-cl-msg" style="display: none;"></div>
        </div>
    `;

    if (virtualBox) {
        virtualBox.before(customBox);
    } else {
        sidebar.prepend(customBox);
    }

    const badgesEl = customBox.querySelector('#cf-saved-badges');
    const problemThemeToggle = customBox.querySelector('#cf-problem-theme-toggle');
    const checklistEl = customBox.querySelector('#cf-lists-checklist');
    const newListInput = customBox.querySelector('#cf-new-list-input');
    const createListBtn = customBox.querySelector('#cf-create-list-btn');
    const listMsgBox = customBox.querySelector('#cf-list-msg-box');
    const noteListSelect = customBox.querySelector('#cf-note-list-select');
    const noteInput = customBox.querySelector('#cf-problem-note');
    const applyAllWrap = customBox.querySelector('#cf-apply-all-wrap');
    const applyAllCheckbox = customBox.querySelector('#cf-apply-all-notes');
    const saveNoteBtn = customBox.querySelector('#cf-save-note-btn');
    const noteMsgBox = customBox.querySelector('#cf-note-msg-box');

    let activeNoteList = '';

    function showMsg(targetEl, otherEl, text, isError) {
        targetEl.textContent = text;
        targetEl.className = 'cf-cl-msg ' + (isError ? 'cf-cl-msg-err' : 'cf-cl-msg-ok');
        targetEl.style.display = 'block';
        otherEl.style.display = 'none';
        if (!isError) {
            setTimeout(() => {
                targetEl.style.display = 'none';
            }, 3000);
        }
    }

    function handleError(err, msgEl, otherEl) {
        if (CF.isContextInvalidated(err)) {
            alert('The extension was updated. Please refresh this page to continue using it.');
        } else {
            showMsg(msgEl, otherEl, err.message || 'Storage error.', true);
        }
    }

    function getMatchingLists(lists) {
        const matches = [];
        for (const [listName, problems] of Object.entries(lists)) {
            const item = problems.find((p) => CF.isSameProblem(p, problemUrl));
            if (item) {
                matches.push({ listName, item });
            }
        }
        return matches;
    }

    async function renderSidebar() {
        try {
            const lists = await CF.getLists();
            const listNames = Object.keys(lists);
            const matches = getMatchingLists(lists);
            const matchedNames = new Set(matches.map((m) => m.listName));

            // Render membership badges
            badgesEl.textContent = '';
            if (matches.length === 0) {
                const emptySpan = document.createElement('span');
                emptySpan.className = 'cf-cl-muted-text';
                emptySpan.textContent = 'Not in any list yet';
                badgesEl.appendChild(emptySpan);
            } else {
                matches.forEach(({ listName }) => {
                    const badge = document.createElement('span');
                    badge.className = 'cf-cl-badge';
                    badge.textContent = listName;
                    badgesEl.appendChild(badge);
                });
            }

            // Render checklist
            checklistEl.textContent = '';
            if (listNames.length === 0) {
                const empty = document.createElement('div');
                empty.className = 'cf-cl-muted-text';
                empty.textContent = 'Create your first list below.';
                checklistEl.appendChild(empty);
            } else {
                listNames.forEach((listName) => {
                    const label = document.createElement('label');
                    label.className = 'cf-cl-check-item';

                    const cb = document.createElement('input');
                    cb.type = 'checkbox';
                    cb.checked = matchedNames.has(listName);
                    cb.addEventListener('change', () => toggleProblemInList(listName, cb.checked));

                    const span = document.createElement('span');
                    span.className = 'cf-cl-check-name';
                    span.textContent = listName;

                    const count = document.createElement('span');
                    count.className = 'cf-cl-check-count';
                    count.textContent = `(${lists[listName].length})`;

                    label.appendChild(cb);
                    label.appendChild(span);
                    label.appendChild(count);
                    checklistEl.appendChild(label);
                });
            }

            // Render per-list note selector
            noteListSelect.textContent = '';
            if (matches.length === 0) {
                noteListSelect.style.display = 'none';
                applyAllWrap.style.display = 'none';
                activeNoteList = '';
            } else {
                matches.forEach(({ listName }) => {
                    const opt = document.createElement('option');
                    opt.value = listName;
                    opt.textContent = `Note for: ${listName}`;
                    noteListSelect.appendChild(opt);
                });

                if (!activeNoteList || !matchedNames.has(activeNoteList)) {
                    activeNoteList = matches[0].listName;
                }
                noteListSelect.value = activeNoteList;
                noteListSelect.style.display = matches.length > 1 ? 'block' : 'none';
                applyAllWrap.style.display = matches.length > 1 ? 'flex' : 'none';

                const currentMatch = matches.find((m) => m.listName === activeNoteList);
                if (currentMatch && document.activeElement !== noteInput) {
                    noteInput.value = currentMatch.item.note || '';
                }
            }
        } catch (err) {
            handleError(err, listMsgBox, noteMsgBox);
        }
    }

    async function toggleProblemInList(listName, shouldAdd) {
        const noteVal = noteInput.value.trim();
        if (shouldAdd && CF.countWords(noteVal) > CF.MAX_NOTE_WORDS) {
            showMsg(listMsgBox, noteMsgBox, `Notes are limited to ${CF.MAX_NOTE_WORDS} words.`, true);
            await renderSidebar();
            return;
        }
        try {
            const lists = await CF.getLists();
            if (!lists[listName]) lists[listName] = [];

            if (shouldAdd) {
                if (!lists[listName].some((p) => CF.isSameProblem(p, problemUrl))) {
                    lists[listName].push({
                        title: problemTitle,
                        url: problemUrl,
                        rating: rating,
                        note: noteVal,
                        addedAt: Date.now()
                    });
                }
                activeNoteList = listName;
                await CF.saveLists(lists);
                showMsg(listMsgBox, noteMsgBox, `Added to "${listName}".`, false);
            } else {
                lists[listName] = lists[listName].filter((p) => !CF.isSameProblem(p, problemUrl));
                await CF.saveLists(lists);
                showMsg(listMsgBox, noteMsgBox, `Removed from "${listName}".`, false);
            }
            await renderSidebar();
        } catch (err) {
            handleError(err, listMsgBox, noteMsgBox);
        }
    }

    async function createNewListAndAdd() {
        const newName = newListInput.value.trim();
        if (!newName) {
            showMsg(listMsgBox, noteMsgBox, 'Please enter a valid list name.', true);
            return;
        }
        const noteVal = noteInput.value.trim();
        if (CF.countWords(noteVal) > CF.MAX_NOTE_WORDS) {
            showMsg(listMsgBox, noteMsgBox, `Notes are limited to ${CF.MAX_NOTE_WORDS} words.`, true);
            return;
        }
        try {
            const lists = await CF.getLists();
            if (Object.prototype.hasOwnProperty.call(lists, newName)) {
                showMsg(listMsgBox, noteMsgBox, 'A list with this name already exists.', true);
                return;
            }
            lists[newName] = [
                {
                    title: problemTitle,
                    url: problemUrl,
                    rating: rating,
                    note: noteVal,
                    addedAt: Date.now()
                }
            ];
            await CF.saveLists(lists);
            newListInput.value = '';
            activeNoteList = newName;
            showMsg(listMsgBox, noteMsgBox, `Created "${newName}" and saved problem.`, false);
            await renderSidebar();
        } catch (err) {
            handleError(err, listMsgBox, noteMsgBox);
        }
    }

    createListBtn.addEventListener('click', createNewListAndAdd);
    newListInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            createNewListAndAdd();
        }
    });

    noteListSelect.addEventListener('change', async () => {
        activeNoteList = noteListSelect.value;
        try {
            const lists = await CF.getLists();
            const found = (lists[activeNoteList] || []).find((p) => CF.isSameProblem(p, problemUrl));
            noteInput.value = found ? (found.note || '') : '';
        } catch (err) {
            handleError(err, noteMsgBox, listMsgBox);
        }
    });

    saveNoteBtn.addEventListener('click', async () => {
        const noteVal = noteInput.value.trim();
        if (CF.countWords(noteVal) > CF.MAX_NOTE_WORDS) {
            showMsg(noteMsgBox, listMsgBox, `Notes are limited to ${CF.MAX_NOTE_WORDS} words.`, true);
            return;
        }
        try {
            const lists = await CF.getLists();
            const matches = getMatchingLists(lists);
            if (matches.length === 0) {
                showMsg(noteMsgBox, listMsgBox, 'Check a list above first before saving a note.', true);
                return;
            }
            if (applyAllCheckbox.checked) {
                matches.forEach(({ item }) => {
                    item.note = noteVal;
                });
                await CF.saveLists(lists);
                showMsg(noteMsgBox, listMsgBox, 'Note updated for all checked lists.', false);
            } else {
                const targetName = activeNoteList || matches[0].listName;
                const target = (lists[targetName] || []).find((p) => CF.isSameProblem(p, problemUrl));
                if (!target) {
                    showMsg(noteMsgBox, listMsgBox, 'Please select a saved list.', true);
                    return;
                }
                target.note = noteVal;
                await CF.saveLists(lists);
                showMsg(noteMsgBox, listMsgBox, `Note saved for "${targetName}".`, false);
            }
        } catch (err) {
            handleError(err, noteMsgBox, listMsgBox);
        }
    });

    problemThemeToggle.addEventListener('click', async () => {
        await CF.toggleTheme();
        await CF.syncTheme(customBox, problemThemeToggle);
    });

    CF.onStorageChanged((changes) => {
        if (changes && changes.cfTheme) {
            CF.syncTheme(customBox, problemThemeToggle);
        } else {
            renderSidebar();
        }
    });

    CF.syncTheme(customBox, problemThemeToggle);
    renderSidebar();
})();
