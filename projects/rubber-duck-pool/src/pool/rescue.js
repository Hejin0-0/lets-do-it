// Grid routing keeps every segment over water, round the headlands, the rocks in the shallows and the jetty.
import { isleSd, JETTY } from './island.js';
import { OAR_RATE, PLACEMENTS, SHAPES } from './props.js';
import { P } from './layout.js';
import { oceanAt } from './ocean.js';
import { giftOf, titleOf } from './collectibles.js';

export const MOORING = [JETTY.x1 - .55, P.SEA, JETTY.z + .84];
/** What the boat brought home in events (its 'collected' items and 'rescued' ducks), by name: the items' titles, then
 * the ducks' names; null when it brought nothing home. */
export function broughtHome(events, ducks) {
  const of = type => events.flatMap(e => (e.type === type ? e.ids : []));
  const names = [...of('collected').map(titleOf), ...of('rescued').map(id => ducks.find(d => d.id === id)?.name ?? 'a duck')];
  return names.length ? names : null;
}
const STEP = .4, LIMIT = 50;
const key = (x, z) => `${x},${z}`;
const BEAM = .17;   // half the boat's width
const ROCKS = PLACEMENTS.filter(p => p.at && /^(rock2?|ledge|pebbles)$/.test(p.model) && isleSd(p.at[0], p.at[2]) > -.4).map(p => {
  const [lo, hi] = SHAPES[p.model].bounds;
  return [p.at[0], p.at[2], Math.max(-lo[0], hi[0], -lo[2], hi[2]) * p.scale + BEAM];
});
const jetty = (x, z, more) => x > JETTY.x0 - BEAM - more && x < JETTY.x1 + BEAM + more && Math.abs(z - JETTY.z) < .5 + BEAM + more;
export const openWater = (x, z, more = 0) => isleSd(x, z) >= .04 + more && !jetty(x, z, more) && !ROCKS.some(([rx, rz, r]) => Math.abs(x - rx) < r + more && Math.hypot(x - rx, z - rz) < r + more);
const OARS = .6;   // the room the oars want on each side
const near = (x, z, p) => Math.hypot(x - p[0], z - p[1]) < 1.3;
const roomy = (a, b) => (x, z) => openWater(x, z, near(x, z, a) || near(x, z, b) ? 0 : OARS);
const afloat = (x, z) => isleSd(x, z) >= .04;
// a duck that has drifted in among the rocks is still fetched: when no way there is clear of them, over any water
const route = (a, b) => sail(a, b, roomy(a, b)) ?? sail(a, b, openWater) ?? sail(a, b, afloat);
function sail(a, b, water) {
  const waterLine = (a, b) => {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0]-a[0], b[1]-a[1]) / .1));
    for (let i = 0; i <= n; i++) if (!water(a[0]+(b[0]-a[0])*i/n, a[1]+(b[1]-a[1])*i/n)) return false;
    return true;
  };
  if (!water(...a) || !water(...b)) return null;
  if (waterLine(a,b)) return [b];
  const origin = [Math.round(a[0]/STEP), Math.round(a[1]/STEP)];
  const candidates = [];
  for (let x=-2;x<=2;x++) for (let z=-2;z<=2;z++) { const p=[origin[0]+x,origin[1]+z]; if (waterLine(a,p.map(v=>v*STEP))) candidates.push(p); }
  candidates.sort((u,v)=>Math.hypot(u[0]*STEP-a[0],u[1]*STEP-a[1])-Math.hypot(v[0]*STEP-a[0],v[1]*STEP-a[1]));
  if (!candidates.length) return null;
  const start = candidates[0], end = [Math.round(b[0]/STEP), Math.round(b[1]/STEP)];
  const open = [{ p: start, g: 0, f: 0 }], best = new Map([[key(...start), 0]]), prev = new Map();
  while (open.length) {
    open.sort ( (u,v) => v.f-u.f );
    const {p,g} = open.pop(), k = key(...p);
    if (g !== best.get(k)) continue;
    const here = p.map(v=>v*STEP);
    if (Math.hypot(here[0]-b[0],here[1]-b[1]) < STEP*1.5 && waterLine(here,b)) {
      const path = [b, here]; let cur = k;
      while (prev.has(cur)) { const parent=prev.get(cur); path.push(parent.p.map(v=>v*STEP)); cur=parent.k; }
      path.reverse();
      if (!waterLine(a,path[0])) return null;
      return path;
    }
    for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const q=[p[0]+dx,p[1]+dz], qk=key(...q), dest=q.map(v=>v*STEP);
      if (Math.abs(q[0])>LIMIT || Math.abs(q[1])>LIMIT || !waterLine(here,dest)) continue;
      const ng=g+Math.hypot(dx,dz); if (ng >= (best.get(qk) ?? Infinity)) continue;
      best.set(qk,ng); prev.set(qk,{k,p}); open.push({p:q,g:ng,f:ng+Math.hypot(q[0]-end[0],q[1]-end[1])});
    }
  }
  return null;
}
export const reachable = point => !!sail([MOORING[0], MOORING[2]], point, openWater);

