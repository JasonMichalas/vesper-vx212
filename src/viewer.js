// Interactive viewer: play, pause, scrub the film (with sound), or inspect a single stage's views.
import { TIMELINE, DURATION } from './film/timeline.js';

export async function startViewer({ app, pipeline, q, gpu }) {
  const name = q.get('stage') || 'film';
  const ui = document.getElementById('ui'), hud = document.getElementById('hud'), loading = document.getElementById('loading');
  loading.textContent = 'Building scenes...';
  const s = await app.getStage(name);
  const isFilm = name === 'film';
  const total = isFilm ? DURATION : (s.duration || 16);
  const views = Object.keys(s.views || {});
  let vi = Math.max(0, views.indexOf(q.get('view') || (views.includes('shot') ? 'shot' : views[0])));
  if (!isFilm && s.setView) s.setView(views[vi]);
  let playing = false, t = +(q.get('t') || 0), last = performance.now(), fps = 60, dirty = true;
  const quality = +(q.get('samples') || 6);

  // ---- sound (rendered once, then played from any offset)
  let actx = null, buffer = null, src = null, muted = false;
  const stopAudio = () => { if (src) { try { src.stop(); } catch { /* not started */ } src = null; } };
  const startAudio = () => { stopAudio(); if (!buffer || muted || !isFilm) return; src = actx.createBufferSource(); src.buffer = buffer; src.connect(actx.destination); src.start(0, Math.min(t, DURATION - 0.05)); };
  async function ensureAudio() {
    if (!isFilm || buffer) return;
    actx = new AudioContext({ sampleRate: 48000 });
    const m = await import('./audio/score.js'); buffer = await m.renderScore();
  }

  // ---- controls
  ui.innerHTML = `
    <button id="play" title="Space">&#9654;</button>
    <div id="bar"><div id="segs"></div><div id="fill"></div></div>
    <span id="time"></span>
    ${isFilm ? '<button id="mute" title="M">&#9834;</button>' : '<button id="view" title="Arrow keys"></button>'}
    <button id="full" title="F">&#9974;</button>
    <a href="?fly=1" title="Fly the fighter">Fly</a>`;
  const $ = id => document.getElementById(id), bar = $('bar');
  if (isFilm) for (const g of TIMELINE) { const d = document.createElement('div'); d.className = 'seg'; d.style.left = (g.start / DURATION * 100) + '%'; d.style.width = ((g.end - g.start) / DURATION * 100) + '%'; d.textContent = g.name; $('segs').appendChild(d); }
  const fmt = x => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
  const setPlaying = async p => {
    if (p && isFilm && !buffer) { loading.style.display = ''; loading.textContent = 'Rendering sound...'; await ensureAudio(); loading.style.display = 'none'; }
    playing = p; $('play').innerHTML = p ? '&#10074;&#10074;' : '&#9654;';
    if (p) { if (t >= total - 0.05) t = 0; if (actx) await actx.resume(); startAudio(); } else stopAudio();
    last = performance.now();
  };
  const seek = x => { t = Math.max(0, Math.min(total - 0.001, x)); dirty = true; if (playing) startAudio(); };
  $('play').onclick = () => setPlaying(!playing);
  let drag = false; const at = e => { const r = bar.getBoundingClientRect(); seek((e.clientX - r.left) / r.width * total); };
  bar.onpointerdown = e => { drag = true; bar.setPointerCapture(e.pointerId); at(e); }; bar.onpointermove = e => { if (drag) at(e); }; bar.onpointerup = () => { drag = false; };
  if (isFilm) $('mute').onclick = () => { muted = !muted; $('mute').style.opacity = muted ? 0.35 : 1; if (playing) startAudio(); };
  const nextView = d => { if (isFilm || !views.length) return; vi = (vi + d + views.length) % views.length; s.setView(views[vi]); dirty = true; };
  if (!isFilm) $('view').onclick = () => nextView(1);
  $('full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  addEventListener('keydown', e => {
    if (e.key === ' ') { e.preventDefault(); setPlaying(!playing); }
    else if (e.key === 'ArrowRight') isFilm ? seek(t + 2) : nextView(1);
    else if (e.key === 'ArrowLeft') isFilm ? seek(t - 2) : nextView(-1);
    else if (e.key === 'm' && isFilm) $('mute').click();
    else if (e.key === 'f') $('full').click();
    else if (e.key === 'h') document.body.classList.toggle('clean');
    else if (e.key >= '1' && e.key <= '9' && isFilm && TIMELINE[+e.key - 1]) seek(TIMELINE[+e.key - 1].start);
  });
  let idle; addEventListener('pointermove', () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => playing && document.body.classList.add('idle'), 2500); });

  // ---- loop: light sampling while moving, progressive refinement when paused
  loading.style.display = 'none'; ui.style.display = '';
  let still = 0;
  const loop = now => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (playing) { t += dt; if (t >= total) { t = total - 0.001; setPlaying(false); } dirty = true; fps += (1 / Math.max(dt, 1e-3) - fps) * 0.1; }
    if (dirty || still < 2) {
      still = dirty ? 0 : still + 1;
      pipeline.render(s, t, { samples: playing ? quality : (still ? 48 : 12), frame: Math.round(t * 60) });
      dirty = false;
    }
    $('fill').style.width = (t / total * 100) + '%'; $('time').textContent = `${fmt(t)} / ${fmt(total)}`;
    if (!isFilm) $('view').textContent = views[vi] || '';
    hud.textContent = `${playing ? fps.toFixed(0) + ' fps - ' : ''}${gpu.replace(/ANGLE \(|, D3D11\)| Direct3D11.*$/g, '')}\nspace play - arrows ${isFilm ? 'seek - 1-7 scenes - M mute' : 'views'} - F fullscreen - H hide`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
