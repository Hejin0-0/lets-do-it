import * as T from 'three';
import { rng } from './kit.js';
import { sunshine } from './transport.js';

const vertex = sunshine + `
uniform float time,torch;
uniform vec3 look;
varying vec4 tint;
void main(){
  vec3 p=position;
  float seed=dot(p,vec3(148.39,19.33,1.42));
  p+=vec3(sin(time*.243+seed),sin(time*.38+4.*seed),cos(time*.216+3.*seed))*.087;
  vec4 v=viewMatrix*vec4(p,1.);
  float d=length(v.xyz);
  float on=smoothstep(.23,.94,d)*(1.-smoothstep(6.,14.,d));
  float near=1.-smoothstep(.42,1.48,d);
  float beam=dot(look,normalize(p-cameraPosition));
  float flame=torch*smoothstep(.84,.973,beam)/(1.+d*d*.176);
  float shaft=abs(p.z)<15.?visibleSun(p):0.;
  float fade=.43+.41*sin(.49*time+seed);
  tint=vec4(flame*vec3(.63,.81,1.4)+shaft*vec3(1.2,.74,.32),on*fade*(.75-.48*near));
  gl_Position=projectionMatrix*v;
  gl_PointSize=clamp((3.+sin(seed))/max(.5,d)+.56+near*3.,1.,8.);
}`;

export function dust(uniforms) {
  const random = rng(6302);
  const pos = [];
  for (let i = 0; i < 8600; i++) {
    if (i < 2850) pos.push(random() * 9.1 - 4.55, random() * 3.32 + 0.17, -28.8 + random() * 8.6);
    else pos.push(random() * 19 - 9.5, random() * 7.7 - 1.42, random() * 29 - 14.5);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  const material = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: vertex, fragmentShader: `
      varying vec4 tint;
      void main(){
        float disc=1.-smoothstep(.09,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(tint.rgb,tint.a*disc);
      }`,
  });
  const cloud = new T.Points(g, material);
  cloud.layers.set(2);
  return cloud;
}
