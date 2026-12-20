// Guided flight through the same 3D sets used for the wide film.
export async function startVoyage({app,pipeline,q}) {
  const gate=q.get('voyage')==='gate', cv=document.querySelector('canvas'), load=document.querySelector('#loading');
  document.body.classList.add('voyage');
  load.textContent=gate?'Bringing the gate online…':'Preparing HELIAD flight deck…';
  q.set('rtex','1024');q.set('ftex','1024');q.set('atlas','2048');
  const fast=document.querySelector('#fast');
  const st=await app.getStage(gate?'ring':'heliad');
  load.textContent=gate?'Lighting the core…':'Powering the deck lights…';
  st.setView(gate?'shot':'landing');
  const bar=document.createElement('section');bar.id='bridge';
  bar.innerHTML='<div><strong></strong><small></small></div><button></button><a href="?quick=1&v=ice15">Combat ↗</a>';
  document.body.append(bar);
  const title=bar.querySelector('strong'), hint=bar.querySelector('small'), button=bar.querySelector('button');
  const keys=new Set();
  button.disabled=true;
  const track=new Audio('./src/'+(gate?'transit':'arrival')+'.m4a');track.volume=.78;
  let mode='ready', clock=0, world=0,last=0,steer=0,vertical=0,roll=0,orbit=0,drag=null,stopped=false,frame=0;
  function label(name,tips,action){
    title.textContent=name;hint.textContent=tips;button.textContent=action;
  }
  function ready(){
    label(gate?'THE GATE  /  02':'HELIAD  /  01',gate?'A / D to bank · W / S to shift altitude':'A / D or drag to line up with the deck',gate?'Approach':'Land');
  }
  function play(){track.play().catch(()=>{});}
  function advance(){
    if(button.disabled)return;
    if(mode==='ready'){
      mode='run';play();
      label(gate?'RING APPROACH':'FINAL APPROACH',gate?'Bank with A / D · Space to hold':'Steer with A / D · Automatic wheel capture','Hold');
    }else if(mode==='parked'){
      mode='run';play();
      label('CATAPULT  /  LIVE','Launch corridor clear · A / D to bank','Hold');
    }else if(mode==='aligned'){
      mode='run';play();
      label('TRANSIT','A / D to roll through the tunnel','Hold');
    }else if(mode==='end'){
      location.href=gate?'?quick=1&v=ice15':'?voyage=gate&v=ice15';
    }else {
      stopped=!stopped;button.textContent=stopped?'Resume':'Hold';
      if(stopped)track.pause();else play();
    }
  }
  button.onclick=advance;
  addEventListener('keydown',e=>{
    const k=e.key.toLowerCase();
    if(k===' '||k==='enter'){if(e.target.tagName==='A')return;e.preventDefault();if(!e.repeat)advance();return;}
    if(k==='escape'){location.href='?quick=1&v=ice15';return;}
    if(k.startsWith('arrow')) e.preventDefault();
    keys.add(k);
  });
  addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  addEventListener('blur',()=>{keys.clear();drag=null;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='run'&&!stopped)advance();});
  cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,h:0,v:0}};
  cv.onpointermove=e=>{if(drag){drag.h=(e.clientX-drag.x)/100;drag.v=(drag.y-e.clientY)/100;}};
  cv.onlostpointercapture=()=>drag=null;
  const axis=(a,b)=>a.some(k=>keys.has(k))-b.some(k=>keys.has(k));
  const clamp=x=>Math.min(1,Math.max(-1,x));
  const baseUpdate=st.update.bind(st);
  st.update=t=>{
    baseUpdate(t);
    const jet=st.fighter.group;
    if(gate && t>9 && t<9.6){
      const cam=st.camera;
      const weight=Math.min(1,(t-9)*2,(9.6-t)*10);
      cam.translateX(steer*16*weight);
      cam.translateY(vertical*12*weight);
    }
    if(gate || st.viewName==='shot'){
      const gain=gate?(t<4.8?3:t<9.6?1.8:1.1):3;
      jet.translateZ(steer*gain);jet.translateY(vertical*gain*0.68);
      jet.rotateX(-roll*0.78);
    }
  };
  function render(){
    let t=clock;
    if(!gate){
      if(clock<9){
        if(st.viewName!=='landing')st.setView('landing');
        st.params.clock=clock;st.params.slide=steer*7;st.params.orbit=orbit;
        t=world;
      }else{
        if(st.viewName!=='shot')st.setView('shot');
        t=4.25+(clock-9);
      }
    }
    pipeline.render(st,t,{samples:1,frame:frame++});
  }
  function loop(now){
    const dt=Math.max(0,Math.min(.1,(now-last)/1000));last=now;
    if(stopped||mode==='ready'||mode==='end'){requestAnimationFrame(loop);return;}
    const h=clamp(axis(['d','arrowright'],['a','arrowleft'])+(drag?.h||0));
    const v=clamp(axis(['w','arrowup'],['s','arrowdown'])+(drag?.v||0));
    steer+=(h-steer)*(1-Math.exp(-dt*5));vertical+=(v-vertical)*(1-Math.exp(-dt*5));
    roll+=(steer-roll)*(1-Math.exp(-dt*6));
    world+=dt;
    if(mode==='parked')orbit=clamp(orbit/1.65+h*dt*.82)*1.65;
    if(mode==='run'){
      const old=clock;
      clock+=dt;
      if(!gate && old<5.55 && clock>=5.55){
        clock=5.55;mode='parked';track.pause();
        label('DECK LOCKED','A / D or drag to inspect · Space to launch','Launch');
      }else if(gate && old<9.5 && clock>=9.5){
        clock=9.5;mode='aligned';track.pause();
        label('CORE ALIGNED','Look with WASD · Space to jump','Jump');
      }else if(clock>=(gate?15.96:20.69)){
        clock=gate?15.96:20.69;mode='end';track.pause();
        label(gate?'ICE BELT':'CLEAR OF HELIAD',gate?'WASD to fly · Space to fire':'Next up · The Gate',gate?'Enter combat':'To the gate');
      }
      if(mode==='run'&&Math.abs(track.currentTime-clock)>.45&&track.readyState>=2)track.currentTime=clock;
    }
    if(!gate && mode!=='parked')orbit*=Math.exp(-dt*4);
    render();requestAnimationFrame(loop);
  }
  ready();render();fast.hidden=true;load.style.display='none';button.disabled=false;requestAnimationFrame(loop);
}