import { SimpleFilter, SoundTouch, type SampleSource } from "soundtouchjs";
import {
  EQ_BANDS,
  computeBalanceGains,
  computeTotalSemitones,
} from "./math";
import { createWavBlob } from "./wavEncoder";

export class SliceBufferSource implements SampleSource {
  private readonly left: Float32Array;
  private readonly right: Float32Array;
  public readonly startFrame: number;
  public readonly endFrame: number;
  private readonly tailPadFrames: number;

  constructor(
    left: Float32Array,
    right: Float32Array,
    startFrame = 0,
    endFrame = left.length,
    tailPadFrames = 0
  ) {
    this.left = left;
    this.right = right;
    this.startFrame = Math.max(0, Math.min(startFrame, left.length));
    this.endFrame = Math.max(this.startFrame, Math.min(endFrame, left.length));
    this.tailPadFrames = Math.max(0, tailPadFrames);
  }

  extract(target: Float32Array, numFrames = 0, position = 0): number {
    const realLen = this.endFrame - this.startFrame;
    const totalLen = realLen + this.tailPadFrames;
    const available = Math.max(0, totalLen - position);
    const toRead = Math.min(numFrames, available);

    for (let i = 0; i < toRead; i++) {
      const relPos = position + i;
      if (relPos < realLen) {
        const absPos = this.startFrame + relPos;
        target[i * 2] = this.left[absPos];
        target[i * 2 + 1] = this.right[absPos];
      } else {
        target[i * 2] = 0;
        target[i * 2 + 1] = 0;
      }
    }
    return toRead;
  }
}

export interface OfflineSoundTouchResult {
  left: Float32Array;
  right: Float32Array;
  numFrames: number;
}

/**
 * Pure offline SoundTouch time-stretching & pitch-shifting.
 * Pads tail with 16384 zero frames so SoundTouchJS's SimpleFilter flushes the final
 * window cleanly without truncating the end of short clips or A-B loops.
 */
