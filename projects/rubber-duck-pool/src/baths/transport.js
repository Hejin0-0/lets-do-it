import * as T from 'three';
import { defines, inputs, worldVertex } from './batch.js';
import { bath, bedLevel, ceramic, clerestory, hall, lido, main, playPool, spa, wetStart, slope, shallow, bottom } from './plan.js';

export const sunlight = new T.Vector3(-1, 0.341, 0.327).normalize();

const skylight = new T.Vector3(0.326, 1, 0.178).normalize();
const panelSize = (bath.start - bath.end) / 2;
const galleryMid = (spa.start + spa.end) / 2;

export const glassProjection = `
bool mosaicFloor(vec3 at,vec3 normal){
  return at.z<${spa.start}. && normal.y>.9 && abs(at.y-(${bedLevel}))<.01;
}
vec3 mosaicColor(vec2 at,float mip){
  vec2 uv=vec2(.5+at.x/${panelSize},(at.y-(${bath.end}.))/${panelSize});
  float edge=abs(uv.x-.5);
  if(edge>.5){
    float fillet=step(.008,abs(fract((edge-.5)*9.)-.5));
    return mix(vec3(.68,.44,.105),vec3(.037,.176,.15),fillet);
  }
  vec3 enamel=textureLod(rose,vec2(uv.x,fract(uv.y)),mip).rgb;
  return pow(enamel,vec3(1.14))*vec3(.53,.65,.52);
}
const vec2 paneExtent=vec2(${clerestory.halfWidth},${clerestory.paneLength});
const vec2 roofSize=vec2(${clerestory.width},${spa.start - spa.end}.);
vec2 roofUV(vec3 p,vec3 ray){
  vec2 location=p.xz+ray.xz*(${spa.height}-p.y)/max(.003,ray.y);
  return (location-vec2(.0,${galleryMid}.))/roofSize+.5;
}
vec3 roseLight(vec2 uv,float level){
  vec2 local=(uv-.5)*roofSize/paneExtent;
  vec2 panel=vec2(.5+.5*local.x,1.-abs(local.y));
  vec3 pane=textureLod(rose,panel,level).rgb;
  vec2 offset=panel-.5;
  float iris=cos(4.*atan(offset.x,offset.y));
  float flower=smoothstep(.19,.27,length(offset))*smoothstep(.14,.54,pane.r-pane.g);
  pane=mix(pane,pane.bgr*vec3(.73,.89,1.15),flower*smoothstep(-.04,.04,iris));
  return pow(max(vec3(.001),pane),vec3(1.39))*vec3(.98,1.06,1.11);
}
vec3 glazing(vec2 uv){
  vec2 extent=paneExtent/roofSize;
  vec2 coverage=1.-smoothstep(extent-.008,extent,abs(uv-.5));
  return (roseLight(uv,1.65)+.01)*coverage.x*coverage.y;
}`;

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
float moisture(vec2 pos,float y){
  float film=texture2D(dirt,pos*.38).g*.65+texture2D(dirt,pos.yx*.129).g*.35;
  return max(1.-smoothstep(-2.28,-2.04,y),smoothstep(.44,.67,1.-film));
}`;

const fluxFragment = inputs + `
uniform sampler2D dirt, faience, rose;
uniform vec3 sun;
${glassProjection}
uniform float levels;
${moisture}
void main(){
  if(kind == MAT_TAG || kind == MAT_PRINT || kind == MAT_ROSE || kind == MAT_GRASS) discard;
  vec3 normal = normalize(gl_FrontFacing ? n : -n);
  vec3 albedo = base;
  float wet=0.;
  if(kind == MAT_POOL || kind == MAT_DECK || kind == MAT_TILE){
    vec2 coord=abs(normal.y)>.62?p.xz:abs(normal.x)>.62?p.zy:p.xy;
    float mineral=texture2D(dirt,coord*.38).g;
    if(p.z>-16.){
      float size=kind==MAT_DECK?.256:kind==MAT_POOL?${ceramic.pitch}:.164;
      vec3 enamel=texture2D(faience,(coord+vec2(${ceramic.x},${ceramic.y}))/(12.*size)).rgb;
      vec3 ceramic=kind==MAT_DECK?vec3(.75,.69,.56):mix(vec3(.74),enamel*3.48,.72);
      albedo*=ceramic*(.38+.694*mineral);
      wet=step(.5,moisture(coord,p.y));
    }
  }
  if(p.z< -68.){
    if(kind==MAT_POOL && mosaicFloor(p,normal)) albedo=mosaicColor(p.xz,2.15);
    albedo*=glazing(roofUV(p,sun));
  }
  // The high bit selects the wet BRDF. Keep all codes representable even on RGBA8 targets.
  vec3 d = normal / dot(abs(normal),vec3(1.));
  vec2 oct = d.z < 0. ? (1.-abs(d.yx))*mix(vec2(-1.),vec2(1.),step(0.,d.xy)) : d.xy;
  vec2 code=floor((oct*.5+.5)*(levels-1.)+.5);
  float bins=levels*levels;
  gl_FragColor=vec4(albedo,(code.x+levels*code.y+bins*wet)/(bins*2.-1.));
}`;

const probeGrid = `
void probe(out vec3 r,out vec3 axis){
  float lobe=floor(gl_FragCoord.y/44.);
  axis=lobe<2.?vec3(1,0,0):lobe<4.?vec3(0,1,0):vec3(0,0,1);
  axis*=mod(lobe,2.)==0.?1.:-1.;
  vec3 cell=vec3(mod(gl_FragCoord.x,32.),floor(gl_FragCoord.x/32.)+.5,mod(gl_FragCoord.y,44.));
  r=(cell-.5)*vec3(22./31.,12./15.,32./43.)+vec3(-11.,-2.75,center-16.);
}`;

const transfer = `
uniform mat4 inverseLight;
uniform sampler2D flux, sunDepth;
uniform float center, levels, projectedArea;
uniform vec3 sun;
${probeGrid}
const vec2 poolSize = vec2(${main.half}.,${main.start}.);
vec3 decode(float code){
  vec2 f=vec2(mod(code,levels),floor(code/levels))/(levels-1.)*2.-1.;
  vec3 d=vec3(f,1.-abs(f.x)-abs(f.y));
  d.xy -= sign(d.xy)*max(0.,-d.z);
  return normalize(d);
}
void main(){
  vec3 r,axis;
  probe(r,axis);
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
      // The narrow reflected lobe on horizontal surfaces is integrated separately.
      float tail=normal.y>.78?.14:1.;
      light=mix(source.rgb,vec3(9.*tail*pow(alignment,16.)),fresnel);
    }
    float dd=dot(delta,delta)+1.36;
    sum+=light*receive*emit/(dd*dd);
  }
  // The sun map samples projected area, already weighted by the incidence cosine.
  gl_FragColor=vec4(sum*projectedArea/(1024.*3.14159265),1.);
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

