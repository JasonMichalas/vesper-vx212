import * as THREE from 'three';
import { Pipeline } from './core/pipeline.js';

const q = new URLSearchParams(location.search);
// Shared links can include tracking parameters. Start the game unless a mode is requested.
if (!['fly', 'stage', 'capture'].some(key => q.has(key))) {
  q.set('fly', '1');
  for (const [key, value] of Object.entries({ lite: '1', w: '720', h: '900', tex: '1024' })) {
    if (!q.has(key)) q.set(key, value);
  }
}
if(q.has('fly') && !q.has('voyage')){
  document.body.classList.add('flight');
  if(innerWidth>=innerHeight && !new URLSearchParams(location.search).has('w')){
    q.set('w','1280');q.set('h','720');
  }
}
if(q.has('voyage')){q.set('w','1280');q.set('h','720');q.set('tex','1024');}
const W = +(q.get('w') || 1080), H = +(q.get('h') || 1350);
const canvas = document.getElementById('c');
canvas.width = W; canvas.height = H;
if (q.has('capture')) document.body.classList.add('capture');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
if(q.has('fly')){
  canvas.style.aspectRatio=W+'/'+H;
  canvas.style.width='min(100vw,'+(100*W/H)+'vh)';
  canvas.style.height='auto';
  canvas.style.touchAction='none';
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the final pass does display encoding
const gl = renderer.getContext();
const dbg = gl.getExtension('WEBGL_debug_renderer_info');
const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';

const pipeline = new Pipeline(renderer, W, H);
// a stage named X lives in src/stages/X.js; 'fighter' is the neutral studio
const STAGES = new Proxy({ fighter: () => import('./stages/studio.js') }, { get: (o, k) => o[k] || (() => import(`./stages/${k}.js`)) });
const cache = {};
async function getStage(name) {
  if (!cache[name]) {
    const mod = await STAGES[name]();
    cache[name] = await mod.create({ renderer, W, H, q });
  }
  return cache[name];
}

const app = {
  gpu, W, H, renderer, pipeline, getStage,
  // Render one frame at time t and return it as a PNG data URL.
  async still({ stage = 'fighter', view, t = 0, samples = 48, params = {}, type = 'image/png', quality } = {}) {
    const s = await getStage(stage);
    if (s.setParams) s.setParams(params);
    if (view && s.setView) s.setView(view);
    const t0 = performance.now();
    pipeline.render(s, t, { samples, frame: Math.round(t * 60) });
    gl.finish();
    const ms = performance.now() - t0;
    return { ms, url: canvas.toDataURL(type, quality) };
  },
  async views(stage = 'fighter') { return Object.keys((await getStage(stage)).views || {}); },
};
window.app = app;

// Interactive mode: the viewer (film with sound, or one stage's views).
if (!q.has('capture')) {
  const { startViewer } = q.has('voyage') ? {startViewer:(await import('./voyage.js')).startVoyage} : q.has('fly') ? { startViewer: (await import('./game.js')).startGame } : await import('./viewer.js');
  startViewer({ app, pipeline, q, gpu }).catch(e => { document.getElementById('loading').textContent = 'Could not start: ' + e.message; console.error(e); });
}
window.appReady = true;
