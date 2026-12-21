import { installSwans } from './sculpture.js';
import { box, group, panel, piece, rod } from './kit.js';
import { spa, bath, clerestory } from './plan.js';
import { vessel } from './masonry.js';
import { wall } from './building.js';
import {
  PALETTE,
  artNouveauPlaque,
  ashlarCladding,
  cofferedArch,
  cofferedCove,
  curvedShellGeo,
  curvedSunburstNiche,
  dadoWainscot,
  engagedPilaster,
  entablatureCornice,
  insetSunburstDoor,
  oculusRibs,
  sconceLamp,
  sculptedColumn,
  sculptedMedallion,
  sweptArchGeo,
} from './ornament.js';

const onyx = 0x28403d;
const quarter = Math.PI / 2;
const posts = [-72, -77, -82, -87];

function aisleVault(face, side, span) {
  const mid = (spa.start + spa.end) / 2;
  const vault = group(face, 0, 5.9, 1.09, quarter);
  piece(vault, sweptArchGeo(1.12, 1.45, span, 0.14, 10, 0), PALETTE.cream, 'stone');
  for (const z of posts) {
    const x = side * (z - mid);
    const rib = group(face, x, 4.34, 1.095, quarter);
    piece(rib, sweptArchGeo(0.995, 1.65, 0.34, 0.22, 10, 0), PALETTE.creamMid, 'stone');
    piece(rib, sweptArchGeo(0.99, 1.645, 0.2, 0.03, 10, 0), PALETTE.verdigris, 'marble');
    for (const s of [-1, 1]) {
      piece(rib, sweptArchGeo(0.985, 1.64, 0.04, 0.04, 10, s * 0.165), PALETTE.gold, 'brass');
    }
  }
}

function galleryWall(face, span) {
  ashlarCladding(face, 0, spa.height / 2, -0.14, span, spa.height, 0.28, 12, 16);
  for (const y of [4.26, 4.46]) {
    box(face, 0, y, 0.055, span, 0.095, 0.11, PALETTE.creamMid, 'stone');
    box(face, 0, y, 0.115, span, 0.026, 0.032, PALETTE.gold, 'brass');
  }
}

function wallBayArch(face, bx, rx, ry, z = 0) {
  const m = piece(face, sweptArchGeo(rx, ry, 0.09, 0.11, 12, z + 0.045), PALETTE.creamMid, 'stone');
  m.position.set(bx, 4.34, 0);
  const g = piece(face, sweptArchGeo(rx - 0.015, ry - 0.015, 0.045, 0.032, 12, z + 0.088), PALETTE.gold, 'brass');
  g.position.set(bx, 4.34, 0);
}

function arcade(parent, use, side) {
  const mid = (spa.start + spa.end) / 2;
  const span = spa.start - spa.end;
  const face = group(parent, side * spa.half, 0, mid, -side * quarter);
  const openings = [];
  galleryWall(face, span);
  aisleVault(face, side, span);

  for (const [i, z] of posts.entries()) {
    const x = side * (z - mid);
    sculptedColumn(group(face, x, 0, 2.45), use, 'column-' + side + '-' + i);
    openings.push(engagedPilaster(face, x, 0, 0.78, 0.15, 4.34));
    sconceLamp(face, use, x, 'sconce-' + (side < 0 ? 'west-' : 'east-') + i);
    sculptedMedallion(group(face, x, 0, 2.81), use, 'capital-' + side + '-' + i, 6.84, 0.3);
    sculptedMedallion(group(face, x, 0, 2.09, Math.PI), null, null, 6.84, 0.28);

    if (!i) continue;
    const bx = x + side * 2.5;
    cofferedArch(group(face, bx, 0, 2.45), {
      bayWidth: 5.0,
      spring: 4.34,
      rx: 2.18,
      ry: 2.18,
      yTop: 7.36,
      depth: 0.74,
      coffers: 7,
    });
    wallBayArch(face, bx, 2.05, 1.55);

    if (i === 1 || i === 3) {
      openings.push(insetSunburstDoor(face, bx, 0.02, 2.15, 3.91, use, 'rosette-' + side + '-' + i));
    } else {
      curvedSunburstNiche(face, {
        x: bx,
        y: 1.3,
        z: 0.02,
        width: 2.1,
        height: 2.63,
        rays: 13,
        use,
        rosetteId: 'rosette-' + side + '-' + i,
        rosetteY: 1.58,
        rosetteR: 0.36,
      });
    }
    for (const s of [-1, 1]) {
      artNouveauPlaque(face, bx + s * 1.72, 2.52, 0.02, 0.78, 1.65);
    }
  }

  cofferedArch(group(face, -9 * side, 0, 2.45), {
    bayWidth: 4.0,
    spring: 4.34,
    rx: 1.62,
    ry: 2.0,
    yTop: 7.36,
    depth: 0.74,
    coffers: 5,
  });
  wallBayArch(face, -9 * side, 1.45, 1.35);
  artNouveauPlaque(face, -9 * side, 2.6, 0.02, 1.24, 2.15);

  cofferedArch(group(face, 9.5 * side, 0, 2.45), {
    bayWidth: 3.0,
    spring: 4.34,
    rx: 1.15,
    ry: 1.75,
    yTop: 7.36,
    depth: 0.74,
    coffers: 5,
  });
  wallBayArch(face, 9.5 * side, 1.05, 1.15);
  artNouveauPlaque(face, 9.5 * side, 2.6, 0.02, 1.08, 2.05);

  dadoWainscot(face, -span / 2, span / 2, 0, openings);
  entablatureCornice(face, span, 2.75);
  cofferedCove(face, {
    botW: 20.08,
    topW: 16.5,
    innerW: 16.0,
    yBot: 7.72,
    yTop: 8.74,
    zBot: 2.82,
    zTop: 3.58,
    coffers: 10,
  });
}

