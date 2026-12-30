// What the terrace's shiny things mirror and its shade is filled with: the terrace itself. A picture of the whole room is
// taken from its middle and filtered into the scene's environment, and taken again whenever the light has changed.
import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, float, getViewPosition, interleavedGradientNoise, length, lightShadowMatrix, max, min, positionWorld, rtt, screenCoordinate, screenUV,
  reflector, smoothstep, texture, uniform, vec2, vec3, vec4,
} from 'three/tsl';
import { plainNoise as noise } from './noise.js';

/** Water, steam and foam are on this layer: drawn for the eye only, not into the mirrors or the picture of the
 * surroundings. (The sun's shadow camera sees it too: see index.js.) */
export const EYE_ONLY = 1;
/** The coarse versions (lod.js): what the mirrors draw, and what only throws a shadow. */
export const FAR = 2, SHADE = 3;

const _view = new THREE.Frustum(), _matrix = new THREE.Matrix4();
// not missed in a mirror broken by ripples, and dear to draw twice (or, the paving's lip, a reader of the mirrors: three hides
// only one such finish from a mirror by itself)
export const UNMIRRORED = /DuckEye|^Sphere|^Book_|^TrophyDuck|^UI_BucketDuck|BeautyMark|^Estate_(Trim|Goods|Pots|Bowls|Kerb|Shore|Lattice|Cushions|Cords|Beds|Ash|Paving_Lip)|^(Vine|Orchid|Fern|White|Monstera)[A-Z]|^Tray/;
const SEEN_FROM = new THREE.Vector3(1.5, 1.8, 5.7); // over dry paving: and with more of it laid over the pools for the picture, or every brass boss would look down into emerald water

/** Whether the light has moved on enough since the last picture ({hour, overcast, lamps}) to need another. */
export function lightMoved(last, now) {
  if (!last) return true;
  const hours = Math.abs(((now.hour - last.hour + 36) % 24) - 12);
  return hours > 0.2 || Math.abs(now.overcast - last.overcast) > 0.12 || Math.abs(now.lamps - last.lamps) > 0.2;
}

/** `crowd()` names what stands so near the picture's viewpoint that it would tint everything: it is left out.
 * `firstLight()` is {texture, gain}: always the same picture, or a picture lit by the last picture would drift. */
export function createSurroundings(renderer, scene, firstLight, crowd = () => []) {
  let pmrem = null, target = null, last = null, side = 6, coarse = [];
  // one node for good: three builds every material anew for another node, not for another picture in the same one
  const lightBy = (picture) => { scene.environment = picture; if (scene.environmentNode) scene.environmentNode.value = picture; else if (picture) scene.environmentNode = texture(picture); };
  const lid = new THREE.Mesh(new THREE.CircleGeometry(12, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb09a78, roughness: 0.9 }));
  lid.position.set(SEEN_FROM.x, 0.03, SEEN_FROM.z); lid.receiveShadow = true;
  // one set of six eyes for good: three keeps what it drew with an eye, so new eyes for each picture build every material again
  const cube = new THREE.CubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  // each side is drawn like the eye's own picture, four samples a pixel, and copied over: so the shaders are the eye's too
  const face = new THREE.RenderTarget(256, 256, { type: THREE.HalfFloatType, samples: 4 }), corner = new THREE.Vector3();
  const eyes = new THREE.CubeCamera(0.1, 900, cube); eyes.position.copy(SEEN_FROM);
  const sort = () => {
    coarse = [];
    scene.traverse((o) => {
      if (o.material && (UNMIRRORED.test(o.name) || (!o.castShadow && [o.material].flat().every((m) => m.transparent)))) o.layers.set(EYE_ONLY);
      if (o.layers.isEnabled(FAR)) coarse.push(o);
    });
  };
  /** Draws side `n` of the room. */
  const look = (n) => {
    const was = scene.environment, gain = scene.environmentIntensity, first = firstLight(), near = crowd().filter((o) => o?.visible);
    lightBy(first.texture); scene.environmentIntensity = first.gain;
    near.forEach((o) => { o.visible = false; });
    coarse.forEach((o) => o.layers.enable(0));
    scene.add(lid);
    cube.texture.mipmapsAutoUpdate = n === 5;
    renderer.setRenderTarget(face); renderer.render(scene, eyes.children[n]); renderer.setRenderTarget(null);
    renderer.copyTextureToTexture(face.texture, cube.texture, null, corner.set(0, 0, n));
    scene.remove(lid);
    coarse.forEach((o) => o.layers.disable(0));
    near.forEach((o) => { o.visible = true; });
    lightBy(was ?? first.texture); scene.environmentIntensity = gain;
  };
  return {
    /** Takes the picture again if the light moved: a side a frame, so that no frame has to wait for it, but the first
     * all at once. Call it with the scene lit and ready to draw. */
    update(now) {
      if (side > 5) {
        if (!lightMoved(last, now)) return false;
        if (!last) sort();
        if (!pmrem) { renderer.initTexture(cube.texture); pmrem = new THREE.PMREMGenerator(renderer); eyes.coordinateSystem = renderer.coordinateSystem; eyes.updateCoordinateSystem(); eyes.updateMatrixWorld(true); }
        last = { ...now }; side = 0;
      }
      do look(side++); while (!target && side < 6);
      if (side < 6) return false;
      target = pmrem.fromCubemap(cube.texture, target);
      lightBy(target.texture);
      return true;
    },
    /** Something was put in the room: sort it, and take the picture again. */
    forget() { last = null; side = 6; sort(); },
    dispose() { pmrem?.dispose(); target?.dispose(); cube.dispose(); face.dispose(); },
  };
}

