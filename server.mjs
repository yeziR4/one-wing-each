import { randomBytes } from 'node:crypto';
import { fork, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HOST = '127.0.0.1';
const root = await realpath(fileURLToPath(new URL('./public/', import.meta.url)));
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf',
  '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.wav': 'audio/wav',
};

function launchWorker() {
  const env = { ...process.env };
  delete env.SMARTSPECTRA_API_KEY; // Only pass the chosen key over private IPC.
  return fork(new URL('./sensor.mjs', import.meta.url), ['--camera'], {
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'], env, execArgv: [],
  });
}

function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(value));
}
const reject = (res, code, error) => json(res, code, { error });

async function serve(res, path) {
  try {
    const name = decodeURIComponent(path === '/' ? '/index.html' : path);
    const file = await realpath(resolve(root, '.' + name));
    const type = types[extname(file)];
    if (file.startsWith(root + sep) && type) {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': type }).end(body);
      return;
    }
  } catch { /* missing or invalid file */ }
  reject(res, 404, 'File not found.');
}

async function credentials(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') return null;
  let body = '';
  req.setEncoding('utf8');
  for await (const part of req) {
    body += part;
    if (body.length > 4096) return null;
  }
  try { return JSON.parse(body); } catch { return null; }
}

export function createBridge({
  makeWorker = launchWorker, key = process.env.SMARTSPECTRA_API_KEY?.trim(),
  leaseMs = 12_000, silenceMs = 45_000,
} = {}) {
  let active;

  function close(session) {
    if (!session || session.closing) return;
    session.closing = true;
    session.apiKey = undefined;
    clearTimeout(session.lease);
    clearTimeout(session.silence);
    session.stream?.end();
    const worker = session.worker;
    if (!worker) {
      active = undefined;
      return;
    }
    // The worker's disconnect handler stops and destroys the native SDK.
    // Even a hung native call must release the camera when a client disappears.
    session.force = setTimeout(() => worker.kill('SIGKILL'), 5000).unref();
    if (worker.connected) worker.disconnect();
  }

  function send(session, event) {
    if (session.closing) return;
    if (session.stream && !session.stream.destroyed) {
      const ready = session.stream.write('data: ' + JSON.stringify(event) + '\n\n');
      if (!ready) return close(session); // Don't buffer pose history for a slow reader.
    }
    if (event.type === 'error') close(session);
  }

  function renew(session) {
    clearTimeout(session.lease);
    session.lease = setTimeout(() => {
      send(session, { type: 'error', message: 'Camera session expired. Start again when ready.' });
    }, leaseMs).unref();
  }

  function stream(session, res) {
    session.stream = res;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
    res.on('close', () => close(session));
    send(session, { type: 'wait', message: 'Starting SmartSpectra. Allow camera access if prompted.', reset: false });
    if (session.closing) return;
    const failed = () => send(session, {
      type: 'error', message: 'SmartSpectra could not run. Check the supported platforms and run npm ci before retrying.',
    });
    const watch = () => {
      clearTimeout(session.silence);
      session.silence = setTimeout(() => send(session, {
        type: 'error', message: 'No fresh tracking data. Check camera permission, lighting and your internet connection, then retry.',
      }), silenceMs).unref();
    };
    try {
      const worker = session.worker = makeWorker();
      worker.once('close', () => {
        clearTimeout(session.force);
        session.worker = undefined;
        if (active === session) active = undefined;
        if (!session.closing) failed();
      });
      worker.on('error', failed);
      worker.on('message', event => {
        if (session.closing) return;
        watch();
        send(session, event);
      });
      watch();
      worker.send({ type: 'start', apiKey: session.apiKey });
      session.apiKey = undefined;
    } catch { failed(); }
  }

  async function route(req, res) {
    const host = HOST + ':' + req.socket.localPort;
    const origin = 'http://' + host;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin) ||
        (req.method === 'POST' && req.headers.origin !== origin)) {
      return reject(res, 403, 'Use the local game window.');
    }
    const { pathname, searchParams } = new URL(req.url, origin);
    if (!pathname.startsWith('/api/')) {
      return req.method === 'GET' ? serve(res, pathname) : reject(res, 405, 'GET required.');
    }
    if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') {
      return reject(res, 403, 'Open the app in this browser.');
    }
    if (pathname === '/api/info' && req.method === 'GET') {
      return json(res, 200, { version: '3.5.0', hasKey: Boolean(key) });
    }
    if (pathname === '/api/start' && req.method === 'POST') {
      const body = await credentials(req);
      if (body?.consent !== true) return reject(res, 400, 'Confirm camera consent before starting.');
      const apiKey = (typeof body.apiKey === 'string' && body.apiKey.trim()) || key;
      if (!apiKey || /[\x00-\x1f]/.test(apiKey)) return reject(res, 400, 'Enter a SmartSpectra API key.');
      if (active) return reject(res, 409, active.closing
        ? 'The camera is still shutting down. Retry in a moment.'
        : 'A session is already open. Close it before starting another.');
      const token = randomBytes(24).toString('hex');
      active = { token, apiKey };
      renew(active); // An abandoned start can never turn the camera on.
      return json(res, 200, { token });
    }
    const session = active;
    if (!session || searchParams.get('token') !== session.token) return reject(res, 403, 'Session expired.');
    if (pathname === '/api/stop' && req.method === 'POST') {
      close(session);
      return res.writeHead(204).end();
    }
    if (session.closing) return reject(res, 409, 'Camera shutting down.');
    if (pathname === '/api/stream' && req.method === 'GET') {
      if (session.stream) return reject(res, 409, 'This camera stream is already open.');
      return stream(session, res);
    }
    if (pathname === '/api/ping' && req.method === 'POST' && session.stream) {
      renew(session);
      return res.writeHead(204).end();
    }
    reject(res, 404, 'Unknown request.');
  }

  const server = createServer((req, res) => {
    route(req, res).catch(() => {
      if (!res.headersSent) reject(res, 400, 'Could not process the request.');
      else res.end();
    });
  });
  server.shutdown = () => {
    close(active);
    server.close();
    server.closeAllConnections();
  };
  return server;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = Number(process.env.PORT || 4173);
  const server = createBridge();
  server.on('error', err => {
    console.error(err.code === 'EADDRINUSE' ? 'Port in use. Close the previous window or change PORT.' : 'Could not start the local server.');
    process.exitCode = 1;
  });
  server.listen(port, HOST, () => {
    const url = 'http://' + HOST + ':' + server.address().port + '/';
    console.log('One Wing Each  •  ' + url);
    if (process.argv.includes('--open')) {
      const [command, ...args] = process.platform === 'win32'
        ? ['cmd.exe', '/d', '/c', 'start', '', url]
        : [process.platform === 'darwin' ? '/usr/bin/open' : 'xdg-open', url];
      const env = { ...process.env };
      delete env.SMARTSPECTRA_API_KEY;
      const browser = spawn(command, args, { stdio: 'ignore', env });
      browser.on('error', () => console.log('Open this link in your web browser: ' + url));
      browser.unref();
    }
    console.log('Keep this window open. Press Ctrl+C to close the game and camera.');
  });
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, server.shutdown);
}
