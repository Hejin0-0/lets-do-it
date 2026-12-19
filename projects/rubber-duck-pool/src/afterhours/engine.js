import { roseWindow } from './rose.js';
import { level } from './layout.js';
import { walker } from './boots.js';
import { paint } from './paint.js';
import * as T from 'three';
import { bake, sunlight, pass, shadow } from './lighting.js';
import { vertex, fragment, kinds } from './surface.js';
import { waterline } from './walk.js';

function batch(group) {
  const positions = [],
    normals = [],
    colors = [],
    kindsByVertex = [],
    uvs = [];
  group.updateMatrixWorld();
  group.traverse((m) => {
    if (!m.isMesh) return;
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    g.applyMatrix4(m.matrixWorld);
    const { position, normal, uv, color } = g.attributes;
    const tag = Math.max(0, kinds.indexOf(m.name));
    const c = m.material.color;
    for (let i = 0; i < position.count; i++) {
      positions.push(position.getX(i), position.getY(i), position.getZ(i));
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      uvs.push(uv?.getX(i) ?? 0, uv?.getY(i) ?? 0);
      colors.push(c.r * (color?.getX(i) ?? 1), c.g * (color?.getY(i) ?? 1), c.b * (color?.getZ(i) ?? 1));
      kindsByVertex.push(tag);
    }
  });
  const g = new T.BufferGeometry();
  for (const [key, data, size] of [
    ['position', positions, 3],
    ['normal', normals, 3],
    ['uv', uvs, 2],
    ['tint', colors, 3],
    ['kind', kindsByVertex, 1],
  ]) {
    g.setAttribute(key, new T.Float32BufferAttribute(data, size));
  }
  return g;
}

