# One Wing Each

A cooperative shadow play for one or two adults. One player brings a wing into place with a movement they choose on camera. A partner has one key. The wings can land minutes apart. Once they meet, a paper creature takes flight.

![Two jewel-colored moth wings hang apart on the opening stage of One Wing Each.](docs/practice.svg)

Built for the [December 2026 Presage challenge](https://dev.to/challenges/presage-2026-12-09). The illustration shows the opening scene. The native camera integration requires a local launch, a supporting machine, internet access and your own SmartSpectra developer key.

## Run from source

Use **Node.js 24 LTS** (20 minimum) with npm. The [official Node SDK](https://presagetech.com/docs/smartspectra-sdk/nodejs) supports Windows x64, Apple Silicon Macs and Linux x64 or ARM64 with glibc 2.35 or later. A browser alone can play the keyboard game, but cannot run the native camera SDK.

1. [Download the source](https://github.com/yeziR4/one-wing-each/archive/refs/heads/main.zip) and extract it. Open a terminal in the folder containing `package.json`.
2. Run the commands below. The install includes several native SDK platforms and can take a few minutes.
3. Open **http://127.0.0.1:4173/**. Keep the terminal open. Stop it with Ctrl+C.

```sh
npm ci
npm start
```

Alternatively, after installing Node, use `Play.cmd` on Windows or `Play.command` on macOS. Both scripts install the dependencies on first launch and open the same local page. You can inspect them before running. Keep this app on loopback. Do not expose it as a network camera service.

## Try the show

| Mode | Left wing | Right wing |
| --- | --- | --- |
| Duet, practice | A | Space |
| Duet, camera | Calibrated movement | Space |
| Solo, practice | Space | Space after the first landing |
| Solo, camera | Calibrated movement | Return to rest, repeat movement |

- **Glide** starts on one press. Press again when the marker reaches the striped band. If you miss, try again. It reverses at the ends.
- **Step** moves one notch per press, with no timing requirement. Activate it in Controls for a switch mapped to Space. The buttons also accept taps or clicks. Reduce motion turns on Step for keys and removes flight animations.
- A wing stays landed while the next player takes their turn. Neither person has to sustain a pose for someone else. The three acts advance automatically.
- After the last act, Save playbill downloads a fixed illustration. It contains no session data.

## Try the live signal

1. Get a [developer key](https://physiology.presagetech.com/auth/register). The app has no login. Choose **Use camera**, read the consent notice and enter your own key there. An optional `SMARTSPECTRA_API_KEY` in the local server environment also works. Never post keys, add them to the source or show them in a recording.
2. Only one consenting adult should be in frame. Stay centered with even lighting. A partner plays from outside the frame. The SDK uses the default native camera, so the OS may ask for desktop camera permission.
3. Look ahead and rest. At the cue, choose one comfortable small movement such as a head tilt or gentle lip opening. Keep it steady until prompted to relax. The game selects the clearest change across four measurements. Recalibrate if it picked the wrong one.
4. Repeat part of your movement. Watch the sample counter, your position and the actual wing move together. Stay in the striped band for about half a second. A separate button or key cannot land the camera wing while tracking is active.
5. Test signal loss by briefly covering the camera before a landing. Tracking pauses. Return to rest after uncovering it. A pending landing must start over. A completed wing stays in place.
6. **Stop camera** or Escape during play ends capture and returns unfinished wings to keyboard control. Hiding the game tab, closing it or finishing the final flight also stops capture. The server has a disconnect handler and an independent 12-second client timeout.

Prefer to play alone? Choose **Controls → Solo** before connecting. Camera-free play needs no API key. It is a control alternative and never produces a SmartSpectra reading.

### Troubleshooting

Close other camera apps, check OS permissions for desktop applications and allow the camera time to adjust. Windows users should have a current [Visual C++ v14 x64 runtime](https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist) and media components. Windows N may require the Media Feature Pack. Use another free `PORT` in your environment if needed. For account, credit or connection errors check the developer portal, key and network. If calibration struggles, try another comfortable movement or use Step. Never strain to reach a goal.

## How a wing moves

1. [sensor.mjs](sensor.mjs) requests only `MetricType.FACE_LANDMARKS` from `@smartspectra/node-sdk@3.5.0`. It uses `CameraSelection.default`, subscribes to validation and metrics, and decodes each protobuf batch with the SDK's `/messages` export. Invalid validation, unstable points, resets and stale timestamps cannot advance a landing.
2. [pose.mjs](public/pose.mjs) reduces the mesh to eye-line angle, nose offset projected along the eye line, lip separation and mouth width. The last three use the eye span as their unit. It assumes the SDK mesh ordering for eye corners, nose and lip points. It does not classify an emotion.
3. [motion.mjs](public/motion.mjs) compares a 1.45-second resting sample with a rolling 720 ms movement window. It chooses the largest median shift relative to noise, subject to a minimum separation. The signed change defines a personal axis from rest to full reach. A 320 ms rest arms the next attempt. A low-pass filter smooths movement.
4. [game.mjs](public/game.mjs) needs 440 ms of valid, in-band sample time to land a wing. A gap over 260 ms cancels pending progress. A stalled render loop alone cannot count as a hold. [app.mjs](public/app.mjs) handles input, disconnection and accessible alternatives. [theatre.mjs](public/theatre.mjs) draws and moves each articulated SVG wing.

### Reproducible checks

```sh
npm test
node check.mjs
```

The tests load the native SDK without opening a camera. They also send constructed landmark packets through the real protobuf decoder and exercise the session routes with a test worker. They cover timing, disconnection, calibration, consent and keyboard play. No test requires a real key.

The comparison script feeds identical synthetic samples to a fixed range and the calibrated controller. At 80% of the assumed range, the former lands 16 of 48 cases and the latter 48 of 48. At the assumed range both land 48 of 48. The inputs deliberately hold the requested fraction of the demonstrated range. These are mathematical examples of reach mapping. They provide no accuracy or usability estimate for people.

A larger simultaneous movement can win calibration, motion below the noise floor may never arm, and a frozen pose relabeled with fresh timestamps could look like a hold. The setup targets adults who can repeat a small comfortable movement or operate a switch. It has not been evaluated in an accessibility study.

## Consent and data handling

- The app starts in keyboard mode. Camera use is for adults 18+ only and requires explicit consent. Do not include other people in frame. There is no microphone, preview, video recording, app analytics or session database.
- [server.mjs](server.mjs) binds to 127.0.0.1, checks origins and permits a single active session. A disposable worker handles the key and the camera. Four derived values, status information, timestamps and point counts reach the local page. No raw mesh or video goes to the page. The game does not save them. Calibration and key references are discarded on stop. A key set in your environment remains yours to clear. Remove saved art or external recordings yourself.
- According to [Presage’s SDK privacy policy](https://presagetech.com/legal/privacy-policy#b), video and landmarks stay on the device. The game sets `enableTelemetry: false` for [optional SDK telemetry](https://presagetech.com/docs/smartspectra-sdk/telemetry-and-privacy). Account and device authentication, model delivery and usage processing remain. Presage says SDK sessions automatically send derived measurements and any supplied prompts for Insights using Anthropic. This cannot be opted out of separately. This app requests no vital signs, supplies no prompts and never calls an optional AI service. It makes no claim of offline operation or independent network verification.
- Processing can occur in the US. Presage retains Insights for the developer account’s lifetime and deletes them within 60 days of closure. Usage records and logs can last up to 365 days. Backup, security archive, legal and de-identification exceptions apply. See sections 10 and 11 of the linked SDK policy or contact support@presagetech.com for deletion requests.

## Terms and credits

These game terms govern One Wing Each. This is an entertainment project. No medical decisions, diagnosis or treatment use. No reverse engineering of Presage technology. To the extent permitted by law, Presage disclaims warranties and liability for its technology. The SDK is a proprietary dependency subject to [Presage’s terms](https://presagetech.com/legal/terms-of-service). For questions about the game use the repository issue tracker and omit keys and personal data.

Created with OpenAI Codex for this challenge, including code, original SVG illustration, tests and documentation. Font files from Google Fonts are included under the SIL Open Font License. See [DM Sans](public/fonts/dmsans.txt) and [Fraunces](public/fonts/fraunces.txt). The project uses the official [SmartSpectra examples and reference](https://github.com/Presage-Security/SmartSpectra/tree/main/nodejs) for SDK lifecycle and decoding.
