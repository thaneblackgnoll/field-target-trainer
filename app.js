// Presentation + input only. Shot computation runs in engine.wasm
// (compiled core); this file receives presentation and results to display.
const $ = (id) => document.getElementById(id);
const canvas = $('scope'), ctx = canvas.getContext('2d');
let target = null, pendingNext = null, score = 0, targetIndex = 0, wasm = null, wout = null;
let aim = { elevMil: 0, windMil: 0 };
let dial = { elev: 0, wind: 0 };
let sharpness = 0, focusLabel = '—', splatter = null, pellet = null;
let busy = false, fall = 0, fallStart = 0, lastResult = null;
const PX_PER_MIL = 46;
const CONTROLS = ['focus','called','useFocus','stance','elevDown','elevUp','windDown','windUp'];

const KINDS=['rabbit','squirrel','rat','pigeon','crow','bottle','can'];
const BANDS=['reducer','standard','large'];
const DIRS=['from-right','from-left','head','tail'];
const STRENGTHS=['calm','light','moderate','fresh','strong'];
const STANCES=['bench','prone','kneeling','standing'];
const LESSONS=['Clean shot process — repeat it.',
 'Range call cost most. Trust the parallax/reticle, then hold for that range.',
 'Wind cost most. Watch the flags and pick your moment in the gust.',
 'Hold/dial execution cost most. Settle the wobble before breaking the shot.'];
async function loadWasm(){
  const env={sin:Math.sin,cos:Math.cos,exp:Math.exp,log:Math.log,atan2:Math.atan2};
  const r=await WebAssembly.instantiateStreaming(fetch('engine.wasm'),{env})
    .catch(async()=>WebAssembly.instantiate(await (await fetch('engine.wasm')).arrayBuffer(),{env}));
  wasm=r.instance.exports;
  wout=new Float64Array(wasm.memory.buffer,wasm.out_ptr(),512);
}
function presentation(i){
  wasm.presentation(i);
  return {index:i,total:10,silhouette:KINDS[wout[0]],killZoneBand:BANDS[wout[1]],
    killZoneMil:wout[2],inclineHint:wout[3]>0?'uphill':wout[3]<0?'downhill':'level',
    windClues:{flags:[0,1,2].map(k=>({direction:DIRS[wout[4]],strength:STRENGTHS[wout[5+k]]})),
      grass:STRENGTHS[wout[8]]}};
}
function setControls(on) { CONTROLS.forEach((id) => { $(id).disabled = !on; }); $('fire').disabled = !on; }
function status() {
  $('status').textContent = target
    ? `Target ${target.index + 1} / ${target.total} — ${target.silhouette} · ${target.inclineHint}\nCentre zone: ${target.killZoneBand} (~${target.killZoneMil} mil) · Score ${score} / ${target.index}\nWind flags near→far: ${target.windClues.flags.map(f => f.strength).join(' → ')} (${target.windClues.flags[0].direction})`
    : targetIndex>=10 ? `Round complete — FT score ${score} / 10\nKill zone = 1 point · faceplate/miss = 0`
    : 'Press Start round when ready.';
}
function resetTargetControls() {
  dial = { elev: 0, wind: 0 }; aim = { elevMil: 0, windMil: 0 };
  sharpness = 0; focusLabel = '—'; splatter = null; pellet = null; fall = 0; lastResult = null;
  $('focus').value = 30; $('focusVal').textContent = '30'; $('focusLabel').textContent = '—';
  $('called').value = 30; $('elevVal').textContent = 0; $('windVal').textContent = 0;
  updateAimReadout();
}
function updateAimReadout() {
  const up = aim.elevMil >= 0 ? '↑' : '↓', side = aim.windMil >= 0 ? '→' : '←';
  $('aimReadout').textContent = `Hold ${Math.abs(aim.elevMil).toFixed(1)} ${up} · ${Math.abs(aim.windMil).toFixed(1)} ${side} mil`;
}

