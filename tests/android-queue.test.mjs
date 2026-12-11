import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../vgmplay-native-library.js', import.meta.url), 'utf8');
const messages = [];
const window = { VGMPLAY_ANDROID_PLAYER: true, webkit: { messageHandlers: {
  nativePlaybackQueue: { postMessage: (payload) => messages.push(payload) }
} } };
const timers = [];
vm.runInNewContext(source.replace('  installWhenReady();', '  window.App = NativeLibraryApp;'), {
  window, console, setTimeout: (callback, delay) => timers.push({ callback, delay })
});
const app = () => Object.assign(Object.create(window.App.prototype), {
  playableEntries: () => [
    { playable: true, item: { nativePath: 'apk/assets/pack.zip' }, archivePath: 'game.nsf', archiveTrackPathSuffix: '|track=2', parentId: 'game', name: 'Second' },
    { playable: true, item: { nativePath: 'android/music/nolimit.mbm' }, name: 'No Limit' }
  ],
  trackPathSuffixFor: () => '', displayNameFor: (entry) => entry.name, mediaSourceFor: () => 'Library'
});

test('Android receives the full UI playback order with archive subtrack identity', () => {
  messages.length = 0;
  const ui = app();
  ui.sendAndroidPlaybackQueue();
  assert.equal(messages.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(messages[0].items)), [
    { nativePath: 'apk/assets/pack.zip', archivePath: 'game.nsf', suffix: '|track=2', group: 'game', unindexedArchive: false, title: 'Second', source: 'Library', artUri: '' },
    { nativePath: 'android/music/nolimit.mbm', archivePath: '', suffix: '', group: 'root', unindexedArchive: false, title: 'No Limit', source: 'Library', artUri: '' }
  ]);
  ui.sendAndroidPlaybackQueue();
  assert.equal(messages.length, 1);
  ui.playableEntries = () => [];
  ui.sendAndroidPlaybackQueue();
  assert.equal(messages.length, 2);
  assert.equal(messages[1].items.length, 0);
});

test('phone search does not filter tracks for Android Auto', () => {
  const direct = { id: 'direct', parentId: 'root', type: 'track', playable: true, item: { nativePath: 'song.vgm' } };
  const ui = Object.assign(app(), {
    playableEntries: window.App.prototype.playableEntries,
    config: { showUnsupported: false },
    children: new Map([['root', [direct]]]),
    byId: new Map(),
    matchedIds: new Set()
  });
  assert.equal(ui.playableEntries().length, 0);
  assert.equal(ui.androidPlaybackQueueItems()[0].nativePath, 'song.vgm');
});

test('unindexed archives are available for game navigation only', () => {
  const archive = { id: 'pack', parentId: 'root', type: 'archive', item: { nativePath: 'pack.zip' } };
  const ui = Object.assign(app(), {
    playableEntries: window.App.prototype.playableEntries,
    config: { showUnsupported: false },
    children: new Map([['root', [archive]]]),
    byId: new Map()
  });
  assert.equal(ui.playableEntries().length, 0);
  assert.equal(ui.androidPlaybackQueueItems()[0].group, 'pack');
  assert.equal(ui.androidPlaybackQueueItems()[0].unindexedArchive, true);
  archive.archiveInspected = true;
  assert.equal(ui.androidPlaybackQueueItems().length, 0);
});

test('queue publishing is Android-only', () => {
  messages.length = 0;
  window.VGMPLAY_ANDROID_PLAYER = false;
  app().sendAndroidPlaybackQueue();
  assert.equal(messages.length, 0);
  window.VGMPLAY_ANDROID_PLAYER = true;
});

const bundledArchive = { type: 'archive', treePath: 'Included Music/nolimit.zip', hidden: false };

test('Android first-run scan does not block an incoming Auto playback request', () => {
  timers.length = 0;
  const ui = Object.assign(app(), {
    entries: [bundledArchive], firstRunAutoScanPending: true, config: {},
    saveConfig: () => { throw Error('scan should remain pending'); },
    scanAllArchives: () => { throw Error('should not scan during playback'); }
  });
  ui.maybeRunFirstStartupIncludedArchiveScan();
  assert.equal(timers.length, 1);
  assert.equal(timers[0].delay, 15000);
  ui._nativeAutoRequestToken = 123;
  timers[0].callback();
  assert.equal(ui.firstRunAutoScanPending, true);
  assert.equal(ui._firstRunAutoScanStarted, false);
  assert.equal(ui.config.firstRunIncludedArchiveScanDone, undefined);
});