/** A true mirror lying at height `y`, for still water and wet floors at about that height: `node.sample(uv)`, unruffled at
 * `node.here()`, blurred by `.level()`. `reach` is the sphere round what looks into it. All mirrors are of one size, a third
 * of the picture's (whatever reads them blurs them further): three's share one stand-in texture until they are drawn, and two
 * sizes would free it while it is in use. */
export function stillMirror(scene, camera, y, reach) {
  const node = reflector({ resolutionScale: 0.35, bounces: false, generateMipmaps: true, samples: 4 });
  node.reach = reach;
  node.target.position.y = y;
  node.target.rotation.x = -Math.PI / 2;
  node.reflector.getVirtualCamera(camera).layers.disable(EYE_ONLY);
  node.reflector.getVirtualCamera(camera).layers.enable(FAR);
  scene.add(node.target);
  const { reflector: base } = node, draw = base.updateBefore.bind(base), then = uniform(new THREE.Matrix4());
  base.due = true; node.from = new THREE.Matrix4().makeTranslation(0, 1e3, 0);
  base.updateBefore = (frame) => {
    if (!base.due || frame.camera !== camera) return undefined;   // (the probe's six eyes see what the page's own eye saw)
    node.from.copy(camera.matrixWorld); then.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    return draw(frame);
  };
  // where this spot was in the picture when the mirror was drawn, so that what it shows stays put under a moving eye
  node.here = () => { const at = then.mul(vec4(positionWorld, 1)); return at.xy.div(at.w.max(1e-4)).mul(-0.5).add(0.5); };
  return node;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3();
/** Whether an eye at `b` sees quite another picture than one at `a`: half a metre off, or turned by a tenth of a radian. */
const elsewhere = (a, b) => _a.setFromMatrixPosition(a).distanceToSquared(_b.setFromMatrixPosition(b)) > 0.25 || _a.setFromMatrixColumn(a, 2).dot(_b.setFromMatrixColumn(b, 2)) < 0.995;

/** Says which of the mirrors is drawn this frame: each is seen in the sphere round its water, and two in view take turns at
 * `turn` (null: neither's), but one drawn from quite another place is drawn at once. */
export function shareMirrors(mirrors, camera, turn) {
  camera.updateMatrixWorld();   // it may have been set down elsewhere this very frame
  _view.setFromProjectionMatrix(_matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
  const seen = mirrors.filter((m) => _view.intersectsSphere(m.reach));
  mirrors.forEach((m) => { m.reflector.due = seen.includes(m) && (seen[turn % seen.length] === m && turn !== null || elsewhere(m.from, camera.matrixWorld)); });
}

/** The glasshouse, where the pools' warm damp air is held: [least corner, greatest corner]. */
const GLASSHOUSE = [new THREE.Vector3(-7.3, -0.1, -11.5), new THREE.Vector3(14.7, 9.4, 4.55)];
const STEPS = 18;

/** Light shafts: how much sunlit air (x) lies between the eye and each point, walked through the sun's shadow map. The
 * air outside is clear, so shafts stand only under the glass. A texture at half size; its grain wants smoothing. */
export function sunlitAir({ depth, sun, toWorld, fromClip, eye, time }) {
  const march = Fn(() => {
    const at = getViewPosition(screenUV, depth.sample(screenUV).r, fromClip), end = toWorld.mul(vec4(at, 1)).xyz, way = end.sub(eye).toVar();
    const far = length(way).toVar(), ray = way.div(far).toVar();
    // where the look enters and leaves the glasshouse
    const inv = vec3(1).div(ray.add(vec3(1e-5))), a = vec3(GLASSHOUSE[0]).sub(eye).mul(inv), b = vec3(GLASSHOUSE[1]).sub(eye).mul(inv), lo = min(a, b), hi = max(a, b);
    const from = max(max(lo.x, lo.y), max(lo.z, 0)).toVar(), to = min(min(hi.x, hi.y), min(hi.z, far)).toVar(), air = float(0).toVar();
    If(to.greaterThan(from), () => {
      const step = to.sub(from).div(STEPS), jitter = interleavedGradientNoise(screenCoordinate);
      Loop(STEPS, ({ i }) => {
        const p = eye.add(ray.mul(from.add(step.mul(float(i).add(jitter))))), inSun = lightShadowMatrix(sun).mul(vec4(p, 1)).xyz;
        const lit = texture(sun.shadow.map.depthTexture, vec2(inSun.x, inSun.y.oneMinus())).compare(inSun.z).r;
        const mist = noise(p.mul(0.32).add(vec3(time.mul(0.05), time.mul(-0.03), 0))).mul(0.7).add(0.75).mul(float(1).sub(smoothstep(0, 11, p.y)).mul(0.7).add(0.3));
        air.addAssign(lit.mul(mist).mul(step));
      });
    });
    return vec4(air, 0, 0, 1);
  });
  return rtt(march(), null, null, { resolutionScale: 0.5, depthBuffer: false });
}
