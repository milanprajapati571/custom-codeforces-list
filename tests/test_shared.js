const assert = require('assert');
const path = require('path');

const CF = require(path.join(__dirname, '..', 'shared.js'));

// 1. URL sanitization & normalization
assert.strictEqual(CF.sanitizeUrl('javascript:alert(1)'), null);
assert.strictEqual(CF.sanitizeUrl('data:text/html,<script>'), null);
assert.strictEqual(
    CF.sanitizeUrl('https://codeforces.com/problemset/problem/1900/A?locale=en#top'),
    'https://codeforces.com/problemset/problem/1900/A?locale=en#top'
);
assert.strictEqual(
    CF.normalizeProblemUrl('https://codeforces.com/problemset/problem/1900/A/?locale=en#top'),
    'https://codeforces.com/problemset/problem/1900/A'
);

// 2. Problem keys & matching across /contest/ and /problemset/
assert.strictEqual(CF.getProblemKeyFromUrl('https://codeforces.com/contest/1900/problem/a?locale=ru'), '1900A');
assert.strictEqual(CF.getProblemKeyFromUrl('https://codeforces.com/problemset/problem/1900/A'), '1900A');
assert.strictEqual(CF.getProblemKeyFromUrl('https://codeforces.com/gym/102951/problem/b'), 'gym:102951B');
assert.strictEqual(CF.getProblemKeyFromUrl('https://codeforces.com/problemsets/acmsguru/problem/99999/100'), 'acmsguru:100');
assert.strictEqual(
    CF.isSameProblem(
        'https://codeforces.com/contest/1900/problem/A?locale=en',
        'https://codeforces.com/problemset/problem/1900/A'
    ),
    true
);

// 3. Quick-add parser
const p1 = CF.parseProblemInput('1900c1');
assert.deepStrictEqual(
    { title: p1.title, url: p1.url },
    { title: '1900C1', url: 'https://codeforces.com/problemset/problem/1900/C1' }
);
const p2 = CF.parseProblemInput('https://mirror.codeforces.com/contest/1800/problem/D?locale=en');
assert.strictEqual(p2.url, 'https://mirror.codeforces.com/contest/1800/problem/D');
assert.strictEqual(CF.parseProblemInput('https://evil.com/problemset/problem/1/A'), null);
assert.strictEqual(CF.parseProblemInput('not a problem'), null);

// 4. Import validation & XSS / prototype pollution defense
const badImport = CF.validateAndMergeImport(['bad'], {}, 'tourist');
assert.strictEqual(badImport.ok, false);

const mixedImport = CF.validateAndMergeImport(
    {
        username: 'Tourist',
        lists: {
            __proto__: [{ title: 'bad', url: 'https://codeforces.com/problemset/problem/1/A' }],
            'DP Sheet': [
                { title: 'XSS', url: 'javascript:alert(1)' },
                { title: 'Watermelon', url: 'https://codeforces.com/problemset/problem/4/A', rating: '*800', note: 'easy' },
                { title: 'Dup', url: 'https://codeforces.com/contest/4/problem/A' }
            ]
        }
    },
    { 'DP Sheet': [{ title: 'Watermelon', url: 'https://codeforces.com/problemset/problem/4/A', rating: '*800', note: '' }] },
    'tourist'
);
assert.strictEqual(mixedImport.ok, true);
assert.strictEqual(mixedImport.merged['DP Sheet'].length, 1);
assert.strictEqual(Object.prototype.hasOwnProperty.call(mixedImport.merged, '__proto__'), false);

const otherUserImport = CF.validateAndMergeImport(
    { username: 'neal', lists: { Graphs: [{ title: 'A', url: 'https://codeforces.com/problemset/problem/1/A' }] } },
    {},
    'tourist'
);
assert.strictEqual(otherUserImport.ok, true);
assert.ok(otherUserImport.merged['Graphs [ imported from neal ]']);

// 5. Extracted solved keys
const solved = CF.extractSolvedKeysFromSubmissions([
    { verdict: 'OK', problem: { contestId: 1900, index: 'A' } },
    { verdict: 'WRONG_ANSWER', problem: { contestId: 1900, index: 'B' } },
    { verdict: 'OK', problem: { contestId: 102951, index: 'C' } },
    { verdict: 'OK', problem: { problemsetName: 'acmsguru', index: '100' } }
]);
assert.strictEqual(solved.has('1900A'), true);
assert.strictEqual(solved.has('1900B'), false);
assert.strictEqual(solved.has('gym:102951C'), true);
assert.strictEqual(solved.has('acmsguru:100'), true);

// 6. Cross-browser storage (Chrome callback + Firefox Promise + sync chunking + theme)
async function testStorageAndTheme() {
    function makeArea(isPromise) {
        const store = {};
        const makeFn = (fn) => (arg, cb) => {
            const res = fn(arg);
            if (isPromise) return Promise.resolve(res);
            if (cb) cb(res);
        };
        return {
            store,
            get: makeFn((keys) => {
                if (!keys) return { ...store };
                const arr = Array.isArray(keys) ? keys : [keys];
                const out = {};
                arr.forEach((k) => {
                    if (k in store) out[k] = store[k];
                });
                return out;
            }),
            set: makeFn((obj) => {
                Object.assign(store, obj);
            }),
            remove: makeFn((keys) => {
                const arr = Array.isArray(keys) ? keys : [keys];
                arr.forEach((k) => delete store[k]);
            })
        };
    }

    // Chrome callback API
    delete globalThis.browser;
    globalThis.chrome = {
        runtime: {},
        storage: { local: makeArea(false), sync: makeArea(false) }
    };
    await CF.saveLists({ Test: [{ title: '1A', url: 'https://codeforces.com/problemset/problem/1/A', rating: '*800', note: '' }] });
    let loaded = await CF.getLists();
    assert.strictEqual(loaded.Test.length, 1);

    // Firefox Promise API + >8KB sync chunking
    globalThis.browser = {
        runtime: {},
        storage: { local: makeArea(true), sync: makeArea(true) }
    };
    await CF.setSyncEnabled(true);
    const bigList = [];
    for (let i = 1; i <= 120; i++) {
        bigList.push({
            title: `Problem ${i}`,
            url: `https://codeforces.com/problemset/problem/${1000 + i}/A`,
            rating: '*1400',
            note: 'Some repeated study note for chunk testing '.repeat(2)
        });
    }
    await CF.saveLists({ BigList: bigList });
    assert.ok(globalThis.browser.storage.sync.store.cfSyncMeta.chunks >= 2);
    loaded = await CF.getLists();
    assert.strictEqual(loaded.BigList.length, 120);

    // Exceeding ~95KB quota fails gracefully
    const hugeList = [];
    for (let i = 1; i <= 1200; i++) {
        hugeList.push({
            title: `Problem ${i}`,
            url: `https://codeforces.com/problemset/problem/${1000 + i}/A`,
            note: 'x'.repeat(80)
        });
    }
    await assert.rejects(() => CF.saveLists({ Huge: hugeList }), /Sync quota/);

    // Theme defaults to light and toggles cleanly
    assert.strictEqual(await CF.getTheme(), 'light');
    assert.strictEqual(await CF.toggleTheme(), 'dark');
    assert.strictEqual(await CF.getTheme(), 'dark');
    assert.strictEqual(await CF.toggleTheme(), 'light');
    assert.strictEqual(await CF.getTheme(), 'light');

    console.log('ALL_UNIT_TESTS_PASSED');
}

testStorageAndTheme().catch((err) => {
    console.error(err);
    process.exit(1);
});
