import * as T from 'three';
import { defines, pack, worldVertex } from './batch.js';
import { daylight, lightingAt, quad } from './transport.js';
import { surfaceFragment, skyFragment } from './finish.js';
import { atmosphere, lens } from './camera.js';
import { waves } from './water.js';
import { dust } from './dust.js';
import { main } from './plan.js';

async function surfaces() {
  const load = new T.TextureLoader();
  const files = { yard: 'courtyard', meadow: 'meadow', tags: 'graffiti', faience: 'faience', scrawl: 'scrawl', dolphins: 'dolphins', rose: 'clerestory', lime: 'limewash', dirt: 'spall' };
  const textures = {};
  await Promise.all(Object.entries(files).map(async ([key, name]) => {
    const tex = await load.loadAsync(import.meta.env.BASE_URL + 'baths/' + name + '.webp');
    tex.wrapS = tex.wrapT = T.MirroredRepeatWrapping;
    if (key !== 'dirt' && key !== 'lime') tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    textures[key] = { value: tex };
  }));
  return textures;
}

function drawables(sections, uniforms) {
  const scene = new T.Scene();
  const skin = {
    vertexShader: worldVertex, fragmentShader: surfaceFragment, uniforms, side: T.DoubleSide,
    defines: { ...defines, TUBE_COUNT: uniforms.tubes.value.length, SCONCE_COUNT: uniforms.sconces.value.length },
  };
  const mat = new T.ShaderMaterial(skin);
  const clear = new T.ShaderMaterial({ ...skin, transparent: true, depthWrite: false, forceSinglePass: true });
  function add(geometry, material, layer) {
    const mesh = new T.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.layers.set(layer);
    scene.add(mesh);
  }
  for (const section of sections) {
    add(section.solid, mat, 0);
    if (section.mobile) add(section.mobile, mat, 1);
    if (section.glass) add(section.glass, clear, 2);
  }
  const dome = new T.Mesh(new T.SphereGeometry(1, 24, 16), new T.ShaderMaterial({
    uniforms, side: T.BackSide, depthWrite: false, depthTest: false,
    vertexShader: 'varying vec3 direction;void main(){direction=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}',
    fragmentShader: skyFragment,
  }));
  dome.frustumCulled = false;
  dome.layers.set(2);
  dome.renderOrder = -1;
  scene.add(dome);
  return scene;
}

function capture(device, scene, eye, target) {
  device.setRenderTarget(target);
  device.render(scene, eye);
}

function mirrorEye(camera, mirrored, height) {
  mirrored.copy(camera);
  mirrored.position.y = 2 * height - camera.position.y;
  const forward = camera.getWorldDirection(new T.Vector3());
  forward.y *= -1;
  mirrored.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  mirrored.up.y *= -1;
  mirrored.lookAt(forward.add(mirrored.position));
  mirrored.updateMatrixWorld();
}

