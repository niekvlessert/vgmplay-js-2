import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const read = (name) => readFile(new URL(`../${name}`, import.meta.url), 'utf8');

// Load the real browser adapters without constructing their DOM/application.
const browser = {
  window: { vgmPlayInstance: {} }, console, performance,
  setTimeout: (callback) => callback()
};
vm.createContext(browser);
vm.runInContext(`${await read('vgmplay-js-glue.js')}\nglobalThis.Player = VGMPlay_js;`, browser);
vm.runInContext(`${(await read('vgmplay-audio.js')).replace('export function installAudio', 'function installAudio')}\ninstallAudio(Player);`, browser);
const nativeSource = await read('vgmplay-native-library.js');
assert.ok(nativeSource.includes('  installWhenReady();'));
vm.runInContext(nativeSource.replace('  installWhenReady();', '  window.NativeLibraryApp = NativeLibraryApp;'), browser);
const NativeLibraryApp = browser.window.NativeLibraryApp;

let Processor;
vm.runInNewContext(await read('vgmplay-audio-processor.js'), {
  AudioWorkletProcessor: class { constructor() { this.port = { postMessage() {} }; } },
  registerProcessor: (name, implementation) => { Processor = implementation; }
});

function fixture({ path = '/music/song.vgm', paused = false } = {}) {
  const processor = new Processor();
  const messages = [];
  const seeks = [];
  const gainCalls = [];
  const node = () => ({ connect() {} });
  const player = Object.assign(Object.create(browser.Player.prototype), {
    isVGMPlaying: true, isPlaybackPaused: paused, _isLoadingFile: false,
    sampleRate: 48000, totalSampleCount: 48000 * 120, trackLengthSeconds: 120,
    activeGame: { playableList: [{ filepath: path }] }, currentFileKey: 0,
    loopMode: 0, IsVGMStream: () => false,
    samplesGenerated: 40000, visualSamplePosition: 30000, startSample: 30000,
    generatingAudio: true, emulatorFinished: true, isFadingOut: true,
    context: { currentTime: 15, state: paused ? 'suspended' : 'running',
      resume() { this.state = 'running'; return Promise.resolve(); } },
    masterGain: { ...node(), gain: { value: 0.2,
      cancelScheduledValues: (...args) => gainCalls.push(['cancel', ...args]),
      setValueAtTime: (...args) => gainCalls.push(['set', ...args]),
      linearRampToValueAtTime: (...args) => gainCalls.push(['ramp', ...args]) } },
    bassBoost: node(), compressor: node(), reverb: node(), reverbGain: node(),
    splitter: node(), analyserLeft: node(), analyserRight: node(), destination: node(),
    workletNode: { ...node(), port: { postMessage(message) {
      messages.push(message.type);
      processor.port.onmessage({ data: message });
    } } },
    SeekVGM: (...args) => seeks.push(args),
    VGMEnded: () => false, _checkTrackEnd() {}, _startPsfPrefill() {},
    useAsLibrary: true,
    // The decoder is stubbed, but buffering and worklet consumption are real.
    generateBuffer() {
      this.samplesGenerated += 2048;
      return { left: new Float32Array(2048).fill(0.75), right: new Float32Array(2048).fill(-0.75) };
    }
  });
  return { player, processor, messages, seeks, gainCalls };
}

function output(processor, frames = 4) {
  const channels = [new Float32Array(frames), new Float32Array(frames)];
  processor.process([], [channels], {});
  return channels.map((channel) => Array.from(channel));
}

function staleAudio(processor) {
  processor.port.onmessage({ data: { type: 'buffer', left: new Float32Array(10).fill(0.1), right: new Float32Array(10).fill(0.1) } });
  processor.port.onmessage({ data: { type: 'buffer', left: new Float32Array(10).fill(0.2), right: new Float32Array(10).fill(0.2) } });
  processor.port.onmessage({ data: { type: 'start' } });
  output(processor); // Leave one partial chunk AND another queued chunk.
}