function apse(parent, use) {
  const gable = wall(parent, spa, spa.end, []);
  const surround = group(gable, 0, 0, 0.4);
  const backing = box(surround, 0, 2, 0, 6.53, 4, 0.32, onyx, 'marble');
  use({ id: 'marble-screen', root: backing, kind: 'inspect', solid: [backing.scale.x, backing.scale.z] });

  for (const s of [-1, 1]) {
    box(surround, s * 1.72, 2.0, 0.175, 0.22, 3.92, 0.05, PALETTE.doorDark, 'marble');
    box(surround, s * 3.06, 2.0, 0.175, 0.24, 3.92, 0.05, PALETTE.doorDark, 'marble');
    box(surround, s * 1.72, 2.0, 0.205, 0.045, 3.84, 0.025, PALETTE.gold, 'brass');
  }
  for (const y of [0.34, 1.08, 3.96]) {
    box(surround, 0, y, 0.18, 6.5, 0.055, 0.06, PALETTE.gold, 'brass');
  }
  box(surround, 0, 4.02, 0.18, 6.62, 0.12, 0.18, PALETTE.creamMid, 'stone');

  const shell = piece(surround, curvedShellGeo(3.24, 3.24, 0.22, 18, 4, 0.34), PALETTE.verdigris, 'marble');
  shell.position.set(0, 4.0, 0.16);
  const innerHood = piece(surround, curvedShellGeo(1.12, 1.12, 0.14, 12, 3, 0.0), PALETTE.doorDark, 'marble');
  innerHood.position.set(0, 4.0, -0.02);
  for (const [rad, zOff, th] of [[1.08, 0.03, 0.042], [1.24, 0.04, 0.034], [3.16, 0.18, 0.048], [3.3, 0.18, 0.042]]) {
    const r = piece(surround, sweptArchGeo(rad, rad, 0.06, th, 14, zOff), PALETTE.gold, 'brass');
    r.position.y = 4.0;
  }
  for (let i = 1; i < 25; i++) {
    const a = (Math.PI * i) / 25;
    const c = Math.cos(a), s = Math.sin(a);
    rod(surround, [c * 1.14, 4.0 + s * 1.14, -0.04], [c * 3.16, 4.0 + s * 3.16, 0.155], 0.024, PALETTE.goldBright, 'brass', 6);
  }

  cofferedArch(group(surround, 0, 0, 0.25), {
    bayWidth: 7.34,
    spring: 4.34,
    rx: 3.32,
    ry: 2.86,
    yTop: 7.72,
    depth: 0.62,
    coffers: 9,
    backTrim: false,
  });

  for (const side of [-1, 1]) {
    ashlarCladding(gable, side * 6.13, spa.height / 2, 0.27, 5.74, spa.height, 0.06, 12, 5);
    sculptedColumn(group(surround, side * 3.67, 0, 0.25), use, 'apse-' + side);
    sconceLamp(surround, use, side * 2.66, side === 1 ? 'sconce-right' : 'sconce-left');
    const shaft = engagedPilaster(gable, side * 6.55, 0.3, 0.82, 0.18, 4.34);
    dadoWainscot(gable, side * 3.36, side * spa.half, 0.3, [shaft]);

    cofferedArch(group(surround, side * 5.11, 0, 0.25), {
      bayWidth: 2.88,
      spring: 4.34,
      rx: 1.15,
      ry: 1.95,
      yTop: 7.72,
      depth: 0.66,
      coffers: 5,
      backTrim: false,
    });
    sculptedMedallion(group(surround, side * 3.67, 0, 0.56), null, null, 6.92, 0.28);

    curvedSunburstNiche(gable, {
      x: side * 5.08,
      y: 1.3,
      z: 0.3,
      width: 1.9,
      height: 3.24,
      rays: 11,
      use,
      rosetteId: 'roundel-' + side,
      rosetteY: 2.33,
      rosetteR: 0.38,
    });

    artNouveauPlaque(gable, side * 7.77, 2.65, 0.3, 1.18, 2.1);
    wallBayArch(gable, side * 7.77, 1.0, 1.25, 0.3);
  }

  entablatureCornice(gable, 12.36, 0.8);
  cofferedCove(gable, {
    botW: 12.36,
    topW: 10.84,
    innerW: 10.4,
    yBot: 7.72,
    yTop: 8.74,
    zBot: 0.96,
    zTop: 2.75,
    coffers: 8,
  });
}