const scatter = diffuse + probeGrid + sunshine + `
uniform vec3 shell,well;
uniform sampler2D dirt, rose;
uniform float poolOffset;
${moisture}
${glassProjection}
bool overBasin(vec3 p){
  return all(lessThan(abs(p.xz-vec2(0.,poolOffset)),well.xz));
}
vec3 leaveBox(vec3 ro,vec3 dir,vec3 extent,out vec3 n){
  vec3 exitT=(sign(dir)*extent-ro)/dir;
  float t=min(exitT.x,min(exitT.y,exitT.z));
  n=-sign(dir)*step(exitT,vec3(t));
  return ro+dir*t;
}
vec3 returnFromWall(vec3 origin,vec3 ray){
  vec3 n,at;
  bool below=origin.y<0.;
  if(!below){
    vec3 mid=vec3(0.,shell.y*.5,0.);
    at=mid+leaveBox(origin-mid,ray,vec3(shell.x,mid.y,shell.z),n);
    if(n.y>.5 && overBasin(at)){
      below=true;
      origin=at;
    }
  }
  if(below){
    vec3 mid=vec3(0.,-well.y*.5,poolOffset);
    at=mid+leaveBox(origin-mid,ray,vec3(well.x,-mid.y,well.z),n);
    if(n.y<-.5){
      mid=vec3(0.,shell.y*.5,0.);
      at=mid+leaveBox(at-mid,ray,vec3(shell.x,mid.y,shell.z),n);
    }
  }
  bool gallery=center< -65.;
  bool play=center< -25. && !gallery;
  if(!gallery && abs(n.x)>.5 && at.y>1.2 && (play||at.x<0.)) return vec3(0.);
  if(play && abs(n.z)>.5 && at.y>1.5) return vec3(0.);
  if(gallery && n.y<-.5 && all(lessThan(abs(at.xz),paneExtent)))return vec3(0.);
  vec3 tile=play?vec3(.39,.714,.78):vec3(.118,.351,.319);
  vec3 chalk=gallery?vec3(.52,.4,.25):vec3(.29,.249,.181);
  vec3 material=at.y<-.001?tile:n.y>.5?vec3(.41,.34,.256):chalk;
  at.z+=center;
  return material*indirect(at,n);
}
vec3 poolReturn(vec3 r,vec3 axis,vec3 incident){
  const float water=${bath.level};
  vec3 dir=reflect(incident,vec3(0.,1.,0.));
  float receive=dot(axis,-dir);
  if(r.y<=water || receive<=0.)return vec3(0.);
  vec3 at=r-dir*((r.y-water)/dir.y);
  if(!overBasin(at))return vec3(0.);
  at.z+=center;
  float fresnel=.024+.976*pow(1.-sun.y,5.);
  return receive*fresnel*visibleSun(at+vec3(0.,.01,0.))*glazing(roofUV(at,sun));
}
float deposit(vec3 p,float damp,float facing){
  float f=.041+.959*pow(1.-facing,5.);
  return f*damp*visibleSun(p+vec3(0.,.036,0.));
}
float horizontal(vec3 r,vec3 axis,vec3 incident){
  vec3 dir=reflect(incident,vec3(0.,1.,0.));
  // dir travels from the glossy surface to the receiver, whose normal points back towards the source.
  float receive=dot(axis,-dir);
  if(dir.y<.075 || receive<=0.)return 0.;
  vec3 at=r-dir*(r.y/dir.y);
  if(r.y>0. && !overBasin(at)){
    if(any(greaterThan(abs(at.xz),shell.xz)))return 0.;
    return receive*deposit(at,moisture(at.xz,0.),sun.y);
  }
  at=r-dir*((r.y-(${shallow}))/dir.y);
  if(r.y>${shallow} && at.z>=${slope.high}. && overBasin(at))
    return receive*deposit(at,.51+.49*moisture(at.xz,at.y),sun.y);
  at=r-dir*((r.y-(${main.level}))/dir.y);
  if(r.y>${main.level} && at.z<=${wetStart} && overBasin(at))
    return receive*deposit(at,1.,sun.y);
  return 0.;
}
float incline(vec3 r,vec3 axis,vec3 incident){
  const float grade=${(shallow-bottom)/(slope.high-slope.low)};
  vec3 normal=normalize(vec3(0.,1.,-grade));
  vec3 dir=reflect(incident,normal);
  float receive=dot(axis,-dir);
  if(dir.y<.075 || receive<=0.)return 0.;
  if(r.y>0. && !overBasin(r-dir*(r.y/dir.y)))return 0.;
  float t=(r.y-(${shallow})-grade*(r.z-${slope.high}.))/(dir.y-grade*dir.z);
  vec3 at=r-dir*t;
  if(t<=0. || abs(at.x)>=well.x || at.z<=${wetStart} || at.z>=${slope.high}.)return 0.;
  return receive*deposit(at,.51+.49*moisture(at.xz,at.y),dot(normal,sun));
}
void main(){
  vec3 r,axis;
  probe(r,axis);
  vec3 origin=r-vec3(.0,.0,center);
  float low=overBasin(origin)?-well.y:0.;
  origin=clamp(origin,vec3(-shell.x,low,-shell.z)+.064,shell-.064);
  vec3 tangent=abs(axis.y)<.5?vec3(0.,1.,0.):vec3(1.,0.,0.);
  vec3 second=vec3(0.);
  float gloss=0.;
  vec3 reflected=vec3(0.);
  vec3 incident=-sun;
  vec3 side=normalize(cross(incident,vec3(0.,1.,0.)));
  for(int i=0;i<48;i++){
    float s=(float(i)+.5)/48.;
    vec2 disk=sqrt(s)*vec2(cos(float(i)*2.39996+.85),sin(float(i)*2.39996+.85));
    vec3 ray=tangent*disk.x+cross(axis,tangent)*disk.y+axis*sqrt(1.-s);
    second+=returnFromWall(origin,ray);
    vec3 tangentRay=disk.x*side+disk.y*cross(incident,side);
    if(center==0.){
      vec3 spec=normalize(incident+.285*tangentRay);
      gloss+=horizontal(origin,axis,spec)+incline(origin,axis,spec);
    }else if(center< -65.){
      reflected+=poolReturn(origin,axis,normalize(incident+.112*tangentRay));
    }
  }
  vec3 first=texelFetch(probes,ivec2(gl_FragCoord.xy),0).rgb;
  gl_FragColor=vec4(first+(second+vec3(gloss)*.86+reflected)/48.,1.);
}`;

