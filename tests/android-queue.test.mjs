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
