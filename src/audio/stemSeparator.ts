import type * as OrtModule from "onnxruntime-web";
import {
  MODEL_STEM_ORDER,
  makeOverlapWindow,
  resampleStereoLinear,
  type SeparatedStemsMap,
  type StemId,
} from "./stemMixer";

export const STEM_MODEL_URL =
  "https://huggingface.co/yanu-ai/htdemucs-6s-onnx/resolve/main/htdemucs_6s_fp16weights.onnx";
export const STEM_MODEL_NAME = "HTDemucs 6-Stem (fp16)";
export const STEM_MODEL_SIZE_MB = 136;

const MODEL_CACHE_NAME = "practica-guitarra-ai-models-v1";
const MODEL_SAMPLE_RATE = 44100;
const SEGMENT_SAMPLES = 343980; // 7.8s at 44.1 kHz
const OVERLAP_SAMPLES = Math.floor(SEGMENT_SAMPLES / 4); // 85,995
const STRIDE_SAMPLES = SEGMENT_SAMPLES - OVERLAP_SAMPLES; // 257,985

export type InferenceBackend = "webgpu" | "wasm";

export interface SeparationProgress {
  phase: "downloading" | "initializing" | "separating";
  percent: number; // 0..100
  message: string;
  backend?: InferenceBackend;
}

export interface SeparationOutput {
  stems: SeparatedStemsMap;
  sampleRate: number;
  startTime: number;
  endTime: number;
  isLoopOnly: boolean;
  backend: InferenceBackend;
}

let cachedOrt: typeof OrtModule | null = null;
let cachedSession: OrtModule.InferenceSession | null = null;
let cachedBackend: InferenceBackend | null = null;

export async function detectWebGpuAvailable(): Promise<boolean> {
  if (typeof navigator === "undefined" || !("gpu" in navigator)) {
    return false;
  }
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
    const adapter = await gpu?.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function fetchModelBytesWithCache(
  onProgress: (p: SeparationProgress) => void,
  signal: AbortSignal
): Promise<Uint8Array> {
  // 1. Check Cache API first
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const cached = await cache.match(STEM_MODEL_URL);
      if (cached) {
        onProgress({
          phase: "downloading",
          percent: 100,
          message: "Modelo IA cargado desde caché local...",
        });
        const buf = await cached.arrayBuffer();
        return new Uint8Array(buf);
      }
    } catch {
      // Cache API unavailable or blocked; fall through to network fetch
    }
  }

  // 2. Stream download with real progress
  onProgress({
    phase: "downloading",
    percent: 0,
    message: `Descargando modelo IA (solo la primera vez, ~${STEM_MODEL_SIZE_MB} MB)...`,
  });

  const response = await fetch(STEM_MODEL_URL, { signal, mode: "cors" });
  if (!response.ok) {
    throw new Error(`No se pudo descargar el modelo IA (HTTP ${response.status}).`);
  }

  const totalBytes =
    Number(response.headers.get("content-length")) ||
    STEM_MODEL_SIZE_MB * 1024 * 1024;

  const reader = response.body?.getReader();
  if (!reader) {
    const buf = await response.arrayBuffer();
    return new Uint8Array(buf);
  }

  const chunks: Uint8Array[] = [];
  let loaded = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      const pct = Math.min(99, Math.round((loaded / totalBytes) * 100));
      const loadedMb = (loaded / (1024 * 1024)).toFixed(1);
      const totalMb = (totalBytes / (1024 * 1024)).toFixed(0);
      onProgress({
        phase: "downloading",
        percent: pct,
        message: `Descargando modelo IA (solo la primera vez): ${loadedMb} / ${totalMb} MB`,
      });
    }
  }

  const combined = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  // 3. Persist in Cache API for future sessions
  if (typeof caches !== "undefined") {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      await cache.put(
        STEM_MODEL_URL,
        new Response(combined.slice().buffer, {
          headers: {
            "Content-Type": "application/octet-stream",
            "Content-Length": String(combined.byteLength),
          },
        })
      );
    } catch {
      // Ignore storage quota errors (e.g. private browsing)
    }
  }

  return combined;
}

async function getOrCreateSession(
  onProgress: (p: SeparationProgress) => void,
  signal: AbortSignal
): Promise<{ ort: typeof OrtModule; session: OrtModule.InferenceSession; backend: InferenceBackend }> {
  if (cachedOrt && cachedSession && cachedBackend) {
    return { ort: cachedOrt, session: cachedSession, backend: cachedBackend };
  }

  const ort = await import("onnxruntime-web");
  cachedOrt = ort;

  // Configure ONNX Runtime Web WASM paths served from /ort/
  ort.env.wasm.wasmPaths = "/ort/";
  const hasSab = typeof SharedArrayBuffer !== "undefined";
  ort.env.wasm.numThreads = hasSab
    ? Math.min(4, navigator.hardwareConcurrency || 2)
    : 1;

  const modelBytes = await fetchModelBytesWithCache(onProgress, signal);
  if (signal.aborted) {
    throw new DOMException("Operación cancelada", "AbortError");
  }

  const canWebGpu = await detectWebGpuAvailable();
  if (canWebGpu) {
    onProgress({
      phase: "initializing",
      percent: 10,
      message: "Inicializando modelo IA en WebGPU...",
      backend: "webgpu",
    });
    try {
      const session = await ort.InferenceSession.create(modelBytes, {
        executionProviders: ["webgpu"],
        graphOptimizationLevel: "all",
      });
      cachedSession = session;
      cachedBackend = "webgpu";
      return { ort, session, backend: "webgpu" };
    } catch {
      // Fall back gracefully to WASM if WebGPU fails on this device/driver
    }
  }

  onProgress({
    phase: "initializing",
    percent: 15,
    message: "Inicializando modelo IA en WASM (CPU)...",
    backend: "wasm",
  });

  const session = await ort.InferenceSession.create(modelBytes, {
    executionProviders: ["wasm"],
    graphOptimizationLevel: "all",
  });
  cachedSession = session;
  cachedBackend = "wasm";
  return { ort, session, backend: "wasm" };
}

