const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const ts = require('typescript');

const prefsModule = require('../artifacts/ability-tests/game/core/SoundPreferences.js');
const {
  SOUND_STORAGE_KEY,
  DEFAULT_SOUND_PREFERENCES,
  SoundPreferences,
  loadSoundPreferences,
  saveSoundPreferences,
  toggleMuted
} = prefsModule;

function loadAudioModule(name, dependencies = {}) {
  const sourcePath = path.join(__dirname, '..', 'src', 'game', 'systems', name);
  const source = fs.readFileSync(sourcePath, 'utf8');
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true
    },
    fileName: sourcePath
  });
  const mod = { exports: {} };
  const localRequire = specifier => dependencies[specifier] ?? require(specifier);
  const fn = new Function('exports', 'require', 'module', '__filename', '__dirname', transpiled.outputText);
  fn(mod.exports, localRequire, mod, sourcePath, path.dirname(sourcePath));
  return mod.exports;
}

const recordedModule = loadAudioModule('RecordedMusic.ts');
const bufferedModule = loadAudioModule('BufferedMusic.ts', { './RecordedMusic': recordedModule });
const { AudioSystem, SOUND_IDS } = loadAudioModule('AudioSystem.ts', {
  '../core/SoundPreferences': prefsModule,
  '../config/recordedMusic': { recordedTrack: () => undefined },
  './BufferedMusic': bufferedModule,
  './RecordedMusic': recordedModule
});

function musicElements(play = () => Promise.resolve()) {
  const tracks = new Map();
  return {
    tracks,
    create(url) {
      const track = {
        volume: 1, muted: false, loop: false, currentTime: 0, plays: 0, pauses: 0, released: false,
        play() {
          this.plays++;
          return play(this, url);
        },
        pause() { this.pauses++; },
        removeAttribute(name) { if (name === 'src') this.released = true; },
        load() {}
      };
      tracks.set(url, track);
      return track;
    }
  };
}

const nextTurn = () => new Promise(resolve => setImmediate(resolve));
const finishRecordedFade = () => new Promise(resolve => setTimeout(resolve, recordedModule.RECORDED_CROSSFADE_MS + 50));

function decodedRecording(duration, id) {
  const sampleRate = 48000;
  return { id, duration, sampleRate, length: duration * sampleRate };
}

function memoryStorage(initial) {
  const data = new Map(initial ? [[SOUND_STORAGE_KEY, JSON.stringify(initial)]] : []);
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    data
  };
}

function createFakeAudioParam(initial = 0) {
  const calls = [];
  return {
    value: initial,
    calls,
    setValueAtTime(value, startTime) {
      this.value = value;
      calls.push({ op: 'set', value, startTime });
    },
    linearRampToValueAtTime(value, endTime) {
      calls.push({ op: 'linear', value, endTime });
    },
    exponentialRampToValueAtTime(value, endTime) {
      calls.push({ op: 'exp', value, endTime });
    }
  };
}

