// Every page found: a visit then sets a bottle and a hat adrift, and the boat brings one of them home.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLLECTIBLE_VIEW_CONE, createWorld, inSight } from '../src/pool/world.js';
import { COLLECTIBLES, GIFTS, giftOf } from '../src/pool/collectibles.js';
import { ANSWERS } from '../src/pool/house.js';
import { DESIGNS, HATS, wearable } from '../src/pool/ducks.js';
import { createLogbook } from '../src/pool/logbook.js';
import { startVisit } from '../src/pool/home.js';
import { SEA_VIEW_OCCLUDERS } from '../src/pool/props.js';
import { seatEye, seatLook } from '../src/pool/lid.js';
import { P } from '../src/pool/layout.js';

const FULL = COLLECTIBLES.map((c) => c.id), RARE = DESIGNS.map((d, i) => i).filter((i) => DESIGNS[i].unexpected);
const world = (o = {}) => createWorld({ seed: 5, visit: 3, ducks: 5, arrivals: false, collected: FULL, ...o });
const still = { ducks: [], time: 0, day: { hour: 15 } }, fullBook = () => { const book = createLogbook(null); book.observe(still, [{ type: 'collected', ids: FULL }]); return book; };
const adrift = (W, kind) => W.collectibles.adrift.find((c) => c.kind === kind);
/** Sits down in W, and the clock goes on till the two are there. */
const sat = (W, view) => { W.collectibles.arm(view); W.time += 46; W.step(); return W; };
const trip = (W, id) => { assert.equal(W.sendBoat(id), true); for (let s = 0; s < 400 && W.boat.state !== 'moored'; s++) W.step(120); assert.equal(W.boat.state, 'moored'); };
const send = (W, kind) => { const { id } = adrift(W, kind); trip(W, id); return giftOf(id); };

test('with every page found a visit sets a bottle and a hat adrift; before that, one find', () => {
  const W = sat(world());
  assert.deepEqual(W.collectibles.adrift.map((c) => c.kind).sort(), ['hat', 'reply']);
  const early = sat(world({ collected: FULL.slice(1) }));
  assert.deepEqual(early.collectibles.adrift.map((c) => c.id), [FULL[0]]);
});

test('in any window the two lie in the chair\'s view, in open water, to either side of each other', () => {
  const occluders = SEA_VIEW_OCCLUDERS, [ex, , ez] = P.SEATS[1].eye, W = world({ ducks: 1 }), seen = new Set(); let visit = 0;
  for (const aspect of [0.4, 390 / 844, 0.6, 0.75, 1, 1440 / 860, 2.4]) for (let i = 0; i < 12; i++) {
    const eye = seatEye(1, aspect), at = seatLook(1, aspect), az = Math.atan2(at[0] - eye[0], at[2] - eye[2]), half = Math.min(COLLECTIBLE_VIEW_CONE, Math.atan(aspect * Math.tan((17 * Math.PI) / 180)) - 0.03);
    W.reset({ visit: ++visit }); sat(W, { az, half, occluders });
    const two = W.collectibles.adrift, ways = two.map((c) => Math.atan2(c.at[0] - ex, c.at[1] - ez));
    assert.equal(two.length, 2);
    for (const [i, c] of two.entries()) { assert.ok(Math.abs(ways[i] - az) <= half + 1e-9 && inSight(c.at, occluders), `${c.id} at aspect ${aspect}, visit ${visit}`); seen.add(c.id); }
    assert.ok(Math.abs(ways[0] - ways[1]) >= 0.59 * half, `apart at aspect ${aspect}, visit ${visit}`);
  }
  assert.equal(seen.size, GIFTS.length, 'every kind and every hat comes on some visit');
});

test('the boat fetches the one that is asked for; the other drifts out, smaller and smaller, and is gone', () => {
  for (const kind of ['hat', 'reply']) {
    const W = sat(world()), asked = adrift(W, kind).id, other = W.collectibles.adrift.find((c) => c.kind !== kind), off = () => W.collectibles.list.find((c) => c.id === other.id);
    assert.equal(W.sendBoat(asked), true);
    let last = off(), way = 0;
    for (let s = 0; s < 120 * 200 && off().at; s++) {
      W.step(); const now = off(); if (!now.at) break;
      const step = Math.hypot(now.at[0] - last.at[0], now.at[1] - last.at[1]); assert.ok(step < 0.005, `it jumped ${step}`); assert.ok(now.size <= last.size);
      way += step; last = now;
    }
    assert.equal(off().state, 'gone'); assert.ok(way > 25 && last.size < 0.02, `went ${way}, left at size ${last.size}`);
    assert.deepEqual([W.boat.state, W.collectibles.list.find((c) => c.id === asked).state], ['moored', 'collected']);
    assert.equal(W.sendBoat(), false);
  }
});