export async function renderer(canvas, groups, items) {
  const device = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance', alpha: false });
  const hdr = device.extensions.has('EXT_color_buffer_float');
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType;
  const assets = surfaces();
  const { sections, transforms, paper } = pack(groups, items);
  const uniforms = {
    ...await assets, transforms: { value: transforms.map }, paper: { value: paper },
    paperLamp: { value: new T.Vector3() }, jets: { value: 1 },
    reading: { value: 0 }, lamp: { value: new T.Vector4(0, 0, 0, 0) }, target: { value: 0 }, torch: { value: 0 },
    look: { value: new T.Vector3() }, time: { value: 0 }, clipY: { value: -10 },
  };
  const tubes = items.filter((item) => item.kind === 'tube');
  uniforms.tubes = { value: tubes.map(({ root }) => {
    const p = root.getWorldPosition(new T.Vector3());
    return new T.Vector4(p.x, p.y - 0.08, p.z, 0);
  }) };
  const sconces = items.filter((item) => item.id.startsWith('sconce-'));
  uniforms.sconces = { value: sconces.map(({ root }) => {
    const position = root.localToWorld(new T.Vector3(0, 0.22, 0.42));
    return new T.Vector4(position.x, position.y, position.z, 0);
  }) };
  const scene = drawables(sections, uniforms);
  const sun = daylight(device, scene, uniforms, type);
  Object.assign(uniforms, sun.u);
  scene.add(dust(uniforms));
  const picture = new T.WebGLRenderTarget(1, 1, {
    type, depthTexture: new T.DepthTexture(1, 1), generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter,
  });
  const mirror = () => new T.WebGLRenderTarget(1, 1, {
    type, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter,
  });
  const reflection = mirror(), deck = mirror();
  const vapor = new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false });
  const mirrored = new T.PerspectiveCamera();
  let pool = main, surface = waves(pool);
  const floats = items.filter(item => item.velocity);
  const post = {
    ...sun.u, torch: uniforms.torch, picture: { value: picture.texture }, reflection: { value: reflection.texture },
    deckMirror: { value: deck.texture }, deckVP: { value: new T.Matrix4() },
    vapor: { value: vapor.texture }, sceneDepth: { value: picture.depthTexture }, dirt: uniforms.dirt, rose: uniforms.rose,
    eye: { value: new T.Vector3() }, time: uniforms.time, ripples: { value: surface.texture },
    pool: { value: new T.Vector4() }, reading: uniforms.reading, frame: { value: new T.Vector2() },
    clipFromWorld: { value: new T.Matrix4() },
    worldFromClip: { value: new T.Matrix4() }, mirrorVP: { value: new T.Matrix4() },
  };
  const mist = quad(atmosphere, post), finish = quad(lens, post);
  function resize(camera) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const density = Math.min(devicePixelRatio, 1.65, Math.sqrt(2050000 / (w * h)));
    const width = Math.round(w * density), height = Math.round(h * density);
    device.setSize(width, height, false);
    camera.layers.enable(1);
    camera.layers.enable(2);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    picture.setSize(width, height);
    deck.setSize(Math.ceil(width * 0.48), Math.ceil(height * 0.48));
    reflection.setSize(Math.ceil(width * 0.76), Math.ceil(height * 0.76));
    vapor.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
    post.frame.value.set(width, height);
  }
  const light = items.find((a) => a.id === 'shelter-lantern')?.root.getObjectByProperty('isPointLight', true);
  const swans = items.find(item => item.kind === 'fountain');
  const paperLamp = items.find(a => a.id === 'infirmary-cart').root.getObjectByName('paper-lamp');
  function updateLight() {
    uniforms.jets.value = swans.fraction;
    uniforms.paperLamp.value.setFromMatrixPosition(paperLamp.matrixWorld).y += 0.25;
    for (const [i, tube] of tubes.entries()) uniforms.tubes.value[i].w = tube.fraction * tube.power;
    for (const [i, sconce] of sconces.entries()) uniforms.sconces.value[i].w = sconce.fraction * 0.78;
    if (light) {
      uniforms.lamp.value.setFromMatrixPosition(light.matrixWorld);
      uniforms.lamp.value.w = light.intensity;
    }
  }
  function reflect(camera, level, clip, matrix, target) {
    mirrorEye(camera, mirrored, level);
    matrix.value.multiplyMatrices(mirrored.projectionMatrix, mirrored.matrixWorldInverse);
    uniforms.clipY.value = clip;
    capture(device, scene, mirrored, target);
  }
  function updateSurface(next, dt) {
    if (pool !== next) {
      surface.texture.dispose();
      pool = next;
      surface = waves(pool);
      post.ripples.value = surface.texture;
    }
    surface.update(dt, floats);
    const { half, end, start, level } = surface.bounds;
    post.pool.value.set(half, end, start, level);
  }
  function draw(camera, time, dt, target, torch, changed, focus) {
    camera.updateMatrixWorld();
    const zone = lightingAt(camera.position.z);
    updateSurface(zone.pool, dt);
    post.eye.value.copy(camera.position);
    post.worldFromClip.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    post.clipFromWorld.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    camera.getWorldDirection(uniforms.look.value);
    uniforms.time.value = time;
    uniforms.target.value = focus ? 0 : target;
    uniforms.torch.value = Number(torch);
    post.reading.value = Number(focus?.kind === 'read');
    transforms.update();
    updateLight();
    sun.update(camera, zone, changed);
    reflect(camera, pool.level, pool.level - 0.18, post.mirrorVP, reflection);
    if (camera.position.y > 0) reflect(camera, 0, 0.003, post.deckVP, deck);
    uniforms.clipY.value = -10;
    capture(device, scene, camera, picture);
    mist(device, vapor);
    finish(device, null);
  }
  return { draw, resize, disturb: (x, z, strength) => surface.disturb(x, z, strength) };
}
