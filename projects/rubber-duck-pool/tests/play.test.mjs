import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld } from '../src/pool/world.js';

test('a picked-up racer can lap again but cannot finish the race', () => {
  const W = createWorld({ seed: 7, ducks: 3, arrivals: false });
  assert.deepEqual(W.ducks[0].stats, { slides: 0, lifts: 0, laps: 0, bestLap: null, lastLap: null, flights: 0, seaTrips: 0, rescued: 0 });
  W.startRace(W.ducks.map(d => d.id));
  assert.equal(W.race.running, true);
  assert.equal(W.events.at(-1).type, 'raceStart');
  const d = W.ducks[0];
  W.step(120); W.hand.grab(d.body); W.hand.throw(d.body, [0,0,0]);
  for (let i = 0; i < 120 * 590 && d.stats.laps === 0; i++) W.step();   // three ducks go round when they come to it
  assert.ok(d.stats.laps > 0, 'the released duck completed a genuine lap');
  assert.ok(W.race.t < 600, 'the lap was before the race timeout');
  assert.ok(W.events.some(e => e.type === 'raceFinish'), 'an eligible duck finished');
  assert.ok(!W.events.some(e => e.type === 'raceFinish' && e.id === d.id));
  assert.deepEqual(W.race.results.find(r => r.id === d.id), { id: d.id, place: null, time: null });
});

import { isleSd } from '../src/pool/island.js';
import { P } from '../src/pool/layout.js';

test('race restart discards prior results', () => {
  const W = createWorld({seed:5, ducks:3, arrivals:false});
  const ids=W.ducks.map(d=>d.id);
  W.startRace(ids); W.step(120); W.hand.grab(W.ducks[0].body);
  W.hand.throw(W.ducks[0].body,[0,0,0]);
  assert.equal(W.startRace(ids.slice(1)),true);
  assert.equal(W.race.t,0); assert.deepEqual(W.race.ids,ids.slice(1));
  assert.ok(W.race.results.every(r=>r.place===null && r.time===null));
});

test('forty ducks record rides and genuine slide-to-slide lap times', () => {
  const W=createWorld({seed:3,ducks:40,arrivals:false}), starts=new Map();
  let laps=0;
  for(let i=0;i<120*240;i++) {
    const before=new Map(W.ducks.map(d=>[d.id,d.state])); W.events.length=0; W.step();
    for(const d of W.ducks) if(d.state==='slide' && before.get(d.id)!=='slide') {
      const e=W.events.find(e=>e.type==='lap'&&e.id===d.id);
      if(e) { assert.ok(Math.abs(e.time-(W.time-1/120-starts.get(d.id)))<1e-7); laps++; }
      starts.set(d.id,W.time-1/120);
    }
  }
  assert.ok(W.ducks.reduce((n,d)=>n+d.stats.slides,0)>20);
  assert.ok(W.ducks.reduce((n,d)=>n+d.stats.lifts,0)>20);
  assert.ok(laps>0); assert.equal(W.ducks.reduce((n,d)=>n+d.stats.laps,0),laps);
});

test('a stranded flyer is collected over water and returned to the pool', () => {
  const W=createWorld({seed:3,ducks:0,arrivals:false}), d=W.addFlyer();
  for(let i=0;i<120*400 && d.state!=='sea';i++) W.step();
  assert.equal(d.state,'sea'); assert.ok(isleSd(d.body.p[0],d.body.p[2])>0);
  assert.ok(W.events.some(e=>e.type==='escaped'&&e.id===d.id));
  const other=W.addFlyer(), at=[-4,P.SEA,10];
  assert.ok(isleSd(at[0],at[2])>0);
  W.floaters.grab(other.body); other.body.ghost=true; other.state='sea'; other.fly={b:at,dir:[0,1]}; other.seaT=0;
  W.step();
  assert.equal(W.sendBoat(),true); assert.equal(W.sendBoat(),false);
  let rode=false, otherRode=false;
  for(let i=0;i<120*200 && W.boat.state!=='moored';i++) {
    W.step(); assert.ok(isleSd(W.boat.p[0],W.boat.p[2])>=0);
    rode ||= W.boat.aboard.includes(d.id); otherRode ||= W.boat.aboard.includes(other.id);
  }
  assert.ok(rode && otherRode); assert.equal(W.boat.state,'moored'); assert.equal(d.state,'float'); assert.equal(other.state,'float');
  assert.ok(P.inMain(d.body.p[0],d.body.p[2])); assert.equal(d.stats.rescued,1);
  assert.equal(other.stats.rescued,1); assert.ok(P.inMain(other.body.p[0],other.body.p[2]));
  assert.ok(W.events.some(e=>e.type==='rescued'&&e.ids.includes(d.id)&&e.ids.includes(other.id)));
});

