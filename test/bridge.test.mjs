import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import {
  SmartSpectraSDK, SmartSpectraErrorCode, ProcessingStatus,
  ValidationCode, CameraSelection, MetricType, SmartSpectraLogLevel,
} from '@smartspectra/node-sdk';
import { Metrics } from '@smartspectra/node-sdk/messages';
import { tracker, createSensor } from '../sensor.mjs';
import { createBridge } from '../server.mjs';

// Real SDK selection and disposal, with no .start(), camera or network.
test('the pinned SDK accepts the local default camera while stopped', async () => {
  assert.equal(SmartSpectraSDK.version, '3.5.0');
  const sdk = new SmartSpectraSDK({ requestedMetrics: [MetricType.FACE_LANDMARKS], enableTelemetry: false });
  sdk.useCamera(CameraSelection.default);
  assert.equal(sdk.processingStatus, ProcessingStatus.kUninitialized);
  await sdk.destroy();
});

function sample(offset, props = {}) {
  const value = Array.from({ length: 478 }, () => ({ x: 50, y: 50 }));
  value[33].x = 25;
  value[263].x = 75;
  value[13].y = 54;
  value[14].y = 64;
  value[61].x = 40;
  value[291].x = 60;
  return { value, stable: true, timestamp: 1800000000000000 + offset, ...props };
}
const encode = (...landmarks) => Metrics.encode({ face: { landmarks } }).finish();

test('real SDK protobuf batches emit only validated, stable, distinct poses', () => {
  const events = [];
  const t = tracker(event => events.push(event));
  t.metrics(encode(sample(1000))); // validation pending
  assert.equal(events.length, 0);
  t.validation(ValidationCode.kMultipleFacesFound, 13);
  t.metrics(encode(sample(2000)));
  t.validation(ValidationCode.kOk, 14);
  const mesh = sample(6000);
  mesh.value.length = 468;
  t.metrics(encode(sample(2000), sample(3000, { reset: true }), sample(4000, { stable: false }), sample(5000), mesh));
  t.metrics(encode(sample(5000), sample(6000)));
  assert.deepEqual(events.map(e => e.type), ['wait', 'wait', 'wait', 'frame', 'frame']);
  assert.equal(events[1].reset, true);
  assert.deepEqual(events[3], { type: 'frame', at: 1800000000005, points: 478, pose: [0, 0, 0.2, 0.4] });
  assert.equal(events[4].points, 468);
  t.validation(ValidationCode.kTooDark);
  t.metrics(encode(sample(7000)));
  assert.equal(events.at(-1).type, 'wait');
});

test('sensor opts out of telemetry, requests only landmarks, sanitizes errors and drains once', async () => {
  const events = [], calls = [];
  class FakeSDK extends EventEmitter {
    constructor(opts) {
      super();
      assert.deepEqual(opts, { apiKey: 'test-key', enableTelemetry: false, logLevel: SmartSpectraLogLevel.kNone,
        requestedMetrics: [MetricType.FACE_LANDMARKS] });
    }
    useCamera(which) { calls.push(which); }
    start() { this.emit('error', SmartSpectraErrorCode.kAuthenticationFailed, 'test-key'); }
    async stopAsync() { calls.push('stop'); }
    async destroy() { calls.push('destroy'); }
  }
  const sensor = createSensor(event => events.push(event), FakeSDK);
  sensor.start('test-key');
  assert.equal(events[0].type, 'error');
  assert.match(events[0].message, /API key/);
  assert.doesNotMatch(events[0].message, /test-key/);
  await sensor.stop();
  await sensor.stop();
  assert.deepEqual(calls, [CameraSelection.default, 'stop', 'destroy']);
});

async function fixture(t, options = {}) {
  const workers = [];
  function makeWorker() {
    const w = Object.assign(new EventEmitter(), {
      connected: true,
      send(command) { this.command = command; },
      disconnect() { this.connected = false; this.emit('close'); },
    });
    workers.push(w);
    return w;
  }
  const app = createBridge({ key: '', ...options, makeWorker });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  t.after(app.shutdown);
  const url = 'http://127.0.0.1:' + app.address().port;
  const get = path => fetch(url + path);
  const post = (path, body, origin = url) => fetch(url + '/api/' + path, {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const start = () => post('start', { consent: true, apiKey: 'private-input' });
  return { workers, url, get, post, start };
}

test('loopback API protects consent, secrets, source files and origins', async t => {
  const { get, post, workers } = await fixture(t);
  assert.deepEqual(await (await get('/api/info')).json(), { version: '3.5.0', hasKey: false });
  assert.equal((await get('/pose.mjs')).status, 200);
  assert.equal((await get('/%2e%2e%2fserver.mjs')).status, 404);
  assert.equal((await post('start', { consent: 'true', apiKey: 'forbidden' })).status, 400);
  assert.equal((await post('start', { consent: true })).status, 400);
  assert.equal((await post('start', { consent: true, apiKey: 'secret' }, 'https://other.test')).status, 403);
  assert.equal(workers.length, 0);
});

test('one eligible stream opens a worker, with heartbeat, explicit stop and recovery', async t => {
  const { start, post, get, workers } = await fixture(t, { key: 'environment-key' });
  assert.deepEqual(await (await get('/api/info')).json(), { version: '3.5.0', hasKey: true });
  const info = await (await start()).json();
  assert.deepEqual(Object.keys(info), ['token']);
  const query = '?token=' + info.token;
  assert.equal((await start()).status, 409);
  assert.equal((await get('/api/stream?token=other')).status, 403);
  assert.equal(workers.length, 0);
  const stream = await get('/api/stream' + query);
  assert.equal(workers[0].command.apiKey, 'private-input');
  assert.equal((await get('/api/stream' + query)).status, 409);
  assert.equal((await post('ping' + query)).status, 204);
  assert.equal((await post('stop?token=other')).status, 403);
  assert.equal((await post('stop' + query)).status, 204);
  assert.equal(workers[0].connected, false);
  assert.doesNotMatch(await stream.text(), /private-input|environment-key/);
  const retry = await (await post('start', { consent: true })).json();
  const second = await get('/api/stream?token=' + retry.token);
  assert.equal(workers[1].command.apiKey, 'environment-key');
  workers[1].emit('message', { type: 'error', message: 'Retry' });
  assert.match(await second.text(), /Retry/);
  assert.equal(workers[1].connected, false);
  assert.equal((await start()).status, 200);
});

test('client disconnection stops the worker', async t => {
  const { start, get, workers } = await fixture(t);
  const { token } = await (await start()).json();
  const stream = await get('/api/stream?token=' + token);
  const ended = once(workers[0], 'close', { signal: AbortSignal.timeout(2000) });
  await stream.body.cancel();
  await ended;
  assert.equal(workers[0].connected, false);
});

test('an abandoned claim or stale client cannot retain the camera', { timeout: 3000 }, async t => {
  const { start, get, workers } = await fixture(t, { leaseMs: 120 });
  await start();
  await delay(180);
  assert.equal(workers.length, 0);
  const { token } = await (await start()).json();
  const stream = await get('/api/stream?token=' + token);
  assert.match(await stream.text(), /expired/);
  assert.equal(workers[0].connected, false);
});