test('playing seek discards partial and queued audio before rendering the new position', () => {
  const { player, processor, messages, seeks, gainCalls } = fixture();
  staleAudio(processor);
  assert.equal(player.seekTo(12.5), true);
  assert.deepEqual(seeks, [[12, 500]]);
  assert.deepEqual(messages, ['stop', 'start', 'buffer', 'buffer']);
  assert.deepEqual(output(processor), [[0.75, 0.75, 0.75, 0.75], [-0.75, -0.75, -0.75, -0.75]]);
  assert.equal(player.visualSamplePosition, 600000);
  assert.equal(player.startSample, 600000);
  assert.equal(player.samplesGenerated, 600000 + 4096);
  assert.equal(player.playbackStartTime, 15);
  assert.equal(player.emulatorFinished, false);
  assert.equal(player.isFadingOut, false);
  assert.equal(player.generatingAudio, true);
  assert.deepEqual(gainCalls.at(-1), ['ramp', 1, 15.02]);
});

test('paused seek clears stale audio, stays silent, and primes fresh audio on resume', () => {
  const { player, processor, messages } = fixture({ paused: true });
  staleAudio(processor);
  processor.port.onmessage({ data: { type: 'pause' } });
  assert.equal(player.seekTo(20), true);
  assert.deepEqual(messages, ['stop']);
  assert.equal(processor.currentChunk, null);
  assert.equal(processor.queue.length, 0);
  assert.equal(player.isPlaybackPaused, true);
  assert.equal(player.context.state, 'suspended');
  assert.equal(player.generatingAudio, false);
  assert.deepEqual(output(processor), [[0, 0, 0, 0], [0, 0, 0, 0]]);
  globalThis.window = {}; // Shared play() uses the optional Android global.
  try { player.play(); } finally { delete globalThis.window; }
  assert.equal(player.context.state, 'running');
  assert.deepEqual(messages, ['stop', 'start', 'buffer', 'buffer']);
  assert.deepEqual(output(processor)[0], [0.75, 0.75, 0.75, 0.75]);
  assert.equal(player.startSample, 20 * 48000);
});

for (const path of ['/song.usf', '/song.MINIUSF', '/song.usflib', '/song.USF|track=2']) {
  test(`unsupported USF seek has no engine, buffer, or position effects: ${path}`, () => {
    const { player, processor, messages, seeks } = fixture({ path });
    staleAudio(processor);
    assert.equal(player.canSeek(), false);
    assert.equal(player.seekTo(30), false);
    assert.deepEqual(seeks, []);
    assert.deepEqual(messages, []);
    assert.equal(player.visualSamplePosition, 30000);
    assert.equal(processor.currentOffset, 4);
    assert.equal(processor.queue.length, 1);
  });
}

test('bounds and millisecond rollover are normalized at the shared boundary', () => {
  const { player, seeks } = fixture({ paused: true });
  for (const seconds of [-10, 1.9996, 500]) assert.equal(player.seekTo(seconds), true);
  assert.deepEqual(seeks, [[0, 0], [2, 0], [120, 0]]);
  for (const seconds of [NaN, Infinity, -Infinity, undefined, '10']) assert.equal(player.seekTo(seconds), false);
  assert.equal(seeks.length, 3);
});

test('active seek resumes an unexpectedly suspended AudioContext', () => {
  const { player, messages } = fixture();
  player.context.state = 'suspended';
  player.seekTo(10);
  assert.equal(player.context.state, 'running');
  assert.deepEqual(messages, ['stop', 'start', 'buffer', 'buffer']);
});

test('capability guards cover loading, stopped playback, loops, vgmstream, and missing duration', () => {
  for (const override of [
    { _isLoadingFile: true }, { isVGMPlaying: false }, { loopMode: 1 },
    { IsVGMStream: () => true }, { SeekVGM: null }, { sampleRate: 0 },
    { totalSampleCount: 0, trackLengthSeconds: 0 }
  ]) {
    const { player, seeks, messages } = fixture();
    Object.assign(player, override);
    assert.equal(player.canSeek(), false);
    assert.equal(player.seekTo(1), false);
    assert.deepEqual(seeks, []);
    assert.deepEqual(messages, []);
  }
});

test('sample count takes precedence over rounded duration, with seconds fallback', () => {
  const { player, seeks } = fixture({ paused: true });
  player.totalSampleCount = 48000 * 2.25;
  player.trackLengthSeconds = 2;
  player.seekTo(3);
  assert.deepEqual(seeks.at(-1), [2, 250]);
  player.totalSampleCount = 0;
  assert.equal(player.getSeekDuration(), 2);
});