test('seeded visit returns the bottle before the book records its page', async()=>{
 const {createLogbook}=await import('../src/pool/logbook.js'); const W=createWorld({seed:7,ducks:0,arrivals:false}), book=createLogbook(null);
 W.collectibles.arm(); while(W.time<46 && !W.collectibles.adrift.length) W.step(120);
 const targets=W.collectibles.adrift.map(x=>x.id); assert.equal(targets.length,1); assert.equal(W.sendBoat(),true); assert.equal(book.found('bottle-first'),false);
 let rode=false; for(let i=0;i<120*200 && W.boat.state!=='moored';i++){W.step(); rode ||= W.collectibles.list.find(item=>item.id===targets[0]).state==='aboard'; book.observe(W,W.events.splice(0)); if(W.boat.state!=='moored') assert.ok(targets.every(id=>!book.found(id)));}
 assert.ok(rode); assert.equal(W.boat.state,'moored'); assert.deepEqual(book.pages.filter(p=>p.found).map(p=>p.id),targets);
});

test('seeded visits collect each item through the boat before completion',async()=>{
 const {COLLECTIBLES}=await import('../src/pool/collectibles.js');const {createLogbook}=await import('../src/pool/logbook.js');
 const book=createLogbook(null);
 for(const [i,item] of COLLECTIBLES.entries()){
  const W=createWorld({seed:7,ducks:0,arrivals:false,collected:COLLECTIBLES.filter(x=>x.id!==item.id).map(x=>x.id)});
  W.collectibles.arm(); while(W.time<46 && !W.collectibles.adrift.length) W.step(120); assert.equal(W.collectibles.list[i].state,'adrift');assert.equal(W.sendBoat(),true);
  for(let n=0;n<120*200&&W.boat.state!=='moored';n++){W.step();book.observe(W,W.events.splice(0));}
  assert.equal(W.boat.state,'moored');assert.equal(book.found(item.id),true);assert.equal(book.complete,i===COLLECTIBLES.length-1);
 }
});

test('ocean.update skips write and compute dispatches when t matches the last update', async (t) => {
  const saved = { GPUBufferUsage: globalThis.GPUBufferUsage, GPUTextureUsage: globalThis.GPUTextureUsage };
  globalThis.GPUBufferUsage ??= { UNIFORM: 4, STORAGE: 8, COPY_DST: 16 };
  globalThis.GPUTextureUsage ??= { TEXTURE_BINDING: 2, STORAGE_BINDING: 4, COPY_SRC: 8 };
  t.after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete globalThis[k]; else globalThis[k] = v;
    }
  });
  const { createOcean } = await import('../src/pool/ocean-gpu.js');
  const makeStub = () => {
    let submits = 0, dispatches = 0, writes = 0;
    const noop = () => {};
    const device = {
      pushErrorScope: noop,
      popErrorScope: async () => null,
      createShaderModule: () => ({ getCompilationInfo: async () => ({ messages: [] }) }),
      createComputePipeline: () => ({ getBindGroupLayout: () => ({}) }),
      createBuffer: () => ({}),
      createTexture: () => ({ createView: () => ({}) }),
      createBindGroup: () => ({}),
      queue: {
        writeBuffer: () => { writes++; },
        submit: () => { submits++; },
      },
      createCommandEncoder: () => ({
        beginComputePass: () => ({
          setPipeline: noop,
          setBindGroup: noop,
          dispatchWorkgroups: () => { dispatches++; },
          end: noop,
        }),
        finish: () => ({}),
      }),
    };
    const take = () => {
      const out = { submits, dispatches, writes };
      submits = 0; dispatches = 0; writes = 0;
      return out;
    };
    return { device, take };
  };

  const stub = makeStub();
  const ocean = await createOcean(stub.device);
  stub.take();

  ocean.update(1);
  assert.deepEqual(stub.take(), { submits: 1, dispatches: 12, writes: 1 });
  ocean.update(1);
  assert.deepEqual(stub.take(), { submits: 0, dispatches: 0, writes: 0 });
  ocean.update(1.016);
  assert.deepEqual(stub.take(), { submits: 1, dispatches: 12, writes: 1 });

  const atZero = makeStub();
  const ocean0 = await createOcean(atZero.device);
  atZero.take();
  ocean0.update(0);
  assert.deepEqual(atZero.take(), { submits: 1, dispatches: 12, writes: 1 });
  ocean0.update(0);
  assert.deepEqual(atZero.take(), { submits: 0, dispatches: 0, writes: 0 });
});
