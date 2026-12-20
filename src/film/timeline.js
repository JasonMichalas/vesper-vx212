// The edit: which stage is on screen when. Times in seconds of film time.
// `t0` is the stage-local time at the start of the segment; `view` is the stage view to use.
export const FPS = 60;
export const DURATION = 120;
export const TIMELINE = [
  { name: 'spaceport', stage: 'spaceport', view: 'shot', start: 0, end: 18, t0: 0, dur: 16 },
  { name: 'orbit', stage: 'orbit', view: 'shot', start: 18, end: 35, t0: 0, dur: 16 },
  { name: 'fleet', stage: 'fleet', view: 'shot', start: 35, end: 52, t0: 0, dur: 16 },
  { name: 'asteroids', stage: 'asteroids', view: 'shot', start: 52, end: 68, t0: 0, dur: 16 },
  { name: 'fightA', stage: 'dogfight', view: 'shot', start: 68, end: 94, t0: 0, dur: 26 },
  { name: 'fightB', stage: 'dogfight', view: 'shot', start: 94, end: 120, t0: 26, dur: 26 },
];
export const segmentAt = t => TIMELINE.find(s => t < s.end) || TIMELINE[TIMELINE.length - 1];
export const seg = name => TIMELINE.find(s => s.name === name);
// global fade: in over the first 1.5 s, out over the last 3 s
export const fade = t => Math.min(1, t / 1.5) * Math.min(1, Math.max(0, (DURATION - 0.4 - t) / 3));
