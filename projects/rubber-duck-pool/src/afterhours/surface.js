export const kinds = [
  'prop',
  'deck',
  'pool',
  'tile',
  'wall',
  'stone',
  'metal',
  'roof',
  'water',
  'mural',
  'glass',
  'wood',
  'sign',
  'graffiti',
  'leaves',
  'marble',
  'lamp',
  'rose',
  'float',
];

import { irradiance, shadow } from './lighting.js';

export const vertex = `
uniform float time;
attribute float kind;
attribute vec3 tint;
varying float k;
varying vec3 P,N,C;
varying vec2 tex;
void main(){
  k=kind;
  C=tint;
  P=(modelMatrix*vec4(position,1.)).xyz;
  if(int(k+.5)==${kinds.indexOf('float')}) P.y+=.026*sin(1.7*time+.61*P.x+.39*P.z);
  N=mat3(modelMatrix)*normal;
  tex=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`;

export const fragment = `
${kinds.map((name, id) => `const int ${name.toUpperCase()}=${id};`).join('\n')}
varying float k;
varying vec3 P,N,C;
varying vec2 tex;
uniform sampler2D grain, painted, mirror, rose;
uniform mat4 reflection;
uniform vec3 sun, observer;
uniform float time;
uniform bool reflected;
${shadow}
${irradiance}

float rand(vec2 p){return texture2D(grain,(mod(p,512.)+.5)/512.).r;}
float noise(vec2 p){
  vec2 f=fract(p);
  return texture2D(grain,(floor(p)+f*f*(3.-2.*f)+.5)/512.).g;
}
float fbm(vec2 p){
  return .42*noise(p)+.26*noise(p*2.13)+.16*noise(p*4.23)+.1*noise(p*9.7)+.06*noise(p*24.1);
}
void main(){
  int tag=int(k+.5);
  vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
  vec3 v=normalize(cameraPosition-P);
  bool up=abs(n.y)>.7;
  vec2 uv=up?P.xz:vec2(abs(n.x)>.7?P.z:P.x,P.y);
  vec3 color=C;
  float a=fbm(uv*1.1);
  float b=fbm(uv*8.);
  float fine=noise(uv*190.);
  float streak=fbm(uv*vec2(11.,.86));
  float rot=.43*a+.27*b+.23*streak+.07*fine;
  bool park=P.z< -33.95 && P.z> -62.05;
  bool shrine=P.z< -68.95;
  bool fresh=park||shrine;
  float grit=fresh?0.:smoothstep(.51,.66,rot);
  float rough=.54;
  float bump=0.;
  float wet=0.;
  if(tag==DECK||tag==POOL||tag==TILE||tag==MURAL){
    float size=tag==DECK?.27:tag==MURAL?.055:.15;
    vec2 tile=uv/size;
    vec2 cell=floor(tile);
    float seed=rand(cell);
    vec2 edge=abs(fract(tile)-.5);
    float border=max(edge.x,edge.y)+.035*(b-.5)+.018*(fine-.5);
    float aa=min(.15,.5*max(fwidth(tile.x),fwidth(tile.y)));
    float glaze=1.-smoothstep(.474-aa,.488+aa,border);
    float chip=smoothstep(.71,.76,rot+.21*seed+.34*(border-.45));
    if(tag==POOL){
      float lane=abs(mod(P.x+3.,3.)-1.5);
      if(lane<.15 || (lane<.58 && abs(abs(P.z)-9.4)<.12)) color=vec3(.019,.058,.074);
      if(!up && P.y>-.63 && P.y<-.46) color=vec3(.022,.082,.095);
    }
    if(tag==TILE && P.y>1.66) color*=vec3(.17,.38,.4);
    color*=.75+.46*seed;
    if(tag==MURAL) color=texture2D(painted,tex).rgb*(.7+.53*seed);
    float missing=step(.945,seed+.45*(a-.5))*step(.48,rot);
    vec2 local=fract(tile)-.5;
    float fracture=abs(local.y+.62*local.x*sign(seed-.5)+.4*(b-.5)+.054*(fine-.5));
    float split=step(.84,seed)*(1.-smoothstep(.002,.012+aa,fracture))*(1.-smoothstep(.018,.07,aa));
    if(!fresh) glaze*=1.-max(max(missing,chip),split);
    color=mix(vec3(.12,.105,.078)*(.48+b),color,glaze);
    rough=.16+.27*rot+.45*(1.-glaze);
    bump=.006*glaze+.002*seed;
    wet=up?smoothstep(.48,.66,a*.75+b*.25):0.;
    if(tag==POOL) wet=max(wet,1.-smoothstep(-2.12,-1.4,P.y));
    if(!fresh) grit=max(grit,smoothstep(.52,.67,streak*.47+a*.53));
  }
  if(!fresh && (tag==WALL||tag==STONE)){
    float peel=smoothstep(.49,.515,rot+.055*(fine-.5));
    color=mix(color,vec3(.22,.144,.098)*(.35+b),peel);
    bump=.007*(1.-peel);
  }
  if(tag==METAL && !fresh){
    color=mix(color,vec3(.225,.062,.017),smoothstep(.48,.57,rot));
    rough=.23+.42*grit;
  }
  if(tag==ROOF||tag==WOOD){
    vec2 plank=tag==ROOF?uv.yx:uv;
    color*=.59+.66*noise(plank*vec2(87.,1.6));
    color*=.5+.5*smoothstep(.0,.04,fract(plank.x*6.));
  }
  if(tag==SIGN||tag==GRAFFITI) {
    vec4 ink=texture2D(painted,tex);
    if(ink.a<.45 || (tag==GRAFFITI && rot>.61)) discard;
    color=ink.rgb;
  }
  color*=mix(vec3(1.),vec3(.17,.142,.092),grit*(tag==PROP?.48:.94));
  if(tag==MARBLE){
    float vein=pow(abs(sin(uv.x*5.+uv.y*2.5+6.*a+b*.9)),14.);
    color*=.83+.36*a-.33*vein;
    if(up)color*=.91+.09*smoothstep(.0,.03,min(fract(uv.x*1.5),fract(uv.y*1.5)));
  }
  if(tag!=SIGN)color*=max(.17,1.+((a-.5)*1.1+(b-.5)*1.45+(fine-.5)*.42)*(fresh?.22:1.));
  if(tag==LEAVES && P.x> -22. && (b*.7+.3*fine)<.46) discard;
  #ifdef BAKE
    if(tag==GLASS||tag==LEAVES||tag==ROSE||P.x< (park?-11.4:-10.6)) discard;
    gl_FragColor=vec4(color,1.);
    return;
  #else
    if(reflected && (P.y< (fresh?-.125:-2.34) || tag==WATER)) discard;
    if(tag==ROSE){
      gl_FragColor=vec4(texture2D(rose,tex).rgb*(2.2+b),1.);
      return;
    }
    float h=bump+(.0014*b+.00039*fine)*(fresh?.33:1.);
    vec3 x=dFdx(P),y=dFdy(P);
    vec3 rx=cross(y,n),ry=cross(n,x);
    float det=dot(x,rx);
    vec3 normal=normalize(n-sign(det)*(dFdx(h)*rx+dFdy(h)*ry)/max(abs(det),.0000001));
    vec3 amber=vec3(6.7,4.28,2.18);
    float direct=sunAt(P,n);
    vec3 rel=observer-P;
    float along=dot(rel.xz,sun.xz)/dot(sun.xz,sun.xz);
    float lateral=length(rel.xz-along*sun.xz);
    float below=rel.y-along*sun.y;
    float width=.13+.12*smoothstep(.08,.27,below);
    float body=(1.-smoothstep(width-.04,width+.04,lateral))*smoothstep(-.14,-.08,below)*step(.01,along);
    if(tag!=PROP) direct*=1.-body;
    float d=max(dot(normal,sun),0.);
    float side=1.-smoothstep(-10.,10.,P.x);
    float sky=(.18+.82*side)*(.69+.31*n.y+.34*max(-n.x,0.));
    sky*=.48+.52*smoothstep(-2.6,.3,P.y);
    float ao=P.z< -15.?1.:smoothstep(0.,.72,min(10.-abs(P.x),15.-abs(P.z)));
    if(!up) ao=smoothstep(0.,.7,abs(P.y));
    if(up && tag!=PROP) ao*=smoothstep(.04,.4,length(rel.xz));
    vec3 ambient=vec3(.18,.245,.32)*sky;
    vec3 bounce=indirect(P)*amber*(.22+.42*max(0.,-n.y)+.26*(1.-abs(n.y)));
    vec2 jewelUV=(P.xz+vec2(0.,80.))/vec2(13.5,17.5)+.5;
    vec3 jewels=texture2D(rose,clamp(jewelUV,.002,.998)).rgb;
    if(shrine){
      ambient=vec3(.19,.164,.125)*(.75+.38*n.y);
      vec3 wash=texture2D(rose,fract(jewelUV+vec2(.075,.14)*(1.-P.y/9.4))).rgb;
      bounce=(.27+max(0.,n.y))*wash*vec3(.52,.61,.67);
      direct*=.095;
    } else if(park){
      ambient+=vec3(.14,.182,.215);
      bounce+=vec3(.06,.13,.15)*max(.0,-n.y);
    } else if(P.z< -15.){
      vec3 delta=vec3(2.03,1.39,-22.65)-P;
      vec3 beam=-vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
      float search=smoothstep(.894,.986,dot(-v,beam))*max(.2,dot(n,v));
      ambient=vec3(.012,.024,.038);
      bounce=vec3(.56,.76,1.)*search/(.48+.051*dot(rel,rel));
      bounce+=vec3(1.,.51,.17)*(.25+.75*max(.0,dot(n,normalize(delta))))/(.25+dot(delta,delta));
      direct*=.2;
    }
    vec3 lit=color*((ambient+bounce)*(.57+.43*ao)+amber*direct*d);
    vec3 halfDir=normalize(sun+v);
    float spec=pow(max(0.,dot(normal,halfDir)),mix(235.,9.,rough));
    lit+=amber*direct*spec*(.25+wet)*(1.-rough);
    if(tag==MURAL)lit*=1.75;
    if(tag==SIGN)lit+=color*.51;
    if(tag==LAMP)lit=C*3.5;
    if(fresh && (tag==METAL||tag==FLOAT||tag==MARBLE)){
      float rim=pow(1.-abs(dot(n,v)),3.);
      lit+=C*(rim*.28+pow(max(0.,dot(normal,halfDir)),48.)*.6);
      if(tag==METAL)lit+=vec3(1.,.85,.52)*(.14*max(0.,normal.y)+rim*.23);
    }
    if(tag==GLASS) lit+=vec3(.93,1.1,1.13)*(.21+.95*rot);
    if(tag==LEAVES) lit=(P.z< -33.?.55:1.)*C*(.55+max(0.,2.*b-1.)*7.4+1.1*max(0.,n.y));
    if(tag==PROP) lit+=color*ambient*.54;
    if(wet>.02 && tag!=WATER && !fresh){
      vec3 ray=reflect(-v,normal);
      float dist=(-10.-P.x)/min(-.001,ray.x);
      vec3 hit=P+ray*dist;
      vec2 pane=vec2(mod(hit.z,5.)-2.5,max(hit.y-4.34,0.));
      float light=step(ray.x,-.01)*step(abs(hit.z),15.)*smoothstep(1.,1.42,hit.y)*(1.-smoothstep(1.82,2.35,length(pane)));
      lit+=wet*light*vec3(.51,.59,.65)*(.055+pow(1.-abs(dot(n,v)),4.));
    }
    if(!reflected && tag==WATER){
      vec4 clip=reflection*vec4(P,1.);
      vec2 coord=.5+.5*clip.xy/clip.w;
      vec2 ripple=vec2(fbm(uv*vec2(2.,7.)+time*.21),fbm(uv*vec2(4.,13.)-time*.17))-.5;
      float grazing=pow(1.-abs(dot(n,v)),3.);
      float edge=smoothstep(0.,1.2,min(6.-abs(P.x),11.+P.z));
      if(fresh){
        edge=shrine?.64:1.12;
        ripple+=.34*(vec2(noise(P.xz*vec2(8.,25.)+time*.54),noise(P.xz*vec2(13.,42.)-time*.5))-.5);
      }
      vec3 reflectedLight=texture2D(mirror,clamp(coord+ripple*vec2(.022,.069)*edge,.002,.998)).rgb;
      vec3 base=vec3(.007,.031,.032)*(.4+a)+lit*.04;
      if(park)base=vec3(.012,.22,.335)*(.62+b+direct*.54)*(.77+.29*sin(P.x*1.5));
      if(shrine)base=vec3(.006,.088,.063)+jewels*.18;
      lit=mix(base,reflectedLight,(fresh?.19:.26)+.67*grazing);
      if(park)lit+=vec3(2.,2.3,2.35)*pow(max(.0,1.-abs(ripple.x+.1)-abs(ripple.y-.2)),46.);
    }
    gl_FragColor=vec4(lit,1.);
  #endif
}`;
