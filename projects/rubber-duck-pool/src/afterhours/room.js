import * as T from 'three';
import { stairs, shallow, deep, waterline } from './walk.js';

const ivory = 0xc9bb9e, enamel = 0x71aea6, steel = 0x61483b, plaster = 0xb5a487;
export function hall() {
  const room = new T.Group();
  function mesh(g, color, kind, x, y, z) {
    const m = new T.Mesh(g, new T.MeshStandardMaterial({color, side:T.DoubleSide}));
    m.name = kind;
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    room.add(m);
    return m;
  }
  function box(x,y,z,w,h,d,color=ivory,kind='stone') {
    return mesh(new T.BoxGeometry(w,h,d),color,kind,x,y,z);
  }
  function bar(a,b,r,color=steel) {
    const from = new T.Vector3(...a), to = new T.Vector3(...b);
    const m = mesh(new T.CylinderGeometry(r,r,from.distanceTo(to),10),color,'metal',...from.clone().lerp(to,.5));
    m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),to.sub(from).normalize());
  }
  for (const s of [-1,1]) {
    box(8*s,-.16,0,4,.32,30,ivory,'deck');
    box(0,-.16,13*s,12,.32,4,ivory,'deck');
    box(6.12*s,-1.42,0,.24,2.2,22,enamel,'pool');
    box(0,-1.42,11.12*s,12,2.2,.24,enamel,'pool');
    box(0,5.35,15.18*s,20,10.7,.36,plaster,'wall');
    box(0,1,14.97*s,20,2,.1,enamel,'tile');
    box(s*10.16,.57,0,.32,1.14,30,enamel,'tile');
  }
  box(0,deep-.1,-8.5,12,.2,5,enamel,'pool');
  box(0,shallow-.1,7.5,12,.2,7,enamel,'pool');
  const slope = mesh(new T.PlaneGeometry(12,Math.hypot(10,shallow-deep)),enamel,'pool',0,(shallow+deep)/2,-1);
  slope.rotation.x = -Math.PI/2 - Math.atan((shallow-deep)/10);
  for (let i=1;i<=stairs.count;i++) {
    box(0,-i*stairs.rise-.1,11-(i-.5)*stairs.tread,stairs.halfWidth*2,.2,stairs.tread,ivory,'tile');
  }
  box(0,waterline,-7.45,12,.01,7.1,0x315858,'water');
  box(10.2,4,0,.4,8,30,plaster,'wall');
  box(9.97,1,0,.1,2,30,enamel,'tile');
  for(let z=-12.5;z<15;z+=5){
    box(-10,7.15,z,.48,1.3,5,plaster);
    for(let j=-3;j<=3;j++) {
      const dz=j*.54;
      const h=3.2+Math.sqrt(2.16**2-dz**2);
      box(-9.98,1.14+h/2,z+dz,.065,h,.045,steel,'metal');
    }
    for(let y=1.8;y<4.4;y+=.65) box(-9.98,y,z,.06,.045,4.4,steel,'metal');
    for(let i=0;i<20;i++){
      const a=i*Math.PI/20, b=(i+1)*Math.PI/20;
      const point=t=>[-10,4.34+2.16*Math.sin(t),z+2.16*Math.cos(t)];
      bar(point(a),point(b),.13,ivory);
      if(i%2===0) bar([-10,4.34,z],point(a),.032);
    }
  }
  for(let z=-15;z<=15;z+=5) {
    for(const s of [-1,1]) box(s*9.95,3.85,z,.7,7.7,.68,ivory);
    for(let j=0;j<24;j++) {
      const a=(j+.5)*Math.PI/24, dx=10*Math.sin(a)*Math.PI/24, dy=3*Math.cos(a)*Math.PI/24;
      const x=-10*Math.cos(a), y=7+3*Math.sin(a), angle=Math.atan2(dy,dx);
      box(x,y,z,Math.hypot(dx,dy)+.08,.37,.23,steel,'metal').rotation.z=angle;
      if(z===15 || (j>=11&&j<=12)) continue;
      box(x,y+.26,z+2.5,Math.hypot(dx,dy)+.09,.14,5,0x93795d,'roof').rotation.z=angle;
    }
  }
  return room;
}