function createFakeAudioContext(options = {}) {
  const oscillators = [];
  const gains = [];
  const filters = [];
  const bufferSources = [];
  const panners = [];
  const connections = [];
  let closed = false;
  let resumed = 0;

  const ctx = {
    state: options.state ?? 'running',
    currentTime: options.currentTime ?? 0,
    sampleRate: 44100,
    destination: { kind: 'destination' },
    oscillators,
    gains,
    filters,
    bufferSources,
    panners,
    connections,
    get closed() { return closed; },
    get resumeCalls() { return resumed; },
    resume() {
      resumed++;
      if (options.rejectResume) return Promise.reject(new Error('blocked'));
      if (options.asyncResume) {
        return Promise.resolve().then(() => {
          ctx.state = 'running';
        });
      }
      ctx.state = 'running';
      return Promise.resolve();
    },
    close() {
      closed = true;
      ctx.state = 'closed';
      return Promise.resolve();
    },
    createGain() {
      const node = {
        kind: 'gain',
        gain: createFakeAudioParam(1),
        disconnected: false,
        connect(dest) { connections.push([node, dest]); return dest; },
        disconnect() { node.disconnected = true; }
      };
      gains.push(node);
      return node;
    },
    createOscillator() {
      const node = {
        kind: 'oscillator',
        type: 'sine',
        frequency: createFakeAudioParam(440),
        onended: null,
        startedAt: null,
        stoppedAt: null,
        stoppedCount: 0,
        disconnected: false,
        connect(dest) { connections.push([node, dest]); return dest; },
        disconnect() { node.disconnected = true; },
        start(when = 0) { node.startedAt = when; },
        stop(when = 0) { node.stoppedAt = when; node.stoppedCount++; }
      };
      oscillators.push(node);
      return node;
    }
  };

  if (options.withFilter !== false) {
    ctx.createBiquadFilter = () => {
      const node = {
        kind: 'filter',
        type: 'lowpass',
        frequency: createFakeAudioParam(1000),
        Q: createFakeAudioParam(1),
        disconnected: false,
        connect(dest) { connections.push([node, dest]); return dest; },
        disconnect() { node.disconnected = true; }
      };
      filters.push(node);
      return node;
    };
  }

  if (options.withBuffers !== false) {
    ctx.createBuffer = (channels, length, sampleRate) => {
      const channelData = new Float32Array(length);
      return { channels, length, sampleRate, getChannelData: () => channelData };
    };
    ctx.createBufferSource = () => {
      const node = {
        kind: 'buffer-source',
        buffer: null,
        loop: false,
        onended: null,
        startedAt: null,
        startOffset: null,
        stoppedAt: null,
        disconnected: false,
        connect(dest) { connections.push([node, dest]); return dest; },
        disconnect() { node.disconnected = true; },
        start(when = 0, offset = 0) { node.startedAt = when; node.startOffset = offset; },
        stop(when = 0) { node.stoppedAt = when; }
      };
      bufferSources.push(node);
      return node;
    };
  }

  if (options.withPanner !== false) {
    ctx.createStereoPanner = () => {
      const node = {
        kind: 'panner',
        pan: createFakeAudioParam(0),
        disconnected: false,
        connect(dest) { connections.push([node, dest]); return dest; },
        disconnect() { node.disconnected = true; }
      };
      panners.push(node);
      return node;
    };
  }

  return ctx;
}

function createMockScene() {
  const events = new EventEmitter();
  const input = new EventEmitter();
  input.keyboard = new EventEmitter();
  return { events, input };
}

test('SoundPreferences safely defaults when localStorage is unavailable or throws', () => {
  assert.deepEqual(loadSoundPreferences(null), DEFAULT_SOUND_PREFERENCES);
  assert.deepEqual(loadSoundPreferences(), DEFAULT_SOUND_PREFERENCES);

  const throwingStorage = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); }
  };
  assert.deepEqual(loadSoundPreferences(throwingStorage), DEFAULT_SOUND_PREFERENCES);
  assert.deepEqual(
    saveSoundPreferences({ muted: true, sfxVolume: 0.4 }, throwingStorage),
    { muted: true, sfxVolume: 0.4, musicVolume: DEFAULT_SOUND_PREFERENCES.musicVolume }
  );

  const store = new SoundPreferences(throwingStorage);
  assert.equal(store.muted, false);
  store.toggleMuted();
  assert.equal(store.muted, true);
  store.setVolumes(0.9, 0.2);
  assert.equal(store.sfxVolume, 0.9);
  assert.equal(store.musicVolume, 0.2);
});

test('SoundPreferences persists under wilderness-gnomes-sound-v1, validates corrupt data, and clamps volumes', () => {
  const storage = memoryStorage();
  const saved = saveSoundPreferences({ muted: true, sfxVolume: 1.5, musicVolume: -0.4 }, storage);
  assert.deepEqual(saved, { muted: true, sfxVolume: 1, musicVolume: 0 });
  assert.equal(storage.getItem(SOUND_STORAGE_KEY), JSON.stringify({ muted: true, sfxVolume: 1, musicVolume: 0 }));
  assert.deepEqual(loadSoundPreferences(storage), { muted: true, sfxVolume: 1, musicVolume: 0 });

  const flipped = toggleMuted(storage);
  assert.deepEqual(flipped, { muted: false, sfxVolume: 1, musicVolume: 0 });
  assert.equal(loadSoundPreferences(storage).muted, false);

  storage.setItem(SOUND_STORAGE_KEY, '{broken-json');
  assert.deepEqual(loadSoundPreferences(storage), DEFAULT_SOUND_PREFERENCES);

  storage.setItem(SOUND_STORAGE_KEY, JSON.stringify({ muted: 'yes', sfxVolume: Number.NaN, musicVolume: 0.3 }));
  assert.deepEqual(loadSoundPreferences(storage), {
    muted: false,
    sfxVolume: DEFAULT_SOUND_PREFERENCES.sfxVolume,
    musicVolume: 0.3
  });
});

