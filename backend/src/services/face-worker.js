const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const AppError = require('../utils/AppError');

const backend = path.resolve(__dirname, '../..');
const windows = process.platform === 'win32';
const venvPython = path.join(backend, windows ? '.venv/Scripts/python.exe' : '.venv/bin/python');
const python = process.env.FACE_PYTHON || (existsSync(venvPython) ? venvPython : windows ? 'python' : 'python3');
const modelDir = process.env.FACE_MODEL_DIR || path.join(backend, 'models');
const timeoutMs = 20_000;

let worker;

function unavailable() {
  return new AppError('Face verification server unavailable. Try again or use a recovery code.', 503);
}

function stopWorker(state = worker) {
  if (!state || state !== worker) return;
  worker = undefined;
  clearTimeout(state.startupTimer);
  state.failReady(unavailable());
  if (state.pending) {
    clearTimeout(state.pending.timer);
    state.pending.reject(unavailable());
  }
  state.child.kill();
}

function startWorker() {
  if (worker) return worker.ready;
  const child = spawn(python, ['-u', path.join(backend, 'face/worker.py'), path.resolve(modelDir)], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'ignore'],
    env: {
      PATH: process.env.PATH,
      SystemRoot: process.env.SystemRoot,
      TEMP: process.env.TEMP,
      TMP: process.env.TMP,
      PYTHONUTF8: '1',
      OMP_NUM_THREADS: '1',
      OPENBLAS_NUM_THREADS: '1',
    },
  });
  const state = { child };
  state.ready = new Promise((resolve, reject) => {
    state.failReady = reject;
    state.resolveReady = resolve;
  });
  worker = state;
  state.startupTimer = setTimeout(() => stopWorker(state), timeoutMs);
  child.on('error', () => stopWorker(state));
  child.on('exit', () => stopWorker(state));
  child.stdin.on('error', () => stopWorker(state));
  readline.createInterface({ input: child.stdout }).on('line', (line) => {
    if (state !== worker) return;
    let reply;
    try {
      reply = JSON.parse(line);
    } catch {
      stopWorker(state);
      return;
    }
    if (reply.ready === true) {
      clearTimeout(state.startupTimer);
      state.resolveReady();
      return;
    }
    const pending = state.pending;
    if (!pending) return;
    state.pending = undefined;
    clearTimeout(pending.timer);
    if (reply.result) pending.resolve(reply.result);
    else if (reply.error === 'unavailable' || !reply.message) pending.reject(unavailable());
    else pending.reject(new AppError(reply.message, 422, { code: reply.error }));
  });
  return state.ready;
}

async function inspect(jpeg) {
  await startWorker();
  const state = worker;
  if (!state) throw unavailable();
  if (state.pending) throw AppError.tooManyRequests('Face verification is busy. Try again in a moment.');
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => stopWorker(state), timeoutMs);
    state.pending = { resolve, reject, timer };
    state.child.stdin.write(JSON.stringify({ jpeg }) + '\n');
  });
}

module.exports = { startWorker, stopWorker, inspect };