test('MUS seek guard and native volume are handled by the shared transport', () => {
  const { player, gainCalls } = fixture({ path: '/doom.lmp' });
  player.nativeMode = true;
  player._nativeLibraryApp = { config: { volume: 35 } };
  player.seekTo(10);
  assert.equal(player._lastSeekWasMUS, true);
  assert.ok(player._lastSeekAt > 0);
  assert.deepEqual(gainCalls.at(-1), ['ramp', 0.35, 15.02]);
});

test('web and native adapters use the shared transport and reject USF identically', () => {
  for (const path of ['/song.vgm', '/song.usf']) {
    for (const ui of ['web', 'native']) {
      const { player, seeks, messages } = fixture({ path });
      if (ui === 'web') {
        player.progressContainer = { getBoundingClientRect: () => ({ left: 10, width: 100 }) };
        const loading = [];
        player._setInfoLoading = (value) => loading.push(value);
        player._onProgressClick({ clientX: 60 });
        assert.deepEqual(loading, path.endsWith('.usf') ? [] : [true, false]);
      } else {
        let updates = 0;
        const app = { player, updateProgress: () => updates++, sendNativeMediaState: () => updates++ };
        const result = NativeLibraryApp.prototype.seekTo.call(app, 60);
        assert.equal(result, !path.endsWith('.usf'));
        assert.equal(updates, path.endsWith('.usf') ? 0 : 2);
      }
      assert.deepEqual(seeks, path.endsWith('.usf') ? [] : [[60, 0]]);
      assert.deepEqual(messages, path.endsWith('.usf') ? [] : ['stop', 'start', 'buffer', 'buffer']);
    }
  }
});

test('web loading UI is cleared when the engine seek throws', () => {
  const { player, messages } = fixture();
  const loading = [];
  player.progressContainer = { getBoundingClientRect: () => ({ left: 0, width: 100 }) };
  player._setInfoLoading = (value) => loading.push(value);
  player.SeekVGM = () => { throw new Error('engine failure'); };
  player._onProgressClick({ clientX: 50 });
  assert.deepEqual(loading, [true, false]);
  assert.deepEqual(messages, []);
  assert.equal(player.visualSamplePosition, 30000);
});

test('cold resume positions the decoder before the first worklet buffer', () => {
  const { player, processor, messages, seeks } = fixture({ paused: true });
  player.isVGMPlaying = false;
  player.generatingAudio = false;
  player.PlayVGM = () => {
    assert.equal(messages.length, 0);
  };
  const render = player.generateBuffer;
  player.generateBuffer = function () {
    assert.deepEqual(seeks, [[60, 250]]);
    assert.ok(this.samplesGenerated >= 60.25 * this.sampleRate);
    return render.call(this);
  };
  player.play(60.25);
  assert.deepEqual(messages, ['stop', 'start', 'buffer', 'buffer']);
  assert.equal(player.startSample, 60.25 * player.sampleRate);
  assert.equal(output(processor)[0][0], 0.75);
});

test('cold resume starts at zero when the decoder cannot seek', () => {
  const { player, messages, seeks } = fixture({ paused: true, path: '/music/song.miniusf' });
  player.isVGMPlaying = false;
  player.generatingAudio = false;
  player.PlayVGM = () => {};
  player.play(60);
  assert.deepEqual(seeks, []);
  assert.deepEqual(messages, ['stop', 'start', 'buffer', 'buffer']);
  assert.equal(player.startSample, 0);
});

test('worklet position excludes underrun silence and ignores reports from before a seek', () => {
  const { player, processor } = fixture({ paused: true });
  const app = Object.assign(Object.create(NativeLibraryApp.prototype), { player });
  const reports = [];
  processor.port.postMessage = report => reports.push(report);
  player.seekTo(60);
  player.play();
  output(processor, 8192); // Half decoded audio, half underrun silence.
  player._pumpBuffers = () => {};
  player.context.currentTime += 5;
  player._handleWorkletMessage(reports.at(-1));
  player.context.suspend = () => {};
  player.pause();
  assert.equal(reports.at(-1).underrun, true);
  assert.equal(app.currentPlaybackSeconds(), 60 + 4096 / 48000);
  const oldReport = reports.at(-1);
  player._handleWorkletMessage({ ...oldReport, framesPlayed: oldReport.framesPlayed + 128 });
  assert.equal(app.currentPlaybackSeconds(), 60 + 4096 / 48000);
  player.seekTo(20);
  player._handleWorkletMessage(oldReport);
  assert.equal(app.currentPlaybackSeconds(), 20);
});

