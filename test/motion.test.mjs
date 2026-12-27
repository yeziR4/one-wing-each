// All coordinates and timings in this file are synthetic. No camera or SDK session.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ValidationCode } from '@smartspectra/node-sdk';
import { Metrics } from '@smartspectra/node-sdk/messages';
import { tracker } from '../sensor.mjs';
import { poseOf } from '../public/pose.mjs';
import { Motion, features, MAX_GAP } from '../public/motion.mjs';
import { Wing, cast } from '../public/game.mjs';

const neutral = [0, 0, .12, .52];
function moved(axis, delta) {
  const value = neutral.slice();
  value[axis] += delta;
  return value;
}
function frames(m, p, n, spacing = 40) {
  for (let i = 0; i < n; i++)
    assert.ok(m.sample(Number.isFinite(m.last) ? m.last + spacing : 0, p));
}
function train(axis, delta) {
  const m = new Motion();
  frames(m, neutral, 40);
  assert.equal(m.phase, 'reach');
  frames(m, moved(axis, delta), 24);
  assert.equal(m.phase, 'release');
  assert.equal(m.axis, axis);
  assert.ok(Math.abs(m.delta - delta) < 1e-8);
  frames(m, neutral, 11);
  assert.equal(m.phase, 'play');
  return m;
}

// Seven key points in an otherwise blank mesh. The mouth and nose positions use
// the outer eye separation as the unit, independent of scale and translation.
function mesh({ angle = 0, scale = 100, mirror = false, opening = .12 } = {}) {
  const points = Array.from({ length: 478 }, () => ({ x: 130, y: 80 }));
  for (const [i, x, y] of [[33,-.5,0], [263,.5,0], [1,.07,.25], [13,0,.4],
    [14,0,.4+opening], [61,-.26,.45], [291,.26,.45]]) {
    points[i] = {
      x: 130 + (mirror ? -1 : 1) * scale * (Math.cos(angle)*x - Math.sin(angle)*y),
      y: 80 + scale * (Math.sin(angle)*x + Math.cos(angle)*y),
    };
  }
  return points;
}

test('pose preserves relative distances and signed angle under scaling and mirroring', () => {
  for (const scale of [.25, 80, 167]) for (const mirror of [false, true]) {
    const result = poseOf(mesh({ angle: .22, scale, mirror }));
    const expected = [mirror ? -.22 : .22, .07, .12, .52];
    result.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < 1e-10));
  }
});

test('missing, collapsed, non-finite, vertical and extreme landmarks are refused', () => {
  for (const input of [null, [], mesh().slice(0,291), mesh({scale:0}),
    mesh({angle: Math.PI/2}), mesh({opening:5})]) assert.equal(poseOf(input), null);
  for (const index of [1, 13, 14, 33, 61, 263, 291]) {
    const p = mesh();
    p[index].y = NaN;
    assert.equal(poseOf(p), null);
    p[index] = null;
    assert.equal(poseOf(p), null);
  }
});

for (const [axis, name] of features.entries()) {
  test(name + ' supports either direction and reaches the band independently of amplitude', () => {
    for (const delta of [-.09, .06]) {
      const motion = train(axis, delta);
      frames(motion, moved(axis, delta * .65), 22);
      assert.ok(Math.abs(motion.value - .65) < .001);
      frames(motion, moved(axis, -delta), 22);
      assert.ok(motion.value < .001);
    }
  });
}

test('baseline outlier and isolated reach spikes cannot choose a control', () => {
  const m = new Motion();
  frames(m, neutral, 17);
  frames(m, moved(0, .8), 1);
  frames(m, neutral, 24);
  frames(m, moved(0, .8), 1);
  frames(m, moved(2, .01), 30);
  assert.equal(m.phase, 'reach');
  assert.equal(m.axis, undefined);
  frames(m, moved(3, .08), 28);
  assert.equal(m.axis, 3);
});

test('a quieter deliberate gesture outranks a larger noisy change', () => {
  const m = new Motion();
  for (let i = 0; i < 39; i++) frames(m, moved(0, (i % 3 - 1)*.06), 1);
  frames(m, [.19, .05, .12, .52], 24);
  assert.equal(m.axis, 1);
});

test('gaps restart rest collection and corrupt samples require a fresh release', () => {
  const m = new Motion();
  frames(m, neutral, 34);
  frames(m, neutral, 1, MAX_GAP + 1);
  frames(m, neutral, 5);
  assert.equal(m.phase, 'rest');
  const playing = train(0, .12);
  for (const bad of [undefined, [1,2], [...neutral,0], [0,0,0,NaN], [Infinity,0,0,0]]) {
    assert.equal(playing.sample(playing.last + 10, bad), false);
    assert.equal(playing.phase, 'release');
    frames(playing, moved(0, .12), 15);
    assert.equal(playing.phase, 'release');
    frames(playing, neutral, 12);
    assert.equal(playing.phase, 'play');
  }
});

