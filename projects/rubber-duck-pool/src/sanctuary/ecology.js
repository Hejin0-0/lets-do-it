export const BATH_MINERALS = Object.freeze([
  {
    id: 'yuzu',
    hex: '#f5be42',
    rgbLinear: [0.46, 0.38, 0.16],
    dye: 0.34,   // how far it colours the water: a yuzu bath is all but clear
    durationSec: 45,
    swirlStrength: 0.9,
    attraction: 0.55,
    rarityBoost: 0.12,
  },
  {
    id: 'hinoki',
    hex: '#58c488',
    rgbLinear: [0.025, 0.24, 0.10],
    dye: 0.6,
    durationSec: 45,
    swirlStrength: 0.45,
    attraction: 0.35,
    rarityBoost: 0.10,
  },
  {
    id: 'sakura',
    hex: '#f294b4',
    rgbLinear: [0.56, 0.085, 0.22],
    dye: 0.6,
    durationSec: 45,
    swirlStrength: 0.65,
    attraction: 0.45,
    rarityBoost: 0.16,
  },
  {
    id: 'starlight',
    hex: '#6d82ff',
    rgbLinear: [0.055, 0.095, 0.42],
    dye: 1,
    durationSec: 45,
    swirlStrength: 0.75,
    attraction: 0.50,
    rarityBoost: 0.24,
  },
]);

export function classifyThermalMicroclimate(tempC = 37.6) {
  const t = Number.isFinite(tempC) ? tempC : 37.6;
  if (Math.abs(t - 38.4) < 0.05) {
    return {
      zone: 'resonance',
      tempC: +t.toFixed(1),
      slideSpeedMult: 1.0,
      steamDensity: 0.95,
      palBondMult: 1.25,
      sleepChance: 0.0,
      diveChance: 0.0,
    };
  }
  if (t < 37.0) {
    return {
      zone: 'cool',
      tempC: +t.toFixed(1),
      slideSpeedMult: 1.18,
      steamDensity: 0.35,
      palBondMult: 1.0,
      sleepChance: 0.02,
      diveChance: 0.22,
    };
  }
  if (t <= 38.5) {
    return {
      zone: 'cozy',
      tempC: +t.toFixed(1),
      slideSpeedMult: 1.02,
      steamDensity: 0.68,
      palBondMult: 1.5,
      sleepChance: 0.18,
      diveChance: 0.11,
    };
  }
  return {
    zone: 'steaming',
    tempC: +t.toFixed(1),
    slideSpeedMult: 0.92,
    steamDensity: 1.28,
    palBondMult: 1.35,
    sleepChance: 0.26,
    diveChance: 0.05,
  };
}

function createRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const UPPER_WEIR_X = -0.82;
const UPPER_WEIR_Z = 2.55;

