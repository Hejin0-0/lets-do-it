// Camera navigation belongs to this map; it never tilts the island or disturbs floating bodies.
const MOVE=new Set(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown']);
// seated(): the player sits, and has a head to turn (turn(az, el)) and eyes to look closer with (zoom(k)) instead of a camera to move.
export function installNavigation({canvas,signal,view,block,minDist,maxDist,onMove,onReset,seated=()=>false,turn:look=null,zoom:closer=null}) {
  const keys=new Set(),zoomOut=new Set(),zoomIn=new Set();let pan=null;
  const clampDist=d=>Math.max(minDist,Math.min(maxDist,d));
  const on=(el,event,fn,options={})=>el.addEventListener(event,fn,{signal,...options});
  const editable=el=>el?.closest?.('input,textarea,select,[contenteditable="true"]');
  function shifted(dx,dz,origin=view.cam.target) {
    const c=view.cam,t=origin.slice(),s=Math.sin(c.az),a=Math.cos(c.az);
    t[0]=Math.max(-12,Math.min(13,t[0]+a*dx-s*dz));
    t[2]=Math.max(-10,Math.min(12,t[2]-s*dx-a*dz));
    return t;
  }
  function move(dx,dz) { go(shifted(dx,dz),view.cam.dist);onMove(); }
  function go(t,dist,az=view.cam.az,el=view.cam.el) {
    const c=view.cam,ce=Math.cos(el),eye=[t[0]+dist*ce*Math.sin(az),t[1]+dist*Math.sin(el),t[2]+dist*ce*Math.cos(az)];
    if(!view.free({...c,target:t,dist,az,el}))return;
    view.lookFrom(block.toLocal(eye),block.toLocal(t),.001);
    c.target=t;c.dist=dist;c.az=az;c.el=el;
  }
  const clear=()=>{keys.clear();zoomOut.clear();zoomIn.clear();pan=null;fingers.clear();mid=null;canvas.style.cursor='grab';};
  on(window,'keydown',e=>{
    if(editable(e.target)||e.ctrlKey||e.metaKey||e.altKey)return;
    const held=keys.has(e.code)||zoomOut.has(e.code)||zoomIn.has(e.code);
    // Ignore autorepeats for keys not held (e.g. cleared on sit or blur) until released and pressed again.
    if(e.repeat&&!held)return;
    if(held){e.preventDefault();return;}
    if(MOVE.has(e.code)){keys.add(e.code);e.preventDefault();}
    // Zoom decides direction from the typed character (so -/+ work across layouts) and tracks the held physical key by e.code.
    else if(e.key==='-'||e.code==='NumpadSubtract'){zoomOut.add(e.code);e.preventDefault();}
    else if(e.key==='+'||e.key==='='||e.code==='NumpadAdd'){zoomIn.add(e.code);e.preventDefault();}
    else if(e.code==='KeyR'){clear();onReset();e.preventDefault();}
  });
  on(window,'keyup',e=>{keys.delete(e.code);zoomOut.delete(e.code);zoomIn.delete(e.code);});
  on(window,'blur',clear);on(document,'visibilitychange',()=>{if(document.hidden)clear();});
  on(canvas,'pointerdown',e=>{
    if(seated()||(e.button!==1&&!(e.button===0&&e.shiftKey)))return;
    e.preventDefault();e.stopImmediatePropagation();onMove();
    canvas.setPointerCapture(e.pointerId);pan={id:e.pointerId,x:e.clientX,y:e.clientY};
    canvas.style.cursor='grabbing';
  },{capture:true});
  on(canvas,'pointermove',e=>{
    if(!pan||e.pointerId!==pan.id)return;
    e.preventDefault();e.stopImmediatePropagation();
    const k=2*view.cam.dist*Math.tan(view.cam.fov/2)/Math.max(1,canvas.clientHeight);
    move(-(e.clientX-pan.x)*k,(e.clientY-pan.y)*k);pan.x=e.clientX;pan.y=e.clientY;
  },{capture:true});
  const end=e=>{if(pan?.id===e.pointerId){e.stopImmediatePropagation();pan=null;canvas.style.cursor='grab';}};
  on(canvas,'pointerup',end,{capture:true});on(canvas,'pointercancel',end,{capture:true});
  on(canvas,'lostpointercapture',()=>{pan=null;canvas.style.cursor='grab';});
  // Two fingers move the view as they go (the view zooms as they pinch). The target is set directly: an eased
  // lookFrom would be cancelled by the view's pinch on the same event.
  const fingers=new Map();let mid=null;
  const centre=()=>{const [a,b]=[...fingers.values()];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2};};
  // exactly two fingers slide; the anchor is set again whenever a finger comes or goes (a third one lifted: the two left slide on)
  const anchor=()=>{mid=fingers.size===2?{...centre(),target:view.cam.target.slice(),scale:2*view.cam.dist*Math.tan(view.cam.fov/2)/Math.max(1,canvas.clientHeight)}:null;};
  on(canvas,'pointerdown',e=>{if(e.pointerType!=='touch')return;fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});anchor();},{capture:true});
  on(canvas,'pointermove',e=>{
    if(!fingers.has(e.pointerId))return;
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(fingers.size!==2||!mid||seated())return;
    const m=centre(),k=mid.scale;
    // Anchor the translation: alternating pointer events briefly change the pinch distance.
    const target=shifted(-(m.x-mid.x)*k,(m.y-mid.y)*k,mid.target);if(view.free({...view.cam,target}))view.cam.target=target;onMove();
  },{capture:true});
  const lift=e=>{if(fingers.delete(e.pointerId))anchor();};
  on(canvas,'pointerup',lift,{capture:true});on(canvas,'pointercancel',lift,{capture:true});
  on(canvas,'lostpointercapture',lift,{capture:true});
  on(canvas,'wheel',e=>{
    e.preventDefault();e.stopImmediatePropagation();
    const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1),k=Math.exp(Math.max(-120,Math.min(120,pixels))*.0018);
    if(seated()){closer(k);return;}
    onMove();go(view.cam.target,clampDist(view.cam.dist*k));
  },{capture:true,passive:false});
  signal.addEventListener('abort',clear);
  return { clear, frame(dt){
    const dx=Number(keys.has('KeyD'))-Number(keys.has('KeyA')),dz=Number(keys.has('KeyW'))-Number(keys.has('KeyS')),n=Math.hypot(dx,dz);
    const turn=Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight')),tilt=Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp'));
    const zoom=Number(zoomOut.size>0)-Number(zoomIn.size>0);
    if(!n&&!turn&&!tilt&&!zoom)return;
    const c=view.cam,step=Math.min(.05,dt)*(keys.has('ShiftLeft')||keys.has('ShiftRight')?2.5:1);
    if(seated()&&!n){if(turn||tilt)look(turn*1.1*step,tilt*.7*step);if(zoom)closer(Math.exp(zoom*1.05*step));return;}
    const speed=Math.max(1.5,Math.min(5,c.dist*.18));
    // ArrowLeft/Right turns ~2π in 4 s; ArrowUp tilts view up toward horizon (0.06..1.35); zoom rate 1.05/s crosses ~23x in ~3 s.
    const az=turn?c.az+turn*(Math.PI/2)*step:c.az,el=tilt?Math.max(.06,Math.min(1.35,c.el+tilt*step)):c.el;
    const dist=zoom?clampDist(c.dist*Math.exp(zoom*1.05*step)):c.dist;
    go(n?shifted(dx/n*speed*step,dz/n*speed*step):c.target,dist,az,el);onMove();
  }};
}
