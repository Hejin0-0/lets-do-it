import { sunshine } from './transport.js';

export const atmosphere = sunshine + `
varying vec2 vUv;
uniform sampler2D sceneDepth;
uniform mat4 worldFromClip;
uniform vec3 eye;
vec3 world(vec2 uv){
  vec4 point=worldFromClip*vec4(uv*2.-1.,texture2D(sceneDepth,uv).x*2.-1.,1.);
  return point.xyz/point.w;
}
float jitter(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))));}
void main(){
  vec3 dest=world(vUv);
  vec3 ray=dest-eye;
  float lengthInAir=min(length(ray),34.);
  vec3 segment=normalize(ray)*lengthInAir/36.;
  vec3 pos=eye+segment*jitter(gl_FragCoord.xy);
  float scattering=0.;
  for(int i=0;i<36;i++){
    float inRoom=step(abs(pos.x),10.)*step(-2.6,pos.y)*step(pos.y,9.);
    float isHall=step(abs(pos.z),15.);
    float isLido=step(abs(pos.z+48.),14.);
    scattering+=visibleSun(pos)*inRoom*(isHall+.22*isLido);
    pos+=segment;
  }
  float lit=scattering*lengthInAir/36.;
  float phase=pow(max(0.,dot(normalize(ray),sun)),6.);
  vec3 fog=vec3(1.,.666,.341)*lit*(.019+.095*phase);
  gl_FragColor=vec4(fog,lengthInAir/34.);
}`;

export const lens = `
varying vec2 vUv;
uniform sampler2D picture, reflection, sceneDepth, vapor, dirt;
uniform mat4 worldFromClip, mirrorVP;
uniform vec3 eye;
uniform vec4 pool;
uniform vec3 ring;
uniform float time, exposureScale;
uniform vec2 frame;
float sat(float v){return clamp(v,0.,1.);}
float noise(vec2 x){
  vec3 p=fract(x.xyx*vec3(.1031,.1030,.0973));
  p+=dot(p,p.yxz+33.33);
  return fract((p.x+p.y)*p.z);
}
vec3 world(vec2 uv){
  vec4 q=worldFromClip*vec4(uv*2.-1.,texture2D(sceneDepth,uv).r*2.-1.,1.);
  return q.xyz/q.w;
}
float occlusion(vec2 uv,vec3 p,vec3 normal,float d){
  float total=0.;
  float a=noise(gl_FragCoord.xy)*6.28;
  vec2 v=vec2(cos(a),sin(a));
  for(int i=0;i<10;i++){
    float radius=(.029+.025*float(i))/max(.45,d);
    vec3 q=world(clamp(uv+v*radius*vec2(frame.y/frame.x,1.),vec2(0.),vec2(1.)))-p;
    total+=max(0.,dot(q,normal)*inversesqrt(dot(q,q)+.00005)-.075)*max(0.,1.-length(q)*1.82);
    v=mat2(-.737,.675,-.675,-.737)*v;
  }
  return max(.24,1.-.19*total);
}
vec3 water(vec2 uv,vec3 p,vec3 ray,vec3 scene){
  float dist=(pool.w-eye.y)/min(ray.y,-.0001);
  vec3 hit=eye+dist*ray;
  if(ray.y>-.0001 || p.y>=pool.w || abs(hit.x)>pool.x || hit.z<pool.y || hit.z>pool.z) return scene;
  vec2 q=hit.xz;
  float play=step(.0,-hit.z-32.);
  float scale=hit.z < -65. ? .64 : .32+.65*play;
  vec2 raw=texture2D(dirt,q*.16+time*vec2(.016,.012)).rg;
  float a=sin(dot(q,vec2(5.7,2.5))+time*1.34+raw.x*2.);
  float b=cos(dot(q,vec2(-4.2,7.8))-time*1.12+.6*a);
  float c=sin(dot(q,vec2(8.9,15.1))+time*2.05+b);
  vec2 slope=scale*(vec2(a-.53*b+.51*c,b+.39*a+.35*c)*.044 + (raw-.4)*.18);
  vec2 arrival=q-ring.xy;
  float t=time-ring.z;
  float pulse=length(arrival)-1.42*t;
  slope+=normalize(arrival+vec2(.00001))*.13*sin(27.*pulse)*exp(-5.*abs(pulse)-t*1.55);
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  vec4 clip=mirrorVP*vec4(hit,1.);
  vec2 projected=clip.xy/clip.w*.5+.5;
  vec3 reflected=texture2D(reflection,clamp(projected+slope*.29,.002,.998)).rgb;
  vec3 transmitted=texture2D(picture,uv+slope*.092).rgb;
  float depth=max(0.,length(p-eye)-dist);
  vec3 medium=mix(vec3(.028,.037,.027), vec3(.028,.19,.188),play);
  if(hit.z< -65.) medium=vec3(.013,.057,.038);
  vec3 extinction=exp(-depth*mix(vec3(2.7,2.3,2.1),vec3(.68,.29,.21),play));
  vec3 under=mix(medium,transmitted,extinction);
  if(hit.z< -65.) under=mix(under,medium,.56);
  float f=.042+.94*pow(1.-sat(dot(n,-ray)),hit.z< -65.?3.05:4.35);
  return mix(under,reflected,f);
}
vec3 film(vec3 v){
  vec3 a=(v*(2.51*v+.03))/(v*(2.43*v+.59)+.14);
  return pow(clamp(a,0.,1.),vec3(1./2.24));
}
void main(){
  vec2 screen=vUv-.5;
  float r2=dot(screen,screen);
  vec2 uv=.5+screen*(.965+.07*r2);
  vec3 p=world(uv);
  vec3 ray=normalize(p-eye);
  float d=length(p-eye);
  vec3 normal=normalize(cross(dFdx(p),dFdy(p)));
  vec3 hdr=texture2D(picture,uv).rgb;
  float occ=occlusion(uv,p,normal,d);
  hdr*=mix(1.,occ,1.-smoothstep(18.,27.,d));
  hdr=water(uv,p,ray,hdr);
  vec4 fog=texture2D(vapor,uv);
  hdr=mix(hdr,vec3(.147,.172,.196),1.-exp(-fog.a*.33))+fog.rgb;
  vec3 bloom=textureLod(picture,uv,4.).rgb*.56+textureLod(picture,uv,6.).rgb*.44;
  hdr+=.094*max(vec3(0.),bloom-.59);
  float vignette=1.-.7*r2;
  vec3 color=film(hdr*exposureScale*vignette);
  color+=.014*(noise(gl_FragCoord.xy+fract(time))-.5);
  gl_FragColor=vec4(color,1.);
}`;