test('SPC waits through an underrun, caps the final buffer and advances once after it drains', () => {
  const { player, processor } = fixture({ path: '/music/song.spc' });
  let advances = 0;
  Object.assign(player, {
    totalSampleCount: 3000,
    loopMode: 0,
    nativeMode: true,
    emulatorFinished: false,
    _nativeLibraryApp: { nextTrack: () => advances++, sendNativeMediaState() {} },
    stop() { this.isVGMPlaying = false; }
  });
  const reports = [];
  processor.port.postMessage = report => reports.push(report);
  player._resetOutputClock();
  processor.port.onmessage({ data: { type: 'start' } });
  player.context.currentTime += 30;
  output(processor, 128); // Nothing rendered yet.
  assert.equal(reports.at(-1).framesPlayed, 0);
  player._handleWorkletMessage(reports.at(-1));
  assert.equal(player.getPlaybackSample(), 0);
  assert.equal(advances, 0);

  output(processor, 2048);
  player._handleWorkletMessage(reports.at(-1));
  assert.equal(player.getPlaybackSample(), 2048);
  assert.equal(advances, 0);

  const tail = output(processor, 1024)[0];
  assert.equal(tail[951], 0.75);
  assert.equal(tail[952], 0);
  player._handleWorkletMessage(reports.at(-1));
  player._handleWorkletMessage(reports.at(-1));
  assert.equal(player.getPlaybackSample(), 3000);
  assert.equal(advances, 1);
});

test('SPC decoder end does not discard already queued audio', () => {
  const { player, processor } = fixture({ path: '/music/song.spc' });
  let advances = 0;
  let ended = false;
  Object.assign(player, {
    nativeMode: true,
    emulatorFinished: false,
    VGMEnded: () => ended,
    _nativeLibraryApp: { nextTrack: () => advances++, sendNativeMediaState() {} },
    stop() { this.isVGMPlaying = false; }
  });
  const reports = [];
  processor.port.postMessage = report => reports.push(report);
  player._resetOutputClock();
  processor.port.onmessage({ data: { type: 'start' } });
  player._pumpBuffers();
  ended = true;
  output(processor, 2048);
  player._handleWorkletMessage(reports.at(-1));
  assert.equal(advances, 0);
  output(processor, 2048);
  player._handleWorkletMessage(reports.at(-1));
  assert.equal(advances, 1);
});

test('archive fallback can distinguish a decoder refusal from a missing ROM', async () => {
  const notices = [];
  let code = 0;
  let showedRomError = false;
  const player = Object.assign(Object.create(browser.Player.prototype), {
    _withLoadLock: (work) => work(),
    isPlaybackPaused: true,
    isVGMPlaying: false,
    checkEverythingReady: () => true,
    load: () => false,
    GetLastLoadErrorCode: () => code,
    _showOpl4RomError: () => { showedRomError = true; },
    _addNoPlayableNotice: (notice) => notices.push(notice)
  });
  const file = '/archive/broken.vgm';
  assert.equal(await player.playFileFromFS(null, file, 0, 0, { reportDecoderRejection: true }), 'decoder-rejected');
  assert.deepEqual(notices, []);

  code = 1;
  assert.equal(await player.playFileFromFS(null, file, 0, 0, { reportDecoderRejection: true }), undefined);
  assert.equal(showedRomError, true);
  showedRomError = false;
  assert.equal(await player.playFileFromFS(null, file, 0, 0, { skipMissingOpl4Rom: true }), 'missing-opl4-rom');
  assert.equal(showedRomError, false);

  code = 0;
  await player.playFileFromFS(null, file, 0, 0);
  assert.deepEqual(notices, [file]);
});