test('SoundPreferences store notifies subscribers, supports both setVolumes forms, and protects copies', () => {
  const storage = memoryStorage();
  const store = new SoundPreferences(storage);
  const events = [];
  const unsubscribe = store.subscribe(settings => events.push(settings));

  store.setVolumes(0.8, 0.25);
  store.setVolumes({ musicVolume: 0.5 });
  store.toggleMuted();
  unsubscribe();
  store.setMuted(false);

  assert.equal(events.length, 3);
  assert.deepEqual(events[0], { muted: false, sfxVolume: 0.8, musicVolume: 0.25 });
  assert.deepEqual(events[1], { muted: false, sfxVolume: 0.8, musicVolume: 0.5 });
  assert.deepEqual(events[2], { muted: true, sfxVolume: 0.8, musicVolume: 0.5 });

  const copy = store.current;
  copy.muted = true;
  copy.sfxVolume = 0;
  assert.equal(store.muted, false);
  assert.equal(store.sfxVolume, 0.8);

  const reloaded = new SoundPreferences(storage);
  assert.deepEqual(reloaded.current, store.current);
});

test('AudioSystem gracefully no-ops when AudioContext is missing, throws, or is suspended', () => {
  const missing = new AudioSystem({
    preferences: new SoundPreferences(null),
    createContext: () => null
  });
  assert.equal(missing.play('shot-spell'), false);
  missing.setMusicMode('woods');
  assert.equal(missing.toggleMute(), true);
  missing.setVolumes(0.5, 0.5);
  missing.destroy();

  const throwing = new AudioSystem({
    preferences: new SoundPreferences(null),
    createContext: () => { throw new Error('AudioContext disabled'); }
  });
  assert.equal(throwing.play('xp'), false);
  throwing.destroy();

  const suspendedCtx = createFakeAudioContext({ state: 'suspended' });
  const suspended = new AudioSystem({
    preferences: new SoundPreferences(null),
    createContext: () => suspendedCtx
  });
  assert.equal(suspended.play('level'), false);
  suspended.setMusicMode('title');
  assert.equal(suspendedCtx.oscillators.length, 0);
  assert.equal(suspendedCtx.gains.length, 0);
  suspended.destroy();
});

test('AudioSystem synthesizes every SFX cleanly with and without optional Web Audio nodes', () => {
  const ctx = createFakeAudioContext();
  const audio = new AudioSystem({
    preferences: new SoundPreferences(null),
    createContext: () => ctx
  });

  for (const sound of SOUND_IDS) {
    const before = ctx.oscillators.length;
    assert.equal(audio.play(sound, { force: true }), true, `${sound} should play`);
    assert.ok(ctx.oscillators.length > before, `${sound} should schedule at least one oscillator`);
  }
  assert.ok(ctx.bufferSources.length >= 4, 'noise bursts should be used for whooshes/impacts');

  // Minimal AudioContext without filters, buffers, or stereo panners still plays every SFX safely.
  const minimalCtx = createFakeAudioContext({ withFilter: false, withBuffers: false, withPanner: false });
  const minimalAudio = new AudioSystem({
    preferences: new SoundPreferences(null),
    createContext: () => minimalCtx
  });
  for (const sound of SOUND_IDS) {
    assert.equal(minimalAudio.play(sound, { pan: 0.5, force: true }), true, `minimal ${sound} should play`);
  }
  assert.ok(minimalCtx.oscillators.length >= SOUND_IDS.length);

  audio.destroy();
  minimalAudio.destroy();
});