export function createSanctuaryEcology({ seed = 1968 } = {}) {
  const rng = createRng(seed);
  let activeMineral = null;
  let mineralRemaining = 0;
  let mineralOrigin = { x: 2.2, z: -1.5 };
  let aiAccum = 0;
  let heldSteers = [];
  let racesCompleted = 0;
  let bestRaceSec = null;
  let strikesScored = 0;
  let pearlsFound = 0;
  let infusionsUsed = 0;

  const slideRacers = new Map();
  let bowlingShot = null;

  function infuseMineral(mineralId, x = 2.2, z = -1.5) {
    const spec = BATH_MINERALS.find((m) => m.id === mineralId);
    if (!spec) return { ok: false, mineral: null };
    activeMineral = spec;
    mineralRemaining = spec.durationSec;
    mineralOrigin = { x, z };
    infusionsUsed += 1;
    return { ok: true, mineral: spec, x, z };
  }

  function onSlideEntry(duckId, name, time) {
    if (!duckId) return null;
    slideRacers.set(duckId, { id: duckId, name: name || duckId, startTime: time });
    // Prune stale racers (> 12s)
    for (const [k, r] of slideRacers.entries()) {
      if (time - r.startTime > 12.0) slideRacers.delete(k);
    }
    return { activeRacers: slideRacers.size };
  }

  function onGrottoSplash(duckId, name, time) {
    const rec = slideRacers.get(duckId);
    if (!rec) return null;
    const racersCount = slideRacers.size;
    slideRacers.delete(duckId);
    const durationSec = Math.max(0.4, +(time - rec.startTime).toFixed(2));
    if (racersCount >= 2) {
      racesCompleted += 1;
      if (bestRaceSec === null || durationSec < bestRaceSec) {
        bestRaceSec = durationSec;
      }
      return {
        raceFinished: true,
        winnerId: duckId,
        winnerName: name || rec.name,
        durationSec,
        racersCount,
        rewardShells: 6 + Math.min(6, (racersCount - 2) * 2),
        bestRaceSec,
      };
    }
    return { raceFinished: false, winnerId: duckId, durationSec, racersCount };
  }

  function beginBowlingShot(duckId, time) {
    if (!duckId) return;
    bowlingShot = {
      strikerId: duckId,
      startTime: time,
      hitIds: new Set(),
      struck: false,
    };
  }

  function recordBowlingHit(idA, idB, time) {
    if (!bowlingShot || bowlingShot.struck) return null;
    if (time - bowlingShot.startTime > 2.6) {
      bowlingShot = null;
      return null;
    }
    const s = bowlingShot.strikerId;
    let pin = null;
    if (idA === s && idB !== s) pin = idB;
    else if (idB === s && idA !== s) pin = idA;
    else if (bowlingShot.hitIds.has(idA) && !bowlingShot.hitIds.has(idB) && idB !== s) pin = idB;
    else if (bowlingShot.hitIds.has(idB) && !bowlingShot.hitIds.has(idA) && idA !== s) pin = idA;

    if (!pin) return null;
    bowlingShot.hitIds.add(pin);
    if (bowlingShot.hitIds.size >= 3) {
      bowlingShot.struck = true;
      strikesScored += 1;
      return {
        strike: true,
        strikerId: s,
        pinsHit: bowlingShot.hitIds.size,
        rewardShells: 8,
      };
    }
    return null;
  }

  function step(dt, { time = 0, tempC = 37.6, night = 0.4, ducks = [], yuzus = [], pals = [] } = {}) {
    const stepDt = Math.max(0, Number(dt) || 0);
    if (activeMineral && mineralRemaining > 0) {
      mineralRemaining = Math.max(0, mineralRemaining - stepDt);
      if (mineralRemaining <= 0) {
        activeMineral = null;
      }
    }

    const microclimate = classifyThermalMicroclimate(tempC);
    const mineralStrength = activeMineral
      ? Math.min(1, mineralRemaining / Math.min(8, activeMineral.durationSec))
      : 0;

    const poseTriggers = [];
    const pearlFinds = [];

    aiAccum += stepDt;
    if (aiAccum >= 0.55) {
      aiAccum = 0;
      const nextSteers = [];
      if (ducks.length > 0) {
        const byId = new Map(ducks.map((d) => [d.id, d]));

        for (let i = 0; i < ducks.length; i++) {
          const d = ducks[i];
          if (!d || d.stage !== 'upper_pool') continue;

          if (yuzus.length > 0) {
            let bestY = null;
            let bestD = 3.8;
            for (let j = 0; j < yuzus.length; j++) {
              const dist = Math.hypot(yuzus[j].x - d.x, yuzus[j].z - d.z);
              if (dist < bestD && dist > 0.32) {
                bestD = dist;
                bestY = yuzus[j];
              }
            }
            if (bestY) {
              const dx = bestY.x - d.x;
              const dz = bestY.z - d.z;
              const inv = 1 / Math.max(0.1, bestD);
              nextSteers.push({ id: d.id, fx: dx * inv * 0.52, fz: dz * inv * 0.52, intent: 'yuzu_chase' });
              continue;
            }
          }

          if (activeMineral && mineralStrength > 0.15) {
            const dx = mineralOrigin.x - d.x;
            const dz = mineralOrigin.z - d.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.65 && dist < 5.5) {
              const inv = 1 / dist;
              const pull = activeMineral.attraction * 0.35;
              const tang = activeMineral.swirlStrength * 0.30;
              nextSteers.push({
                id: d.id,
                fx: (dx * inv) * pull + (-dz * inv) * tang,
                fz: (dz * inv) * pull + (dx * inv) * tang,
                intent: 'mineral_swirl',
              });
            }
          }

          const pal = pals.find((p) => p.a === d.id || p.b === d.id);
          if (pal) {
            const other = byId.get(pal.a === d.id ? pal.b : pal.a);
            if (other && other.stage === 'upper_pool') {
              const dx = other.x - d.x;
              const dz = other.z - d.z;
              const dist = Math.hypot(dx, dz);
              if (dist > 0.85 && dist < 4.4) {
                nextSteers.push({
                  id: d.id,
                  fx: (dx / dist) * 0.36,
                  fz: (dz / dist) * 0.36,
                  intent: 'pal_flock',
                });
              }
            }
          }

          if (microclimate.zone === 'cool' && d.trait === 'fast') {
            const dx = UPPER_WEIR_X - d.x;
            const dz = UPPER_WEIR_Z - d.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 0.7 && dist < 5.0) {
              nextSteers.push({ id: d.id, fx: (dx / dist) * 0.38, fz: (dz / dist) * 0.38, intent: 'slide_rush' });
            }
          }
        }

        const upperDucks = ducks.filter((d) => d && d.stage === 'upper_pool');
        if (upperDucks.length > 0 && microclimate.zone !== 'resonance') {
          const pick = upperDucks[Math.floor(rng() * upperDucks.length)];
          const roll = rng();
          if (roll < microclimate.diveChance * 0.45) {
            poseTriggers.push({ duckId: pick.id, pose: 'dive', duration: 1.55 });
            if (rng() < 0.28) {
              pearlsFound += 1;
              pearlFinds.push({ duckId: pick.id, x: pick.x, z: pick.z, shells: 2 });
            }
          } else if (roll < microclimate.diveChance * 0.45 + (microclimate.sleepChance + night * 0.14) * 0.35) {
            poseTriggers.push({ duckId: pick.id, pose: 'sleep', duration: 5.5 });
          } else if (activeMineral?.id === 'sakura' && roll > 0.84) {
            poseTriggers.push({ duckId: pick.id, pose: 'happy_splash', duration: 1.1 });
          }
        }
      }
      heldSteers = nextSteers;
    }

    const upperIds = ducks.length > 0
      ? new Set(ducks.filter((d) => d && d.stage === 'upper_pool').map((d) => d.id))
      : null;
    const steers = upperIds ? heldSteers.filter((st) => upperIds.has(st.id)) : [];

    return {
      microclimate,
      activeMineral,
      mineralTint: activeMineral ? activeMineral.rgbLinear : [0.0, 0.0, 0.0],
      mineralStrength,
      steers,
      poseTriggers,
      pearlFinds,
    };
  }

  function getState() {
    return {
      activeMineral: activeMineral ? activeMineral.id : null,
      mineralRemaining: +mineralRemaining.toFixed(1),
      mineralStrength: activeMineral ? +(Math.min(1, mineralRemaining / Math.min(8, activeMineral.durationSec))).toFixed(3) : 0,
      racesCompleted,
      bestRaceSec,
      strikesScored,
      pearlsFound,
      infusionsUsed,
      activeSlideRacers: slideRacers.size,
    };
  }

  return {
    infuseMineral,
    onSlideEntry,
    onGrottoSplash,
    beginBowlingShot,
    recordBowlingHit,
    step,
    getState,
  };
}
