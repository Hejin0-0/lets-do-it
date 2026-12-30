import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PHOTO_FILTERS,
  createDuckTowerController,
  createLanternFestivalSim,
  createGeyserSim,
  rollGachaCapsule,
} from '../src/sanctuary/spectacle-sim.js';

test('duck 3-tier tower stacks pool ducks deterministically with harmonic sway and disbands cleanly', () => {
  const tower = createDuckTowerController();
  assert.equal(tower.isActive(), false);

  const formed = tower.formStack(['d1', 'd2', 'd3'], 18.0);
  assert.equal(formed.ok, true);
  assert.deepEqual(formed.stack, ['d1', 'd2', 'd3']);
  assert.equal(tower.isActive(), true);

  const offsetsA = tower.sampleOffsets(1.25);
  const offsetsB = tower.sampleOffsets(1.25);
  assert.deepEqual(offsetsA, offsetsB);
  assert.equal(offsetsA.length, 2);
  assert.ok(offsetsA[0].dy > 0.25 && offsetsA[1].dy > offsetsA[0].dy);
  assert.ok(offsetsA[1].scale < offsetsA[0].scale);

  tower.step(20.0);
  assert.equal(tower.isActive(), false);
});

test('sky lantern festival spawns 24 deterministic ascending lanterns and completes full lifecycle', () => {
  const sim = createLanternFestivalSim({ seed: 1968, count: 24 });
  assert.equal(sim.isActive(), false);

  const launched = sim.launch(0);
  assert.equal(launched.ok, true);
  assert.equal(launched.count, 24);
  assert.equal(sim.isActive(), true);

  const y0 = sim.getLanterns().map((l) => l.y);
  sim.step(7.0, 7.0);   // let go one after another, over some four seconds
  const y1 = sim.getLanterns().map((l) => l.y);
  assert.ok(y1.every((y, i) => y > y0[i] + 0.8));

  sim.step(40.0, 47.0);
  assert.equal(sim.isActive(), false);
});

test('thermal water geyser erupts, computes upward launch for nearby ducks, and decays cleanly', () => {
  const geyser = createGeyserSim();
  const ducks = [
    { id: 'near', x: 2.3, z: -1.5, stage: 'upper_pool' },
    { id: 'far', x: 9.5, z: -1.5, stage: 'upper_pool' },
  ];
  const res = geyser.erupt(2.2, -1.6, ducks);
  assert.equal(res.ok, true);
  assert.deepEqual(res.launchedIds, ['near']);
  assert.ok(geyser.getActive().length === 1);

  geyser.step(5.0);
  assert.equal(geyser.getActive().length, 0);
});

test('gacha capsule rolls deterministic rarity tiers and all 5 film filters define valid grading params', () => {
  assert.equal(PHOTO_FILTERS.length, 5);
  for (const f of PHOTO_FILTERS) {
    assert.ok(typeof f.id === 'string' && f.id.length > 0);
    assert.ok(Number.isFinite(f.saturation) && f.saturation > 0);
    assert.ok(Number.isFinite(f.vignette) && f.vignette >= 0);
    assert.equal(f.tint.length, 3);
  }

  const r1 = rollGachaCapsule({ seed: 777, rollIndex: 3, presentDesignIds: ['01-classic'] });
  const r2 = rollGachaCapsule({ seed: 777, rollIndex: 3, presentDesignIds: ['01-classic'] });
  assert.deepEqual(r1, r2);
  assert.ok(['common', 'rare', 'sr', 'mythic'].includes(r1.tier));
  assert.ok(r1.designId && r1.designId !== '01-classic');
  assert.ok(r1.bonusShells >= 5);
});