test('the courthouse chime strikes once and its high partials fade before the low bell', t => {
  const ctx = createFakeAudioContext({ currentTime: 3 });
  const audio = new AudioSystem({ preferences: new SoundPreferences(null), createContext: () => ctx });
  t.after(() => audio.destroy());
  assert.ok(SOUND_IDS.includes('courthouse-chime'));
  assert.equal(audio.play('courthouse-chime'), true);
  assert.equal(audio.play('courthouse-chime'), false);
  const voices = ctx.oscillators;
  assert.ok(voices.some(voice => voice.frequency.value < 150 && voice.stoppedAt >= 5));
  assert.ok(voices.some(voice => voice.frequency.value > 1000 && voice.stoppedAt < 3.5));
  assert.ok(voices.every(voice => voice.startedAt === 3 && voice.stoppedAt <= 5.2));
  const peakSum = voices.reduce((sum, voice) => {
    const envelope = ctx.connections.find(([source]) => source === voice)[1].gain;
    return sum + envelope.calls.find(call => call.op === 'linear').value;
  }, 0);
  assert.ok(peakSum > 0 && peakSum < 0.4);
});

test('XP chime pitch climbs subtly on rapid pickups within 350ms and resets after a pause', () => {
  let clockMs = 1000;
  const ctx = createFakeAudioContext();
  const audio = new AudioSystem({
    preferences: new SoundPreferences(null),
    createContext: () => ctx,
    now: () => clockMs
  });

  const primaryFreqs = [];
  for (let i = 0; i < 5; i++) {
    const before = ctx.oscillators.length;
    assert.equal(audio.play('xp'), true);
    primaryFreqs.push(ctx.oscillators[before].frequency.value);
    clockMs += 120;
  }

  for (let i = 1; i < primaryFreqs.length; i++) {
    assert.ok(primaryFreqs[i] > primaryFreqs[i - 1], `step ${i} (${primaryFreqs[i]}) > step ${i - 1} (${primaryFreqs[i - 1]})`);
  }

  // Pause longer than ~350ms resets the combo pitch back to the base note.
  clockMs += 400;
  const resetIdx = ctx.oscillators.length;
  assert.equal(audio.play('xp'), true);
  assert.equal(ctx.oscillators[resetIdx].frequency.value, primaryFreqs[0]);

  audio.destroy();
});

test('AudioSystem rate-limits rapid hit stacking unless forced and honors pitch/volume options', () => {
  let clockMs = 100;
  const ctx = createFakeAudioContext();
  const audio = new AudioSystem({
    preferences: new SoundPreferences(null),
    createContext: () => ctx,
    now: () => clockMs
  });

  assert.equal(audio.play('hit'), true);
  assert.equal(audio.play('hit'), false, 'simultaneous hit in same frame is throttled');
  clockMs += 40;
  assert.equal(audio.play('hit'), true, 'hit after cooldown plays');

  const idx = ctx.oscillators.length;
  assert.equal(audio.play('ui-click', { pitch: 1.5, volume: 0 }), false);
  assert.equal(audio.play('ui-click', { pitch: 1.5, volume: 0.5 }), true);
  assert.equal(ctx.oscillators[idx].frequency.value, 640 * 1.5);

  audio.destroy();
});

