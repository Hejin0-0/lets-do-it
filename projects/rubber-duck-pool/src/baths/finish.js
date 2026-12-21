import { ceramic, clinic, fountain, hall, passage, passageEnd } from './plan.js';
import { inputs } from './batch.js';
import { diffuse, glassProjection, moisture, sunshine } from './transport.js';

const shared = `
uniform sampler2D yard, meadow;
uniform vec4 lamp;
uniform vec3 look;
uniform float torch, time;
vec3 seaView(vec3 ray){
  vec2 uv=ray.xz/max(.012,-ray.y)*(cameraPosition.y+.75)+cameraPosition.xz;
  vec2 swell=texture2D(meadow,uv*.034+vec2(time*.006,0.)).rg;
  float chop=texture2D(meadow,uv*vec2(.063,.41)+vec2(0.,time*.022)).g;
  float peaks=smoothstep(.1,.32,.32*swell.x+chop);
  vec3 water=mix(vec3(.025,.39,.46),vec3(.034,.184,.27),exp(5.*min(0.,ray.y)));
  water*=.81+.9*peaks;
  float sunline=exp(-18.*abs(ray.y)-5.*abs(ray.x+.11));
  water+=vec3(3.,2.64,1.71)*sunline*peaks;
  float island=.029+.012*sin(33.*ray.x)+.025*sin(12.*ray.x)+.005*cos(103.*ray.x);
  vec3 ridge=vec3(.24,.43,.46)+.08*sin(66.*ray.x);
  vec3 sky=mix(vec3(1.98,1.87,1.48),vec3(.22,.76,1.64),smoothstep(.0,.45,ray.y));
  return mix(water,mix(ridge,sky,smoothstep(island-.002,island+.002,ray.y)),smoothstep(-.006,.0,ray.y));
}
vec3 exterior(vec3 ray){
  if(cameraPosition.z>14. && ray.z>.25) return seaView(ray);
  float horizon=ray.y/max(.2,length(ray.xz));
  vec2 uv=vec2(atan(ray.z,-ray.x)*.38+.55,.236+horizon*.95);
  float ground=1.-smoothstep(.012,.05,uv.y);
  vec2 field=cameraPosition.xz+ray.xz*(cameraPosition.y+.32)/max(-ray.y,.015);
  vec2 bottom=field*.22;
  vec3 landscape=texture2D(yard,vec2(uv.x+cameraPosition.z*.005,uv.y)).rgb;
  landscape=mix(landscape,texture2D(meadow,bottom).rgb*vec3(1.32,1.45,.84),ground);
  vec3 sky=mix(vec3(1.25,1.48,1.84),vec3(.31,.57,1.03),smoothstep(.1,1.3,horizon));
  float glow=pow(max(dot(ray,sun),0.),18.);
  return mix(landscape*3.6,sky*2.,smoothstep(.77,1.,uv.y)) + vec3(5.8,4.21,2.69)*glow;
}
`;

export const skyFragment = sunshine + shared + `
varying vec3 direction;
void main(){gl_FragColor = vec4(exterior(normalize(direction)),1.);}
`;

