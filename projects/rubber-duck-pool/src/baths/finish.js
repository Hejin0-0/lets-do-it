import { inputs } from './batch.js';
import { diffuse, sunshine } from './transport.js';

const shared = `
uniform sampler2D yard;
uniform vec4 lamp;
uniform vec3 look;
uniform float torch, time;
vec3 exterior(vec3 ray){
  float horizon=ray.y/max(.2,length(ray.xz));
  vec2 uv=vec2(atan(ray.z,-ray.x)*.38+.55,.236+horizon*.95);
  vec3 landscape=texture2D(yard,vec2(uv.x+cameraPosition.z*.005,clamp(uv.y,0.,1.))).rgb;
  vec3 sky=mix(vec3(1.25,1.48,1.84),vec3(.31,.57,1.03),smoothstep(.1,1.3,horizon));
  float glow=pow(max(dot(ray,sun),0.),35.);
  return mix(landscape*3.6,sky*2.,smoothstep(.77,1.,uv.y)) + vec3(6.,3.9,1.8)*glow;
}
`;

export const skyFragment = sunshine + shared + `
varying vec3 direction;
void main(){gl_FragColor = vec4(exterior(normalize(direction)),1.);}
`;

export const surfaceFragment = inputs + sunshine + diffuse + shared + `
uniform sampler2D lime, dirt, paper, dolphins, tags, rose;
uniform float clipY, target;
uniform vec4 sconces[10];
const vec3 gold=vec3(1.,.731,.435);
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 i){
  vec3 a=fract(i.xyx*vec3(.1031,.11369,.13787));
  a+=dot(a,a.yzx+19.19);
  return fract((a.x+a.y)*a.z);
}
vec2 plane(vec3 p,vec3 d){
  vec3 a=abs(d);
  if(a.y>max(a.x,a.z)) return p.xz;
  return a.x>a.z ? p.zy : p.xy;
}
float bevel(vec2 uv){
  vec2 b=.5-abs(fract(uv)-.5);
  float edge=min(b.x,b.y);
  float aa=min(.23,.55*max(fwidth(uv.x),fwidth(uv.y)));
  return smoothstep(.021-aa,.044+aa,edge);
}
float ggx(float cosine,float roughness){
  float a2=pow(roughness,4.);
  float t=cosine*cosine*(a2-1.)+1.;
  return a2/max(3.14159*t*t,.000008);
}
vec3 bump(vec3 nn,float h){
  vec3 a=dFdx(p), b=dFdy(p);
  vec3 s=cross(b,nn), t=cross(nn,a);
  float det=dot(a,s);
  vec3 gradient=sign(det)*(dFdx(h)*s+dFdy(h)*t);
  return normalize(max(abs(det),.000000001)*nn-gradient);
}
vec3 tilework(vec2 coord,vec3 normal,vec3 albedo,float age, float damp, out float height,out float rough){
  bool deck=kind==MAT_DECK;
  bool pool=kind==MAT_POOL;
  float size=deck?.307:pool?.148:.164;
  vec2 uv=(coord+vec2(.02,.012))/size;
  vec2 i=floor(uv);
  float rng=hash(i), lip=bevel(uv);
  float stain=texture2D(lime,coord/3.34).g;
  float chip=hash(i+.172);
  float damage=age*sat(.76*(.5-stain)+.85*(.42-damp));
  float gone=step(.962,chip+damage*.058)*age;
  float edge=1.-smoothstep(0.,.046,lip);
  if(pool && p.z>-16.){
    float line=abs(mod(p.x,3.)-1.5);
    if(abs(normal.x)<.6 && (line<.135 || (line<.69 && abs(p.y+.59)<.121 && normal.z>.68))) albedo*=vec3(.15,.225,.26);
    if(abs(normal.y)<.4 && abs(p.y+.223)<.069) albedo*=vec3(.17,.38,.41);
  }
  float dirtLine=age*(1.-smoothstep(.0,.65,abs(p.y)))*step(.3,abs(normal.y-1.));
  float wear=sat(gone+(1.-lip)*.85+damage*.34);
  albedo*=.89+.17*rng;
  albedo*=mix(1.,.56+.81*damp,age);
  albedo=mix(albedo,vec3(.089,.084,.07)*(.5+damp),wear);
  albedo*=1.-.42*dirtLine;
  float wet=smoothstep(.39,.63,1.-damp)*age;
  height=lip*.0035+stain*age*.0012+.002*rng-gone*.008;
  rough=mix(deck?.57:.36,.17,wet)+wear*.28;
  return albedo;
}
vec3 materialColor(vec3 normal,out float height,out float rough,out float metal){
  vec2 coord=plane(p,normal);
  vec3 albedo=base;
  float age=1.-smoothstep(29.,35.,-p.z);
  vec3 patina=texture2D(dirt,coord*.38).rgb;
  float damp=patina.g*.65+texture2D(dirt,coord.yx*.129).g*.35;
  float erode=texture2D(lime,coord*.212).g;
  float pits=texture2D(dirt,coord*1.4).g;
  float rust=smoothstep(.14,.42,.47-damp*.64+.25*(.52-erode)+.13*(.42-pits));
  height=.00065*patina.g;
  rough=.58;
  metal=0.;
  if(kind==MAT_DECK||kind==MAT_TILE||kind==MAT_POOL) return tilework(coord,normal,base,age,damp,height,rough);
  if(kind==MAT_PRINT){
    vec4 sign=texture2D(paper,st);
    if(sign.a<.4) discard;
    rough=.47;
    return sign.rgb*(.73+.51*damp);
  }
  if(kind==MAT_MOSAIC){
    vec3 a=texture2D(dolphins,st).rgb;
    height=.0019*a.g;
    rough=.35;
    return a*(.5+damp*.82);
  }
  if(kind==MAT_TAG){
    vec3 ink=texture2D(tags,st).rgb;
    float fade=1.-smoothstep(.25,.5,max(abs(st.y-.5),abs(st.x-.5)));
    float weight=smoothstep(.038,.192,abs(ink.b-ink.r)+abs(ink.g-.32)*.73);
    vec3 wall=mix(vec3(.071,.152,.118),vec3(.39,.32,.25),step(1.52,p.y));
    height=.0035*erode;
    return mix(wall*(.33+erode),ink*.72,weight*fade);
  }
  if(kind==MAT_PLASTER){
    vec3 flake=texture2D(lime,coord*.212).rgb;
    float low=exp(-max(.01,p.y)*2.);
    float mold=age*sat(.64*low+rust*.74+.12);
    height=age*(flake.g*.0034+pits*.00048);
    rough=.91;
    vec3 finish=mix(base*.9,base*(flake*.97+.16),age);
    return finish*mix(vec3(1),patina*.6+.05,mold);
  }
  if(kind==MAT_WOOD){
    float sp=coord.x+sin(coord.y*5.)*.008;
    float grain=texture2D(dirt,vec2(sp*3.,coord.y*.26)).r;
    height=.001*grain;
    return base*(.56+grain*.85+erode*.14);
  }
  if(kind==MAT_GRATE){
    float d=abs(p.x)>5.97 && abs(p.z)<11.28?p.z:p.x;
    float bars=smoothstep(.34,.51,fract(d*26.));
    height=bars*.005;
    return base*(.17+.9*bars);
  }
  if(kind==MAT_CAP){
    float lip=bevel(coord*vec2(3.6));
    height=.003*lip;
    rough=.27;
    return base*(.35+.56*lip)*(.63+.66*damp);
  }
  if(kind==MAT_STONE){
    rough=.82;
    height=age*(.0026*patina.g+.0012*pits);
    return base*mix(vec3(.84),patina*1.22+.22,age);
  }
  if(kind==MAT_METAL||kind==MAT_IRON||kind==MAT_BRASS){
    float oxide=age*rust*(kind==MAT_IRON?1.:.18);
    height=(.0028*oxide+.00024)*pits;
    metal=.92-.83*oxide;
    rough=.245+.44*oxide+.095*pits;
    return mix(base,vec3(.21,.068,.019)*(.23+patina.r),oxide);
  }
  if(kind==MAT_CLOTH){
    float thread=texture2D(dirt,coord*6.).g;
    height=.00049*thread;
    rough=.88;
    return base*(.39+.91*thread+.28*damp);
  }
  if(kind==MAT_MARBLE){
    rough=.21;
    float veins=texture2D(lime,coord*.14).g;
    return base*(.8+.3*veins);
  }
  if(kind==MAT_RUBBER||kind==MAT_ENAMEL) rough=.24;
  return albedo*mix(1.,.63+.79*damp,age);
}
vec3 endLights(vec3 nn){
  vec3 offset=lamp.xyz-p;
  float d=length(offset);
  vec3 local=vec3(1.,.44,.12)*lamp.w*max(dot(nn,offset/max(.001,d)),0.)/(.085+d*d);
  vec3 front=cameraPosition-p;
  float len=length(front);
  float cone=dot(-look,front/max(len,.001));
  float beam=smoothstep(.86,.99,cone)+smoothstep(.967,1.,cone)*.8;
  return local+vec3(.87,.91,1.)*torch*beam*sat(dot(nn,normalize(front)))*7./(1.+len*len*.37);
}
vec3 galleryLight(vec3 nn){
  vec2 roof=p.xz+vec2(-.34,.165)*(8.8-p.y);
  vec2 coords=(roof+vec2(0,80.))/vec2(12.32,22.)+.5;
  vec3 filterColor=texture2D(rose,coords).rgb;
  vec2 aperture=1.-smoothstep(vec2(.46,.415),vec2(.5,.469),abs(coords-.5));
  float diffuse=sat(dot(nn,normalize(vec3(-.34,1.,.165))));
  float center=1.-smoothstep(5.2,7.15,abs(p.x));
  float opening=aperture.x*aperture.y*diffuse*center;
  float depth=smoothstep(.0,2.2,9.-abs(p.x))*smoothstep(.0,3.,11.-abs(p.z+80.));
  vec3 light=vec3(.047,.038,.032)+vec3(.17,.18,.172)*(.33+.67*nn.y)*depth;
  light+=filterColor*2.33*opening;
  for(int i=0;i<10;i++){
    vec3 v=sconces[i].xyz-p;
    float d2=dot(v,v);
    float lambert=sat(dot(nn,normalize(v)));
    light+=vec3(1.,.615,.262)*sconces[i].w*(.09+.91*lambert)/(.275+d2*(1.+.68*d2));
  }
  return light;
}
void main(){
  if(p.y<clipY) discard;
  vec3 normal=normalize(gl_FrontFacing?n:-n);
  vec3 view=normalize(cameraPosition-p);
  if(kind==MAT_ROSE){gl_FragColor=vec4(texture2D(rose,st).rgb*1.63,1.);return;}
  if(kind==MAT_LIGHT){gl_FragColor=vec4(base*3.4,1.);return;}
  float h,rough,metal;
  vec3 color=materialColor(normal,h,rough,metal);
  vec3 nn=bump(normal,h);
  float nl=sat(dot(nn,sun));
  float nv=sat(dot(nn,view));
  float lido=smoothstep(33.,35.,-p.z)*(1.-smoothstep(61.,64.,-p.z));
  float room=1.-smoothstep(14.9,19.,-p.z);
  float spa=smoothstep(67.5,71.,-p.z);
  float aperture=room+lido;
  float direct=nl>0. && aperture>.01 ? sunMask(p,normal)*aperture:0.;
  vec3 beam=vec3(9.2,6.89,4.43);
  vec3 bounceLight=indirect(p,normal)*beam*aperture;
  float corner=smoothstep(.0,1.8,10.-abs(p.x));
  float sky=aperture*(.10+.22*sat(nn.y)+.32*sat(-nn.x)+.16*sat(-nn.x-nn.y*.32))*(1.12-.041*p.x);
  vec3 shade=mix(vec3(.027,.045,.071),vec3(.071,.08,.099),aperture);
  shade+=sky*vec3(.43,.59,.79)*(.79+.21*corner);
  shade+=vec3(.23,.26,.27)*lido;
  if(spa>0.) shade+=spa*galleryLight(nn);
  vec3 halfv=normalize(view+sun);
  vec3 f0=mix(vec3(.038),color,metal);
  vec3 spec=f0+(1.-f0)*pow(1.-sat(dot(view,halfv)),5.);
  float r=rough*.5+.5;
  float g=r*r*.5;
  float visibility=.25/(mix(nv,1.,g)*mix(nl,1.,g));
  vec3 sunGloss=spec*ggx(sat(dot(nn,halfv)),rough)*visibility*direct*nl*beam;
  vec3 ref=reflect(-view,nn);
  vec3 env=mix(vec3(.05,.051,.044),vec3(.28,.34,.41),sat(ref.y+.42));
  float through=smoothstep(.0,.46,-ref.x)*smoothstep(-.32,.16,ref.y);
  env+=vec3(1.35,1.05,.66)*through*aperture;
  if(spa>.0){
    vec2 projected=p.xz+ref.xz*(8.8-p.y)/max(ref.y,.014);
    vec2 uv=(projected+vec2(0.,80.))/vec2(12.32,22.)+.5;
    float roof=1.-smoothstep(.43,.53,max(abs(uv.x-.5),abs(uv.y-.5)));
    env=env*.28+vec3(.038,.024,.009)+1.63*texture2D(rose,uv).rgb*roof*step(.02,ref.y);
  }
  vec3 fresnel=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.);
  vec3 diffuseLight=shade+bounceLight+beam*nl*direct+endLights(nn);
  vec3 radiance=color*diffuseLight*(1.-metal)+sunGloss+env*fresnel*(1.-rough*.82);
  if(item==target && item>0.) radiance+=vec3(.065,.049,.023)*(.14+pow(1.-nv,1.8));
  if(kind==MAT_GLASS){
    float film=texture2D(lime,plane(p,nn)*.84).g;
    gl_FragColor=vec4(mix(radiance,env,.44),.045+.19*(1.-film)+.3*pow(1.-nv,3.));
    return;
  }
  gl_FragColor=vec4(radiance,1.);
}`;
