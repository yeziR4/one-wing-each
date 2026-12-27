// Private camera worker. Only a four-number pose, status and timestamps leave it.
import {
  SmartSpectraSDK, SmartSpectraErrorCode as ErrorCode, SmartSpectraLogLevel,
  CameraSelection, MetricType, ProcessingStatus, ValidationCode as V,
} from '@smartspectra/node-sdk';
import { decodeMetrics } from '@smartspectra/node-sdk/messages';
import { poseOf } from './public/pose.mjs';

const prompts = new Map([
  [V.kNoFaceFound, 'Move into view of your camera.'],
  [V.kMultipleFacesFound, 'Please keep just one person in view.'],
  [V.kFaceNotCentered, 'Move toward the center of the picture.'],
  [V.kFaceSizeOutOfRange, 'Move a little closer or farther from the camera.'],
  [V.kTooDark, 'Add a little light in front of you.'],
  [V.kTooBright, 'Try softer lighting.'],
  [V.kCameraTuning, 'The camera is adjusting to the light.'],
  [V.kFrameRateTooLow, 'Improve lighting or close other demanding apps.'],
  [V.kExcessiveMotion, 'Hold still briefly so tracking can recover.'],
  [V.kFaceTooClose, 'Move a little farther from the camera.'],
  [V.kFaceTooFar, 'Move a little closer to the camera.'],
  [V.kFaceTooHigh, 'Move down slightly.'],
  [V.kFaceTooLow, 'Move up slightly.'],
  [V.kFaceNotForward, 'Look toward the camera.'],
]);

// Never relay raw SDK errors. They may include device or account information.
function failure(code) {
  switch (code) {
    case ErrorCode.kAuthenticationFailed: return 'Check your SmartSpectra API key and try again.';
    case ErrorCode.kCreditExhausted: return 'SmartSpectra credits have run out. Check your developer account.';
    case ErrorCode.kNetworkError:
    case ErrorCode.kServerError: return 'Could not reach Presage. Check your internet connection and try again.';
    case ErrorCode.kMetricNotAuthorized: return 'Your SmartSpectra account needs access to face landmarks.';
    case ErrorCode.kInputUnavailable: return 'Close other camera apps and grant camera access to Node or Terminal in system settings.';
    case ErrorCode.kSustainedLowFrameRate: return 'Frame rate is too low. Try brighter lighting and close other apps.';
    default: return 'SmartSpectra stopped. Check your key, network and webcam access, then try again.';
  }
}

// Create fresh validation state for each camera session. The protobuf may batch
// several samples, including a reset in the middle of an otherwise valid batch.
export function tracker(emit, project = poseOf) {
  let valid = false, previous = 0, waiting = '';
  function wait(message, reset = false) {
    if (reset || message !== waiting) emit({ type: 'wait', message, reset });
    waiting = message;
  }
  function validation(code) {
    valid = code === V.kOk;
    if (!valid) wait(prompts.get(code) ?? 'Bring your face into view in even light.');
  }
  function metrics(buf) {
    const samples = decodeMetrics(buf).face?.landmarks ?? [];
    for (const sample of samples) {
      const us = Number(sample.timestamp); // protobuf int64 in microseconds
      if (!Number.isSafeInteger(us) || us <= previous) continue;
      previous = us;
      if (sample.reset) {
        wait('Tracking restarted. Hold still briefly.', true);
        continue;
      }
      if (!valid) continue;
      const pose = sample.stable && sample.value.length >= 468 && project(sample.value);
      if (!Array.isArray(pose) || pose.length !== 4 || !pose.every(Number.isFinite)) {
        wait('Hold still while the camera finds your face.');
        continue;
      }
      waiting = '';
      emit({ type: 'frame', at: us / 1000, pose, points: sample.value.length });
    }
  }
  return { validation, metrics };
}

export function createSensor(emit, SDK = SmartSpectraSDK) {
  let sdk, stopped = false, running = false;
  const input = tracker(emit);
  function fail(code) {
    if (!stopped) emit({ type: 'error', message: failure(code) });
  }
  function start(apiKey) {
    try {
      sdk = new SDK({
        apiKey, requestedMetrics: [MetricType.FACE_LANDMARKS],
        enableTelemetry: false, logLevel: SmartSpectraLogLevel.kNone,
      });
      sdk.on('error', fail);
      sdk.on('validationStatus', input.validation);
      sdk.on('metrics', buf => {
        if (!stopped) {
          try { input.metrics(buf); } catch { fail(ErrorCode.kProcessingFailed); }
        }
      });
      sdk.on('processingStatus', status => {
        if (status === ProcessingStatus.kRunning) running = true;
        if (status === ProcessingStatus.kIdle && running) fail(ErrorCode.kInputUnavailable);
        // A specific 'error' callback may accompany this state.
        if (status === ProcessingStatus.kError) setTimeout(() => fail(), 200).unref();
      });
      sdk.useCamera(CameraSelection.default);
      sdk.start();
    } catch (err) { fail(err.code); }
  }
  async function stop() {
    if (stopped) return;
    stopped = true;
    try { await sdk?.stopAsync(); } finally { await sdk?.destroy(); }
  }
  return { start, stop };
}

// Run the SDK in a disposable process so a stalled native call cannot block
// the web server's stop button or expiry timer.
if (process.send && process.argv[2] === '--camera') {
  let closing = false;
  const sensor = createSensor(event => {
    if (!closing && process.connected) process.send(event, err => { if (err) close(); });
  });
  async function close() {
    if (closing) return;
    closing = true;
    const force = setTimeout(() => process.exit(1), 4000);
    try { await sensor.stop(); } finally { clearTimeout(force); process.exit(0); }
  }
  process.once('disconnect', close);
  process.once('SIGTERM', close);
  process.once('SIGINT', close);
  process.once('message', command => {
    if (!closing && command.type === 'start') sensor.start(command.apiKey);
  });
}