export const surfaceFragment = inputs + sunshine + diffuse + shared + `
uniform float reading,jets;
uniform vec3 emitter,paperLamp;
uniform sampler2D beamDepth;
uniform mat4 beamVP;
uniform sampler2D lime, dirt, paper, dolphins, tags, rose, faience, scrawl;
${moisture}
${glassProjection}
uniform float clipY, target;
uniform vec4 sconces[SCONCE_COUNT], tubes[TUBE_COUNT];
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
vec3 writing(vec3 paint,vec2 uv,float index){
  vec2 offset=vec2(mod(index,2.),floor(index*.5));
  vec4 dye=texture2D(scrawl,(offset+uv)*.5);
  float edge=1.-smoothstep(.405,.49,max(abs(uv.x-.5),abs(uv.y-.5)));
  float opacity=edge*smoothstep(.089,.64,dye.a);
  return mix(paint,dye.rgb*(.33+.85*paint),opacity*.91);
}
vec3 graffiti(vec3 paint,vec2 coord){
  float u=coord.x;
  float cell=floor((u+1.5)/3.);
  float v=coord.y;
  float seed=hash(vec2(cell,4.26+floor(p.z*.01)));
  vec2 uv=vec2(fract((u+1.5)/3.)-.5,v+1.56);
  uv.y+=uv.x*(seed-.5)*.7;
  uv*=vec2(1.2+seed*.95,.65+seed*.42);
  float index=mod(2.+cell*3.,4.);
  return writing(paint,uv+.5,index);
}
vec3 ceramics(vec2 uv,vec3 tint,float lip,out float glaze){
  vec2 block=floor(uv/vec2(3.,5.));
  vec2 offset=floor(12.*vec2(hash(block),hash(block+.487)));
  vec3 enamel=textureGrad(faience,(uv+offset)/12.,dFdx(uv/12.),dFdy(uv/12.)).rgb;
  glaze=smoothstep(.027,.24,enamel.g)*lip;
  return enamel*tint*vec3(2.72,1.91,2.84);
}
float fractured(vec2 uv,float grit){
  vec2 id=floor(uv);
  vec2 uv0=fract(uv);
  vec2 side=step(.5,vec2(hash(id+3.41),hash(id-1.9)));
  vec2 local=mix(uv0,1.-uv0,side);
  float along=local.x-local.y;
  float jag=.014*sin(along*36.)+.026*sin(along*14.)+.068*(grit-.47);
  float line=local.x+local.y*(.49+.63*hash(id+.32))-.48*hash(id-6.)+jag;
  vec2 pixel=fwidth(uv);
  float aa=max(.009,max(pixel.x,pixel.y));
  float chip=step(.815,hash(id+.73))*(1.-smoothstep(-aa,aa,line));
  float hair=1.-smoothstep(.005,.016+aa,abs(line-.24));
  float crack=step(.692,hash(id-.271))*hair*(1.-smoothstep(.008,.055,aa));
  return max(chip,.88*crack);
}
vec3 tilework(vec2 coord,vec3 normal,vec3 albedo,float age,float damp,out float height,out float rough){
  bool deck=kind==MAT_DECK;
  bool pool=kind==MAT_POOL;
  bool ward=p.z< -15.1 && p.z> -33.9;
  float size=ward?.145:deck?.256:pool?${ceramic.pitch}:.164;
  vec2 uv=(coord+vec2(${ceramic.x},${ceramic.y}))/size;
  vec2 i=floor(uv);
  float rng=hash(i), lip=bevel(uv);
  float stain=texture2D(lime,coord/3.34).g;
  float scar=texture2D(dirt,coord*1.3).g;
  float glaze=lip;
  if(age>.01){
    vec3 worn=ceramics(uv,albedo,lip,glaze);
    if(deck){
      float value=(.23+worn.g*1.48);
      worn=vec3(.51,.422,.32)*value*(.23+1.37*damp)*(.56+scar);
    }
    if(ward){
      float row=mod(i.y,9.);
      vec3 pattern=row==0.||row==6.?vec3(.205,.31,.35):vec3(.54,.61,.51);
      float waterline=texture2D(dirt,coord*vec2(2.1,.18)).r;
      float runs=1.-smoothstep(.24,.48,waterline);
      worn=deck?worn*vec3(1.02,1.18,1.56):mix(worn,pattern,.522)*(.49+.62*lip);
      worn*=1.-.61*runs;
    }
    albedo=mix(albedo,worn,age);
  }
  float damage=age*sat(1.94*(.63-stain)+1.8*(.416-damp));
  float gone=step(.982,hash(i+.172)+damage*.15)*age;
  if(pool && p.z>-16.){
    float line=abs(mod(p.x,3.)-1.5);
    if(abs(normal.x)<.6 && (line<.145 || (line<.711 && abs(p.y+.59)<.132 && normal.z>.68))) albedo*=vec3(.056,.119,.144);
    if(abs(normal.y)<.4 && abs(p.y+.223)<.077) albedo*=vec3(.086,.18,.209);
    if(abs(normal.y)<.4) albedo=graffiti(albedo,coord);
    float runoff=texture2D(dirt,coord*vec2(2.12,.124)).g;
    float band=1.-smoothstep(.01,.312,abs(p.y+2.24+scar*.13));
    float dirt=1.-smoothstep(-2.31,-1.61,p.y+runoff*.63+scar*.175-.28);
    albedo*=mix(vec3(1.),vec3(.148,.193,.109),sat(dirt+band*.54+.48*(1.-smoothstep(.21,.46,runoff))));
  }
  float chip=fractured(uv,scar)*age;
  float wear=sat(gone+(1.-lip)*.8+damage*.62+chip);
  albedo*=.74+.37*rng;
  albedo*=mix(1.,.072+1.64*damp,age);
  albedo=mix(albedo,vec3(.097,.079,.064)*(.51+damp),wear);
  if(age>.8 && p.z> -15.){
    float sediment=texture2D(dirt,coord*.153+vec2(.73,.27)).g;
    float dust=texture2D(lime,coord*.638).g;
    float grit=smoothstep(.475,.635,1.-(.54*sediment+.24*scar+.22*dust));
    float runoff=1.-smoothstep(.22,.51,texture2D(dirt,coord*vec2(1.64,.106)).g);
    float fleck=pow(1.-scar,5.);
    if(pool && normal.y>.68){
      float tide=1.-smoothstep(-2.31,-1.89,p.y+.27*(sediment-.49));
      float layers=smoothstep(.64,.85,.38*grit+.46*dust+fleck+.18*tide);
      albedo=mix(albedo,vec3(.074,.056,.029)*(.59+scar),sat(layers+.55*grit+.46*tide));
    } else if(deck){
      albedo*=1.-.52*grit;
    } else {
      float leak=runoff*sat(.46+grit*.67);
      albedo*=mix(vec3(1.),vec3(.575,.318,.148),leak);
      albedo+=vec3(.116,.128,.105)*smoothstep(.66,.82,dust*.56+fleck+runoff*.332);
    }
    albedo*=1.-.47*chip;
  }
  float rim=1.-smoothstep(.0,.54,abs(p.y))*(1.-step(.65,normal.y));
  float wet=moisture(coord,p.y)*age;
  if(pool&&age>.5)wet=.51+.49*wet;
  if(deck){
    float wallDist=min(${hall.half.toFixed(1)}-abs(p.x),${hall.start.toFixed(1)}-abs(p.z));
    if(p.z<${hall.end.toFixed(1)}){
      float across=${clinic.half}-abs(p.x);
      float end=${(clinic.start-clinic.end)/2}-abs(p.z+${(-(clinic.start+clinic.end)/2).toFixed(1)});
      wallDist=max(${passage}-abs(p.x),min(across,end));
    }
    float edge=smoothstep(.015,1.27,wallDist+.5*damp-.32);
    albedo*=mix(.19,1.,mix(1.,edge,age));
  } else if(!pool) albedo*=1.-.64*rim*age;
  if(ward&&deck) albedo+=vec3(.095,.104,.107)*lip*(1.-wear);
  height=lip*.0025+age*(.0027*glaze+.002*scar)+.0012*rng-gone*.012-chip*.0047;
  rough=mix(deck?.54:.281,.151,wet)*(.82+.26*glaze)+wear*.313;
  return albedo;
}
vec3 mosaic(out float height,out float rough){
  vec2 grid=p.xz*32.;
  vec2 edge=abs(fract(grid)-.5);
  float grout=1.-smoothstep(.41,.50,max(edge.x,edge.y));
  vec2 cell=(floor(grid)+.5)/32.;
  float mip=clamp(log2(max(2.,length(fwidth(p.xz))*192.)),1.,5.);
  float grain=hash(floor(grid));
  rough=.4+.19*grain;
  height=.0014*grout+.00036*grain;
  return mosaicColor(cell,mip)*(.73+.44*grain)*(.68+.32*grout);
}
vec3 materialColor(vec3 normal,out float height,out float rough,out float metal){
  vec2 coord=plane(p,normal);
  vec3 albedo=base;
  float age=1.-smoothstep(29.,35.,-p.z);
  vec3 patina=texture2D(dirt,coord*.38).rgb;
  float damp=patina.g*.65+texture2D(dirt,coord.yx*.129).g*.35;
  float erode=texture2D(lime,coord*.212).g;
  float pits=texture2D(dirt,coord*1.4).g;
  float rust=smoothstep(.24,.397,.754-damp*.823+.64*(.52-erode)+.43*(.42-pits));
  height=.00065*patina.g;
  rough=.58;
  metal=0.;
  if(kind==MAT_POOL && mosaicFloor(p,normal)) return mosaic(height,rough);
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
    float fade=1.-smoothstep(.35,.493,max(abs(st.y-.5),abs(st.x-.5)));
    float weight=smoothstep(.036,.126,abs(ink.b-ink.r)+abs(ink.g-.237)*.5);
    if(fade*weight<.28) discard;

    height=.0035*erode;
    return pow(ink,vec3(1.26))*(.37+1.23*damp);
  }
  if(kind==MAT_PLASTER){
    vec3 flake=texture2D(lime,coord*.212).rgb;
    float low=exp(-max(.01,p.y-1.41)*1.67);
    float mold=age*sat(.51*low+rust*.92+.206);
    height=age*(flake.g*.0034+pits*.00048);
    rough=.91;
    vec3 finish=mix(base*.9,base*(flake*.97+.16),age);
    if(p.z> -15.45 && p.z<15.28){
      float streaks=texture2D(dirt,coord*vec2(2.09,.068)+.06*erode).g;
      float channels=texture2D(lime,coord*vec2(.486,.069)).r;
      float rustStain=smoothstep(.51,.72,1.-.55*streaks-.45*channels);
      float drip=smoothstep(.26,.67,.46*erode+.3*pits+.24*rustStain);
      finish*=mix(vec3(1.),vec3(.723,.465,.283),rustStain*drip);
    }
    finish*=mix(vec3(1.),patina*.48+.019,mold);
    if(p.z< -15.46 && p.z> -33.5){
      float grime=texture2D(dirt,coord*vec2(1.25,.114)).g;
      float drip=smoothstep(.12,.45,grime)*(.63+.55*erode);
      finish*=vec3(.56,.71,.894)*(.47+.66*drip);
      finish+=vec3(.052,.071,.076)*sat(drip);
      height+=.002*drip;
    }
    if(p.z< -14.7 && p.z> -15.2 && abs(p.x)>1.62 && p.y<3.51){
      float left=step(p.x,0.);
      vec2 uv=(vec2(p.x,p.y)-vec2(left>.5?-4.45:4.23,2.129))/vec2(4.14,2.37)+.5;
      finish=writing(finish,uv,2.+left);
    }
    return finish;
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
  if(kind==MAT_MORTAR){
    vec3 grit=texture2D(dirt,coord*4.6).rgb;
    float grain=.59*grit.g+.41*pits;
    float comb=abs(fract((coord.x+.013*coord.y+.001*erode)*71.)-.5);
    float tooth=smoothstep(.11,.38,comb)*(1.-smoothstep(.004,.013,length(fwidth(coord))));
    rough=.94;
    height=.0025*grain+.0013*tooth;
    return base*(.23+grain*1.03)*(.66+tooth*.42);
  }
  if(kind==MAT_STONE){
    rough=.82;
    height=age*(.0026*patina.g+.0012*pits);
    return base*mix(vec3(.84),patina*1.13+.061,age)*mix(1.,.305,age*rust);
  }
  if(kind==MAT_METAL||kind==MAT_IRON||kind==MAT_BRASS){
    float oxide=age*rust*(kind==MAT_IRON?1.:.18);
    height=(.0028*oxide+.00024)*pits;
    metal=.92-.83*oxide;
    rough=.145+.515*oxide+.153*pits;
    return mix(base,vec3(.315,.081,.014)*(.14+patina.r)*(.39+pits),oxide);
  }
  if(kind==MAT_CLOTH){
    float thread=texture2D(dirt,coord*6.).g;
    height=.00049*thread;
    rough=.88;
    vec2 yarn=sin(coord*vec2(953.,1397.));
    float weave=yarn.x*yarn.y*(1.-smoothstep(.00083,.003,length(fwidth(coord))));
    height+=weave*.00017;
    return base*(.337+.94*thread+.31*damp+.18*weave);
  }
  if(kind==MAT_MARBLE){
    rough=.21;
    float veins=texture2D(lime,coord*.14).g;
    return base*(.8+.3*veins);
  }
  if(kind==MAT_RUBBER||kind==MAT_ENAMEL) rough=.24;
  return albedo*mix(1.,.63+.79*damp,age);
}
vec3 corridor(vec3 nn){
  vec3 q=p-vec3(sign(p.x)*3.4,0.,${hall.start.toFixed(2)});
  vec3 v=vec3(q.z<4.375?-.81:.81,1.76,q.z<4.375?2.35:6.4)-q;
  float lampPower=(.06+.94*sat(dot(nn,normalize(v))))/(.11+dot(v,v));
  float sunward=sat(nn.z)*smoothstep(5.6,8.4,q.z);
  float edge=exp(-max(0.,${passageEnd.toFixed(2)}-1.18-p.z)*2.);
  vec3 spill=vec3(.78,.64,.5)*(.08+sunward)*edge;
  float curtain=exp(-abs(q.z-8.42)*3.2)*sat(-nn.z);
  return vec3(.94,.47,.18)*lampPower*.49+spill+vec3(.91,.55,.29)*exp(-q.z*1.32)*sat(-nn.z+.26)
        +vec3(.73,.67,.49)*curtain*(.16+.73*sat(q.y*.49));
}

float torchVisibility(vec3 position,vec3 normal,vec3 direction){
  float facing=sat(dot(normal,direction));
  vec4 q=beamVP*vec4(position+normal*.0075+direction*.0032,1.);
  if(q.w<=0. || q.z>=q.w)return 0.;
  vec3 uvz=q.xyz/q.w*.5+.5;
  float visibility=0.;
  float bias=.000004+(.00018*(1.-facing))/q.w;
  for(int i=0;i<9;i++){
    float a=2.4*float(i);
    vec2 offset=vec2(cos(a),sin(a))*sqrt(float(i))*.00067;
    visibility+=step(uvz.z-bias,texture2D(beamDepth,uvz.xy+offset).r);
  }
  return visibility/9.;
}
vec3 endLights(vec3 nn,vec3 normal,vec3 view,vec3 f0,float rough){
  vec3 offset=lamp.xyz-p;
  float d=length(offset);
  vec3 local=vec3(1.,.44,.12)*lamp.w*max(dot(nn,offset/max(.001,d)),0.)/(.085+d*d);
  if(torch<.5) return local;
  vec3 v=emitter-p;
  float len=length(v);
  vec3 dir=v/max(len,.001);
  float cone=dot(-look,dir);
  if(cone<.759||len>13.9)return local;
  float falloff=smoothstep(.76,.935,cone)*.14+.85*smoothstep(.898,.991,cone)+.26*smoothstep(.966,1.,cone);
  float beam=falloff*torchVisibility(p,normal,dir);
  float at=sat(dot(nn,dir)), h=sat(dot(normalize(view+dir),nn));
  float highlight=min(11.,ggx(h,max(.28,rough)))*at;
  vec3 power=vec3(.661,.81,1.003)*beam*(1.-smoothstep(10.,13.9,len))*6.47/(1.81+.24*len*len);
  return local+power*(at+f0*highlight+.09*sat(-nn.y+1.)+.38*sat(nn.y));

}
vec3 ceilingLight(vec3 nn){
  if(p.z > -15. || p.z < -69.)return vec3(0.);
  float total=0.;
  for(int i=0;i<TUBE_COUNT;i++){
    vec3 v=tubes[i].xyz-p;
    if(abs(v.z)>4.25 || v.y<0. || tubes[i].w==0.)continue;
    v.x-=clamp(v.x,-.52,.52);
    float range=1.-smoothstep(2.4,4.25,length(v.xz));
    float d2=dot(v,v)+.14;
    vec3 direction=v*inversesqrt(d2);
    float cosine=sat(dot(nn,direction));
    total+=tubes[i].w*range*(.075+.925*cosine)*(.27+.73*direction.y)/d2;
  }
  return vec3(.839,1.,.949)*total;
}
vec3 wardLight(vec3 nn,vec3 view,float rough){
  vec3 v=paperLamp-p;
  float len=length(v);
  float soft=sat(dot(nn,v/max(.01,len)));
  float shadow=smoothstep(-.07,.04,p.y-.8)+.18;
  vec3 local=vec3(1.,.618,.22)*(.17+.83*soft)*shadow*.062/(.052+len*len*2.06);
  vec3 lit=vec3(.022,.038,.074)*(.54+.42*sat(nn.y+.41)) + local;
  float entry=min(abs(p.z+20.),abs(p.z+29.));
  float inDoor=1.-smoothstep(.73,1.81,abs(p.x));
  float sky=exp(-.811*entry)*inDoor;
  float spill=exp(-.119*pow(abs(p.z+16.),2.))*inDoor;
  vec3 light=vec3(1.,.659,.328)*spill*(.102+.796*sat(nn.y));
  lit+=light+vec3(.21,.27,.36)*sky*(.29+.75*sat(nn.y));
  vec3 dir=reflect(-view,nn);
  if(dir.y>.012 && kind==MAT_DECK){
    vec2 roof=p.xz+dir.xz*(2.8-p.y)/dir.y;
    vec2 glow=abs(roof-vec2(.23,-16.17));
    float reflected=exp(-.76*glow.x*glow.x-.42*glow.y*glow.y);
    lit+=vec3(1.85,1.145,.58)*reflected*(1.-smoothstep(.11,.51,rough));
  }
  vec2 streak=p.xz-vec2(.11,-17.64);
  float strip=abs(streak.y+streak.x*.29);
  float gold=exp(-strip*strip*12.)*exp(-.64*streak.x*streak.x);
  lit+=vec3(2.2,1.29,.53)*gold*sat(nn.y)*exp(-4.*p.y);
  return lit;
}
vec3 galleryLight(vec3 nn){
  vec3 filterColor=glazing(roofUV(p,sun));
  float opening=sat(dot(nn,sun))*sunMask(p,nn);
  float depth=smoothstep(.0,2.2,9.-abs(p.x))*smoothstep(.0,3.,11.-abs(p.z+80.));
  float nave=1.-smoothstep(4.12,7.46,abs(p.x));
  float head=smoothstep(1.25,6.51,p.y);
  float skylight=.49+.51*nave;
  vec3 light=vec3(.028,.022,.017)+vec3(.159,.154,.125)*(.43+.57*nn.y)*depth*skylight;
  light+=vec3(.066,.049,.021)*head*nave;
  light+=filterColor*2.63*opening;
  for(int i=0;i<SCONCE_COUNT;i++){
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
  if(kind==MAT_GRASS){
    float mottled=texture2D(dirt,p.xz*.138).g;
    float wallShade=smoothstep(10.2,13.5,abs(p.x));
    float light=(.65+.44*smoothstep(.18,.54,mottled))*(.31+.69*wallShade);
    vec3 grass=texture2D(meadow,p.xz*.22).rgb;
    vec3 turf=grass*vec3(4.75,5.22,3.02);
    vec3 blade=base*vec3(3.3,3.5,2.)+grass*.23;
    vec3 color=mix(turf,blade,step(-.319,p.y))*light;
    gl_FragColor=vec4(mix(color,exterior(-view),smoothstep(4.,8.,length(cameraPosition-p))),1.);
    return;
  }
  if(kind==MAT_CANOPY){
    vec3 leaves=texture2D(yard,vec2(.43,.52)+p.xy*vec2(.012,.034)+p.z*.001).rgb;
    float mottled=texture2D(dirt,p.xy*1.58).g;
    float sunward=sat(dot(normal,sun));
    gl_FragColor=vec4((base+leaves*vec3(.52,.75,.34))*(.23+1.4*mottled)*(.64+1.2*sunward),1.);
    return;
  }
  if(kind==MAT_ROSE){gl_FragColor=vec4(roseLight(st,0.8)*2.07,1.);return;}
  if(kind==MAT_LIGHT){
    float wick=step(length(lamp.xyz-p),.11);
    float glow=3.4+wick*(14.+2.2*sin(time*14.6)+sin(time*27.));
    if(distance(p,paperLamp)<.27){
      float grain=texture2D(dirt,p.xy*vec2(1.9,.51)).g;
      glow=(1.02+grain*1.42)*(1.1+.29*sin(p.x*241.));
    }
    gl_FragColor=vec4(base*glow,1.);
    return;
  }
  float h,rough,metal;
  vec3 color=materialColor(normal,h,rough,metal);
  vec3 nn=bump(normal,h);
  float nl=sat(dot(nn,sun));
  float nv=sat(dot(nn,view));
  float lido=smoothstep(33.,35.,-p.z)*(1.-smoothstep(61.,64.,-p.z));
  float room=(1.-smoothstep(14.9,19.,-p.z))*(1.-smoothstep(14.82,15.25,p.z));
  float spa=smoothstep(67.5,71.,-p.z);
  float aperture=room+lido;
  float direct=nl>0. && aperture>.01 ? sunMask(p,normal)*aperture:0.;
  vec3 beam=mix(vec3(8.42,5.77,3.32),vec3(6.79,5.69,4.38),lido);
  vec3 bounceLight=indirect(p,normal)*(beam*aperture*1.6+vec3(2.11,1.94,1.73)*spa);
  float corner=smoothstep(.0,1.8,10.-abs(p.x));
  float sky=aperture*(.10+.22*sat(nn.y)+.32*sat(-nn.x)+.16*sat(-nn.x-nn.y*.32))*(1.12-.041*p.x);
  vec3 shade=mix(vec3(.019,.04,.074),vec3(.024,.038,.064),aperture);
  shade+=sky*vec3(.28,.405,.583)*(.63+.37*corner);
  shade+=vec3(.02,.033,.076)*lido;
  if(spa>0.) shade+=spa*galleryLight(nn);
  if(p.z< -15.01 && p.z> -33.95) shade+=wardLight(nn,view,rough);
  if(p.z>15.02 && abs(p.x)<4.62 && p.y<3.1) shade+=corridor(nn);
  if(room>.01){
    float corners=min(10.-abs(p.x),15.-abs(p.z));
    float base=smoothstep(-.12,.65,p.y);
    float clearance=mix(smoothstep(-.1,.81,corners),1.,base);
    shade*=.316+.684*clearance;
  }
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
  env+=vec3(1.1,.881,.567)*through*aperture;
  if(metal>.19 || kind==MAT_RUBBER){
    float window=step(.01,-ref.x);
    vec3 projected=p+ref*(-10.-p.x)/min(-.01,ref.x);
    vec2 bay=vec2(mod(projected.z,5.)-2.5,projected.y);
    float panes=smoothstep(.024,.07,abs(fract(bay.x/.856)-.5))*smoothstep(.028,.091,abs(fract((bay.y-1.18)/.71)-.5));
    float viewWindow=window*step(abs(projected.z),15.)*step(1.14,bay.y)*step(length(vec2(bay.x,max(bay.y-5.43,0.))),2.1);
    env+=room*viewWindow*vec3(5.9,4.26,2.7)*panes;
  }
  env*=mix(.073,1.,aperture);
  if(spa>.0){
    vec2 uv=roofUV(p,ref);
    env=env*.28+vec3(.117,.085,.048)+2.15*glazing(uv)*step(.02,ref.y);
    if(kind==MAT_BRASS)env+=vec3(.48,.321,.165)*(.38+.62*abs(ref.y));
  }
  vec3 fresnel=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-nv,5.);
  vec3 diffuseLight=shade+bounceLight+beam*nl*direct+endLights(nn,normal,view,f0,rough)+ceilingLight(nn);
  vec3 radiance=color*diffuseLight*(1.-metal)+sunGloss+env*fresnel*(1.-rough*.82);
  if(p.z< -15. && p.z> -34. && torch>.0 && metal>.3){
    float gleam=pow(sat(dot(ref,normalize(emitter-p))),12.);
    radiance+=color*vec3(.32,.456,.67)*gleam*metal*torchVisibility(p,normal,normalize(emitter-p));
  }
  if(kind==MAT_PRINT && abs(p.z+20.31)<.019) radiance*=.66+.74*texture2D(lime,p.xy*2.).g;
  if(kind==MAT_PRINT && reading>.5){
    vec3 fill=sqrt(diffuseLight+.013);
    radiance=color*fill;
  }
  if(item==target && item>0.) radiance+=vec3(.065,.049,.023)*(.14+pow(1.-nv,1.8));
  if(kind==MAT_BASIN){
    vec2 uv=p.xz-vec2(0.,${fountain.z});
    vec2 radial=vec2(abs(uv.x),uv.y)-vec2(.556,.927);
    float dist=length(radial);
    float wake=sin(51.*dist-7.45*time)*exp(-6.*dist)*jets;
    vec2 waves=.013*vec2(sin(14.*uv.y-time),cos(19.*uv.x+time))+.069*radial*wake/(.02+dist);
    vec3 r=reflect(-view,normalize(vec3(waves.x,1.,waves.y)));
    vec2 mosaic=roofUV(p,r);
    vec3 color=vec3(.031,.147,.108)*(.56+.33*sin(9.*uv.x+13.*uv.y+2.*wake));
    color+=.79*sat(r.y)*glazing(mosaic);
    color+=jets*vec3(.66,.91,.82)*exp(-32.*dist)*(.74+.37*wake);
    gl_FragColor=vec4(color,1.);
    return;
  }
  if(kind==MAT_GLASS){
    if(distance(lamp.xyz,p)<.19){
      float ember=exp(-13.*abs(p.y-lamp.y+.036))*lamp.w;
      gl_FragColor=vec4(vec3(1.12,.36,.054)*ember+env*.38,.13+pow(1.-nv,2.)*.63);
      return;
    }
    if(spa>.5){
      float drop=sqrt(max(0.,2.821-p.y));
      float trail=drop*7.6-time*18.2;
      float broken=texture2D(dirt,vec2(trail*.14,p.x*.4)).r;
      float shine=pow(sat(.5+.5*sin(trail*3.+5.*broken+6.*nv)),3.);
      gl_FragColor=vec4(env*.56+vec3(.36,.48,.52)*(.4+2.1*shine),.34+.42*shine+.19*(1.-nv));
      return;
    }
    float film=texture2D(lime,plane(p,nn)*.84).g;
    gl_FragColor=vec4(mix(radiance,env,.44),.045+.19*(1.-film)+.3*pow(1.-nv,3.));
    return;
  }
  // The opaque color buffer has a spare channel for the deck's microsurface roughness.
  gl_FragColor=vec4(radiance,kind==MAT_DECK?min(rough,.99):1.);
}`;