test('AudioSystem mute, volume changes, and ambient music modes start/stop cleanly', () => {
  const storage = memoryStorage();
  const prefs = new SoundPreferences(storage);
  const ctx = createFakeAudioContext();
  const audio = new AudioSystem({ preferences: prefs, createContext: () => ctx });

  // Starting music emits filtered sine/triangle voices at subtle low volume.
  audio.setMusicMode('woods');
  assert.equal(audio.getMusicMode(), 'woods');
  assert.ok(ctx.oscillators.length >= 2, 'opening music step schedules soft melody + bass');
  assert.ok(ctx.filters.every(f => f.type === 'lowpass'), 'ambient music filters triangle/sine voices');

  const firstMusicOsc = ctx.oscillators[0];
  assert.equal(firstMusicOsc.stoppedCount, 1); // scheduled stop(stopAt)

  // Muting immediately silences master gain, blocks SFX, and stops active music voices.
  assert.equal(audio.toggleMute(), true);
  assert.equal(audio.isMuted(), true);
  assert.equal(ctx.gains[0].gain.value, 0);
  assert.ok(firstMusicOsc.stoppedCount >= 2 && firstMusicOsc.disconnected);
  assert.equal(audio.play('chest'), false);
  assert.equal(loadSoundPreferences(storage).muted, true);

  // Unmuting restores master gain and resumes the active music mode.
  const oscBeforeUnmute = ctx.oscillators.length;
  assert.equal(audio.toggleMute(), false);
  assert.equal(ctx.gains[0].gain.value, 1);
  assert.ok(ctx.oscillators.length > oscBeforeUnmute);

  // Updating volumes updates gain bus and persists.
  audio.setVolumes(0.2, 0.1);
  assert.deepEqual(audio.getVolumes(), { sfxVolume: 0.2, musicVolume: 0.1 });
  assert.deepEqual(loadSoundPreferences(storage), { muted: false, sfxVolume: 0.2, musicVolume: 0.1 });
  assert.ok(Math.abs(ctx.gains[1].gain.value - 0.2 * 0.72) < 1e-6);
  assert.ok(Math.abs(ctx.gains[2].gain.value - 0.1 * 0.28) < 1e-6);

  // Switching through all music modes and stopping on silent works cleanly.
  for (const mode of ['title', 'market', 'boss', 'silent']) {
    audio.setMusicMode(mode);
    assert.equal(audio.getMusicMode(), mode);
  }

  audio.destroy();
  assert.equal(ctx.closed, true);
  assert.equal(audio.play('ui-click'), false);
});

test('Boss music fades in with percussion and harmony, then fades out without restarting each frame', (t) => {
  const ctx = createFakeAudioContext({ currentTime: 3 });
  const audio = new AudioSystem({ preferences: new SoundPreferences(null), createContext: () => ctx });
  t.after(() => audio.destroy());

  audio.setMusicMode('woods');
  const woodsVoices = [...ctx.oscillators];
  const woodsTrack = ctx.connections.find(([, dest]) => dest === ctx.gains[2])[0];

  audio.setMusicMode('boss');
  const bossTrack = ctx.connections.filter(([, dest]) => dest === ctx.gains[2])[1][0];
  const battleVoices = ctx.oscillators.slice(woodsVoices.length);
  assert.equal(battleVoices.filter(voice => voice.type === 'sawtooth').length, 3);
  assert.ok(battleVoices.some(voice => voice.frequency.calls.some(call => call.op === 'exp' && call.value === 44)));
  const [drumTransient] = ctx.bufferSources;
  assert.ok(drumTransient);
  assert.deepEqual(woodsTrack.gain.calls.at(-1), { op: 'linear', value: 0, endTime: 3.24 });
  assert.deepEqual(bossTrack.gain.calls.at(-1), { op: 'linear', value: 1, endTime: 3.24 });
  assert.ok(woodsVoices.every(voice => voice.stoppedCount === 1));

  audio.setMusicMode('boss');
  assert.equal(ctx.oscillators.length, woodsVoices.length + battleVoices.length);
  woodsVoices.forEach(voice => voice.onended());
  assert.equal(woodsTrack.disconnected, true);

  ctx.currentTime = 4;
  audio.setMusicMode('woods');
  assert.deepEqual(bossTrack.gain.calls.at(-1), { op: 'linear', value: 0, endTime: 4.24 });
  audio.setMuted(true);
  assert.equal(bossTrack.disconnected, true);
  assert.equal(drumTransient.disconnected, true);
  assert.ok(battleVoices.every(voice => voice.disconnected && voice.stoppedCount === 2));
});

test('Switching modes while the audio context is suspended clears both sides of a crossfade', (t) => {
  const ctx = createFakeAudioContext();
  const audio = new AudioSystem({ preferences: new SoundPreferences(null), createContext: () => ctx });
  t.after(() => audio.destroy());

  audio.setMusicMode('woods');
  audio.setMusicMode('boss');
  const tracks = ctx.connections.filter(([, dest]) => dest === ctx.gains[2]).map(([track]) => track);
  assert.equal(tracks.length, 2);
  ctx.state = 'suspended';
  audio.setMusicMode('woods');
  assert.ok(tracks.every(track => track.disconnected));
});

