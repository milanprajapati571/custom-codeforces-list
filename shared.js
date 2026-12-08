(function (root) {
    'use strict';

    const MAX_NOTE_WORDS = 200;
    const SYNC_CHUNK_SIZE = 7000;
    const SYNC_MAX_BYTES = 95000;
    const SOLVED_CACHE_TTL_MS = 2 * 60 * 1000;
    const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

    function getExtApi() {
        if (typeof globalThis !== 'undefined') {
            if (globalThis.browser && globalThis.browser.storage) return globalThis.browser;
            if (globalThis.chrome && globalThis.chrome.storage) return globalThis.chrome;
        }
        return null;
    }

    function storageCall(areaName, method, arg) {
        return new Promise((resolve, reject) => {
            const api = getExtApi();
            if (!api || !api.storage || !api.storage[areaName]) {
                reject(new Error('Extension storage API unavailable.'));
                return;
            }
            const area = api.storage[areaName];
            try {
                // Firefox/WebExtension promises return a thenable when callback is omitted
                if (typeof globalThis.browser !== 'undefined' && api === globalThis.browser) {
                    area[method](arg).then(resolve, reject);
                    return;
                }
                area[method](arg, (result) => {
                    const err = api.runtime && api.runtime.lastError;
                    if (err) {
                        reject(new Error(err.message || String(err)));
                    } else {
                        resolve(result);
                    }
                });
            } catch (e) {
                reject(e);
            }
        });
    }

    function isContextInvalidated(err) {
        return Boolean(err && err.message && err.message.includes('Extension context invalidated'));
    }

    async function getSyncEnabled() {
        try {
            const res = await storageCall('local', 'get', ['cfUseSync']);
            return Boolean(res && res.cfUseSync);
        } catch (e) {
            return false;
        }
    }

    async function readSyncLists() {
        const metaRes = await storageCall('sync', 'get', ['cfSyncMeta', 'cfCustomLists']);
        if (metaRes && metaRes.cfSyncMeta && typeof metaRes.cfSyncMeta.chunks === 'number') {
            const count = metaRes.cfSyncMeta.chunks;
            if (count === 0) return {};
            const keys = [];
            for (let i = 0; i < count; i++) keys.push('cfSyncChunk_' + i);
            const chunksRes = await storageCall('sync', 'get', keys);
            let raw = '';
            for (let i = 0; i < count; i++) {
                if (typeof chunksRes['cfSyncChunk_' + i] !== 'string') {
                    throw new Error('Incomplete synced list data.');
                }
                raw += chunksRes['cfSyncChunk_' + i];
            }
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
        }
        if (metaRes && metaRes.cfCustomLists && typeof metaRes.cfCustomLists === 'object') {
            return metaRes.cfCustomLists;
        }
        return {};
    }

    async function writeSyncLists(lists) {
        const json = JSON.stringify(lists || {});
        if (json.length > SYNC_MAX_BYTES) {
            throw new Error('Sync quota (~100 KB) exceeded. Export JSON or disable Cloud Sync to keep larger lists locally.');
        }
        const chunks = [];
        for (let i = 0; i < json.length; i += SYNC_CHUNK_SIZE) {
            chunks.push(json.slice(i, i + SYNC_CHUNK_SIZE));
        }
        const prevMetaRes = await storageCall('sync', 'get', ['cfSyncMeta']);
        const prevCount = prevMetaRes && prevMetaRes.cfSyncMeta ? prevMetaRes.cfSyncMeta.chunks : 0;

        const payload = {
            cfSyncMeta: { chunks: chunks.length, updatedAt: Date.now() }
        };
        chunks.forEach((chunk, idx) => {
            payload['cfSyncChunk_' + idx] = chunk;
        });

        await storageCall('sync', 'set', payload);

        if (prevCount > chunks.length) {
            const stale = [];
            for (let i = chunks.length; i < prevCount; i++) stale.push('cfSyncChunk_' + i);
            if (stale.length > 0) {
                await storageCall('sync', 'remove', stale);
            }
        }
    }

    async function getLists() {
        const useSync = await getSyncEnabled();
        if (useSync) {
            return readSyncLists();
        }
        const res = await storageCall('local', 'get', ['cfCustomLists']);
        const lists = res && res.cfCustomLists;
        return lists && typeof lists === 'object' && !Array.isArray(lists) ? lists : {};
    }

    async function saveLists(lists) {
        const clean = sanitizeListsObject(lists);
        const useSync = await getSyncEnabled();
        if (useSync) {
            await writeSyncLists(clean);
            // Mirror locally as a fallback backup
            await storageCall('local', 'set', { cfCustomLists: clean });
        } else {
            await storageCall('local', 'set', { cfCustomLists: clean });
        }
        return clean;
    }

    async function setSyncEnabled(enabled) {
        const target = Boolean(enabled);
        if (target) {
            const syncLists = await readSyncLists();
            const localRes = await storageCall('local', 'get', ['cfCustomLists']);
            const localLists = (localRes && localRes.cfCustomLists) || {};
            if (Object.keys(syncLists).length === 0 && Object.keys(localLists).length > 0) {
                await writeSyncLists(sanitizeListsObject(localLists));
            }
        } else {
            const syncLists = await readSyncLists();
            if (Object.keys(syncLists).length > 0) {
                await storageCall('local', 'set', { cfCustomLists: sanitizeListsObject(syncLists) });
            }
        }
        await storageCall('local', 'set', { cfUseSync: target });
        return target;
    }

    function onStorageChanged(callback) {
        const api = getExtApi();
        if (!api || !api.storage || !api.storage.onChanged) return () => {};
        const handler = (changes, areaName) => {
            if (
                changes.cfCustomLists ||
                changes.cfUseSync ||
                changes.cfTheme ||
                changes.cfSyncMeta ||
                Object.keys(changes).some((k) => k.startsWith('cfSyncChunk_'))
            ) {
                callback(changes, areaName);
            }
        };
        api.storage.onChanged.addListener(handler);
        return () => api.storage.onChanged.removeListener(handler);
    }

    function sanitizeUrl(rawUrl) {
        if (typeof rawUrl !== 'string') return null;
        const trimmed = rawUrl.trim();
        if (!trimmed) return null;
        try {
            const parsed = new URL(trimmed);
            if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
                return null;
            }
            return parsed.href;
        } catch (e) {
            return null;
        }
    }

    function normalizeProblemUrl(rawUrl) {
        const safe = sanitizeUrl(rawUrl);
        if (!safe) return null;
        try {
            const parsed = new URL(safe);
            parsed.search = '';
            parsed.hash = '';
            return parsed.href.replace(/\/+$/, '');
        } catch (e) {
            return safe;
        }
    }

    function getProblemKeyFromUrl(url) {
        if (typeof url !== 'string') return null;
        const clean = url.split(/[?#]/)[0];
        const std = clean.match(/(?:problemset\/problem|contest)\/(\d+)(?:\/problem)?\/([A-Za-z0-9_]+)/i);
        if (std) {
            return std[1] + std[2].toUpperCase();
        }
        const gym = clean.match(/\/gym\/(\d+)\/problem\/([A-Za-z0-9_]+)/i);
        if (gym) {
            return 'gym:' + gym[1] + gym[2].toUpperCase();
        }
        const acm = clean.match(/\/problemsets\/acmsguru\/problem\/\d+\/(\d+)/i);
        if (acm) {
            return 'acmsguru:' + acm[1];
        }
        return null;
    }

    function isSameProblem(a, b) {
        const urlA = typeof a === 'string' ? a : (a && a.url);
        const urlB = typeof b === 'string' ? b : (b && b.url);
        if (!urlA || !urlB) return false;
        const keyA = getProblemKeyFromUrl(urlA);
        const keyB = getProblemKeyFromUrl(urlB);
        if (keyA && keyB) {
            return keyA.toUpperCase() === keyB.toUpperCase();
        }
        return normalizeProblemUrl(urlA) === normalizeProblemUrl(urlB);
    }

    function parseProblemInput(raw) {
        if (typeof raw !== 'string') return null;
        const trimmed = raw.trim();
        if (!trimmed) return null;

        // Full URL
        if (/^https?:\/\//i.test(trimmed)) {
            const safe = sanitizeUrl(trimmed);
            if (!safe) return null;
            try {
                const u = new URL(safe);
                if (!/(^|\.)codeforces\.com$/i.test(u.hostname)) {
                    return null;
                }
            } catch (e) {
                return null;
            }
            const key = getProblemKeyFromUrl(safe);
            if (!key) return null;
            const norm = normalizeProblemUrl(safe);
            return {
                title: key.replace(/^gym:/i, 'Gym ').replace(/^acmsguru:/i, 'Guru '),
                url: norm,
                rating: '',
                note: '',
                addedAt: Date.now()
            };
        }

        // Shorthand e.g. "1900A", "1900 A", "1900/A", "1900-C1"
        const short = trimmed.match(/^(\d{1,6})\s*[\/\- ]?\s*([A-Za-z][A-Za-z0-9]{0,3})$/);
        if (short) {
            const contestId = short[1];
            const index = short[2].toUpperCase();
            return {
                title: contestId + index,
                url: `https://codeforces.com/problemset/problem/${contestId}/${index}`,
                rating: '',
                note: '',
                addedAt: Date.now()
            };
        }
        return null;
    }

    function normalizeProblemEntry(item) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
        const url = normalizeProblemUrl(item.url);
        if (!url) return null;
        const fallbackTitle = getProblemKeyFromUrl(url) || url;
        const title = typeof item.title === 'string' && item.title.trim()
            ? item.title.trim().slice(0, 200)
            : fallbackTitle;
        const rating = typeof item.rating === 'string' ? item.rating.trim().slice(0, 20) : '';
        const note = typeof item.note === 'string' ? item.note.slice(0, 4000) : '';
        const addedAt = typeof item.addedAt === 'number' && Number.isFinite(item.addedAt) ? item.addedAt : 0;
        return { title, url, rating, note, addedAt };
    }

    function sanitizeListsObject(rawLists) {
        const clean = {};
        if (!rawLists || typeof rawLists !== 'object' || Array.isArray(rawLists)) return clean;
        for (const [name, problems] of Object.entries(rawLists)) {
            if (typeof name !== 'string') continue;
            const trimmedName = name.trim();
            if (!trimmedName || FORBIDDEN_KEYS.has(trimmedName)) continue;
            if (!Array.isArray(problems)) continue;
            const validItems = [];
            for (const item of problems) {
                const norm = normalizeProblemEntry(item);
                if (norm && !validItems.some((existing) => isSameProblem(existing, norm))) {
                    validItems.push(norm);
                }
            }
            clean[trimmedName] = validItems;
        }
        return clean;
    }

    function validateAndMergeImport(parsed, existingLists, loggedInUser) {
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            return { ok: false, error: 'Invalid JSON format for custom lists.' };
        }

        let listsToImport = {};
        let sourceUser = 'Unknown';
        if (typeof parsed.username === 'string' && parsed.lists && typeof parsed.lists === 'object' && !Array.isArray(parsed.lists)) {
            sourceUser = parsed.username.trim() || 'Unknown';
            listsToImport = parsed.lists;
        } else if (!Array.isArray(parsed)) {
            listsToImport = parsed;
        } else {
            return { ok: false, error: 'Invalid JSON format for custom lists.' };
        }

        const sanitizedImport = sanitizeListsObject(listsToImport);
        const importedKeys = Object.keys(sanitizedImport);
        if (importedKeys.length === 0) {
            return { ok: false, error: 'No valid custom lists or problems found in JSON.' };
        }

        const merged = sanitizeListsObject(existingLists);
        const isSameUser = Boolean(
            loggedInUser &&
            sourceUser !== 'Unknown' &&
            sourceUser.toLowerCase() === loggedInUser.toLowerCase()
        );

        let addedProblems = 0;
        let importedListCount = 0;

        for (const listName of importedKeys) {
            const problems = sanitizedImport[listName];
            let finalName = listName;
            if (!isSameUser) {
                finalName = `${listName} [ imported from ${sourceUser} ]`;
            }

            let targetName = finalName;
            let counter = 1;
            let shouldMerge = false;

            while (Object.prototype.hasOwnProperty.call(merged, targetName)) {
                if (isSameUser) {
                    shouldMerge = true;
                    break;
                }
                targetName = `${finalName} (${counter})`;
                counter++;
            }

            if (shouldMerge) {
                problems.forEach((p) => {
                    if (!merged[targetName].some((existing) => isSameProblem(existing, p))) {
                        merged[targetName].push(p);
                        addedProblems++;
                    }
                });
            } else {
                merged[targetName] = problems.slice();
                addedProblems += problems.length;
            }
            importedListCount++;
        }

        return { ok: true, merged, importedListCount, addedProblems };
    }

    function countWords(text) {
        const trimmed = typeof text === 'string' ? text.trim() : '';
        return trimmed ? trimmed.split(/\s+/).length : 0;
    }

    function parseNumericRating(ratingStr) {
        if (!ratingStr) return null;
        const num = parseInt(String(ratingStr).replace(/[^0-9]/g, ''), 10);
        return Number.isNaN(num) ? null : num;
    }

    function getRatingColor(ratingStr) {
        const num = parseNumericRating(ratingStr);
        if (num === null) return 'var(--cf-cl-muted, #666)';
        if (num < 1200) return '#808080';
        if (num < 1400) return '#008000';
        if (num < 1600) return '#03a89e';
        if (num < 1900) return '#0000ff';
        if (num < 2100) return '#aa00aa';
        if (num < 2400) return '#ff8c00';
        return '#ff0000';
    }

    function getLoggedInUser() {
        if (typeof document === 'undefined') return null;
        const headerBlock = document.querySelector('.lang-chooser') || document.querySelector('#header') || document.body;
        if (!headerBlock) return null;
        const profileLink = headerBlock.querySelector('a[href^="/profile/"]');
        if (!profileLink) return null;
        const href = (profileLink.getAttribute('href') || '').split(/[?#]/)[0];
        const parts = href.split('/').filter(Boolean);
        return parts.length >= 2 ? parts[parts.length - 1] : null;
    }

    async function getTheme() {
        try {
            const res = await storageCall('local', 'get', ['cfTheme']);
            return res && res.cfTheme === 'dark' ? 'dark' : 'light';
        } catch (e) {
            return 'light';
        }
    }

    async function setTheme(theme) {
        const next = theme === 'dark' ? 'dark' : 'light';
        await storageCall('local', 'set', { cfTheme: next });
        return next;
    }

    async function toggleTheme() {
        const current = await getTheme();
        return setTheme(current === 'dark' ? 'light' : 'dark');
    }

    function applyThemeClass(el, theme) {
        if (!el) return;
        if (theme === 'dark') {
            el.classList.add('cf-cl-dark');
        } else {
            el.classList.remove('cf-cl-dark');
        }
    }

    async function syncTheme(elements, toggleBtn) {
        const theme = await getTheme();
        const list = Array.isArray(elements) ? elements : [elements];
        list.forEach((el) => applyThemeClass(el, theme));
        if (toggleBtn) {
            toggleBtn.textContent = theme === 'dark' ? '☀️ Light' : '🌙 Dark';
            toggleBtn.title = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
        }
        return theme;
    }

    async function copyText(text) {
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
            return;
        }
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
    }

    async function getCachedSolved(handle) {
        try {
            const key = 'cfSolvedCache_' + String(handle || '').toLowerCase();
            const res = await storageCall('local', 'get', [key]);
            const entry = res && res[key];
            if (!entry || !Array.isArray(entry.keys)) return null;
            return {
                keys: new Set(entry.keys),
                fresh: Date.now() - (entry.updatedAt || 0) < SOLVED_CACHE_TTL_MS,
                updatedAt: entry.updatedAt || 0
            };
        } catch (e) {
            return null;
        }
    }

    async function setCachedSolved(handle, solvedSet) {
        try {
            const key = 'cfSolvedCache_' + String(handle || '').toLowerCase();
            await storageCall('local', 'set', {
                [key]: {
                    keys: Array.from(solvedSet),
                    updatedAt: Date.now()
                }
            });
        } catch (e) {
            // Non-fatal cache write failure
        }
    }

    function extractSolvedKeysFromSubmissions(submissions) {
        const solved = new Set();
        if (!Array.isArray(submissions)) return solved;
        for (const sub of submissions) {
            if (!sub || sub.verdict !== 'OK' || !sub.problem) continue;
            const p = sub.problem;
            if (p.problemsetName === 'acmsguru' && p.index) {
                solved.add('acmsguru:' + String(p.index));
            } else if (p.contestId && p.index) {
                const base = String(p.contestId) + String(p.index).toUpperCase();
                solved.add(base);
                if (Number(p.contestId) >= 100000) {
                    solved.add('gym:' + base);
                }
            }
        }
        return solved;
    }

    const CFLists = {
        MAX_NOTE_WORDS,
        SYNC_MAX_BYTES,
        getExtApi,
        storageCall,
        isContextInvalidated,
        getSyncEnabled,
        setSyncEnabled,
        getLists,
        saveLists,
        onStorageChanged,
        sanitizeUrl,
        normalizeProblemUrl,
        getProblemKeyFromUrl,
        isSameProblem,
        parseProblemInput,
        normalizeProblemEntry,
        sanitizeListsObject,
        validateAndMergeImport,
        countWords,
        parseNumericRating,
        getRatingColor,
        getLoggedInUser,
        getTheme,
        setTheme,
        toggleTheme,
        applyThemeClass,
        syncTheme,
        copyText,
        getCachedSolved,
        setCachedSolved,
        extractSolvedKeysFromSubmissions
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = CFLists;
    } else {
        root.CFLists = CFLists;
    }
})(typeof globalThis !== 'undefined' ? globalThis : window);
