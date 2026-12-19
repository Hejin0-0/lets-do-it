import * as T from 'three';
import { hall } from './room.js';
import { floorAt, move } from './walk.js';

const canvas = document.querySelector('canvas');
const camera = new T.PerspectiveCamera(66,1,.035,110);
const scene = new T.Scene();
scene.add(hall());
const renderer = new T.WebGLRenderer({canvas,antialias:true});
renderer.shadowMap.enabled=true;
scene.background = new T.Color(0xfff8df);
const sun = new T.DirectionalLight(0xffe1ad,4);
sun.position.set(-25,12,-9);
Object.assign(sun.shadow.camera,{left:-23,right:23,top:18,bottom:-18,near:.1,far:65});
sun.shadow.mapSize.set(2048,2048);
sun.castShadow=true;
sun.shadow.normalBias=.02;
scene.add(sun,new T.HemisphereLight(0xb5d6ff,0xd3b48a,1.1));
renderer.shadowMap.autoUpdate=false;
renderer.shadowMap.needsUpdate=true;
function resize() {
  const w=canvas.clientWidth,h=canvas.clientHeight;
  renderer.setSize(w,h,false);
  camera.aspect=w/h;
  camera.updateProjectionMatrix();
}
resize();
window.addEventListener('resize',resize);

let p,yaw,pitch,eye,phase;
function reset(){
  p={x:4.55,z:13.35};
  yaw=.39; pitch=-.16; eye=1.59; phase=0;
}
reset();
const keys=new Set();
const walking=on=>document.body.classList.toggle('walking',on);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function look(dx,dy){
  yaw-=dx;
  pitch=T.MathUtils.clamp(pitch-dy,-1.55,1.5);
}
window.addEventListener('keydown',e=>{
  if(e.code==='Escape') walking(false);
  if(e.code==='KeyR') reset();
  if(!['KeyW','KeyS','KeyA','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code)) return;
  e.preventDefault();
  keys.add(e.code);
  walking(true);
});
window.addEventListener('keyup',e=>keys.delete(e.code));
const fingers=new Map();
let stick=[0,0];
window.addEventListener('blur',()=>{keys.clear();fingers.clear();stick=[0,0];walking(false);});
document.addEventListener('pointerlockchange',()=>walking(!!document.pointerLockElement));
canvas.addEventListener('pointerdown',e=>{
  canvas.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,move:e.pointerType==='touch'&&e.clientX<innerWidth/2});
});
canvas.addEventListener('pointermove',e=>{
  const finger=fingers.get(e.pointerId);
  if(document.pointerLockElement || finger){
    walking(true);
    if(finger?.move) stick=[(e.clientX-finger.x)/55,(e.clientY-finger.y)/55];
    else look(e.movementX*.003,e.movementY*.003);
  }
});
function release(e){
  const f=fingers.get(e.pointerId);
  if(f?.move) stick=[0,0];
  fingers.delete(e.pointerId);
  if(!f || e.type!=='pointerup'||Math.hypot(e.clientX-f.x,e.clientY-f.y)>4) return;
  if(e.pointerType==='mouse' && canvas.requestPointerLock) canvas.requestPointerLock()?.catch(()=>walking(false));
  else walking(false);
}
canvas.addEventListener('pointerup',release);
canvas.addEventListener('pointercancel',release);
const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b));
function step(dt){
  look(axis('ArrowRight','ArrowLeft')*dt*1.7,axis('ArrowDown','ArrowUp')*dt*1.5);
  const x=axis('KeyD','KeyA')+stick[0], z=axis('KeyS','KeyW')+stick[1];
  const d=dt*2.25/Math.max(1,Math.hypot(x,z)), c=Math.cos(yaw), s=Math.sin(yaw);
  const q=move(p,d*(c*x+s*z),d*(c*z-s*x));
  const distance=Math.hypot(q.x-p.x,q.z-p.z);
  phase+=distance*4.5;
  p=q;
  eye+=(floorAt(p)+1.59-eye)*(1-Math.exp(-16*dt));
  const bob=reduced.matches?0:Math.min(1,distance*40);
  camera.position.set(p.x,eye-bob*.022*Math.cos(phase*2),p.z);
  camera.rotation.set(pitch,yaw,bob*.01*Math.sin(phase),'YXZ');
}
window.__pool={state:()=>({...p,yaw,pitch,eye})};
let last=performance.now();
renderer.setAnimationLoop(now=>{
  const dt=Math.min(.06,(now-last)/1000);
  last=now;
  step(dt);
  renderer.render(scene,camera);
});