test('the hat lands on a duck that wears none, with its voice, and is in the book', () => {
  const book = fullBook(), W = sat(world()), bare = W.ducks.filter((d) => !d.hat).map((d) => d.id); W.events.length = 0;
  const { of } = send(W, 'hat'); W.step(120 * 3); const worn = W.ducks.filter((d) => d.hat === of);
  assert.equal(worn.length, 1); assert.ok(bare.includes(worn[0].id));
  assert.deepEqual(W.events.filter((e) => e.type === 'gifted').map((e) => e.id), [worn[0].id]); assert.ok(W.events.some((e) => e.type === 'voice' && e.id === worn[0].id));
  assert.equal(book.hats.find((h) => h.index === of).worn, false);
  book.observe(still, W.events); assert.equal(book.hats.find((h) => h.index === of).worn, true);
  const crested = DESIGNS.findIndex((d) => d.crest);
  for (let visit = 0; visit < 12; visit++) {
    const W = world({ ducks: 1, visit }); Object.assign(W.ducks[0], { colour: crested, hat: 0 });
    assert.equal(wearable(crested, giftOf(adrift(sat(W), 'hat').id).of), giftOf(adrift(W, 'hat').id).of, 'one that somebody here can wear');
  }
  const none = sat(world({ ducks: 1 })); for (const d of none.ducks) d.hat = HATS.length - 1;
  const late = send(none, 'hat').of; none.step(120 * 3); assert.ok(!none.ducks.some((d) => d.hat === late));
  none.events.length = 0; none.ducks[0].hat = 0; none.step(120 * 5); assert.equal(none.ducks[0].hat, late, 'with no bare head it waits for the first');
  assert.equal(none.events.filter((e) => e.type === 'gifted').length, 1);
});

test('what was set adrift from the pool house comes back as the bottle, on this visit or a later one, till it is fetched', () => {
  for (const kind of Object.keys(ANSWERS)) {
    const W = world({ ducks: 2, house: { shelf: [['gem', kind]], owed: 0 } }), book = fullBook();
    assert.equal(W.house.launch(0), true); if (kind === 'shell') W.step(120 * 50);
    assert.ok(!W.ducks.some((d) => RARE.includes(d.colour)), 'no duck by itself: the sea brings it'); assert.equal(W.house.saved().owed, kind);
    sat(W); assert.equal(adrift(W, 'reply').id, `reply-${kind}`); send(W, 'hat');
    startVisit(W, book, 9); sat(W); assert.equal(adrift(W, 'reply').id, `reply-${kind}`, 'the hat was chosen: it comes again'); W.events.length = 0;
    send(W, 'reply'); const came = W.ducks.filter((d) => ANSWERS[kind].includes(d.colour));
    assert.equal(came.length, 1); assert.equal(W.events.find((e) => e.type === 'gifted').id, came[0].id); assert.deepEqual(W.house.saved(), { shelf: [], owed: 0 });
  }
});

test('with those ducks here, or the player gone, the bottle stands on the shelf; with no room there it stays owed', () => {
  const house = (shelf) => ({ shelf, owed: 'gem' }), all = (W) => { RARE.forEach((i, k) => { W.ducks[k].colour = i; }); return W; };
  const here = all(sat(world({ house: house([['shell']]) }))); send(here, 'reply'); assert.deepEqual(here.house.saved(), { shelf: [['shell'], ['gem']], owed: 0 });
  for (const owed of ['gem', 0]) {
    const full = Array.from({ length: 40 }, () => ['shell']), crowded = all(sat(world({ house: { shelf: full, owed } }))), kept = crowded.house.saved().shelf.length, kind = giftOf(adrift(crowded, 'reply').id).of;
    send(crowded, 'reply'); assert.equal(crowded.house.saved().shelf.length, kept); assert.equal(crowded.house.saved().owed, kind);
  }
});