test('recorded music waits for a gesture, crossfades both ways, and resumes the woodland loop', async t => {
  const media = musicElements();
  const audio = new AudioSystem({
    preferences: new SoundPreferences(null),
    createContext: () => null,
    createMusicElement: media.create,
    resolveMusicTrack: (mode, boss) => mode === 'woods' ? 'woods.mp3' : boss && `${boss}.mp3`
  });
  t.after(() => audio.destroy());

  audio.setMusicMode('woods');
  assert.equal(media.tracks.size, 0);
  audio.prefetchMusic('boss', 'chief');
  const chief = media.tracks.get('chief.mp3');
  assert.ok(chief);
  assert.equal(chief.plays, 0);
  audio.prefetchMusic('boss', 'chief');
  assert.equal(media.tracks.get('chief.mp3'), chief);

  await audio.unlock();
  await finishRecordedFade();
  const woods = media.tracks.get('woods.mp3');
  assert.equal(woods.loop, true);
  assert.equal(woods.volume, 0.45 * 0.75);
  woods.currentTime = 31;

  audio.setMusicMode('boss', 'chief');
  await nextTurn();
  assert.equal(chief.plays, 1);
  assert.equal(chief.volume, 0);
  assert.ok(woods.volume > 0);
  audio.setMusicMode('boss', 'chief');
  assert.equal(chief.plays, 1);
  await finishRecordedFade();
  assert.equal(chief.volume, 0.45 * 0.75);
  assert.ok(woods.pauses > 0);
  assert.equal(woods.released, false);

  audio.setMusicMode('woods');
  await finishRecordedFade();
  assert.equal(woods.plays, 2);
  assert.equal(woods.currentTime, 31);
  assert.ok(chief.released);
  audio.setMuted(true);
  assert.equal(woods.volume, 0);
  assert.equal(woods.muted, true);
  audio.prefetchMusic('boss', 'stag');
  assert.equal(media.tracks.has('stag.mp3'), false);
  audio.setMuted(false);
  await finishRecordedFade();
  assert.equal(woods.plays, 3);
  audio.setVolumes({ musicVolume: 0.2 });
  assert.equal(woods.volume, 0.2 * 0.75);
});

test('decoded recordings use audio-clock loops, equal-power transitions, and resume at the wrapped offset', async t => {
  const woods = 'data:application/ogg;base64,AQ==';
  const chief = 'data:application/ogg;base64,Ag==';
  const stag = 'data:application/ogg;base64,Aw==';
  const ctx = createFakeAudioContext();
  ctx.decodeAudioData = async bytes => decodedRecording(10, new Uint8Array(bytes)[0]);
  const audio = new AudioSystem({
    preferences: new SoundPreferences(null),
    createContext: () => ctx,
    resolveMusicTrack: (mode, boss) => mode === 'woods' ? woods : boss === 'chief' ? chief : stag
  });
  t.after(() => audio.destroy());

  audio.setMusicMode('woods');
  await audio.unlock();
  await nextTurn();
  const woodLoop = ctx.bufferSources.find(source => source.buffer?.id === 1);
  assert.ok(woodLoop?.loop);
  assert.equal(woodLoop.startOffset, 0);
  assert.ok(woodLoop.loopEnd < 10 && woodLoop.loopEnd > 10 - 1 / 48000);

  audio.prefetchMusic('boss', 'chief');
  await nextTurn();
  assert.equal(ctx.bufferSources.some(source => source.buffer?.id === 2), false);
  ctx.currentTime = 23;
  audio.setMusicMode('boss', 'chief');
  await nextTurn();
  const chiefLoop = ctx.bufferSources.find(source => source.buffer?.id === 2);
  assert.ok(chiefLoop?.loop);
  assert.equal(woodLoop.disconnected, false);

  const endTime = 23 + recordedModule.RECORDED_CROSSFADE_MS / 1000;
  const midpoint = (23 + endTime) / 2;
  const envelope = source => ctx.connections.find(([node]) => node === source)[1].gain;
  const scheduled = (source, time) =>
    envelope(source).calls.findLast(call => call.endTime === time)?.value;
  assert.ok(Math.abs(scheduled(woodLoop, midpoint) - Math.SQRT1_2) < 1e-10);
  assert.ok(Math.abs(scheduled(chiefLoop, midpoint) - Math.SQRT1_2) < 1e-10);
  assert.equal(scheduled(woodLoop, endTime), 0);
  assert.equal(scheduled(chiefLoop, endTime), 1);

  ctx.currentTime = midpoint;
  audio.setMusicMode('boss', 'stag');
  await nextTurn();
  const stagLoop = ctx.bufferSources.find(source => source.buffer?.id === 3);
  assert.ok(stagLoop?.loop);
  const retargetMidpoint = midpoint + recordedModule.RECORDED_CROSSFADE_MS / 2000;
  const power = [woodLoop, chiefLoop, stagLoop].reduce((sum, source) =>
    sum + scheduled(source, retargetMidpoint) ** 2, 0);
  assert.ok(Math.abs(power - 1) < 1e-10);
  ctx.currentTime = 26;
  await new Promise(resolve => setTimeout(resolve, 32));
  assert.equal(woodLoop.disconnected, true);
  assert.equal(chiefLoop.disconnected, true);

  audio.setMusicMode('woods');
  await nextTurn();
  const resumed = ctx.bufferSources.findLast(source => source.buffer?.id === 1);
  assert.notEqual(resumed, woodLoop);
  assert.equal(resumed.startOffset, 5.625);
});

