// Copies the ONNX Runtime files the reader needs from node_modules into public/ort (not kept in git).
import fs from 'node:fs';
const from = new URL('../node_modules/onnxruntime-web/dist/', import.meta.url), to = new URL('../public/ort/', import.meta.url);
fs.mkdirSync(to, { recursive: true });
for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) fs.copyFileSync(new URL(f, from), new URL(f, to));