function ellipse(x,y,rx,ry,rot=0){ctx.beginPath();ctx.ellipse(x,y,rx,ry,rot,0,7);ctx.fill();}
function poly(points){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();}
function drawSilhouette(kind,s){
  // Steel quarry shapes. The kill-zone centre stays at canvas centre,
  // matching where the server measures impact from.
  ctx.fillStyle='#11161c';ctx.strokeStyle='#ffffff';ctx.lineWidth=Math.max(3,s*.1);
  const body=(x,y,rx,ry,r=0)=>{ellipse(x*s,y*s,rx*s,ry*s,r);ctx.stroke();};
  if(kind==='rabbit'){
    ellipse(-1.75*s,-.25*s,.42*s,.42*s); body(-.25,.55,1.85,1.15,-.12); body(1.45,-.55,.78,.72);
    ellipse(1.15*s,-1.95*s,.28*s,1.05*s,-.28);ctx.stroke();ellipse(1.72*s,-1.9*s,.28*s,1.0*s,.18);ctx.stroke();
    poly([[-1.4*s,1.45*s],[.9*s,1.45*s],[1.25*s,1.95*s],[-1.7*s,1.95*s]]);
  }else if(kind==='squirrel'){
    ctx.beginPath();ctx.moveTo(-.8*s,1.6*s);ctx.bezierCurveTo(-2.8*s,.8*s,-2.5*s,-2.3*s,-.7*s,-2.15*s);
    ctx.bezierCurveTo(-1.55*s,-.8*s,-1.2*s,.5*s,-.1*s,1.55*s);ctx.closePath();ctx.fill();ctx.stroke();
    body(.35,.65,1.35,1.15,-.25);body(1.55,-.65,.68,.62);poly([[1.25*s,-1.15*s],[1.45*s,-1.85*s],[1.75*s,-1.1*s]]);
    poly([[-.7*s,1.55*s],[1.25*s,1.55*s],[1.55*s,1.95*s],[-1*s,1.95*s]]);
  }else if(kind==='rat'){
    ctx.strokeStyle='#11161c';ctx.lineWidth=Math.max(3,s*.16);ctx.beginPath();ctx.moveTo(-1.8*s,.9*s);
    ctx.bezierCurveTo(-3.4*s,1.5*s,-3.8*s,-.5*s,-2.7*s,-1.1*s);ctx.stroke();
    ctx.strokeStyle='#ffffff';ctx.lineWidth=Math.max(2,s*.07);
    body(-.2,.45,2.0,.95,-.05);poly([[1.35*s,-.35*s],[2.75*s,.25*s],[1.35*s,.85*s]]);body(1.25,-.55,.42,.42);
    poly([[-1.5*s,1.25*s],[1.2*s,1.25*s],[1.5*s,1.7*s],[-1.8*s,1.7*s]]);
  }else if(kind==='pigeon'){
    poly([[-1.15*s,.15*s],[-2.9*s,-.75*s],[-2.55*s,.75*s],[-1.15*s,1.0*s]]);
    body(-.1,.45,1.75,1.15,-.18);body(1.55,-.75,.58,.58);
    ctx.fillStyle='#2c3540';ellipse(-.25*s,.45*s,1.15*s,.62*s,-.35);
    poly([[-.8*s,1.45*s],[.95*s,1.45*s],[1.2*s,1.9*s],[-1.05*s,1.9*s]]);
  }else if(kind==='crow'){
    poly([[-1.0*s,.35*s],[-3.15*s,1.25*s],[-2.85*s,1.75*s],[-.75*s,1.05*s]]);
    body(0,.25,1.85,1.0,-.28);body(1.65,-.72,.66,.62);
    poly([[2.15*s,-.95*s],[3.25*s,-.55*s],[2.12*s,-.28*s]]);
    ctx.fillStyle='#2c3540';ellipse(-.25*s,.3*s,1.25*s,.58*s,-.38);
    ctx.strokeStyle='#11161c';ctx.lineWidth=Math.max(2,s*.1);
    ctx.beginPath();ctx.moveTo(-.25*s,1.2*s);ctx.lineTo(-.35*s,2.0*s);ctx.moveTo(.55*s,1.15*s);ctx.lineTo(.7*s,2.0*s);ctx.stroke();
  }else if(kind==='bottle'){
    // glass bottle: neck, shoulders, body, highlight, label
    ctx.fillStyle='#14532d';
    poly([[-.32*s,-2.7*s],[.32*s,-2.7*s],[.32*s,-1.55*s],[1.05*s,-.75*s],[1.05*s,2.05*s],[-1.05*s,2.05*s],[-1.05*s,-.75*s],[-.32*s,-1.55*s]]);
    ctx.stroke();
    ctx.fillStyle='#d9f99d';ctx.fillRect(-.38*s,-2.85*s,.76*s,.28*s); // cap
    ctx.fillStyle='#fef3c7';ctx.fillRect(-1.05*s,.55*s,2.1*s,.95*s); // label
    ctx.fillStyle='#ffffffaa';ctx.fillRect(-.72*s,-1.35*s,.28*s,3.1*s); // highlight
  }else if(kind==='can'){
    // tin can: cylinder, rolled rim, ridges, label band
    ctx.fillStyle='#b91c1c';ctx.fillRect(-1.05*s,-1.65*s,2.1*s,3.7*s);ctx.strokeRect(-1.05*s,-1.65*s,2.1*s,3.7*s);
    ctx.fillStyle='#e5e7eb';ellipse(0,-1.65*s,1.05*s,.32*s);ctx.stroke();
    ctx.fillStyle='#f8fafc';ctx.fillRect(-1.05*s,-.35*s,2.1*s,1.15*s);
    ctx.strokeStyle='#7f1d1d';ctx.lineWidth=Math.max(2,s*.06);
    for(const y of [-1.15,-.75,.95,1.35]){ctx.beginPath();ctx.moveTo(-1.05*s,y*s);ctx.lineTo(1.05*s,y*s);ctx.stroke();}
    ctx.fillStyle='#ffffff99';ctx.fillRect(-.72*s,-1.5*s,.3*s,3.4*s);
  }
  // eye (animals only) + kill zone
  if(!['bottle','can'].includes(kind)){ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(1.62*s,-.78*s,Math.max(2.5,s*.1),0,7);ctx.fill();}
  ctx.fillStyle='#101216';ctx.beginPath();ctx.arc(0,0,s/2,0,7);ctx.fill();
  ctx.strokeStyle='#f0b64a';ctx.lineWidth=Math.max(2,s*.08);ctx.stroke();
  ctx.fillStyle='#f0b64a';ctx.beginPath();ctx.arc(0,0,Math.max(2,s*.07),0,7);ctx.fill();
}
function drawFlags(now){
  const labels=['near','mid','far'];
  target.windClues.flags.forEach((f,i)=>{
    const x=158+i*84,y=556-i*64;
    const strength={calm:0,light:1,moderate:2,fresh:3,strong:4}[f.strength]??1;
    const len=18+strength*15, droop=(4-strength)*7+Math.sin(now/180+i)*strength*1.6;
    ctx.strokeStyle='#e8e6da';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-86);ctx.stroke();
    ctx.fillStyle='#e8a33d';ctx.strokeStyle='#7a4a08';ctx.lineWidth=1;
    if(f.direction==='head'||f.direction==='tail'){
      ctx.beginPath();ctx.arc(x,y-72,13+strength*2,0,7);ctx.fill();ctx.stroke();
      ctx.fillStyle='#161006';ctx.font='bold 13px system-ui';ctx.textAlign='center';
      ctx.fillText(f.direction==='head'?'⊙':'⊗',x,y-67);
    }else{
      const dir=f.direction==='from-right'?-1:1;
      ctx.beginPath();ctx.moveTo(x,y-86);ctx.lineTo(x+dir*len,y-72+droop);ctx.lineTo(x,y-58);ctx.closePath();ctx.fill();ctx.stroke();
    }
    ctx.fillStyle='#fff';ctx.font='bold 14px system-ui';ctx.textAlign='center';
    ctx.fillText(labels[i],x,y+18);ctx.font='12px system-ui';ctx.fillText(f.strength,x,y+34);
  });
}
function draw(now=0){
  const W=canvas.width,C=W/2;
  const sky=ctx.createLinearGradient(0,0,0,W);sky.addColorStop(0,'#87a98b');sky.addColorStop(.45,'#416b45');sky.addColorStop(1,'#274d2e');
  ctx.fillStyle=sky;ctx.fillRect(0,0,W,W);
  ctx.fillStyle='#1b3822';for(let i=0;i<9;i++){ctx.beginPath();ctx.arc(45+i*82,145,72,0,7);ctx.fill();}
  ctx.fillStyle='#3d6b3a';ctx.beginPath();ctx.moveTo(C-95,W);ctx.lineTo(C+95,W);ctx.lineTo(C+24,285);ctx.lineTo(C-24,285);ctx.fill();
  ctx.fillStyle='#5b4a32';ctx.fillRect(C-7,C+78,14,150); // target stand
  if(target){
    if(lastResult==='knockdown'&&fallStart)fall=Math.min(1,(now-fallStart)/650);
    const kzPx=Math.max(22,target.killZoneMil*PX_PER_MIL*1.15);
    const ghost=(1-sharpness)*24;
    for(const dx of [-ghost,0,ghost]){
      if(dx&&sharpness>.9)continue;
      ctx.save();ctx.translate(C+dx,C);
      const shattered=target.silhouette==='bottle'&&lastResult==='knockdown'&&fall>0;
      ctx.rotate(-fall*(target.silhouette==='can'?1.55:1.35)*(1-Math.abs(dx)/80));
      if(target.silhouette==='can'&&fall>0)ctx.scale(Math.max(.25,Math.abs(Math.cos(fall*9))),1); // spin as it topples
      ctx.globalAlpha=dx?.28:1;
      try{ctx.filter=`blur(${(1-sharpness)*7}px)`;}catch{}
      // high-contrast white backstop board behind the solid target
      ctx.fillStyle='#f8f7ef';ctx.strokeStyle='#11161c';ctx.lineWidth=4;
      ctx.beginPath();ctx.roundRect(-3.55*kzPx,-3.15*kzPx,7.1*kzPx,5.6*kzPx,18);ctx.fill();ctx.stroke();
      if(!shattered)drawSilhouette(target.silhouette,kzPx);
      ctx.restore();
    }
    ctx.globalAlpha=1;try{ctx.filter='none';}catch{}
    drawFlags(now);
    if(target.silhouette==='bottle'&&lastResult==='knockdown'&&fall>0){
      ctx.fillStyle='#86efac';ctx.strokeStyle='#14532d';
      for(let i=0;i<22;i++){const a=i*2.399,r=fall*(35+(i%7)*22),x=C+Math.cos(a)*r,y=C+Math.sin(a)*r*.7+fall*fall*130;
        ctx.save();ctx.translate(x,y);ctx.rotate(a+fall*5);ctx.beginPath();ctx.moveTo(-9,0);ctx.lineTo(10,-4);ctx.lineTo(4,8);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();}
    }
  }
  if(splatter){
    const x=C+splatter.zMil*PX_PER_MIL,y=C-splatter.yMil*PX_PER_MIL;
    ctx.fillStyle='#f7f2dc';
    for(let i=0;i<14;i++){const a=i*2.4,r=4+(i%5)*3;ctx.beginPath();ctx.arc(x+Math.cos(a)*r,y+Math.sin(a)*r,i%3?2.5:4.5,0,7);ctx.fill();}
    ctx.beginPath();ctx.arc(x,y,7,0,7);ctx.fill();
  }
  if(pellet){ctx.fillStyle='#111';ctx.beginPath();ctx.arc(C+pellet.zMil*PX_PER_MIL,C-pellet.yMil*PX_PER_MIL,pellet.r,0,7);ctx.fill();}
  const rx=C+aim.windMil*PX_PER_MIL,ry=C-aim.elevMil*PX_PER_MIL;
  ctx.strokeStyle='rgba(8,8,8,.92)';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(0,ry);ctx.lineTo(W,ry);ctx.moveTo(rx,0);ctx.lineTo(rx,W);ctx.stroke();
  ctx.fillStyle='#111';
  for(let i=-6;i<=6;i++){if(!i)continue;
    ctx.beginPath();ctx.arc(rx+i*PX_PER_MIL,ry,4,0,7);ctx.fill();
    ctx.beginPath();ctx.arc(rx,ry+i*PX_PER_MIL,4,0,7);ctx.fill();}
  requestAnimationFrame(draw);
}
function setAim(e){
  const r=canvas.getBoundingClientRect();
  aim.windMil=(((e.clientX-r.left)/r.width*canvas.width)-canvas.width/2)/PX_PER_MIL;
  aim.elevMil=-(((e.clientY-r.top)/r.height*canvas.height)-canvas.height/2)/PX_PER_MIL;
  aim.windMil=Math.max(-7,Math.min(7,aim.windMil));aim.elevMil=Math.max(-7,Math.min(7,aim.elevMil));
  updateAimReadout();
}
canvas.addEventListener('pointermove',setAim);
canvas.addEventListener('pointerdown',(e)=>{canvas.setPointerCapture?.(e.pointerId);setAim(e);});

