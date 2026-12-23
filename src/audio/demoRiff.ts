/**
 * Synthesizes a realistic 4-bar clean guitar arpeggio & chord progression
 * (Em -> C -> G -> D at 100 BPM = 9.6s) using Karplus-Strong plucked string synthesis.
 * Includes subtle stereo spread across strings so L/R balance can also be demonstrated.
 */

export interface SynthesizedStereo {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
  duration: number;
}

// Deterministic PRNG so the synthesized riff is consistent and testable
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

function pluckString(
  freq: number,
  durationSec: number,
  sampleRate: number,
  velocity: number,
  damping: number,
  rng: () => number
): Float32Array {
  const length = Math.floor(durationSec * sampleRate);
  const out = new Float32Array(length);
  const period = Math.max(2, Math.round(sampleRate / freq));
  const ring = new Float32Array(period);

  // Pick excitation: filtered noise burst for warm guitar attack
  let prevNoise = 0;
  for (let i = 0; i < period; i++) {
    const raw = rng();
    const filtered = 0.55 * raw + 0.45 * prevNoise;
    prevNoise = filtered;
    ring[i] = filtered * velocity;
  }

  let idx = 0;
  for (let n = 0; n < length; n++) {
    const curr = ring[idx];
    const next = ring[(idx + 1) % period];
    // Karplus-Strong averaging + gentle damping
    const averaged = damping * 0.5 * (curr + next);
    ring[idx] = averaged;
    idx = (idx + 1) % period;

    // Gentle release envelope near the end
    const env = n > length - 1200 ? (length - n) / 1200 : 1;
    out[n] = curr * env;
  }
  return out;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function synthesizeDemoGuitarRiffData(sampleRate = 44100): SynthesizedStereo {
  const bpm = 100;
  const beatSec = 60 / bpm; // 0.6s
  const eighthSec = beatSec / 2; // 0.3s
  const bars = 4;
  const totalSec = bars * 4 * beatSec; // 9.6s
  const totalFrames = Math.floor(totalSec * sampleRate);

  const left = new Float32Array(totalFrames);
  const right = new Float32Array(totalFrames);
  const rng = createRng(421986);

  // 4-bar progression: Em9, Cmaj7, G6, Dadd9 (8 eighth-notes per bar)
  const progression: { notes: number[]; pan: number[] }[] = [
    // Bar 1: Em (E2, B2, E3, G3, B3, E4, B3, G3)
    {
      notes: [40, 47, 52, 55, 59, 64, 59, 55],
      pan: [-0.35, -0.2, -0.1, 0.1, 0.25, 0.4, 0.25, 0.1],
    },
    // Bar 2: C (C3, G3, C4, E4, G4, E4, C4, G3)
    {
      notes: [48, 55, 60, 64, 67, 64, 60, 55],
      pan: [-0.3, -0.15, 0.0, 0.15, 0.35, 0.2, 0.0, -0.15],
    },
    // Bar 3: G (G2, D3, G3, B3, D4, G4, D4, B3)
    {
      notes: [43, 50, 55, 59, 62, 67, 62, 59],
      pan: [-0.35, -0.2, -0.05, 0.1, 0.25, 0.4, 0.25, 0.1],
    },
    // Bar 4: D (D3, A3, D4, F#4, A4, F#4, D4, A3) + resolving strum
    {
      notes: [50, 57, 62, 66, 69, 66, 62, 57],
      pan: [-0.25, -0.1, 0.05, 0.2, 0.35, 0.2, 0.05, -0.1],
    },
  ];

  // Add subtle bass root on beat 1 of each bar and arpeggio notes
  for (let bar = 0; bar < bars; bar++) {
    const chord = progression[bar];
    const barStart = bar * 4 * beatSec;

    for (let step = 0; step < 8; step++) {
      const startSec = barStart + step * eighthSec;
      const startFrame = Math.floor(startSec * sampleRate);
      const midi = chord.notes[step];
      const freq = midiToFreq(midi);
      const ringDur = step === 0 ? 2.1 : 1.35;
      const velocity = step === 0 ? 0.62 : step % 2 === 0 ? 0.46 : 0.38;
      const damping = midi < 50 ? 0.9965 : 0.9948;

      const plucked = pluckString(freq, ringDur, sampleRate, velocity, damping, rng);
      const p = chord.pan[step];
      const gainL = Math.cos(((p + 1) * Math.PI) / 4);
      const gainR = Math.sin(((p + 1) * Math.PI) / 4);

      for (let i = 0; i < plucked.length; i++) {
        const idx = startFrame + i;
        if (idx >= totalFrames) break;
        left[idx] += plucked[i] * gainL;
        right[idx] += plucked[i] * gainR;
      }
    }

    // Add a light lead melody accent on beat 3.5 (panned slightly right) for L/R testing
    const leadStart = Math.floor((barStart + 2.5 * beatSec) * sampleRate);
    const leadMidi = [71, 72, 74, 73][bar]; // B4, C5, D5, C#5
    const leadPluck = pluckString(midiToFreq(leadMidi), 0.95, sampleRate, 0.32, 0.994, rng);
    for (let i = 0; i < leadPluck.length; i++) {
      const idx = leadStart + i;
      if (idx >= totalFrames) break;
      left[idx] += leadPluck[i] * 0.35;
      right[idx] += leadPluck[i] * 0.92;
    }
  }

  // Soft normalization to -1.5 dBFS
  let peak = 0;
  for (let i = 0; i < totalFrames; i++) {
    const a = Math.abs(left[i]);
    const b = Math.abs(right[i]);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }
  const scale = peak > 0 ? 0.84 / peak : 1;
  for (let i = 0; i < totalFrames; i++) {
    left[i] *= scale;
    right[i] *= scale;
  }

  return {
    left,
    right,
    sampleRate,
    duration: totalFrames / sampleRate,
  };
}

export function createDemoGuitarAudioBuffer(ctx: AudioContext): AudioBuffer {
  const data = synthesizeDemoGuitarRiffData(ctx.sampleRate);
  const buffer = ctx.createBuffer(2, data.left.length, data.sampleRate);
  buffer.getChannelData(0).set(data.left);
  buffer.getChannelData(1).set(data.right);
  return buffer;
}