test('the player leaving in mid trip: what is aboard is kept once, what is not is as if never sent for', () => {
  const book = fullBook(), W = sat(world({ house: { shelf: [], owed: 'star' } })), { id } = adrift(W, 'reply');
  W.sendBoat(id); W.step(120); assert.deepEqual(startVisit(W, book, 4), []); assert.deepEqual(W.house.saved(), { shelf: [], owed: 'star' });
  sat(W); W.sendBoat('reply-star'); while (!W.boat.aboard.length) W.step();
  assert.deepEqual(startVisit(W, book, 6), ['reply-star']); assert.deepEqual(W.house.saved(), { shelf: [['star']], owed: 0 });
  sat(W); const hat = adrift(W, 'hat').id; W.sendBoat(hat); while (!W.boat.aboard.length) W.step();
  assert.deepEqual(startVisit(W, book, 7), [hat]); assert.equal(book.hats.find((h) => h.index === giftOf(hat).of).worn, true);
  assert.deepEqual(W.house.saved().shelf, [['star']]); assert.equal(book.complete, true); assert.equal(book.pages.filter((p) => p.found).length, FULL.length);
});

test('a bottle that lands while the screen darkens after Go home goes to the shelf, not to a duck that is about to go', () => {
  const W = sat(world({ house: { shelf: [], owed: 'fruit' } })); W.leaving = true; send(W, 'reply');
  assert.deepEqual(W.house.saved(), { shelf: [['fruit']], owed: 0 }); assert.ok(!W.ducks.some((d) => RARE.includes(d.colour)));
  W.reset({ visit: 4 }); assert.equal(W.leaving, false);
});

test('a gift that has gone sends no boat, not even for the other', () => {
  const W = sat(world()), hat = adrift(W, 'hat').id; send(W, 'reply'); assert.equal(W.sendBoat(hat), false); assert.equal(W.boat.state, 'moored');
  const two = sat(world({ visit: 9 })), gone = GIFTS.find((g) => !two.collectibles.adrift.some((c) => c.id === g.id)).id; assert.equal(two.sendBoat(gone), false); assert.equal(two.collectibles.adrift.length, 2);
});

test('a save from before still loads: a reply owed, of no kind named, comes as a bottle of some kind', () => {
  const W = sat(world({ house: { shelf: [['shell', 'gem']], owed: 1 } })); assert.deepEqual(W.house.saved(), { shelf: [['shell', 'gem']], owed: 1 });
  send(W, 'reply'); assert.equal(W.house.saved().owed, 0); assert.equal(W.ducks.filter((d) => RARE.includes(d.colour)).length, 1);
  const early = createWorld({ seed: 5, visit: 3, ducks: 8, arrivals: false, house: { shelf: [], owed: 'gem' } });
  early.step(120 * 30); assert.equal(early.ducks.filter((d) => RARE.includes(d.colour)).length, 1, 'before the book is full the reply comes by itself, as ever');
});

test('no duck comes by itself in what the sea has yet to bring', () => {
  const W = createWorld({ seed: 8, visit: 3, ducks: 4, collected: FULL }); sat(W);
  const { of: kind } = giftOf(adrift(W, 'reply').id), { of: hat } = giftOf(adrift(W, 'hat').id), before = W.ducks.length;
  for (let i = 0; i < 12; i++) { W.arriveT = 0; W.step(30); }
  assert.ok(W.ducks.length > before); assert.ok(!W.ducks.some((d) => ANSWERS[kind].includes(d.colour) || d.hat === hat));
});

test('a press on a gift finds it; a find is not pressed', () => {
  const W = sat(world()), [ex, ey, ez] = P.SEATS[1].eye, ray = ({ at }) => { const d = [at[0] - ex, P.SEA + 0.15 - ey, at[1] - ez], l = Math.hypot(...d); return d.map((v) => v / l); };
  for (const c of W.collectibles.adrift) { const hit = W.pick([ex, ey, ez], ray(c)); assert.deepEqual([hit?.kind, hit?.id], ['gift', c.id]); }
  const early = sat(world({ collected: FULL.slice(1) })); assert.notEqual(early.pick([ex, ey, ez], ray(early.collectibles.adrift[0]))?.kind, 'gift');
});
