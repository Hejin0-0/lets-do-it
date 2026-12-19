import * as T from 'three';

export const sunlight = new T.Vector3(-1, 0.465, -0.41).normalize();

const screenVertex = `
varying vec2 st;
void main(){
  st=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`;

export function pass(renderer, target, uniforms, fragmentShader) {
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: screenVertex,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    }),
  );
  const eye = new T.Camera();
  quad.frustumCulled = false;
  return () => {
    renderer.setRenderTarget(target);
    renderer.render(quad, eye);
  };
}

export const shadow = `
uniform mat4 lightSpace;
uniform sampler2D sunDepth;
float clearSky(vec3 q){
  return step(q.z,texture2D(sunDepth,q.xy).r);
}
float sunAt(vec3 p,vec3 n){
  vec3 q=(lightSpace*vec4(p+n*.018,1.)).xyz*.5+.5;
  q.z-=.00016;
  float v=0.;
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++)
    v+=clearSky(q+vec3(float(i),float(j),0.)/2048.);
  return v/9.;
}`;

// The sun sees only the first surface along each ray. Its projected area
// already contains the source cosine, so the gather needs just the receiver.
const gather = `
uniform sampler2D sunDepth, flux;
uniform mat4 worldFromLight;
const float golden=0.618033989;
void main(){
  float layer=floor(gl_FragCoord.x/41.);
  vec3 p=vec3(mod(gl_FragCoord.x,41.)-.5,layer,gl_FragCoord.y-.5)*.5-vec3(10.,2.5,15.);
  vec3 sum=vec3(0.);
  for (int i=0;i<1024;i++){
    vec2 uv=vec2(fract((float(i)+.5)*golden),(float(i)+.5)/1024.);
    vec3 reflected=texture2D(flux,uv).rgb;
    vec3 q=(worldFromLight*vec4(vec3(uv,texture2D(sunDepth,uv).r)*2.-1.,1.)).xyz;
    if (abs(q.x)>9.94 || abs(q.z)>15.01 || q.y>6.) continue;
    vec3 delta=q-p;
    float d2=dot(delta,delta)+1.3;
    if(q.y<-.35 && p.y>0.){
      vec2 crossing=mix(q.xz,p.xz,-q.y/(p.y-q.y));
      if(abs(crossing.x)>6. || abs(crossing.y)>11.) continue;
    }
    sum+=reflected*(.25+.75*abs(delta.y)*inversesqrt(d2))/d2;
  }
  gl_FragColor=vec4(sum*(40.*26./(1024.*3.14159)),1.);
}`;

export const irradiance = `
uniform sampler2D volume;
vec3 indirect(vec3 p){
  vec3 v=clamp((p+vec3(10.,2.5,15.))*2.,vec3(0.),vec3(40.,25.,60.));
  vec2 uv=(v.xz+.5+vec2(41.*floor(v.y),0.))/vec2(1066.,61.);
  return mix(texture2D(volume,uv).rgb,texture2D(volume,uv+vec2(1./26.,0.)).rgb,fract(v.y));
}`;

export function bake(renderer, geometry, material, type) {
  const sun = new T.OrthographicCamera(-20, 20, 13, -13, 1, 70);
  sun.position.copy(sunlight).multiplyScalar(32);
  sun.lookAt(0, 0, 0);
  sun.updateMatrixWorld();
  const lightSpace = new T.Matrix4().multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse);
  const map = new T.WebGLRenderTarget(2048, 2048, {
    depthTexture: new T.DepthTexture(2048, 2048),
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  });
  renderer.setRenderTarget(map);
  renderer.render(new T.Mesh(geometry, material), sun);
  const volume = new T.WebGLRenderTarget(41 * 26, 61, { type, depthBuffer: false });
  const sunDepth = { value: map.depthTexture };
  pass(
    renderer,
    volume,
    {
      flux: { value: map.texture },
      sunDepth,
      worldFromLight: { value: lightSpace.clone().invert() },
    },
    gather,
  )();
  renderer.setRenderTarget(null);
  return { lightSpace: { value: lightSpace }, sunDepth, volume: { value: volume.texture } };
}