const baths = { room: hall, pool: main, sun: sunlight, extent: 12 };
const leisure = { room: lido, pool: playPool, sun: sunlight, extent: 12 };
const gallery = { room: spa, pool: bath, sun: skylight, extent: 16 };

export function lightingAt(z) {
  return z < -65 ? gallery : z < -25 ? leisure : baths;
}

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
    projectedArea: { value: 960 },
    shell: { value: new T.Vector3() }, well: { value: new T.Vector3() },
    dirt: uniforms.dirt, rose: uniforms.rose, poolOffset: { value: 0 },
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
  const first = new T.WebGLRenderTarget(512, 264, { type, depthBuffer: false });
  const bake = quad(transfer, u), exchange = quad(scatter, u);
  const volumes = new Map();
  let current;
  function fixed({ room, pool, sun, extent }, changed) {
    if (current === room && !changed.depth) return;
    current = room;
    const center = (room.start + room.end) * 0.5;
    u.center.value = center;
    u.poolOffset.value = (pool.start + pool.end) / 2 - center;
    u.shell.value.set(room.half, room.height, (room.start - room.end) / 2);
    u.well.value.set(pool.half, pool === main ? -bottom : -bedLevel, (pool.start - pool.end) / 2);
    u.sun.value = sun;
    light.top = extent;
    light.bottom = -light.top;
    light.updateProjectionMatrix();
    u.projectedArea.value = (light.right - light.left) * (light.top - light.bottom);
    light.position.set(0, 3.2, center).addScaledVector(u.sun.value, 36);
    light.lookAt(0, 3.2, center);
    light.updateMatrixWorld();
    u.lightVP.value.multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse);
    u.inverseLight.value.copy(u.lightVP.value).invert();
    capture(map, flux, 0);
    const volume = volumes.get(room) ?? new T.WebGLRenderTarget(512, 264, { type, depthBuffer: false });
    if (!volumes.has(room) || changed.bounce) {
      bake(renderer, first);
      u.probes.value = first.texture;
      exchange(renderer, volume);
    }
    volumes.set(room, volume);
    u.probes.value = volume.texture;
  }
  const aim = new T.Vector3();
  function update(camera, zone, changed) {
    fixed(zone, changed);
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