test('a buffered decode completed after a mode change cannot replace the current recording', async t => {
  const woods = 'data:application/ogg;base64,AQ==';
  const chief = 'data:application/ogg;base64,Ag==';
  const ctx = createFakeAudioContext();
  let finishChief;
  ctx.decodeAudioData = async bytes => {
    const id = new Uint8Array(bytes)[0];
    if (id === 2) await new Promise(resolve => { finishChief = resolve; });
    return decodedRecording(10, id);
  };
  const audio = new AudioSystem({
    preferences: new SoundPreferences(null),
    createContext: () => ctx,
    resolveMusicTrack: mode => mode === 'woods' ? woods : mode === 'boss' ? chief : undefined
  });
  t.after(() => audio.destroy());

  audio.setMusicMode('woods');
  await audio.unlock();
  await nextTurn();
  const woodLoop = ctx.bufferSources.find(source => source.buffer?.id === 1);
  audio.setMusicMode('boss', 'chief');
  await nextTurn();
  assert.equal(typeof finishChief, 'function');
  assert.equal(woodLoop.disconnected, false);

  audio.setMusicMode('woods');
  finishChief();
  await nextTurn();
  assert.equal(woodLoop.disconnected, false);
  assert.equal(ctx.bufferSources.some(source => source.buffer?.id === 2), false);
});

test('buffered decode failure tries media without interrupting the outgoing recording', async t => {
  const woods = 'data:application/ogg;base64,AQ==';
  const chief = 'data:application/ogg;base64,Ag==';
  const ctx = createFakeAudioContext();
  ctx.decodeAudioData = async bytes => {
    if (new Uint8Array(bytes)[0] === 2) throw new Error('Codec unsupported');
    return decodedRecording(15);
  };
  let finishMedia;
  let promotions = 0;
  const media = musicElements(() => new Promise(resolve => { finishMedia = resolve; }));
  const playback = new recordedModule.RecordedMusic(
    media.create,
    () => { promotions++; },
    () => assert.fail('A usable media fallback should not start procedural music'),
    url => bufferedModule.createBufferedMusic(ctx, url)
  );
  t.after(() => playback.destroy());

  playback.select(woods, true, true);
  await nextTurn();
  const [outgoing] = ctx.bufferSources;
  ctx.currentTime = 5;
  playback.select(chief, false, false);
  await nextTurn();
  const fallback = media.tracks.get(chief);
  assert.equal(fallback.plays, 1);
  assert.equal(fallback.loop, true);
  assert.equal(fallback.volume, 0);
  assert.equal(outgoing.disconnected, false);
  assert.equal(promotions, 1);

  finishMedia();
  await nextTurn();
  assert.equal(promotions, 2);
});