let focusTimer;
function requestFocus(){
  if(!wasm||!target||busy)return;
  sharpness=wasm.focus(targetIndex,Number($('focus').value));
  focusLabel=sharpness===1?'sharp':sharpness>=.5?'near':sharpness>0?'soft':'blurred';
  $('focusLabel').textContent=focusLabel;
}
$('focus').addEventListener('input',()=>{
  $('focusVal').textContent=$('focus').value; // decoupled: called range untouched
  clearTimeout(focusTimer);focusTimer=setTimeout(requestFocus,80);
});
$('useFocus').onclick=()=>{$('called').value=$('focus').value;};
for(const[id,key,delta]of[['elevUp','elev',1],['elevDown','elev',-1],['windUp','wind',1],['windDown','wind',-1]]){
  $(id).onclick=()=>{dial[key]=Math.max(-200,Math.min(200,dial[key]+delta));
    $('elevVal').textContent=dial.elev;$('windVal').textContent=dial.wind;};
}
function beep(freq,ms,delay){
  if($('mute').checked)return;
  setTimeout(()=>{try{
    const ac=new AudioContext(),o=ac.createOscillator(),g=ac.createGain();
    o.frequency.value=freq;g.gain.setValueAtTime(.12,ac.currentTime);
    g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+ms/1000);
    o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+ms/1000);
  }catch{}},delay);
}
function cooldown(ms){
  const bar=$('cooldown'),t0=performance.now();
  $('fireLabel').textContent='Reloading…';
  const step=()=>{const f=Math.min(1,(performance.now()-t0)/ms);bar.style.width=`${f*100}%`;
    if(f<1)requestAnimationFrame(step);else{bar.style.width='0';$('fireLabel').textContent='Fire';}};
  step();
}
$('fire').onclick=async()=>{
  if(busy||!target)return;busy=true;setControls(false);cooldown(1400);
  try{
    wasm.shot(targetIndex,aim.elevMil,aim.windMil,dial.elev,dial.wind,
      Number($('called').value),STANCES.indexOf($('stance').value));
    const o=wout, traj=[];
    for(let k=0;k<o[18];k++)traj.push({yMil:o[19+k*2],zMil:o[20+k*2]});
    const r={result:['miss','faceplate','knockdown'][o[0]],points:o[1],
      impact:{yCm:o[2],zCm:o[3],radialCm:o[4]},timeOfFlightMs:o[5],
      reveal:{trueRangeYd:o[6],calledRangeYd:Number($('called').value),rangeErrorYd:o[7],
        windMph:o[8],windClock:o[9],retainedFps:o[10],retainedFtLb:o[11]},
      coach:{rangeCallCm:o[12],windCm:o[13],aimWindageCm:o[14],holdDialCm:o[16],lesson:LESSONS[o[17]]},
      trajectory:traj};
    score+=r.points; targetIndex+=1;
    r.score=score;
    r.nextTarget=targetIndex<10?presentation(targetIndex):null;
    r.summary=targetIndex>=10?{score,total:10}:null;
    beep(180,90,0);
    const pts=r.trajectory,t0=performance.now(),dur=Math.max(450,r.timeOfFlightMs*3);
    await new Promise((done)=>{const step=()=>{
      const f=Math.min(1,(performance.now()-t0)/dur);
      const p=pts[Math.min(pts.length-1,Math.floor(f*pts.length))];
      pellet={yMil:p.yMil,zMil:p.zMil,r:13-11*f};
      if(f<1)requestAnimationFrame(step);else{pellet=null;done();}
    };step();});
    const last=pts[pts.length-1];
    splatter={yMil:last.yMil,zMil:last.zMil};lastResult=r.result;
    if(r.result==='knockdown'){fallStart=performance.now();
      if(target.silhouette==='bottle'){beep(2400,90,60);beep(3200,140,110);beep(1800,200,170);} // glass shatter
      else if(target.silhouette==='can'){beep(620,160,60);beep(930,220,150);} // tin clank + spin
      else beep(870,220,120);
    }else if(['bottle','can'].includes(target.silhouette)&&r.result==='faceplate'){beep(target.silhouette==='bottle'?2100:540,140,80);}
    else beep(440,180,120);
    pendingNext=r.nextTarget;
    const verdict=r.result==='knockdown'?(target.silhouette==='bottle'?'SHATTERED — 1 point':target.silhouette==='can'?'CAN DOWN — 1 point':'KNOCKDOWN — 1 point')
      :r.result==='faceplate'?(['bottle','can'].includes(target.silhouette)?'HIT — 0 points (centre zone only scores)':'FACEPLATE — 0 points (kill zone only scores)'):'MISS — 0 points';
    $('coach').textContent=
      `${verdict}\nImpact ${r.impact.radialCm} cm from centre · Score ${score}\n`+
      `True range ${r.reveal.trueRangeYd} yd (called ${r.reveal.calledRangeYd}, error ${r.reveal.rangeErrorYd}) · Wind ${r.reveal.windMph} mph from ${r.reveal.windClock} o'clock\n`+
      `Retained ${r.reveal.retainedFps} fps / ${r.reveal.retainedFtLb} ft-lb\n`+
      `Coach: range ${r.coach.rangeCallCm} cm · wind drift ${r.coach.windCm} cm · your wind hold ${r.coach.aimWindageCm} cm · hold/dial ${r.coach.holdDialCm} cm\n${r.coach.lesson}`+
      (r.summary?`\n\nRound complete: ${r.summary.score} / ${r.summary.total}. Restart when ready.`:'');
    $('next').hidden=!pendingNext;$('again').hidden=false;
    if(!pendingNext){target=null;status();$('fireLabel').textContent='Round complete';}
  }catch(e){$('coach').textContent=String(e.message||e);setControls(true);}
  busy=false;
};
$('next').onclick=()=>{
  target=pendingNext;pendingNext=null;resetTargetControls();
  $('next').hidden=true;$('coach').textContent='New target — dials, focus, called range and aim reset.';
  setControls(true);status();requestFocus();
};
async function start(){
  document.getElementById('startPanel')?.remove();$('status').textContent='Loading engine…';
  if(!wasm)await loadWasm();
  wasm.init_course((Math.random()*2**31)|0);
  targetIndex=0;target=presentation(0);pendingNext=null;score=0;
  resetTargetControls();$('fireLabel').textContent='Fire';$('again').hidden=false;$('next').hidden=true;
  $('coach').textContent='Focus until sharp, call the range, read the flags, then fire.';
  setControls(true);status();requestFocus();
}
$('start').onclick=()=>start().catch(e=>{$('status').textContent=String(e.message||e);});
$('again').onclick=()=>start().catch(e=>{$('status').textContent=String(e.message||e);});
status();updateAimReadout();draw();