export async function processSoundTouchOffline(
  srcLeft: Float32Array,
  srcRight: Float32Array,
  startFrame: number,
  endFrame: number,
  speedPct: number,
  semitones: number,
  cents: number,
  onProgress?: (pct: number) => void
): Promise<OfflineSoundTouchResult> {
  const realStart = Math.max(0, Math.min(startFrame, srcLeft.length));
  const realEnd = Math.max(realStart, Math.min(endFrame, srcLeft.length));
  const inputFrames = realEnd - realStart;

  if (inputFrames <= 0) {
    return {
      left: new Float32Array(0),
      right: new Float32Array(0),
      numFrames: 0,
    };
  }

  const tempo = Math.max(0.25, Math.min(1.5, speedPct / 100));
  const totalSemitones = computeTotalSemitones(semitones, cents);

  // Fast path if no speed or pitch change
  if (Math.abs(tempo - 1) < 0.0001 && Math.abs(totalSemitones) < 0.0001) {
    const left = srcLeft.slice(realStart, realEnd);
    const right = srcRight.slice(realStart, realEnd);
    onProgress?.(60);
    return { left, right, numFrames: inputFrames };
  }

  // Pad tail so SimpleFilter's 16384-frame threshold flushes all real audio
  const tailPadFrames = 16384;
  const source = new SliceBufferSource(
    srcLeft,
    srcRight,
    realStart,
    realEnd,
    tailPadFrames
  );

  const st = new SoundTouch();
  st.tempo = tempo;
  st.pitchSemitones = totalSemitones;

  const filter = new SimpleFilter(source, st);
  const chunkSize = 4096;
  const interleaved = new Float32Array(chunkSize * 2);
  const leftChunks: Float32Array[] = [];
  const rightChunks: Float32Array[] = [];
  let totalOutFrames = 0;

  const expectedOutFrames = Math.round(inputFrames / tempo);
  const maxOutFrames = expectedOutFrames + chunkSize * 4;
  let iterations = 0;

  while (totalOutFrames < maxOutFrames) {
    const extracted = filter.extract(interleaved, chunkSize);
    if (extracted === 0) break;

    const lChunk = new Float32Array(extracted);
    const rChunk = new Float32Array(extracted);
    for (let i = 0; i < extracted; i++) {
      lChunk[i] = interleaved[i * 2];
      rChunk[i] = interleaved[i * 2 + 1];
    }
    leftChunks.push(lChunk);
    rightChunks.push(rChunk);
    totalOutFrames += extracted;

    iterations++;
    if (iterations % 12 === 0) {
      const pct = Math.min(
        70,
        Math.round((filter.sourcePosition / (inputFrames + tailPadFrames)) * 70)
      );
      onProgress?.(pct);
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  const finalLen = Math.min(totalOutFrames, expectedOutFrames);
  const left = new Float32Array(finalLen);
  const right = new Float32Array(finalLen);
  let offset = 0;
  for (let c = 0; c < leftChunks.length && offset < finalLen; c++) {
    const take = Math.min(leftChunks[c].length, finalLen - offset);
    left.set(leftChunks[c].subarray(0, take), offset);
    right.set(rightChunks[c].subarray(0, take), offset);
    offset += take;
  }

  onProgress?.(75);
  return { left, right, numFrames: finalLen };
}

export interface ExportWavOptions {
  startTime: number;
  endTime: number;
  speedPct: number;
  semitones: number;
  cents: number;
  eqGains: [number, number, number, number, number];
  balance: number;
}

/**
 * Full offline export: SoundTouch (speed + pitch) -> OfflineAudioContext (5-band EQ + L/R balance) -> 16-bit stereo WAV Blob.
 */
export async function exportProcessedWav(
  audioBuffer: AudioBuffer,
  options: ExportWavOptions,
  onProgress?: (pct: number) => void
): Promise<Blob> {
  const sampleRate = audioBuffer.sampleRate;
  const srcLeft = audioBuffer.getChannelData(0);
  const srcRight =
    audioBuffer.numberOfChannels > 1
      ? audioBuffer.getChannelData(1)
      : srcLeft;

  const startFrame = Math.max(0, Math.floor(options.startTime * sampleRate));
  const endFrame = Math.min(
    audioBuffer.length,
    Math.ceil(options.endTime * sampleRate)
  );

  onProgress?.(5);
  const stretched = await processSoundTouchOffline(
    srcLeft,
    srcRight,
    startFrame,
    endFrame,
    options.speedPct,
    options.semitones,
    options.cents,
    onProgress
  );

  if (stretched.numFrames === 0) {
    throw new Error("El fragmento seleccionado está vacío.");
  }

  // Apply 5-band EQ + true dual-channel L/R balance via OfflineAudioContext
  const offlineCtx = new OfflineAudioContext(2, stretched.numFrames, sampleRate);
  const renderedInput = offlineCtx.createBuffer(2, stretched.numFrames, sampleRate);
  renderedInput.getChannelData(0).set(stretched.left);
  renderedInput.getChannelData(1).set(stretched.right);

  const bufferSource = offlineCtx.createBufferSource();
  bufferSource.buffer = renderedInput;

  let currentNode: AudioNode = bufferSource;

  for (let i = 0; i < EQ_BANDS.length; i++) {
    const band = EQ_BANDS[i];
    const filter = offlineCtx.createBiquadFilter();
    filter.type = band.type;
    filter.frequency.value = band.frequency;
    if (band.q !== undefined) {
      filter.Q.value = band.q;
    }
    filter.gain.value = options.eqGains[i] ?? 0;
    currentNode.connect(filter);
    currentNode = filter;
  }

  const splitter = offlineCtx.createChannelSplitter(2);
  const merger = offlineCtx.createChannelMerger(2);
  const leftGain = offlineCtx.createGain();
  const rightGain = offlineCtx.createGain();
  const gains = computeBalanceGains(options.balance);
  leftGain.gain.value = gains.left;
  rightGain.gain.value = gains.right;

  currentNode.connect(splitter);
  splitter.connect(leftGain, 0);
  splitter.connect(rightGain, 1);
  leftGain.connect(merger, 0, 0);
  rightGain.connect(merger, 0, 1);
  merger.connect(offlineCtx.destination);

  bufferSource.start(0);
  onProgress?.(85);

  const finalBuffer = await offlineCtx.startRendering();
  onProgress?.(95);

  const blob = createWavBlob(
    finalBuffer.getChannelData(0),
    finalBuffer.getChannelData(1),
    sampleRate
  );
  onProgress?.(100);
  return blob;
}