test('Idle first-run Android indexing uses one archive worker', () => {
  timers.length = 0;
  let saved = 0;
  let scanned;
  const ui = Object.assign(app(), {
    entries: [bundledArchive], firstRunAutoScanPending: true, config: {},
    saveConfig: () => { saved++; },
    scanAllArchives: (options) => { scanned = options; }
  });
  ui.maybeRunFirstStartupIncludedArchiveScan();
  assert.equal(timers.length, 1);
  timers[0].callback();
  assert.equal(saved, 1);
  assert.equal(ui.firstRunAutoScanPending, false);
  assert.equal(ui.config.firstRunIncludedArchiveScanDone, true);
  assert.equal(scanned.workerCount, 1);
  assert.equal(scanned.archives[0], bundledArchive);
});

test('bulk scan only enables for an unindexed, eligible archive', () => {
  const fresh = { type: 'archive', item: { sizeBytes: 1000 } };
  const ui = Object.assign(app(), {
    entries: [fresh, { ...fresh, archiveInspected: true }, { ...fresh, hidden: true },
      { ...fresh, item: { sizeBytes: 201 * 1024 * 1024 } }, { type: 'track' }],
    scanArchivesBtn: {}
  });
  ui.updateArchiveScanButton();
  assert.equal(ui.scanArchivesBtn.disabled, false);
  assert.equal(ui.pendingArchiveScans().length, 1);
  fresh.archiveInspected = true;
  ui.updateArchiveScanButton();
  assert.equal(ui.scanArchivesBtn.disabled, true);
  ui._scanningArchives = true;
  ui.updateArchiveScanButton();
  assert.equal(ui.scanArchivesBtn.disabled, false);
  assert.equal(ui.scanArchivesBtn.textContent, 'Cancel scan');
});

test('audio metadata uses the loaded track capabilities and labels unknown tracks', () => {
  const ui = Object.assign(app(), {
    loopStatusLabel: () => 'Loop: Off',
    formatTime: seconds => `${seconds}s`,
    infoRow: (key, value) => `${key}=${value}\n`
  });
  const entry = { playable: true, metadata: {} };
  assert.match(ui.audioCapabilityRows(entry), /Check by playing/);
  ui.playingEntry = entry;
  ui.player = {
    isVGMPlaying: true, currentTrackSupportsLoop: false, getSeekDuration: () => 30, canSeek: () => true
  };
  const rows = ui.audioCapabilityRows(entry);
  assert.match(rows, /30s/);
  assert.match(rows, /2 seconds when track loop is off/);
  assert.match(rows, /Automatic track loop=Unavailable/);
  assert.match(rows, /Seeking=Available/);
});

test('Ys VIII skips its MP4 extra in new and cached archive indexes', () => {
  const ui = Object.assign(app(), {
    player: { isPlayable: () => true },
    externalizeArchiveMetaCovers() {},
    archiveTitleFromMeta: (_meta, name) => name,
    replaceChildren: (_id, children) => { ui.indexed = children; },
    archiveTrackFromMeta: (_parent, track) => track,
    recomputeAggregateDurations() {},
    renderTree() {}
  });
  assert.equal(ui.isPlayablePath('ed2.MP4'), false);
  assert.equal(ui.isPlayablePath('y8_b001.at9'), true);
  ui.applyArchiveMetadata({ id: 'ys8', name: 'Ys VIII' }, {
    tracks: [{ path: 'ed2.mp4' }, { path: 'y8_b001.at9' }]
  });
  assert.equal(ui.indexed.map(track => track.path).join(','), 'y8_b001.at9');
});

test('starting an archive track reuses the full extraction retained during indexing', async () => {
  const parent = { archiveFiles: new Map([['y8_b001.at9', new Uint8Array([1])]]) };
  const entry = { archiveParentId: 'ys8', archivePath: 'y8_b001.at9' };
  const ui = Object.assign(app(), {
    byId: new Map([['ys8', parent]]),
    statusEl: {},
    isArchiveResident: () => !!parent.archiveFsFiles,
    inspectArchive: () => { throw Error('archive should not be extracted again'); },
    archiveFsPath: (_parent, path) => '/ys8/' + path,
    async writeFullArchiveToFs(archive) {
      archive.archiveFsFiles = [{ filepath: '/ys8/y8_b001.at9' }];
      return true;
    },
    rememberResidentArchive() {}
  });
  assert.equal(await ui.ensureArchiveTrackInFs(entry), '/ys8/y8_b001.at9');
});

