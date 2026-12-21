import { bedLevel, passageEnd } from './plan.js';
import { glassProjection, moisture, sunshine } from './transport.js';

export const atmosphere = sunshine + `
varying vec2 vUv;
uniform sampler2D sceneDepth, rose;
${glassProjection}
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
  vec3 color=vec3(0.);
  for(int i=0;i<36;i++){
    float inRoom=step(abs(pos.x),10.)*step(-2.6,pos.y)*step(pos.y,9.);
    float isHall=step(abs(pos.z),15.);
    float isLido=step(abs(pos.z+48.),14.);
    float visible=visibleSun(pos)*inRoom;
    scattering+=visible*(isHall+.22*isLido);
    if(i%3==0 && pos.z < -69. && eye.z < -65.){
      vec2 panel=roofUV(pos,sun);
      color+=visible*glazing(panel);
    }
    pos+=segment;
  }
  float lit=scattering*lengthInAir/36.;
  float phase=pow(max(0.,dot(normalize(ray),sun)),6.);
  vec3 fog=vec3(1.,.666,.341)*lit*(.0044+.043*phase);
  fog+=color*lengthInAir*(.00034+.00051*phase);
  gl_FragColor=vec4(fog,lengthInAir/34.);
}`;

export const lens = sunshine + `
varying vec2 vUv;
uniform sampler2D picture, reflection, deckMirror, sceneDepth, vapor, dirt, rose;
${moisture}
uniform mat4 worldFromClip, mirrorVP, deckVP;
uniform vec3 eye;
uniform vec4 pool;
uniform vec3 ring;
uniform float time, reading, torch;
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
vec2 swell(vec2 q,float pixel){
  vec2 slope=vec2(0.);
  vec2 dir=vec2(.9348,.3551);
  float k=3.41;
  for(int i=0;i<13;i++){
    float scale=(.0165+.005*cos(float(i)*1.395))*(1.-smoothstep(.52,2.61,k*pixel));
    float phase=k*dot(dir,q)-sqrt(9.81*k)*time+float(i)*1.832;
    slope+=dir*cos(phase)*scale;
    dir=mat2(-.728,.685,-.685,-.728)*dir;
    k*=1.247;
  }
  return slope;
}
float poolLight(vec3 p,float pixel){
  vec2 q=p.xz+vec2(-.91,-.26)*(.12+p.y);
  vec2 dir=vec2(.485,.874);
  vec3 curvature=vec3(0.);
  for(int i=0;i<8;i++){
    float k=6.4+float(i)*3.38;
    float w=sin(dot(q,dir)*k-sqrt(9.81*k)*time+float(i)*1.451);
    curvature+=vec3(dir*dir,dir.x*dir.y)*w*(1.-smoothstep(.77,2.72,k*pixel));
    dir=mat2(.392,.92,-.92,.392)*dir;
  }
  vec3 h=curvature*min(.28,abs(p.y+.12)*.24);
  float det=(1.-h.x)*(1.-h.y)-h.z*h.z;
  float gain=.108/(.061+det*det);
  return .88+gain*.67;
}
vec2 mirrorUV(vec3 at){
  vec4 v=mirrorVP*vec4(at,1.);
  return .5+.5*v.xy/v.w;
}
vec3 mirrorWater(vec3 hit,vec3 ray,vec3 n,float level){
  vec3 direction=reflect(ray,n);
  vec2 base=mirrorUV(hit);
  float distanceToRoof=(9.-hit.y)/max(.22,direction.y);
  vec2 projection=mirrorUV(hit+direction*min(12.,distanceToRoof));
  vec2 edge=min(projection,1.-projection);
  float inside=smoothstep(.0,.069,min(edge.x,edge.y));
  vec2 coordinate=mix(base,projection,inside);
  return textureLod(reflection,coordinate,level).rgb;
}
vec3 tesserae(vec3 hit,vec3 ray,vec3 n,vec3 under){
  vec3 transmitted=refract(ray,n,.7502);
  float travel=(${bedLevel}-hit.y)/transmitted.y;
  vec2 pos=hit.xz+travel*transmitted.xz;
  vec2 location=vec2(pos.x,pos.y-.5*(pool.y+pool.z));
  float inset=min(pool.x-abs(location.x),.5*(pool.z-pool.y)-abs(location.y));
  float visibility=smoothstep(.15,.62,inset);
  vec2 piece=pos*32.;
  vec2 edge=abs(fract(piece)-.5);
  float grout=1.-smoothstep(.393,.49,max(edge.x,edge.y));
  vec2 cell=(floor(piece)+.5)/32.;
  vec2 uv=vec2(cell.x/(2.*pool.x), (cell.y-pool.y)/(pool.z-pool.y));
  float filtering=clamp(log2(max(2.,length(fwidth(uv))*1024.)),1.,5.);
  vec3 mosaic=textureLod(rose,uv+vec2(.5,0.),filtering).rgb;
  float focus=poolLight(vec3(cell.x,${bedLevel},cell.y),.035);
  float intensity=.32+.37*focus+.52*noise(floor(piece));
  vec3 ceramic=pow(mosaic,vec3(1.27))*vec3(.435,.574,.452);
  vec3 extinction=exp(-travel*vec3(.35,.22,.24));
  return mix(under,vec3(.003,.018,.019)+ceramic*intensity*extinction*(.73+.27*grout),visibility);
}
vec3 water(vec2 uv,vec3 p,vec3 ray,vec3 scene){
  float dist=(pool.w-eye.y)/min(ray.y,-.0001);
  vec3 hit=eye+dist*ray;
  if(ray.y>-.0001 || p.y>=pool.w || abs(hit.x)>pool.x || hit.z<pool.y || hit.z>pool.z) return scene;
  vec2 q=hit.xz;
  bool hall=hit.z> -32., spa=hit.z< -65.;
  float scale=hall?.187:spa?.376:.893;
  float pixel=1.38*dist/(frame.y*max(.06,abs(ray.y)));
  vec2 slope=scale*swell(q,pixel);
  vec2 arrival=q-ring.xy;
  float t=time-ring.z;
  float pulse=length(arrival)-1.42*t;
  slope+=normalize(arrival+vec2(.00001))*.097*sin(27.*pulse)*exp(-5.*abs(pulse)-t*1.55);
  float toWall=min(pool.x-abs(hit.x),min(hit.z-pool.y,pool.z-hit.z));
  slope*=smoothstep(.01,.21,toWall);
  vec3 n=normalize(vec3(slope.x,1.,slope.y));
  float depth=max(0.,length(p-eye)-dist);
  vec2 bend=slope*min(.145,depth*.087);
  float covered=step(pool.w,world(uv+bend).y);
  vec3 transmitted=mix(scene,textureLod(picture,uv+bend,0.).rgb,1.-covered);
  vec3 medium=hall?vec3(.006,.009,.007):spa?vec3(.006,.035,.024):vec3(.004,.154,.218);
  vec3 extinction=exp(-depth*(hall?vec3(5.2,4.31,3.3):spa?vec3(1.52,.93,.96):vec3(1.07,.43,.297)));
  vec3 under=mix(medium,transmitted,extinction);
  if(hall)under*=.645;
  else if(spa) under=tesserae(hit,ray,n,mix(medium,under,.4));
  else under*=vec3(.57,1.19,1.401)*poolLight(p,pixel);
  float nv=sat(dot(n,-ray));
  float f=.024+.973*pow(1.-nv,4.76);
  float level=.19+smoothstep(5.,19.,dist)*.64;
  vec3 reflected=mirrorWater(hit,ray,n,level);
  if(spa) f=.34+.64*pow(1.-nv,2.28);
  else if(!hall) f=.063+.911*pow(1.-nv,3.76);
  float wet=smoothstep(.009,.095,toWall);
  vec3 surface=mix(under,reflected,f*wet);
  if(!spa){
    float spec=pow(sat(dot(reflect(ray,n),sun)),847.);
    surface+=vec3(9.9,7.78,5.43)*spec*visibleSun(hit)*wet;
  }
  return surface;
}
vec3 wetDeck(vec3 p,vec3 ray,vec3 color,float rough){
  if(abs(p.y)>.004 || eye.y<=0. || ray.y>=0. || rough>=.999) return color;
  float age=1.-smoothstep(29.,35.,-p.z);
  float spread=moisture(p.xz,.0);
  float wet=age*spread+(1.-age)*(.19+.77*spread);
  float smoothFace=1.-smoothstep(.42,.75,rough);
  float film=wet*smoothFace;
  if(film<.012) return color;
  vec4 v=deckVP*vec4(p,1.);
  vec2 uv=.5+.5*v.xy/v.w;
  vec2 grain=texture2D(dirt,p.xz*.85).rg-vec2(.45);
  vec2 shrink=min(uv,1.-uv);
  float border=smoothstep(0.,.044,min(shrink.x,shrink.y));
  float mip=1.44*(1.-film)+rough*2.63;
  vec2 drift=grain*(.003+.018*rough)*border;
  vec3 mirror=textureLod(deckMirror,uv+drift,mip).rgb;
  float fresnel=.053+.755*pow(1.-abs(ray.y),4.3);
  return mix(color*(1.-.286*film),mirror,film*border*fresnel);
}
vec3 film(vec3 v){
  vec3 a=(v*(2.51*v+.03))/(v*(2.43*v+.59)+.14);
  return pow(clamp(a,0.,1.),vec3(1./2.24));
}
void main(){
  vec2 screen=vUv-.5;
  float r2=dot(screen,screen);
  vec2 uv=.5+screen*(.965+.07*r2);
  // Lens distortion can send two adjacent screen pixels to the same depth texel.
  vec2 center=(floor(uv*frame)+.5)/frame;
  vec3 p=world(center);
  vec3 ray=normalize(p-eye);
  float d=length(p-eye);
  vec2 dx=vec2(1./frame.x,0.), dy=vec2(0.,1./frame.y);
  vec3 right=world(center+dx)-p, left=p-world(center-dx);
  vec3 up=world(center+dy)-p, down=p-world(center-dy);
  vec3 tangent=dot(right,right)<dot(left,left)?right:left;
  vec3 vertical=dot(up,up)<dot(down,down)?up:down;
  vec3 normal=normalize(cross(tangent,vertical));
  vec4 surface=texture2D(picture,uv);
  vec3 hdr=wetDeck(p,ray,surface.rgb,surface.a);
  float occ=occlusion(center,p,normal,d);
  hdr*=mix(1.,occ,1.-smoothstep(18.,27.,d));
  hdr=water(uv,p,ray,hdr);
  vec4 fog=texture2D(vapor,uv);
  hdr=mix(hdr,vec3(.096,.121,.169),1.-exp(-fog.a*.184))+fog.rgb;
  vec3 bloom=textureLod(picture,uv,4.).rgb*.56+textureLod(picture,uv,6.).rgb*.44;
  if(reading>.5){
    float average=dot(textureLod(picture,vec2(.5),12.).rgb,vec3(.2126,.7152,.0722));
    hdr*=clamp(.265/max(.001,average),.04,34.);
  } else hdr+=.057*max(vec3(0.),bloom-.89);
  float ward=smoothstep(16.,21.,-eye.z)*(1.-smoothstep(28.,33.,-eye.z));
  float scatter=ward*torch*(1.-reading);
  float spot=exp(-17.*r2);
  hdr+=vec3(.019,.031,.054)*spot*scatter*(1.-exp(-.319*d));
  hdr+=ward*vec3(.004,.011,.023)*smoothstep(2.5,16.,d);
  hdr*=1.+.037*ward;
  float vignette=1.-.97*r2;
  vec2 edge=pow(abs(screen)*2.,vec2(5.));
  vignette*=1.-ward*(1.-reading)*smoothstep(.42,1.45,edge.x+edge.y)*.9;
  vignette*=1.-ward*(1.-reading)*.76*smoothstep(.032,.236,r2);
  float veil=1.-smoothstep(15.,19.,-eye.z);
  float day=smoothstep(32.,36.,-eye.z)*(1.-smoothstep(60.,65.,-eye.z));
  hdr*=1.-.281*veil-.442*day;
  hdr*=mix(vec3(1.),vec3(1.05,.972,.926),veil);
  vec3 color=film(hdr*vignette);
  color+=.014*(noise(gl_FragCoord.xy+fract(time))-.5);
  if(eye.z>${(passageEnd - 1.5).toFixed(2)}){
    float close=smoothstep(${(passageEnd - 1.45).toFixed(2)},${(passageEnd - .16).toFixed(2)},eye.z);
    float border=abs(vUv.x-.5)+.018*cos(7.*vUv.y+time*.9);
    color*=1.-smoothstep(.52,.65,border+.66*close);
  }
  gl_FragColor=vec4(color,1.);
}`;
