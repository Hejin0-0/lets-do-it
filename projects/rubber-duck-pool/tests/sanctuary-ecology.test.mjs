import test from 'node:test';
import assert from 'node:assert/strict';
import { createSanctuaryPhysics } from '../src/sanctuary/physics.js';
import {
  createSanctuaryEcology,
  BATH_MINERALS,
  classifyThermalMicroclimate,
} from '../src/sanctuary/ecology.js';
import { evaluateFieldPhoto } from '../src/sanctuary/photo-grade.js';

test('thermal microclimate classifies cool, cozy, resonance 38.4C, and steaming bands deterministically', () => {
  const cool = classifyThermalMicroclimate(36.6);
  const cozy = classifyThermalMicroclimate(37.6);
  const res = classifyThermalMicroclimate(38.4);
  const hot = classifyThermalMicroclimate(39.2);

  assert.equal(cool.zone, 'cool');
  assert.ok(cool.slideSpeedMult > 1.1);
  assert.equal(cozy.zone, 'cozy');
  assert.ok(cozy.palBondMult > 1.2);
  assert.equal(res.zone, 'resonance');
  assert.equal(hot.zone, 'steaming');
  assert.ok(hot.steamDensity > cool.steamDensity);
});

test('bath mineral infusions activate, tint water, decay over time, and return to neutral', () => {
  const eco = createSanctuaryEcology({ seed: 1968 });
  assert.equal(BATH_MINERALS.length, 4);
  assert.equal(eco.getState().activeMineral, null);

  const act = eco.infuseMineral('sakura', 2.0, -1.5);
  assert.equal(act.ok, true);
  assert.equal(act.mineral.id, 'sakura');
  assert.ok(eco.getState().mineralStrength > 0.9);

  eco.step(50.0, { time: 50, tempC: 37.6, night: 0.4, ducks: [], yuzus: [], pals: [] });
  assert.equal(eco.getState().activeMineral, null);
  assert.equal(eco.getState().mineralStrength, 0);
});

test('copper slide race detects multi-duck finish and crowns the fastest racer', () => {
  const eco = createSanctuaryEcology({ seed: 77 });
  eco.onSlideEntry('duck_a', 'Classic', 10.0);
  eco.onSlideEntry('duck_b', 'Lightning', 10.8);

  const fin1 = eco.onGrottoSplash('duck_b', 'Lightning', 12.6);
  assert.ok(fin1 && fin1.raceFinished === true);
  assert.equal(fin1.winnerId, 'duck_b');
  assert.ok(fin1.durationSec > 1.0 && fin1.durationSec < 3.0);
  assert.ok(fin1.rewardShells >= 6);
});

test('duck bowling strike triggers when a flung or jet-pushed duck chains 3+ distinct hits', () => {
  const eco = createSanctuaryEcology({ seed: 99 });
  eco.beginBowlingShot('duck_ball', 5.0);
  assert.equal(eco.recordBowlingHit('duck_ball', 'd1', 5.3), null);
  assert.equal(eco.recordBowlingHit('duck_ball', 'd2', 5.6), null);
  const strike = eco.recordBowlingHit('duck_ball', 'd3', 5.9);
  assert.ok(strike && strike.strike === true);
  assert.equal(strike.pinsHit, 3);
  assert.ok(strike.rewardShells >= 8);
});