/** give(id, away): what comes of an item brought home (world.js); away: with the player gone. */
export function createRescue(W, dropIn, collectibles, give) {
  const boat = { state: 'moored', p: MOORING.slice(), yaw: .05, aboard: [], row: 0 };   // row: 0 its oars laid in it, 1 rowing
  let path = [], plans = [], targetKind = null;
  const next = () => {
    const plan=plans.shift();
    boat.target=plan.id; targetKind=plan.kind; boat.state=plan.id === null ? 'home' : 'out'; path=plan.path;
  };
  /** Out for all that is adrift; of the two gifts, only for pick (its id), or the first. A pick no longer adrift sends nothing. */
  W.sendBoat = (pick) => {
    if (boat.state !== 'moored') return false;
    const adrift = collectibles.api.adrift;
    if (pick && !adrift.some(item => item.id === pick)) return false;
    const gifts = adrift.filter(item => giftOf(item.id)), one = gifts.find(item => item.id === pick) ?? gifts[0];
    const targets = [
      ...W.ducks.filter(d=>d.state==='sea').map(d=>({id:d.id, kind:'duck', at:[d.body.p[0],d.body.p[2]]})),
      ...adrift.filter(item => !gifts.includes(item) || item === one).map(item=>({id:item.id, kind:'collectible', at:item.at})),
    ].sort((a,b)=>Math.hypot(a.at[0]-boat.p[0],a.at[1]-boat.p[2])-Math.hypot(b.at[0]-boat.p[0],b.at[1]-boat.p[2]));
    if (!targets.length) return false;
    let from=[boat.p[0],boat.p[2]]; const prepared=[];
    for (const target of [...targets, null]) {
      const to=target ? target.at : [MOORING[0],MOORING[2]], leg=route(from,to);
      if (!leg) return false;
      prepared.push({id:target?.id ?? null,kind:target?.kind,path:leg}); from=to;
    }
    if (one) collectibles.letGo(one.id);
    plans=prepared; next(); W.events.push({type:'boatOut'}); return true;
  };
  // at the mooring: the ducks aboard drop into the pool and the items aboard are collected
  const moor = (away = false) => {
    const ids=boat.aboard.slice();
    for (const id of ids) { const d=W.ducks.find(x=>x.id===id); if (d) { d.stats.rescued++; d.body.ghost=false; dropIn(d); } }
    boat.aboard=[]; boat.state='moored'; boat.p=MOORING.slice(); boat.yaw=.05;
    const duckIds=ids.filter(id=>typeof id === 'number');
    const collectedIds=collectibles.returnAboard(ids);
    if (duckIds.length) W.events.push({type:'rescued',ids:duckIds});
    if (collectedIds.length) W.events.push({type:'collected',ids:collectedIds});
    for (const id of collectedIds) give(id,away);
  };
  /** The player leaving with the boat out (home.js): it ends the trip at once, so what it picked up is not lost. */
  W.boatHome = () => { if (boat.state !== 'moored') moor(true); };
  /** Room for the oars: open water on both sides of it. By the jetty and between rocks they are taken in. */
  const wide = () => openWater(boat.p[0], boat.p[2], OARS - .1);
  const step = dt => {
    const oars = boat.state !== 'moored' && wide() ? 1 : 0; boat.row += Math.max(-dt / .9, Math.min(dt / .9, oars - boat.row));
    if (boat.state === 'moored') return;
    if (boat.row > .5 && Math.floor(W.time * OAR_RATE) !== Math.floor((W.time - dt) * OAR_RATE)) W.events.push({type:'stroke',x:boat.p[0],y:P.SEA,z:boat.p[2]});   // the blades go in
    if (path.length) {
      const q=path[0], dx=q[0]-boat.p[0], dz=q[1]-boat.p[2], dist=Math.hypot(dx,dz), move=Math.min(dist,dt);
      if (dist>1e-9) { boat.p[0]+=dx/dist*move; boat.p[2]+=dz/dist*move; const turn=-Math.atan2(dz,dx)-boat.yaw; boat.yaw+=Math.max(-dt*1.8,Math.min(dt*1.8,Math.atan2(Math.sin(turn),Math.cos(turn)))); }
      if (dist<=move+1e-9) path.shift();
    } else if (boat.state === 'out') {
      if (targetKind === 'collectible') { if (collectibles.board(boat.target)) boat.aboard.push(boat.target); }
      else { const d=W.ducks.find(x=>x.id===boat.target && x.state==='sea'); if (d) { d.state='aboard'; boat.aboard.push(d.id); } }
      next();
    } else moor(W.leaving);
    boat.p[1]=P.SEA-.055+oceanAt(boat.p[0],boat.p[2],W.time)[0];   // (props.js: BOAT_DRAFT)
    boat.aboard.forEach((id,i)=>{ const d=W.ducks.find(x=>x.id===id); if (!d) return; const offset=(i-(boat.aboard.length-1)/2)*.15; d.body.p=[boat.p[0]+Math.cos(boat.yaw)*offset,boat.p[1]+.16,boat.p[2]-Math.sin(boat.yaw)*offset]; d.body.q=[0,Math.sin(boat.yaw/2),0,Math.cos(boat.yaw/2)]; });
  };
  return {boat, step};
}
