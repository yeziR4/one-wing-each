// Run with node check.mjs. No camera, SDK session, network, or participant data.
// A counterexample to fixed range mapping, not an estimate of real-world accuracy.
import { Motion, features, clamp, MAX_GAP } from './public/motion.mjs';
import { Wing, cast } from './public/game.mjs';

const neutral = [.02, -.01, .16, .52];
// Illustrative full movements. Tilt is in radians. Other channels use eye span.
const reference = [.13, .06, .09, .10];
const step = 40;
const targets = cast.flatMap(act => act.targets);

function trial(axis, sign, ratio, target, condition = 'ordinary') {
  const learned = new Motion();
  const dynamicWing = new Wing(target), fixedWing = new Wing(target);
  let at = 0, fixedPosition = 0;
  function send(fraction, samples, playing = false) {
    for (let i=0; i<samples; i++) {
      at += step;
      const p = neutral.slice();
      // A small deterministic perturbation. Synthetic jitter has no empirical distribution.
      const wobble = condition === 'frozen' ? 0 : .001 * [0,1,-1,0][i%4];
      p[axis] += sign * reference[axis] * ratio * fraction + wobble;
      if (condition === 'competing motion' && !playing && fraction === 1) p[1] += .16;
      if (condition === 'outlier' && !playing && fraction === 0 && i === 10) p[1] += .4;
      if (learned.sample(at, p) && learned.phase === 'play') dynamicWing.motion(at, learned.value);
      if (playing) {
        // Give the fixed controller the correct axis, rest and sign for free.
        // Keep the same low-pass response, acceptance band and dwell implementation.
        const x = (p[axis] - neutral[axis]) / (sign * reference[axis]);
        fixedPosition += (clamp(x) - fixedPosition) * (1 - Math.exp(-step/82));
        fixedWing.motion(at, fixedPosition);
      }
    }
  }

  send(0, 40);
  send(1, 25);
  send(0, 12);
  const channel = learned.axis === undefined ? 'none' : features[learned.axis];
  if (condition === 'dropout') {
    send(target, 11, true);
    at += MAX_GAP + 1;
  }
  // The same held fraction of the synthetic player's demonstrated range goes to both.
  send(target, 28, true);
  return { channel, fixed: fixedWing.locked, calibrated: dynamicWing.locked };
}

function summarize(rows) {
  return {
    trials: rows.length,
    fixedLandings: rows.filter(r => r.fixed).length,
    calibratedLandings: rows.filter(r => r.calibrated).length,
  };
}

const comparison = [];
for (const ratio of [.65, .8, 1, 1.2, 1.35]) {
  const rows = [];
  for (let axis = 0; axis < features.length; axis++) {
    for (const sign of [-1, 1]) {
      for (const target of targets) rows.push(trial(axis, sign, ratio, target));
    }
  }
  comparison.push({range: ratio, ...summarize(rows)});
}
console.log('SYNTHETIC CONTROL TEST · no camera, no live Presage signals, no human subjects');
console.log('Four axes × two directions × six wing positions per range, at 25 samples/s.');
console.log('Fixed uses the known rest, direction and axis with a preset range.');
console.log('Calibrated estimates those properties from rest, reach and return.');
console.log('The input holds the requested fraction of a demonstrated range for 1.12 s.');
console.log('A landing requires 440 ms in the band. Repeated positions are deliberate.');
console.table(comparison);
console.log('Sensitivity checks for head tilt at target 0.65. Inspect each result separately.');
const probes = [
  ['one outlier at rest', 1, 'outlier'],
  ['below calibration floor', .15, 'ordinary'],
  ['simultaneous larger turn during reach', 1, 'competing motion'],
  ['dropout without return to rest', 1, 'dropout'],
  ['unchanged in-band pose with newer timestamps', 1, 'frozen'],
];
console.table(probes.map(([probe, ratio, kind]) => ({probe, ...trial(0, 1, ratio, .65, kind)})));
console.log('The range grid intentionally includes undershoot and overshoot. A real player could correct either.');
console.log('The dropout probe tests rearming. A frozen stream that keeps advancing timestamps can mimic a hold.');
console.log('These constructed cases measure code behavior only. They cannot establish camera accuracy or accessibility.');