test('archive playback skips decoder rejections and starts the next track', async () => {
  const rejected = { id: 'bad', archiveParentId: 'pack', playable: true };
  const playable = { id: 'good', archiveParentId: 'pack', playable: true };
  const attempted = [];
  const ui = Object.assign(app(), {
    _playSequence: 0,
    byId: new Map([[rejected.id, { ...rejected }], [playable.id, playable]]),
    flattenPlayableTree: () => [rejected, playable],
    renderTree() {},
    async playSingleEntry(entry) {
      this._playSequence++;
      attempted.push(entry.id);
      return entry === rejected ? 'decoder-rejected' : true;
    }
  });
  assert.equal(await ui.playEntry(rejected), true);
  assert.deepEqual(attempted, ['bad', 'good']);
  assert.equal(ui.byId.get('bad').playable, false);
});

test('archive playback stops on a resource failure instead of skipping tracks', async () => {
  const selected = { id: 'missing-rom', archiveParentId: 'pack', playable: true };
  const next = { id: 'next', archiveParentId: 'pack', playable: true };
  const ui = Object.assign(app(), {
    flattenPlayableTree: () => [selected, next],
    async playSingleEntry(entry) {
      assert.equal(entry, selected);
      return false;
    }
  });
  assert.equal(await ui.playEntry(selected), false);
  assert.equal(selected.playable, true);
});

test('all rejected tracks produce one archive-level error', async () => {
  const track = { id: 'bad', archiveParentId: 'pack', playable: true };
  const errors = [];
  const ui = Object.assign(app(), {
    _playSequence: 0,
    byId: new Map([[track.id, track]]),
    flattenPlayableTree: () => [track],
    renderTree() {},
    statusEl: {},
    playBtn: { classList: { remove() {} } },
    sendNativePrepareState: (stage, message) => errors.push([stage, message]),
    sendNativeMediaState() {},
    async playSingleEntry() { return 'decoder-rejected'; }
  });
  assert.equal(await ui.playEntry(track), false);
  assert.deepEqual(errors, [['failed', 'No playable tracks remaining in this archive']]);
});

test('missing OPL4 ROM tries other tracks in the same game before moving on', async () => {
  const prior = { id: 'prior', archiveParentId: 'pack', parentId: 'game' };
  const broken = { id: 'broken', archiveParentId: 'pack', parentId: 'game' };
  const sibling = { id: 'sibling', archiveParentId: 'pack', parentId: 'game' };
  const next = { id: 'next', archiveParentId: 'pack2', parentId: 'game2' };
  const calls = [];
  const ui = Object.assign(app(), {
    playableEntries: () => [prior, broken, sibling, next],
    flattenPlayableTree: () => [prior, broken, sibling],
    async playSingleEntry(track, options) {
      calls.push([track.id, options.positionSeconds]);
      return track === next ? true : 'missing-opl4-rom';
    }
  });
  assert.equal(await ui.playEntry(broken, { positionSeconds: 30 }), true);
  assert.deepEqual(calls, [['broken', 30], ['sibling', 0], ['prior', 0], ['next', 0]]);
});

test('missing OPL4 ROM opens the next game even before it is indexed', async () => {
  const broken = { id: 'broken', parentId: 'old', playable: true };
  const archive = { id: 'cold', parentId: 'old', type: 'archive', playable: false };
  const next = { id: 'next', parentId: 'cold', archiveParentId: 'cold', playable: true };
  const events = [];
  const ui = Object.assign(app(), {
    playableEntries: () => [broken, archive],
    flattenPlayableTree: () => [next],
    sendNativePrepareState() {},
    async prepareNativeArchive(entry) { events.push(entry.id); },
    async playSingleEntry(entry) {
      events.push(entry.id);
      return entry === broken ? 'missing-opl4-rom' : true;
    }
  });
  assert.equal(await ui.playEntry(broken), true);
  assert.deepEqual(events, ['broken', 'cold', 'next']);
});