function randomField() {
  let seed = 27;
  const bytes = new Uint8Array(512 * 512 * 4);
  for (let i = 0; i < bytes.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    bytes[i] = seed >>> 24;
  }
  const texture = new T.DataTexture(bytes, 512, 512);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Meter a sparse grid in log luminance so a few blown panes cannot black out the room.
function exposure(renderer, hdr, type) {
  const history = { value: null },
    blend = { value: 1 };
  const uniforms = { history, blend, hdr: { value: hdr.texture } };
  const targets = [0, 1].map(() => new T.WebGLRenderTarget(1, 1, { type, depthBuffer: false }));
  const passes = targets.map((target) =>
    pass(
      renderer,
      target,
      uniforms,
      `
    uniform sampler2D hdr,history;
    uniform float blend;
    void main(){
      float total=0.;
      for(int i=0;i<144;i++){
        vec2 uv=vec2(fract(float(i)*.618034),(float(i)+.5)/144.);
        vec3 c=texture2D(hdr,uv).rgb;
        total+=log(.012+dot(c,vec3(.2126,.7152,.0722)));
      }
      float level=exp(total/144.);
      float gain=clamp(.95*pow(.095/level,.7),.76,3.35);
      float old=texture2D(history,vec2(.5)).r;
      gl_FragColor=vec4(mix(old,gain*.25,blend),0.,0.,1.);
    }`,
    ),
  );
  let next = 0;
  return {
    map: history,
    update(dt) {
      blend.value = history.value ? 1 - Math.exp(-dt * 3.4) : 1;
      passes[next]();
      history.value = targets[next].texture;
      next = 1 - next;
    },
  };
}

const film = `
varying vec2 st;
uniform sampler2D hdr, depth, meter;
uniform mat4 world;
uniform vec3 eye, sun;
uniform float time;
${shadow}
float hash(vec2 p){ return fract(52.982*fract(dot(p,vec2(.06711056,.00583715)))); }
float zAt(vec2 uv){return .035/(1.-texture2D(depth,uv).r*.99968182);}
void main(){
  vec2 r=st-.5;
  vec2 uv=.5+r*(.968+.063*dot(r,r));
  vec4 end=world*vec4(uv*2.-1.,texture2D(depth,uv).r*2.-1.,1.);
  vec3 ray=end.xyz/end.w-eye;
  float dist=min(length(ray),33.);
  vec3 dir=normalize(ray);
  vec3 c=texture2D(hdr,uv).rgb;
  float z=zAt(uv);
  float shade=0.;
  vec3 bloom=vec3(0.);
  for(int i=0;i<12;i++){
    float a=float(i)*2.4;
    vec2 offset=vec2(cos(a),sin(a))*(float(i)+1.);
    float dz=z-zAt(uv+offset*min(.004,.011/z));
    shade+=smoothstep(.01,.12,dz)*(1.-smoothstep(.16,.61,dz));
    bloom+=max(vec3(0.),texture2D(hdr,uv+offset*.0025).rgb-.95);
  }
  c*=1.-shade*.049;
  c+=bloom*.010;
  vec3 q=(lightSpace*vec4(eye,1.)).xyz*.5+.5;
  vec3 stride=(lightSpace*vec4(dir*dist/32.,0.)).xyz*.5;
  q+=stride*hash(gl_FragCoord.xy);
  float scatter=0.;
  for(int i=0;i<32;i++){
    scatter+=clearSky(q);
    q+=stride;
  }
  float clinic=smoothstep(14.,18.,-eye.z)*(1.-smoothstep(29.,34.,-eye.z));
  float haze=exp(-(.015-.01*clinic)*dist);
  c=c*haze+vec3(.103,.134,.15)*(1.-haze);
  c+=vec3(1.,.66,.34)*scatter*dist*.000245*(1.+5.*pow(max(0.,dot(dir,sun)),4.));
  c*=4.*texture2D(meter,vec2(.5)).r*(1.06-.99*dot(r,r));
  c*=1.-clinic*.63*smoothstep(.06,.47,dot(r,r));
  c=max(c-.006,0.);
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  c=pow(c,vec3(.4545));
  c+=(hash(gl_FragCoord.xy+fract(time)*240.)-.5)*.035;
  gl_FragColor=vec4(c,1.);
}`;

export function engine(canvas, room) {
  const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
  const type = renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType;
  const geometry = batch(room);
  const uniforms = {
    grain: { value: randomField() },
    sun: { value: sunlight },
    painted: { value: paint() },
    rose: { value: roseWindow() },
  };
  const shared = { vertexShader: vertex, fragmentShader: fragment, uniforms, side: T.DoubleSide };
  const lighting = bake(renderer, geometry, new T.ShaderMaterial({ ...shared, defines: { BAKE: 1 } }), type);
  const mirror = new T.WebGLRenderTarget(1, 1, { type });
  const hdr = new T.WebGLRenderTarget(1, 1, { type, depthTexture: new T.DepthTexture(1, 1) });
  const reflected = new T.PerspectiveCamera();
  const reflection = new T.Matrix4(),
    world = new T.Matrix4();
  const time = { value: 0 };
  const eye = new T.Vector3();
  Object.assign(uniforms, lighting, {
    time,
    observer: { value: eye },
    mirror: { value: null },
    reflected: { value: false },
    reflection: { value: reflection },
  });
  const scene = new T.Scene();
  scene.background = new T.Color(3.1, 3.6, 4.25);
  const surface = new T.ShaderMaterial(shared);
  scene.add(new T.Mesh(geometry, surface));
  const walk = walker(scene, batch, surface);
  const meter = exposure(renderer, hdr, type);
  const finish = pass(
    renderer,
    null,
    {
      ...lighting,
      eye: { value: eye },
      world: { value: world },
      time,
      sun: uniforms.sun,
      meter: meter.map,
      hdr: { value: hdr.texture },
      depth: { value: hdr.depthTexture },
    },
    film,
  );
  function resize(w, h) {
    const scale = Math.min(devicePixelRatio, 1.5, Math.sqrt(1800000 / (w * h)));
    renderer.setSize(Math.round(w * scale), Math.round(h * scale), false);
    hdr.setSize(canvas.width, canvas.height);
    mirror.setSize(Math.ceil(canvas.width * 0.5), Math.ceil(canvas.height * 0.5));
  }
  function draw(camera, t, dt) {
    time.value = t;
    camera.updateMatrixWorld();
    eye.copy(camera.position);
    world.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    reflected.copy(camera);
    reflected.position.y = 2 * (eye.z < -25 ? level : waterline) - camera.position.y;
    reflected.rotation.set(-camera.rotation.x, camera.rotation.y, -camera.rotation.z, 'YXZ');
    reflected.updateMatrixWorld();
    reflection.multiplyMatrices(reflected.projectionMatrix, reflected.matrixWorldInverse);
    uniforms.reflected.value = true;
    uniforms.mirror.value = null;
    renderer.setRenderTarget(mirror);
    renderer.render(scene, reflected);
    uniforms.reflected.value = false;
    uniforms.mirror.value = mirror.texture;
    renderer.setRenderTarget(hdr);
    renderer.render(scene, camera);
    meter.update(dt);
    finish();
  }
  return { resize, draw, walk, start: (fn) => renderer.setAnimationLoop(fn) };
}
