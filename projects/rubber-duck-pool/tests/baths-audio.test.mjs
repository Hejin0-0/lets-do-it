import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { clinic, main, playPool, bath, lido } from '../src/baths/plan.js';
import { RECORDINGS } from '../src/pool/sound.js';
import { advanceStride } from '../src/baths/motion.js';
import { acoustics, RECORDING_KEYS, roomMix, shotMix } from '../src/baths/acoustics.js';

const bedSummary = (mix) => {
  const totalGain = mix.beds.reduce((sum, b) => sum + b.gain, 0);
  const cutoff = totalGain > 1e-6 ? mix.beds.reduce((sum, b) => sum + b.gain * b.cutoff, 0) / totalGain : 0;
  return { totalGain, cutoff, echo: mix.echo };
};

test('acoustics() exposes the exact synchronous interface and degrades safely without AudioContext', () => {
  const audio = acoustics();
  assert.deepEqual(Object.keys(audio).sort(), ['frame', 'mute', 'play', 'suspend', 'wake']);
  for (const fn of Object.values(audio)) assert.equal(typeof fn, 'function');

  assert.equal(audio.mute(), false, 'mute before wake is a no-op');
  assert.doesNotThrow(() => {
    audio.frame({ x: 0, z: -48, yaw: 0, wading: 1 });
    audio.play('splash', 0, -48);
    audio.play('duck', 0, -48);
    audio.suspend(true);
    audio.suspend(false);
    audio.wake();
    audio.frame({ x: 0, z: -48, yaw: 0, wading: 1 });
    audio.play('duck', 0, -48);
    audio.mute();
    audio.suspend(true);
    audio.suspend(false);
  });
});

test('local pool and duck recordings exist and exclude the sea and music', () => {
  assert.ok(RECORDING_KEYS.includes('lapping'), 'includes pool lapping bed');
  for (const key of RECORDING_KEYS) {
    const url = RECORDINGS[key];
    assert.ok(url, `recording key exists in pool/sound.js: ${key}`);
    assert.ok(existsSync(new URL(url)), `audio file exists on disk: ${url}`);
    assert.ok(statSync(new URL(url)).size > 512, 'playable audio file for ' + key);
    assert.ok(!['sea', 'surf', 'music', 'slide', 'tube'].includes(key), `unexpected recording: ${url}`);
  }
});

test('roomMix follows plan.js: bright leisure pool > quiet green bath > wet puddle > dry end, and silent clinic', () => {
  const mid = (b) => (b.end + b.start) / 2;
  const leisure = bedSummary(roomMix(0, mid(playPool)));
  const corridor = bedSummary(roomMix(0, lido.start));
  const green = bedSummary(roomMix(0, mid(bath)));
  const wetPuddle = bedSummary(roomMix(0, main.end + 3));
  const dryMain = bedSummary(roomMix(0, main.start - 2));

  assert.ok(leisure.totalGain > 0.2, `leisure pool is prominent (${leisure.totalGain.toFixed(4)})`);
  assert.ok(
    corridor.totalGain < leisure.totalGain,
    `attenuates outside leisure pool (${corridor.totalGain.toFixed(4)} < ${leisure.totalGain.toFixed(4)})`,
  );
  assert.ok(
    green.totalGain > 0.05 && green.totalGain < leisure.totalGain * 0.6,
    `green bath is quieter than leisure pool (${green.totalGain.toFixed(4)} vs ${leisure.totalGain.toFixed(4)})`,
  );
  assert.ok(
    green.cutoff < leisure.cutoff * 0.75,
    `green bath is darker than bright leisure pool (${green.cutoff.toFixed(0)}Hz vs ${leisure.cutoff.toFixed(0)}Hz)`,
  );
  assert.ok(
    wetPuddle.totalGain < green.totalGain,
    `ankle-deep puddle is quieter than green bath (${wetPuddle.totalGain.toFixed(4)} vs ${green.totalGain.toFixed(4)})`,
  );
  assert.ok(
    dryMain.totalGain < wetPuddle.totalGain * 0.25,
    `dry end of main pool is far quieter than wet puddle (${dryMain.totalGain.toFixed(4)} vs ${wetPuddle.totalGain.toFixed(4)})`,
  );

  for (const [label, x, z] of [
    ['center', 0, mid(clinic)],
    ['north', 0, clinic.start],
    ['south', 0, clinic.end],
    ['side', clinic.half, mid(clinic)],
  ]) {
    const inf = bedSummary(roomMix(x, z));
    assert.ok(
      inf.totalGain < leisure.totalGain * 0.03,
      `clinic ${label} hears next to nothing (${inf.totalGain.toFixed(5)} vs ${leisure.totalGain.toFixed(4)})`,
    );
    assert.ok(
      inf.echo < leisure.echo * 0.1,
      `clinic ${label} suppresses hall echo (${inf.echo.toFixed(4)} vs ${leisure.echo.toFixed(4)})`,
    );
  }
});

