const ERROR_NOT_LOADED = new Error("ffmpeg is not loaded, call `await ffmpeg.load()` first");
const ERROR_UNKNOWN_MESSAGE_TYPE = new Error("unknown message type");
const ERROR_IMPORT_FAILURE = new Error("failed to import ffmpeg-core.js");
const DEFAULT_LOAD_TIMEOUT_MS = 30000;
const DEFAULT_EXEC_TIMEOUT_MS = 90000;

let ffmpeg;

function withTimeout(promise, timeoutMs, code) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(code)), timeoutMs)),
  ]);
}

async function load({ coreURL, wasmURL, workerURL }) {
  const first = !ffmpeg;
  if (!coreURL) throw ERROR_IMPORT_FAILURE;
  const imported = await withTimeout(import(coreURL), DEFAULT_LOAD_TIMEOUT_MS, "ffmpeg_load_timeout");
  const createFFmpegCore = imported.default;
  if (!createFFmpegCore) throw ERROR_IMPORT_FAILURE;
  const resolvedWasmURL = wasmURL || coreURL.replace(/\.js$/g, ".wasm");
  const resolvedWorkerURL = workerURL || coreURL.replace(/\.js$/g, ".worker.js");
  ffmpeg = await withTimeout(createFFmpegCore({
    mainScriptUrlOrBlob: `${coreURL}#${btoa(JSON.stringify({ wasmURL: resolvedWasmURL, workerURL: resolvedWorkerURL }))}`,
  }), DEFAULT_LOAD_TIMEOUT_MS, "ffmpeg_core_timeout");
  ffmpeg.setLogger((data) => self.postMessage({ type: "LOG", data }));
  ffmpeg.setProgress((data) => self.postMessage({ type: "PROGRESS", data }));
  return first;
}

function exec({ args, timeout = DEFAULT_EXEC_TIMEOUT_MS }) {
  ffmpeg.setTimeout(timeout);
  ffmpeg.exec(...args);
  const ret = ffmpeg.ret;
  ffmpeg.reset();
  return ret;
}

function writeFile({ path, data }) {
  ffmpeg.FS.writeFile(path, data);
  return true;
}

function readFile({ path, encoding }) {
  return ffmpeg.FS.readFile(path, { encoding });
}

function deleteFile({ path }) {
  ffmpeg.FS.unlink(path);
  return true;
}

self.onmessage = async ({ data: { id, type, data } }) => {
  const transfer = [];
  let result;
  try {
    if (type !== "LOAD" && !ffmpeg) throw ERROR_NOT_LOADED;
    switch (type) {
      case "LOAD": result = await load(data); break;
      case "EXEC": result = exec(data); break;
      case "WRITE_FILE": result = writeFile(data); break;
      case "READ_FILE": result = readFile(data); break;
      case "DELETE_FILE": result = deleteFile(data); break;
      default: throw ERROR_UNKNOWN_MESSAGE_TYPE;
    }
  } catch (error) {
    self.postMessage({ id, type: "ERROR", data: String(error) });
    return;
  }
  if (result instanceof Uint8Array) transfer.push(result.buffer);
  self.postMessage({ id, type, data: result }, transfer);
};
