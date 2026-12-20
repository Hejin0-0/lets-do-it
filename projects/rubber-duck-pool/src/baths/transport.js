import * as T from 'three';
import { defines, inputs, worldVertex } from './batch.js';
import { hall, lido, main } from './plan.js';

export const sunlight = new T.Vector3(-1, 0.324, -0.308).normalize();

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

export const moisture = `
float moisture(vec2 pos){
  float film=texture2D(dirt,pos*.38).g*.65+texture2D(dirt,pos.yx*.129).g*.35;
  return max(1.-smoothstep(-2.28,-2.04,p.y),smoothstep(.44,.67,1.-film));
}`;

const fluxFragment = inputs + `
uniform sampler2D dirt, faience;
uniform float levels;
${moisture}
void main(){
  if(kind == MAT_TAG || kind == MAT_PRINT) discard;
  vec3 normal = normalize(gl_FrontFacing ? n : -n);
  vec3 albedo = base;
  float wet=0.;
  if(kind == MAT_POOL || kind == MAT_DECK || kind == MAT_TILE){
    vec2 coord=abs(normal.y)>.62?p.xz:abs(normal.x)>.62?p.zy:p.xy;
    float mineral=texture2D(dirt,coord*.38).g;
    if(p.z>-16.){
      float size=kind==MAT_DECK?.256:kind==MAT_POOL?.151:.164;
      vec3 enamel=texture2D(faience,(coord+vec2(.02,.012))/(12.*size)).rgb;
      vec3 ceramic=kind==MAT_DECK?vec3(.75,.69,.56):mix(vec3(.74),enamel*3.48,.72);
      albedo*=ceramic*(.38+.694*mineral);
      wet=step(.5,moisture(coord));
    }
  }
  // The high bit selects the wet BRDF. Keep all codes representable even on RGBA8 targets.
  vec3 d = normal / dot(abs(normal),vec3(1.));
  vec2 oct = d.z < 0. ? (1.-abs(d.yx))*mix(vec2(-1.),vec2(1.),step(0.,d.xy)) : d.xy;
  vec2 code=floor((oct*.5+.5)*(levels-1.)+.5);
  float bins=levels*levels;
  gl_FragColor=vec4(albedo,(code.x+levels*code.y+bins*wet)/(bins*2.-1.));
}`;

const transfer = `
uniform mat4 inverseLight;
uniform sampler2D flux, sunDepth;
uniform float center, levels;
uniform vec3 sun;
const vec2 poolSize = vec2(${main.half}.,${main.start}.);
vec3 decode(float code){
  vec2 f=vec2(mod(code,levels),floor(code/levels))/(levels-1.)*2.-1.;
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
    float bins=levels*levels;
    float packedN=floor(source.a*(bins*2.-1.)+.5);
    vec3 normal=decode(mod(packedN,bins));
    float emit=dot(normal,-delta);
    if(emit<=0.) continue;
    vec3 light=source.rgb;
    if(packedN>=bins){
      float fresnel=.034+.966*pow(1.-clamp(dot(normal,sun),0.,1.),5.);
      float alignment=max(0.,dot(reflect(-sun,normal),normalize(-delta)));
      light=mix(source.rgb,vec3(9.*pow(alignment,16.)),fresnel);
    }
    float dd=dot(delta,delta)+1.36;
    sum+=light*receive*emit/(dd*dd);
  }
  // The sun map samples projected area, already weighted by the incidence cosine.
  gl_FragColor=vec4(sum*40.*24./(1024.*3.14159265),1.);
}`;

export const sunshine = `
uniform mat4 lightVP;
uniform sampler2D sunDepth, movingDepth;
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
  vec2 size=vec2(textureSize(movingDepth,0));
  vec2 coords=tc.xy*size-.5;
  vec2 weight=fract(coords);
  vec2 uv=(floor(coords)+.5)/size;
  vec2 stepUV=1./size;
  vec4 depths=vec4(texture2D(movingDepth,uv).r,texture2D(movingDepth,uv+vec2(stepUV.x,0.)).r,
    texture2D(movingDepth,uv+vec2(0.,stepUV.y)).r,texture2D(movingDepth,uv+stepUV).r);
  vec4 light=step(vec4(tc.z-.0003),depths);
  vec2 row=mix(light.xz,light.yw,weight.x);
  return v*.25*mix(row.x,row.y,weight.y);
}
`;