test('recording errors fall back to synthesis and autoplay denials retry on another gesture', async t => {
  const ctx = createFakeAudioContext();
  const blocked = { name: 'NotAllowedError' };
  const media = musicElements((track, url) => {
    if (url === 'woods.mp3' && track.plays === 1) return Promise.reject(blocked);
    if (url === 'broken.mp3') return Promise.reject(new Error('Missing asset'));
    return Promise.resolve();
  });
  const audio = new AudioSystem({
    preferences: new SoundPreferences(null),
    createContext: () => ctx,
    createMusicElement: media.create,
    resolveMusicTrack: (mode, boss) => mode === 'woods' ? 'woods.mp3' : boss === 'oven' ? 'broken.mp3' : undefined
  });
  t.after(() => audio.destroy());

  audio.setMusicMode('woods');
  const startingVoices = ctx.oscillators.length;
  assert.ok(startingVoices > 0);
  await audio.unlock();
  await nextTurn();
  const woods = media.tracks.get('woods.mp3');
  assert.equal(woods.plays, 1);
  audio.setVolumes({ musicVolume: 0.4 });
  assert.equal(woods.plays, 1);
  await audio.unlock();
  await nextTurn();
  assert.equal(woods.plays, 2);

  audio.setMusicMode('boss', 'oven');
  await nextTurn();
  assert.equal(media.tracks.get('broken.mp3').released, true);
  assert.ok(ctx.oscillators.length > startingVoices);
  assert.ok(ctx.oscillators.some(voice => voice.type === 'sawtooth'));
});

test('muting a pending recording cannot reactivate it with a late play promise', async t => {
  const pending = [];
  const media = musicElements(() => new Promise(resolve => pending.push(resolve)));
  const ctx = createFakeAudioContext();
  const audio = new AudioSystem({
    preferences: new SoundPreferences(null),
    createContext: () => ctx,
    createMusicElement: media.create,
    resolveMusicTrack: mode => mode === 'woods' ? 'woods.mp3' : undefined
  });
  t.after(() => audio.destroy());

  audio.setMusicMode('woods');
  await audio.unlock();
  const woods = media.tracks.get('woods.mp3');
  audio.setMuted(true);
  pending[0]();
  await nextTurn();
  assert.equal(woods.volume, 0);
  assert.equal(woods.muted, true);
  assert.equal(woods.pauses, 1);
  audio.setMuted(false);
  assert.equal(woods.plays, 2);
});

test('attachScene wires presentation and audio:play events, unlocks on gesture, and cleans up on shutdown', async () => {
  const ctx = createFakeAudioContext({ state: 'suspended' });
  let clockMs = 500;
  const audio = new AudioSystem({
    preferences: new SoundPreferences(null),
    createContext: () => ctx,
    now: () => clockMs
  });
  const scene = createMockScene();

  audio.setMusicMode('market');
  audio.attachScene(scene);

  // While suspended, presentation events no-op gracefully.
  scene.events.emit('presentation:collect', { x: 10, y: 20 });
  assert.equal(ctx.oscillators.length, 0);

  // First pointerdown gesture unlocks AudioContext and starts pending music.
  scene.input.emit('pointerdown');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ctx.state, 'running');
  assert.equal(ctx.resumeCalls, 1);
  const afterUnlockCount = ctx.oscillators.length;
  assert.ok(afterUnlockCount > 0, 'pending market music starts upon unlock');

  scene.events.emit('presentation:hit', { x: 0, y: 0 });
  clockMs += 50;
  scene.events.emit('presentation:defeat', { x: 0, y: 0 });
  scene.events.emit('presentation:collect', { x: 0, y: 0 });
  scene.events.emit('presentation:level', { x: 0, y: 0 });
  scene.events.emit('audio:play', 'boss-spawn');
  scene.events.emit('audio:play', { sound: 'shrine', volume: 0.8 });

  assert.ok(ctx.oscillators.length > afterUnlockCount);

  // Shutdown detaches all scene listeners cleanly.
  scene.events.emit('shutdown');
  const countAfterShutdown = ctx.oscillators.length;
  scene.events.emit('presentation:collect', { x: 0, y: 0 });
  scene.events.emit('audio:play', 'awakening');
  assert.equal(ctx.oscillators.length, countAfterShutdown);

  audio.destroy();
});
