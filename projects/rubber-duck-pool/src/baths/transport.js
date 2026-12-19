import * as T from 'three';
import { defines, inputs, worldVertex } from './batch.js';
import { hall, lido, main } from './plan.js';

export const sunlight = new T.Vector3(-1, 0.385, -0.48).normalize();

export function quad(fragmentShader, uniforms) {
  const mat = new T.ShaderMaterial({
    uniforms, depthWrite: false, depthTest: false, fragmentShader,
    vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  const camera = new T.Camera();
  return (renderer, target) => {
    renderer.setRenderTarget(target);
    renderer.render(mesh, camera);
  };
}

const fluxFragment = inputs + `
uniform sampler2D dirt;
void main(){
  vec3 normal = normalize(gl_FrontFacing ? n : -n);
  vec3 albedo = base;
  if(kind == MAT_POOL || kind == MAT_DECK){
    vec2 coord = p.xz + p.y;
    albedo *= mix(.4,1.,texture2D(dirt,coord*.28).g);
  }
  // The alpha channel of RGBA16F can store all 1024 octahedral normal codes exactly.
  vec3 d = normal / dot(abs(normal),vec3(1.));
  vec2 oct = d.z < 0. ? (1.-abs(d.yx))*mix(vec2(-1.),vec2(1.),step(0.,d.xy)) : d.xy;
  vec2 code = floor((oct*.5+.5)*31.+.5);
  gl_FragColor = vec4(albedo,code.x+32.*code.y);
}`;

const transfer = `
uniform mat4 inverseLight;
uniform sampler2D flux, sunDepth;
uniform float center;
const vec2 poolSize = vec2(${main.half}.,${main.start}.);
vec3 decode(float code){
  vec2 f=vec2(mod(code,32.),floor(code/32.))/31.*2.-1.;
  vec3 d=vec3(f,1.-abs(f.x)-abs(f.y));
  d.xy -= sign(d.xy)*max(0.,-d.z);
  return normalize(d);
}
void main(){
  float lobe=floor(gl_FragCoord.y/44.);
  vec3 axis=lobe<2.?vec3(1,0,0):lobe<4.?vec3(0,1,0):vec3(0,0,1);
  axis*=mod(lobe,2.)==0.?1.:-1.;
  vec3 cell=vec3(mod(gl_FragCoord.x,32.),floor(gl_FragCoord.x/32.)+.5,mod(gl_FragCoord.y,44.));
  vec3 r=(cell-.5)*vec3(22./31.,12./15.,32./43.)+vec3(-11.,-2.75,center-16.);
  vec3 sum=vec3(0.);
  for(int i=0;i<1024;i++){
    vec2 uv=vec2(fract((float(i)+.5)*.754877666), (float(i)+.5)/1024.);
    float depth=texture2D(sunDepth,uv).r;
    if(depth>=1.) continue;
    vec3 q=(inverseLight*vec4(vec3(uv,depth)*2.-1.,1.)).xyz;
    if(abs(q.z-center)>15.05 || abs(q.x)>11.02 || q.y>7.72) continue;
    vec3 delta=q-r;
    float receive=dot(axis,delta);
    if(receive<=0.) continue;
    // A ray from the basin must pass through its opening before reaching a wall.
    if(center==0. && q.y*r.y<0.){
      vec2 edge=r.xz-delta.xz*(r.y/delta.y);
      if(any(greaterThan(abs(edge),poolSize))) continue;
    }
    vec4 source=texture2D(flux,uv);
    float emit=max(0.,dot(decode(source.a),-delta));
    float dd=dot(delta,delta)+1.36;
    sum+=source.rgb*receive*emit/(dd*dd);
  }
  // The sun map samples projected area, already weighted by the incidence cosine.
  gl_FragColor=vec4(sum*40.*24./(1024.*3.14159265),1.);
}`;

export const sunshine = `
uniform mat4 lightVP;
uniform sampler2D sunDepth;
uniform vec3 sun;
float visibleSun(vec3 at){
  vec3 tc=(lightVP*vec4(at,1.)).xyz*.5+.5;
  return step(tc.z-.00011,texture2D(sunDepth,tc.xy).r);
}
float sunMask(vec3 at,vec3 normal){
  vec3 tc=(lightVP*vec4(at+normal*.013,1.)).xyz*.5+.5;
  vec2 pixel=1./vec2(textureSize(sunDepth,0));
  vec2 r=fract(tc.xy/pixel-.5);
  float v=0.;
  for(int i=-1;i<=2;i++) for(int j=-1;j<=2;j++){
    vec2 offset=vec2(i,j)-r;
    vec2 w=max(vec2(0.),1.-abs(offset)*.5);
    v+=w.x*w.y*step(tc.z-.00017,texture2D(sunDepth,tc.xy+offset*pixel).r);
  }
  return v*.25;
}
`;

export const diffuse = `
uniform sampler2D probes;
uniform float center, bounce;
vec3 sampleLobe(vec3 c, float k){
  vec2 uv=(c.xz+.5+vec2(32.*floor(c.y),44.*k))/vec2(512.,264.);
  vec3 a=texture2D(probes,uv).rgb;
  return mix(a,texture2D(probes,uv+vec2(.0625,0)).rgb,fract(c.y));
}
vec3 indirect(vec3 p,vec3 n){
  vec3 c=clamp((p+n*.24-vec3(-11.,-2.75,center-16.))*vec3(31./22.,15./12.,43./32.),vec3(0.),vec3(31.,15.,43.));
  vec3 face=vec3(0,2,4)+step(n,vec3(0.));
  vec3 w=n*n;
  return bounce*(w.x*sampleLobe(c,face.x)+w.y*sampleLobe(c,face.y)+w.z*sampleLobe(c,face.z));
}`;

export function daylight(renderer, solid, uniforms, type) {
  const size = renderer.capabilities.maxTextureSize >= 4096 ? 3072 : 1536;
  const height = Math.round(size * 0.6);
  const light = new T.OrthographicCamera(-20, 20, 12, -12, 1, 72);
  const map = new T.WebGLRenderTarget(size, height, {
    type, minFilter: T.NearestFilter, magFilter: T.NearestFilter,
    depthTexture: new T.DepthTexture(size, height),
  });
  const u = {
    sunDepth: { value: map.depthTexture }, flux: { value: map.texture },
    lightVP: { value: new T.Matrix4() }, inverseLight: { value: new T.Matrix4() },
    sun: { value: sunlight }, center: { value: 0 }, probes: { value: null }, bounce: { value: 1 },
  };
  const flux = new T.ShaderMaterial({ uniforms, defines, vertexShader: worldVertex, fragmentShader: fluxFragment, side: T.DoubleSide });
  const bake = quad(transfer, u);
  const volumes = new Map();
  let current;
  function update(z, changed) {
    const room = z < -25 ? lido : hall;
    const moved = current !== room;
    if (!moved && !changed) return;
    current = room;
    const center = (room.start + room.end) * 0.5;
    u.center.value = center;
    light.position.set(0, 3.2, center).addScaledVector(sunlight, 36);
    light.lookAt(0, 3.2, center);
    light.updateMatrixWorld();
    u.lightVP.value.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse);
    u.inverseLight.value.copy(u.lightVP.value).invert();
    renderer.setRenderTarget(map);
    solid.overrideMaterial = flux;
    renderer.render(solid, light);
    solid.overrideMaterial = null;
    if (!volumes.has(room)) {
      const volume = new T.WebGLRenderTarget(512, 264, { type, depthBuffer: false });
      bake(renderer, volume);
      volumes.set(room, volume);
    }
    u.probes.value = volumes.get(room).texture;
    renderer.setRenderTarget(null);
  }
  return { u, update };
}