test('physics vortices swirl ducks, cone water-jet blasts neighbors in front, and fast flings skim-bounce', () => {
  const sim = createSanctuaryPhysics({ seed: 1234, mode: 'roam' });
  const a = sim.addDuck({ id: 'a', designId: '01-classic', initialStage: 'upper_pool', x: 2.0, z: -1.5 });
  const b = sim.addDuck({ id: 'b', designId: '02-mint', initialStage: 'upper_pool', x: 2.0, z: -0.5 });

  // Cone water-jet fired from a toward +z hits b
  const blasted = sim.applyConeBlast(a.x, a.z, 0, 2.5, 0.7, 2.2);
  assert.ok(blasted.includes('b'), 'neighbor duck in front cone should be blasted');

  // Whirlpool vortex spins nearby ducks
  sim.addVortex(2.0, -1.5, 2.8, 3.0, 4.0);
  const evs = sim.step(0.5, 0.5, { night: 0, slideSpeedMult: 1.15 });
  assert.ok(Array.isArray(evs));

  // Fast fling triggers skim bounces on water impact
  sim.grabDuck('a');
  const rel = sim.releaseGrabbedDuck('a', 3.6, 0.0);
  assert.equal(rel.ok, true);
  assert.ok(rel.skimCount >= 2, 'fast fling should prime water skim bounces');
  let sawSkim = false;
  for (let i = 1; i <= 40; i++) {
    const stepEvs = sim.step(1 / 60, 0.5 + i / 60, { night: 0 });
    if (stepEvs.some((e) => e.type === 'skim')) sawSkim = true;
  }
  assert.equal(sawSkim, true, 'fast flung duck should emit at least one skim bounce event');
});

test('field photo grader awards higher star rank and shells for framed flocks, poses, hats, and God Rays', () => {
  const low = evaluateFieldPhoto({
    framedDucks: [{ id: 'd1', isSpecial: false, hasHat: false, pose: 'idle' }],
    palPairsInFrame: 0,
    godRaysActive: false,
    mineralActive: false,
  });
  const high = evaluateFieldPhoto({
    framedDucks: [
      { id: 'd1', isSpecial: true, hasHat: true, pose: 'dive' },
      { id: 'd2', isSpecial: false, hasHat: true, pose: 'happy_splash' },
      { id: 'd3', isSpecial: false, hasHat: false, pose: 'sleep' },
      { id: 'd4', isSpecial: true, hasHat: false, pose: 'idle' },
      { id: 'd5', isSpecial: false, hasHat: true, pose: 'idle' },
    ],
    palPairsInFrame: 1,
    godRaysActive: true,
    mineralActive: true,
  });

  assert.equal(low.stars, 1);
  assert.equal(high.stars, 3);
  assert.ok(high.score > low.score + 50);
  assert.ok(high.rewardShells > low.rewardShells);
  assert.ok(high.tags.includes('flock') && high.tags.includes('action_pose'));
});

test('ecology mineral steering persists between 0.55s AI ticks and measurably displaces ducks over 10s in real physics', () => {
  const designs = ['01-classic', '02-mint', '03-cherry', '04-daisy', '05-lightning', '06-cow', '07-heart', '08-stars'];
  const buildWorld = () => {
    const sim = createSanctuaryPhysics({ seed: 1968, mode: 'circuit' });
    designs.forEach((designId, i) => {
      sim.addDuck({
        id: `d${i}`,
        designId,
        initialStage: 'upper_pool',
        x: 0.2 + (i % 4) * 1.6,
        z: -3.2 + Math.floor(i / 4) * 2.2,
      });
    });
    return sim;
  };

  const baseline = buildWorld();
  const steered = buildWorld();
  const eco = createSanctuaryEcology({ seed: 1968 });
  eco.infuseMineral('yuzu', 2.2, -1.5);

  const dt = 1 / 60;
  const steps = 600;
  for (let s = 1; s <= steps; s++) {
    const t = s * dt;
    baseline.step(dt, t, { night: 0 });

    const snap = steered.getDucks().map((d) => ({
      id: d.id,
      stage: d.stage,
      x: d.x,
      z: d.z,
      trait: d.trait,
    }));
    const ecoStep = eco.step(dt, { time: t, tempC: 37.6, night: 0, ducks: snap, yuzus: [], pals: [] });
    for (const st of ecoStep.steers) {
      steered.steerDuck(st.id, st.fx, st.fz);
    }
    steered.step(dt, t, { night: 0 });
  }

  const baseDucks = baseline.getDucks();
  const steeredDucks = steered.getDucks();
  const displacements = baseDucks.map((b, i) => Math.hypot(steeredDucks[i].x - b.x, steeredDucks[i].z - b.z));
  const meanDisp = displacements.reduce((sum, v) => sum + v, 0) / displacements.length;

  assert.ok(
    meanDisp >= 0.25,
    `expected mineral steering to displace ducks by >= 0.25m over 10s, got mean=${meanDisp.toFixed(3)}m`
  );
});