function reverseWall(parent) {
  const south = group(parent, 0, 0, spa.start, Math.PI);
  ashlarCladding(south, 0, (spa.height + 3.02) / 2, 0.25, 3.12, spa.height - 3.02, 0.06, 7, 3);

  box(south, 0, 3.14, 0.33, 4.18, 0.22, 0.18, PALETTE.creamMid, 'stone');
  box(south, 0, 3.29, 0.36, 4.3, 0.085, 0.16, PALETTE.verdigris, 'marble');
  box(south, 0, 3.37, 0.42, 4.36, 0.045, 0.07, PALETTE.gold, 'brass');

  const tymp = group(south, 0, 3.4, 0.38);
  piece(tymp, curvedShellGeo(1.92, 1.92, 0.095, 14, 3, 0.18), PALETTE.verdigris, 'marble');
  for (const [rad, col, th] of [[1.9, PALETTE.gold, 0.045], [1.96, PALETTE.creamMid, 0.11], [2.08, PALETTE.gold, 0.04]]) {
    piece(tymp, sweptArchGeo(rad, rad, 0.08, th, 14, 0.02), col, col === PALETTE.gold ? 'brass' : 'stone');
  }
  for (let i = 1; i < 17; i++) {
    const a = (Math.PI * i) / 17;
    const c = Math.cos(a), s = Math.sin(a);
    rod(tymp, [c * 0.36, s * 0.36, -0.08], [c * 1.88, s * 1.88, 0.015], 0.024, PALETTE.goldBright, 'brass', 6);
  }
  sculptedMedallion(group(tymp, 0, 0, -0.02), null, null, 0.12, 0.26);

  cofferedArch(group(south, 0, 0, 0.46), {
    bayWidth: 7.34,
    spring: 4.34,
    rx: 3.32,
    ry: 2.86,
    yTop: 7.72,
    depth: 0.48,
    coffers: 9,
    backTrim: false,
  });

  for (const side of [-1, 1]) {
    ashlarCladding(south, side * 5.28, spa.height / 2, 0.25, 7.44, spa.height, 0.06, 12, 6);
    const jamb = engagedPilaster(south, side * 1.84, 0.28, 0.44, 0.1, 3.04);
    dadoWainscot(south, jamb[side > 0 ? 1 : 0], side * spa.half, 0.28, [
      engagedPilaster(south, side * 3.67, 0.28, 0.78, 0.11, 4.34),
      engagedPilaster(south, side * 6.55, 0.28, 0.78, 0.11, 4.34),
    ]);

    cofferedArch(group(south, side * 5.11, 0, 0.46), {
      bayWidth: 2.88,
      spring: 4.34,
      rx: 1.15,
      ry: 1.95,
      yTop: 7.72,
      depth: 0.44,
      coffers: 5,
      backTrim: false,
    });
    sculptedMedallion(group(south, side * 3.67, 0, 0.71), null, null, 6.92, 0.28);

    curvedSunburstNiche(south, {
      x: side * 5.11,
      y: 1.3,
      z: 0.28,
      width: 1.84,
      height: 3.19,
      rays: 11,
    });

    artNouveauPlaque(south, side * 7.77, 2.6, 0.28, 1.18, 2.05);
    wallBayArch(south, side * 7.77, 1.0, 1.25, 0.28);
  }

  box(south, 0, 7.54, 0.72, 12.36, 0.36, 0.48, PALETTE.creamMid, 'stone');
  entablatureCornice(south, 12.36, 0.8);
  cofferedCove(south, {
    botW: 12.36,
    topW: 10.84,
    innerW: 10.4,
    yBot: 7.72,
    yTop: 8.74,
    zBot: 0.96,
    zTop: 2.75,
    coffers: 8,
  });
}

export function glassBaths(parent, use, sculpture) {
  vessel(parent, use, spa, bath);
  apse(parent, use);
  reverseWall(parent);
  const mid = (spa.end + spa.start) / 2;
  const span = spa.start - spa.end;
  for (const side of [-1, 1]) {
    arcade(parent, use, side);
    box(parent, side * 7.55, spa.height, mid, 3.2, 0.24, span, PALETTE.creamMid, 'stone');
  }
  oculusRibs(parent, mid, spa.height - 0.06);
  const rose = panel(parent, 0, spa.height, mid, clerestory.width, span, null, 0, 'rose');
  rose.rotation.x = Math.PI / 2;
  use({ id: 'rose-window', root: rose, range: 15, kind: 'inspect' });
  installSwans(parent, use, sculpture);
}