export const diffuse = `
uniform sampler2D probes;
uniform float center;
vec3 sampleLobe(vec3 c, float k){
  vec2 uv=(c.xz+.5+vec2(32.*floor(c.y),44.*k))/vec2(512.,264.);
  vec3 a=texture2D(probes,uv).rgb;
  return mix(a,texture2D(probes,uv+vec2(.0625,0)).rgb,fract(c.y));
}
vec3 indirect(vec3 p,vec3 n){
  vec3 c=clamp((p+n*.24-vec3(-11.,-2.75,center-16.))*vec3(31./22.,15./12.,43./32.),vec3(0.),vec3(31.,15.,43.));
  vec3 face=vec3(0,2,4)+step(n,vec3(0.));
  vec3 w=n*n;
  return w.x*sampleLobe(c,face.x)+w.y*sampleLobe(c,face.y)+w.z*sampleLobe(c,face.z);
}`;

export function daylight(renderer, solid, uniforms, type) {
  const size = renderer.capabilities.maxTextureSize >= 4096 ? 3072 : 1536;
  const height = Math.round(size * 0.6);
  const light = new T.OrthographicCamera(-20, 20, 12, -12, 1, 72);
  const map = new T.WebGLRenderTarget(size, height, {
    type, minFilter: T.NearestFilter, magFilter: T.NearestFilter,
    depthTexture: new T.DepthTexture(size, height),
  });
  const mobile = new T.WebGLRenderTarget(size / 2, Math.ceil(height / 2), {
    format: T.RedFormat, depthTexture: new T.DepthTexture(size / 2, Math.ceil(height / 2)),
  });
  const beam = new T.PerspectiveCamera(82, 1, 0.04, 14);
  const beamMap = new T.WebGLRenderTarget(1024, 1024, {
    format: T.RedFormat, depthTexture: new T.DepthTexture(1024, 1024),
  });
  const u = {
    beamDepth: { value: beamMap.depthTexture }, beamVP: { value: new T.Matrix4() },
    emitter: { value: beam.position },
    movingDepth: { value: mobile.depthTexture },
    sunDepth: { value: map.depthTexture }, flux: { value: map.texture },
    lightVP: { value: new T.Matrix4() }, inverseLight: { value: new T.Matrix4() },
    levels: { value: type === T.HalfFloatType ? 32 : 8 },
    sun: { value: sunlight }, center: { value: 0 }, probes: { value: null },
  };
  const flux = new T.ShaderMaterial({ uniforms, defines, vertexShader: worldVertex, fragmentShader: fluxFragment, side: T.DoubleSide });
  const depth = new T.ShaderMaterial({
    uniforms, vertexShader: worldVertex, defines,
    fragmentShader: inputs + 'void main(){if(kind==MAT_LIGHT) discard;gl_FragColor=vec4(0.);}',
    side: T.DoubleSide, colorWrite: false,
  });
  function capture(target, material, layer, from = light) {
    renderer.setRenderTarget(target);
    from.layers.set(layer);
    solid.overrideMaterial = material;
    renderer.render(solid, from);
    solid.overrideMaterial = null;
  }
  const bake = quad(transfer, u);
  const volumes = new Map();
  let current;
  function fixed(z, changed) {
    const room = z < -25 ? lido : hall;
    const moved = current !== room;
    if (!moved && !changed.depth) return;
    current = room;
    const center = (room.start + room.end) * 0.5;
    u.center.value = center;
    light.position.set(0, 3.2, center).addScaledVector(sunlight, 36);
    light.lookAt(0, 3.2, center);
    light.updateMatrixWorld();
    u.lightVP.value.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse);
    u.inverseLight.value.copy(u.lightVP.value).invert();
    capture(map, flux, 0);
    const volume = volumes.get(room) ?? new T.WebGLRenderTarget(512, 264, { type, depthBuffer: false });
    if (!volumes.has(room) || changed.bounce) bake(renderer, volume);
    volumes.set(room, volume);
    u.probes.value = volume.texture;
  }
  const aim = new T.Vector3();
  function update(camera, changed) {
    fixed(camera.position.z, changed);
    if (uniforms.torch.value) {
      beam.position.set(0.19, -0.215, -0.09).applyMatrix4(camera.matrixWorld);
      beam.lookAt(aim.set(0, -0.075, -3.8).applyMatrix4(camera.matrixWorld));
      beam.updateMatrixWorld();
      u.beamVP.value.multiplyMatrices(beam.projectionMatrix, beam.matrixWorldInverse);
      capture(beamMap, depth, 0, beam);
    }
    capture(mobile, depth, 1);
    renderer.setRenderTarget(null);
  }
  return { u, update };
}