test('shotMix applies yaw-correct stereo pan, distance attenuation, and clinic wall muffling', () => {
  const lz = (playPool.end + playPool.start) / 2;
  assert.ok(shotMix('duck', 0, lz, 0, 4, lz).pan > 0.3, '+X pans right at yaw=0');
  assert.ok(shotMix('duck', 0, lz, 0, -4, lz).pan < -0.3, '-X pans left at yaw=0');
  assert.ok(shotMix('duck', 0, lz, Math.PI / 2, 0, lz - 4).pan > 0.3, '-Z pans right at yaw=+pi/2');
  assert.ok(shotMix('duck', 0, lz, Math.PI / 2, 0, lz + 4).pan < -0.3, '+Z pans left at yaw=+pi/2');

  const near = shotMix('splash', 0, lz, 0, 0, lz - 2);
  const mid = shotMix('splash', 0, lz, 0, 0, lz - 10);
  const far = shotMix('splash', 0, lz, 0, 0, lz - 20);
  assert.ok(near.gain > mid.gain * 2 && mid.gain > far.gain, 'splash attenuates with distance');

  const acrossWall = shotMix('splash', 0, (clinic.end + clinic.start) / 2, 0, 0, lz);
  assert.ok(acrossWall.gain < near.gain * 0.02, 'splash in leisure pool is barely audible from clinic');
  assert.equal(shotMix('step', 0, lz, 0, 0, lz), null, 'strides should only produce ripples');
  assert.equal(shotMix('music', 0, lz, 0, 0, lz), null, 'unknown kind produces no mix');
});

test('advanceStride fires only while walking in water and never bursts on large frame jumps', () => {
  const walk = (frames, wet, dist, dt) => {
    let acc = 0,
      wasWet = false,
      steps = 0;
    for (let i = 0; i < frames; i++) {
      const s = advanceStride(acc, wasWet, wet, dist, dt, true);
      acc = s.acc;
      wasWet = s.wasWet;
      if (s.step) steps++;
    }
    return steps;
  };

  assert.equal(walk(10, false, 0.3, 0.1), 0, 'dry walking produces no water steps');
  assert.equal(walk(10, true, 0, 0.1), 0, 'standing still in water produces no steps');
  const cadence = walk(12, true, 0.2, 0.15);
  assert.ok(cadence >= 2 && cadence <= 5, `walking 2.4m in water has natural stride cadence (got ${cadence})`);

  const jump = advanceStride(0, true, true, 25, 1.0, true);
  assert.ok(jump.step !== null && jump.acc < 0.72, 'large frame jump produces at most one step without banked burst');
});

test('wet footfalls follow distance at different frame rates and discard a backlog during cooldown', () => {
  for (const hz of [30, 60, 120]) {
    let stride = { acc: 0, wasWet: true }, count = 0;
    for (let i = 0; i < 2 * hz; i++) {
      stride = advanceStride(stride.acc, true, true, 2.65 / hz, 1 / hz, true);
      if (stride.step) count++;
    }
    assert.equal(count, 7, 'irregular wet steps at ' + hz + ' Hz');
  }
  const held = advanceStride(0.61, true, true, 2.7, 0.1, false);
  assert.equal(held.step, null);
  const next = advanceStride(held.acc, true, true, 0.06, 1 / 30, true);
  assert.ok(next.step, 'the next stride was lost');
  const after = advanceStride(next.acc, true, true, 0.32, 1 / 8, true);
  assert.equal(after.step, null, 'stored time caused an extra splash');
});
