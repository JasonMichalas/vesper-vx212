// Playable mode (?fly=1). Opens with a cinematic takeoff from the spaceport, climbs into the clouds,
// and hands you the stick in orbit for the space fight.
export async function startGame({ app, pipeline, q, gpu }) {
  const hud = document.getElementById('hud'), loading = document.getElementById('loading'), ui = document.getElementById('ui');
  loading.textContent = 'Fuelling the fighter...';
  const quick=q.has('quick');
  document.getElementById('fast').hidden=quick;
  const intro = quick ? null : await app.getStage('arena');
  loading.textContent = 'Arming weapons...';
  const space = await app.getStage(new URLSearchParams(location.search).get('space') || 'iceduel');
  let s = intro || space, S = s.state, mode = 'menu';
  const use = st => { s = st; S = st.state; st.attach(); window.game = { stage: s, state: S }; };
  use(s);
  // Compile the actual belt, escort and carrier before input goes live.
  loading.textContent='Lighting the ice belt…';
  space.reset();
  space.step(1/60,{x:0,y:0});
  pipeline.render(space,0,{samples:1,frame:0});
  await new Promise(resolve=>requestAnimationFrame(resolve));
  use(s);
  const keys = new Set(), samples = +(q.get('samples') || 3), LITE = !!q.get('lite');
  ui.style.display = 'none'; ui.classList.add('game');
  ui.innerHTML = `<span id="g-score"></span><span id="g-wave"></span><span id="g-sh"><i id="g-shf"></i></span><span id="g-left"></span><a href="./" id="g-film">Menu</a>`;
  const $ = id => document.getElementById(id), cv = document.getElementById('c');
  const mk = (id, txt = '') => { const d = document.createElement('div'); d.id = id; d.textContent = txt; document.body.appendChild(d); return d; };
  const msg = mk('g-msg'), cross = mk('g-cross'), warn = mk('g-warn', 'LEAVING COMBAT ZONE'), vig = mk('g-hurt'), fade = mk('g-fade'), cap = mk('g-cap');
  const mark = Array.from({ length: 14 }, () => { const d = document.createElement('div'); d.className = 'g-mark'; document.body.appendChild(d); return d; });
  const flagship=mk('g-flag');
  flagship.hidden=true;
  const cruiserPoint=space.state.pos.clone();
  let paused = false, t = 0, tIntro = 0, last = performance.now(), fps = 60, fadeIn = 0;
  const show = h => { msg.innerHTML = h; msg.style.display = h ? '' : 'none'; };
  show('<b>VESPER — ORBITAL STRIKE</b><br>Take off from the spaceport, climb to orbit, then destroy the drone waves.<br>Line up a drone until its brackets turn green. Hold Space to fire.<br><br>W / S: loop &nbsp; A / D: turn &nbsp; Q / E: roll<br>Shift: boost &nbsp; C: brake for tight turns<br>Space / click: fire &nbsp; P: pause &nbsp; R: restart &nbsp; Esc: skip intro<br><br><i>Press any key to begin</i>');

  // ---- sound: everything synthesised live
  let ac = null, mix = null, noise = null;
  const audio = () => { if (ac) return; ac = new AudioContext(); mix = ac.createGain(); mix.gain.value = 0.55; const cp = ac.createDynamicsCompressor(); mix.connect(cp); cp.connect(ac.destination);
    const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; noise = b;
    const hum = ac.createBufferSource(); hum.buffer = noise; hum.loop = true; const hf = ac.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 160; const hg = ac.createGain(); hg.gain.value = 0.18; hum.connect(hf); hf.connect(hg); hg.connect(mix); hum.start(); audio.hf = hf; audio.hg = hg; };
  const env = (g, t0, a, d, pk) => { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(pk, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d); };
  const tone = (f0, f1, dur, pk, type = 'sawtooth') => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, ac.currentTime); o.frequency.exponentialRampToValueAtTime(f1, ac.currentTime + dur); env(g, ac.currentTime, 0.004, dur, pk); o.connect(g); g.connect(mix); o.start(); o.stop(ac.currentTime + dur + 0.05); };
  const burst = (dur, f0, f1, pk, type = 'bandpass', qq = 0.8) => { const n = ac.createBufferSource(); n.buffer = noise; const f = ac.createBiquadFilter(); f.type = type; f.Q.value = qq; f.frequency.setValueAtTime(f0, ac.currentTime); f.frequency.exponentialRampToValueAtTime(f1, ac.currentTime + dur); const g = ac.createGain(); env(g, ac.currentTime, 0.006, dur, pk); n.connect(f); f.connect(g); g.connect(mix); n.start(ac.currentTime, Math.random()); n.stop(ac.currentTime + dur + 0.05); };
  const sfx = { shot: () => { tone(1500, 180, 0.13, 0.12); burst(0.05, 5000, 1500, 0.05); }, eshot: v => { tone(500, 90, 0.22, 0.09 * v, 'square'); }, hit: () => { burst(0.09, 4000, 900, 0.14); tone(900, 200, 0.07, 0.06, 'square'); },
    boom: v => { tone(90, 22, 1.7, 0.7 * v, 'sine'); burst(1.6, 2200, 70, 0.55 * v, 'lowpass', 0.5); burst(0.35, 7000, 800, 0.2 * v); }, hurt: () => { tone(160, 50, 0.45, 0.28); burst(0.3, 1200, 200, 0.22); },
    wave: () => { [440, 587, 740].forEach((f, i) => setTimeout(() => tone(f, f * 1.01, 0.5, 0.07, 'triangle'), i * 140)); }, over: () => { tone(220, 40, 2.4, 0.3, 'sawtooth'); } };

  let sensitivity=0.64;
  try { const saved=Number(localStorage.getItem('vesper.turn')); if(saved>=0.35 && saved<=1) sensitivity=saved; } catch {}
  const adjust=document.createElement('label');
  adjust.innerHTML='Steering <output></output><br><input aria-label="Steering sensitivity" type="range" min="35" max="100" step="1">';
  const slider=adjust.querySelector('input'), readout=adjust.querySelector('output');
  slider.value=Math.round(sensitivity*100); readout.textContent=slider.value+'%';
  slider.oninput=()=>{ sensitivity=Number(slider.value)/100; readout.textContent=slider.value+'%'; try {localStorage.setItem('vesper.turn',sensitivity);} catch {} };
  adjust.onclick=e=>e.stopPropagation();
  const begin = () => { if (mode !== 'menu') return; mode = 'intro'; last=performance.now(); audio(); show(''); cap.style.opacity = 1; cap.innerHTML = 'VX-212 — cleared for takeoff<br><small>Esc to skip</small>'; setTimeout(() => { cap.style.opacity = 0; }, 4500); };
  const toSpace = () => { if (mode === 'space') return; mode = 'space'; space.reset(); use(space); S.started = true; fadeIn = 1; ui.style.display = ''; cap.style.opacity = 0; };
  const jump = () => { if (mode === 'menu') audio(); show(''); toSpace(); fadeIn=0; fade.style.opacity=0; last=performance.now(); };
  const button = document.createElement('button');
  button.textContent = quick ? 'Start combat' : 'Skip to combat';
  button.addEventListener('click',jump);
  if (quick) show('<b>VESPER — ICE STRIKE</b><br>W / S to loop · A / D to turn · Q / E to roll<br>Shift to boost · C for tight turns<br>Hold Space to fire at green brackets. Aim directly at the cruiser to break its hull.<br>Drag to steer and fire · P for flight options<br>');
  msg.append(document.createElement('br'),adjust,document.createElement('br'),button);
  const ports=document.createElement('div');ports.className='ports';
  ports.innerHTML='<a href="?voyage=dock&v=ice15">Land on HELIAD</a><a href="?voyage=gate&v=ice15">Fly the Gate</a>';
  ports.addEventListener('click',e=>e.stopPropagation());
  msg.append(ports);
  msg.addEventListener('click',e=>{ if(mode==='menu' && e.target!==button) quick ? jump() : begin(); });
  addEventListener('keydown', e => { const k = e.key.toLowerCase(); if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if(e.target.tagName==='A') return;
    if(e.target===slider && k.startsWith('arrow')) { slider.value=Number(slider.value)+(['arrowup','arrowright'].includes(k)?1:-1); slider.oninput(); return; }
    if ((mode==='menu'||paused) && (k==='g'||k==='h')) {location.href='?v=ice15&voyage='+(k==='g'?'gate':'dock');return;}
    if (mode === 'menu') { if(e.target===button && (k==='enter'||k===' ')) return; quick ? jump() : begin(); return; }
    if (k === 'escape' && mode === 'intro') { toSpace(); return; }
    if (mode !== 'space') return;
    if (e.repeat && ['p','r','f'].includes(k)) return;
    if (k === 'p') { paused = !paused; show(paused ? '<b>Paused</b><br>P to resume · New routes restart the run<br>' : ''); if(paused) msg.append(adjust,ports); } else if (k === 'r') { s.reset(); S.started = true; paused = false; show(''); }
    else if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); keys.add(k); });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase())); addEventListener('blur', () => keys.clear());
  let drag = null;
  cv.addEventListener('pointerdown', e => { if (mode === 'menu') { quick ? jump() : begin(); return; } if (drag || paused) return;
    cv.setPointerCapture(e.pointerId);
    drag={ id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,range:Math.min(130,cv.clientWidth*0.26) };
    keys.add('mouse'); });
  addEventListener('pointermove', e => {
    if (!drag || drag.id!==e.pointerId) return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y,r=Math.hypot(dx,dy);
    const gain=Math.min(1,Math.max(0,(r-4)/(drag.range-4)))**1.25;
    drag.dx=gain*dx/(r||1); drag.dy=gain*dy/(r||1);
  });
  const endDrag=e=>{ if (drag?.id===e.pointerId) { drag=null; keys.delete('mouse'); } };
  cv.addEventListener('lostpointercapture',endDrag);
  addEventListener('pointerup',endDrag);
  const release = () => { drag=null; keys.clear(); };
  addEventListener('blur',release);
  addEventListener('pointercancel',endDrag);
  const axis = (a, b) => (a.some(k => keys.has(k)) ? 1 : 0) - (b.some(k => keys.has(k)) ? 1 : 0);

  loading.style.display = 'none';
  let lastMode='', fpsTime=0, frames=0;
  const loop = now => {
    if (paused || (mode==='menu' && lastMode===mode)) { last=now; requestAnimationFrame(loop); return; }
    lastMode=mode;
    const elapsed = Math.max(0, (now-last)/1000); last=now;
    const dt = Math.min(0.1, elapsed)*(mode==='space' ? 0.84 : 1); fpsTime+=elapsed; frames++;
    if(fpsTime>=0.6){ fps=frames/fpsTime; fpsTime=0; frames=0; }
    const inSpace = mode === 'space';
    if (mode === 'intro' && !window.__freeze) { t += dt; tIntro += dt; const steps=Math.max(1,Math.ceil(dt*60));
      for(let i=0;i<steps;i++) intro.step(dt/steps, { x: 0, y: 0 });
      if (ac) { audio.hf.frequency.value = 120 + 700 * Math.min(1, tIntro / 8); audio.hg.gain.value = 0.1 + 0.3 * Math.min(1, tIntro / 8); }
      const f = Math.max(0, Math.min(1, (S.pos.y - 380) / 260)); fade.style.opacity = f; fade.style.background = 'radial-gradient(ellipse at center, #ffe9d2, #f3b39a 70%, #c98aa6)'; if (f >= 1) { toSpace(); requestAnimationFrame(loop); return; } }
    else if (inSpace && !paused) { t += dt;
      const controls = {
        x: axis(['d','arrowright'],['a','arrowleft']) + (drag?.dx || 0),
        y: axis(['w','arrowup'],['s','arrowdown']) - (drag?.dy || 0),
        sensitivity, roll: axis(['q'],['e']), brake: keys.has('c'),
        boost: keys.has('shift'), fire: keys.has(' ') || keys.has('mouse')
      };
      // Keep turns and collision sweeps consistent during slower frames.
      const slices=Math.max(1,Math.ceil(dt*60));
      for(let i=0;i<slices;i++) s.step(dt/slices,controls);
      if (ac) { for (const [k, v] of S.events) if (sfx[k]) sfx[k](v); audio.hf.frequency.value = 130 + 260 * S.boost; audio.hg.gain.value = 0.12 + 0.2 * S.boost; } S.events.length = 0;
      if (S.over && !S.shown) { S.shown = true; show(`<b>SHOT DOWN</b><br>Score ${S.score}<br>Wave ${S.wave} &nbsp; Kills ${S.kills}<br><br><i>R to fly again</i>`); } if (!S.over) S.shown = false;
      if (fadeIn > 0) { fadeIn = Math.max(0, fadeIn - dt / 1.6); fade.style.opacity = fadeIn; } }
    if (!(quick && mode==='menu')) pipeline.render(s, t, { samples: LITE ? 1 : (mode === 'intro' || (inSpace && !paused)) ? (mode === 'intro' ? 5 : samples) : 12, frame: Math.round(t * 60) });
    if (inSpace) {
      $('g-score').textContent = `SCORE ${S.score}`; $('g-wave').textContent = `WAVE ${S.wave}`; $('g-left').textContent = `HOSTILES ${S.left}`; $('g-shf').style.width = S.shield + '%'; $('g-shf').style.background = S.shield < 30 ? '#ff4630' : '#4fe0ff';
      warn.style.display = S.warn ? '' : 'none'; vig.style.opacity = S.hurt * 0.9;
      const r = cv.getBoundingClientRect(); cross.style.display = ''; const aim=S.sight?.clone().project(s.camera);
      cross.style.left=(r.left+r.width*(0.5+(aim?.x || 0)*0.5))+'px';
      cross.style.top=(r.top+r.height*(0.5-(aim?.y || 0)*0.5))+'px';
      cross.classList.toggle('locked',!!S.lock?.alive);
      const capital=s.api?.CAP;
      flagship.hidden=true;
      if(capital?.alive && !S.over){
        const p=cruiserPoint.copy(capital.pos).project(s.camera);
        if(p.z<1 && p.z>0 && Math.abs(p.x)<.86 && Math.abs(p.y)<.8){
          flagship.hidden=false;
          flagship.style.transform='translate(-50%,0) translate('+Math.round(r.left+r.width*(.5+p.x*.5))+'px,'+Math.max(14,Math.round(r.top+r.height*(.5-p.y*.5))-66)+'px)';
          flagship.style.setProperty('--armor',Math.max(0,100*capital.hp/capital.max)+'%');
          if(flagship.textContent!=='CRUISER')flagship.textContent='CRUISER';
        }
      }
      let n = 0; for (const e of s.enemies) { if (!e.alive || n >= mark.length) continue; const p = e.pos.clone().project(s.camera), m = mark[n++];
        if (p.z > 1) { m.style.display = 'none'; continue; } const off = Math.abs(p.x) > 0.95 || Math.abs(p.y) > 0.95, x = Math.max(-0.92, Math.min(0.92, p.x)), y = Math.max(-0.92, Math.min(0.92, p.y));
        m.style.display = ''; m.className = 'g-mark' + (off ? ' off' : e===S.lock ? ' locked' : ''); m.style.left = (r.left + (x * 0.5 + 0.5) * r.width) + 'px'; m.style.top = (r.top + (-y * 0.5 + 0.5) * r.height) + 'px'; m.textContent = off ? '' : Math.round(e.pos.distanceTo(S.pos)); }
      for (; n < mark.length; n++) mark[n].style.display = 'none';
    } else { cross.style.display = 'none'; for (const m of mark) m.style.display = 'none'; }
    hud.textContent = `${fps.toFixed(0)} fps - ${gpu.replace(/ANGLE \(|, D3D11\)| Direct3D11.*$/g, '')}`;
    requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