/**
 * Separates an AudioBuffer (full track or A-B loop slice) into 6 stems locally in the browser
 * using HTDemucs 6-Stem ONNX (drums, bass, other, vocals, guitar, piano).
 */
export async function separateStemsInBrowser(
  audioBuffer: AudioBuffer,
  range: { startTime: number; endTime: number } | null,
  onProgress: (p: SeparationProgress) => void,
  signal: AbortSignal
): Promise<SeparationOutput> {
  const { ort, session, backend } = await getOrCreateSession(onProgress, signal);

  if (signal.aborted) {
    throw new DOMException("Operación cancelada", "AbortError");
  }

  const isLoopOnly = range !== null;
  const startTime = range ? Math.max(0, range.startTime) : 0;
  const endTime = range
    ? Math.min(audioBuffer.duration, range.endTime)
    : audioBuffer.duration;

  const srcRate = audioBuffer.sampleRate;
  const startFrame = Math.floor(startTime * srcRate);
  const endFrame = Math.min(audioBuffer.length, Math.ceil(endTime * srcRate));

  const ch0 = audioBuffer.getChannelData(0).subarray(startFrame, endFrame);
  const ch1 =
    audioBuffer.numberOfChannels > 1
      ? audioBuffer.getChannelData(1).subarray(startFrame, endFrame)
      : ch0;

  // Resample to 44,100 Hz stereo required by htdemucs_6s
  const prepared = resampleStereoLinear(ch0, ch1, srcRate, MODEL_SAMPLE_RATE);
  const totalSamples = prepared.left.length;

  const numChunks = Math.max(
    1,
    Math.ceil((totalSamples - OVERLAP_SAMPLES) / STRIDE_SAMPLES)
  );
  const window = makeOverlapWindow(SEGMENT_SAMPLES, OVERLAP_SAMPLES);

  const outStems = {} as SeparatedStemsMap;
  for (const id of MODEL_STEM_ORDER) {
    outStems[id] = {
      left: new Float32Array(totalSamples),
      right: new Float32Array(totalSamples),
    };
  }
  const weights = new Float32Array(totalSamples);
  const inputData = new Float32Array(2 * SEGMENT_SAMPLES);

  for (let c = 0; c < numChunks; c++) {
    if (signal.aborted) {
      throw new DOMException("Operación cancelada", "AbortError");
    }

    const pct = Math.round((c / numChunks) * 100);
    onProgress({
      phase: "separating",
      percent: pct,
      message: `Separando pistas (bloque ${c + 1} de ${numChunks})...`,
      backend,
    });

    // Yield to browser UI so progress bar and Cancel button stay responsive
    await new Promise((r) => setTimeout(r, 15));

    const segStart = c * STRIDE_SAMPLES;
    const segEnd = Math.min(segStart + SEGMENT_SAMPLES, totalSamples);
    const segLen = segEnd - segStart;

    // Fill [1, 2, SEGMENT_SAMPLES] planar stereo float32 input
    inputData.fill(0);
    inputData.set(prepared.left.subarray(segStart, segEnd), 0);
    inputData.set(prepared.right.subarray(segStart, segEnd), SEGMENT_SAMPLES);

    const inputTensor = new ort.Tensor("float32", inputData, [
      1,
      2,
      SEGMENT_SAMPLES,
    ]);

    const results = await session.run({ mix: inputTensor });
    const stemsTensor = results.stems;
    const stemData = stemsTensor.data as Float32Array;

    // stemsTensor shape: [1, 6, 2, SEGMENT_SAMPLES]
    for (let s = 0; s < MODEL_STEM_ORDER.length; s++) {
      const id: StemId = MODEL_STEM_ORDER[s];
      const baseLeft = (s * 2 + 0) * SEGMENT_SAMPLES;
      const baseRight = (s * 2 + 1) * SEGMENT_SAMPLES;
      const targetL = outStems[id].left;
      const targetR = outStems[id].right;

      for (let i = 0; i < segLen; i++) {
        const w = window[i];
        targetL[segStart + i] += stemData[baseLeft + i] * w;
        targetR[segStart + i] += stemData[baseRight + i] * w;
      }
    }

    for (let i = 0; i < segLen; i++) {
      weights[segStart + i] += window[i];
    }

    inputTensor.dispose();
    stemsTensor.dispose();
  }

  // Normalize overlap-add weights
  for (let s = 0; s < MODEL_STEM_ORDER.length; s++) {
    const id = MODEL_STEM_ORDER[s];
    const l = outStems[id].left;
    const r = outStems[id].right;
    for (let i = 0; i < totalSamples; i++) {
      const w = weights[i] > 1e-8 ? weights[i] : 1;
      l[i] /= w;
      r[i] /= w;
    }
  }

  onProgress({
    phase: "separating",
    percent: 100,
    message: "¡Pistas separadas!",
    backend,
  });

  return {
    stems: outStems,
    sampleRate: MODEL_SAMPLE_RATE,
    startTime,
    endTime,
    isLoopOnly,
    backend,
  };
}