test('release needs sustained rest, and old timestamps cannot accumulate progress', () => {
  const m = train(1, -.07);
  m.release();
  frames(m, neutral, 7);
  const before = m.progress;
  for (const at of [m.last, m.last - 40, NaN, Infinity]) assert.equal(m.sample(at, neutral), false);
  assert.equal(m.progress, before);
  frames(m, moved(1, -.07), 1);
  frames(m, neutral, 7);
  assert.equal(m.phase, 'release');
  frames(m, neutral, 4);
  assert.equal(m.phase, 'play');
  frames(m, moved(1, -.07), 1, MAX_GAP + 1);
  assert.equal(m.phase, 'release');
});

test('a wing requires 440 ms of consecutive alignment, independent of tick rate', () => {
  const w = new Wing(.65);
  w.motion(0, .65);
  w.motion(200, .65);
  w.motion(300, .3); // out of band
  w.motion(400, .65);
  w.motion(600, .65);
  for (const t of [600, 500, NaN, Infinity]) w.motion(t, .65);
  w.tick(30000);
  w.motion(839, .65);
  assert.equal(w.locked, false);
  w.motion(840, .65);
  assert.equal(w.locked, true);
  w.motion(920, 0);
  w.press(true);
  assert.equal(w.position, .65);
});

test('dropout or explicit cancellation prevents a stale win', () => {
  for (const cancel of [false, true]) {
    const w = new Wing(.76);
    w.motion(0, .76);
    w.motion(200, .76);
    if (cancel) w.cancel();
    w.motion(cancel ? 440 : 201 + MAX_GAP, .76);
    assert.equal(w.dwell, 0);
    assert.equal(w.locked, false);
  }
});

test('one-switch step mode can complete all six landings in sequence with long pauses', () => {
  for (const act of cast) {
    const pair = act.targets.map(target => new Wing(target));
    for (const w of pair) {
      for (let i = 0; i < 10 && !w.locked; i++) {
        w.press(true);
        const position = w.position;
        for (const other of pair) other.tick(60000);
        assert.equal(w.position, position);
      }
      assert.equal(w.locked, true);
    }
    assert.ok(pair.every(w => w.locked));
  }
});

test('glide mode waits for a second press, reverses, and supports a retry after a miss', () => {
  for (const target of cast.flatMap(x => x.targets)) {
    const w = new Wing(target);
    w.press();
    w.tick(90000);
    w.press();
    assert.equal(w.locked, false);
    assert.equal(w.gliding, false);
    w.press();
    for (let i=0; i<120 && w.direction > 0; i++) w.tick(40);
    assert.equal(w.direction, -1);
    assert.equal(w.locked, false);
    for (let i=0; i<100 && !w.aligned; i++) w.tick(40);
    w.press();
    assert.equal(w.locked, true);
    assert.equal(w.position, target);
  }
});

test('synthetic SmartSpectra packets through the real decoder require rearming after signal loss', () => {
  const m = new Motion(), wing = new Wing(.62);
  const camera = tracker(event => {
    if (event.type === 'wait') {
      m.breakRun();
      wing.cancel();
    } else if (m.sample(event.at, event.pose) && m.phase === 'play') {
      wing.motion(event.at, m.value);
    }
  });
  let us = 1700000000000000;
  const packet = (opening, count) => {
    const landmarks = Array.from({ length: count }, () => ({
      value: mesh({opening}), stable: true, timestamp: us += 40000,
    }));
    const buf = Metrics.encode({face:{landmarks}}).finish();
    camera.metrics(buf);
    camera.metrics(buf); // an overlapping delivery must not duplicate the samples
  };
  camera.validation(ValidationCode.kOk);
  packet(.12, 39);
  packet(.21, 24);
  packet(.12, 12);
  assert.equal(m.axis, 2);
  assert.equal(m.phase, 'play');
  packet(.12 + .62*.09, 11);
  assert.ok(wing.dwell > 0 && !wing.locked);
  camera.validation(ValidationCode.kNoFaceFound);
  packet(.12 + .62*.09, 5);
  camera.validation(ValidationCode.kOk);
  packet(.12 + .62*.09, 30);
  assert.equal(m.phase, 'release');
  assert.equal(wing.locked, false);
  packet(.12, 12);
  packet(.12 + .62*.09, 20);
  assert.equal(wing.locked, true);
});

test('a malformed position cancels a pending landing', () => {
  const w = new Wing(.76);
  w.motion(0,.76);
  w.motion(220,.76);
  w.motion(300, NaN);
  w.motion(440, .76);
  assert.equal(w.locked, false);
});
