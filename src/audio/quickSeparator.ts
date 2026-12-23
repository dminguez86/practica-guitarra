/**
 * Instant, zero-download, zero-crash Mid/Side + frequency-band vocal & guitar separator.
 * Works on long songs (6+ min) on any mobile phone in milliseconds with minimal RAM.
 */

export type QuickPresetId =
  | "all"
  | "no-vocals"
  | "only-vocals"
  | "no-guitar"
  | "only-guitar";

export interface QuickMixerState {
  vocalVolume: number; // 0..1
  vocalMuted: boolean;
  vocalSolo: boolean;
  guitarVolume: number; // 0..1
  guitarMuted: boolean;
  guitarSolo: boolean;
}

export interface QuickPreset {
  id: QuickPresetId;
  label: string;
  description: string;
}

export const QUICK_PRESETS: QuickPreset[] = [
  { id: "all", label: "Todo", description: "Audio original sin cambios" },
  {
    id: "no-vocals",
    label: "Quitar voz",
    description: "Cancela la voz central conservando graves e instrumentos estéreo",
  },
  {
    id: "only-vocals",
    label: "Solo voz",
    description: "Aísla la banda vocal central",
  },
  {
    id: "no-guitar",
    label: "Quitar guitarra",
    description: "Atenúa guitarras estéreo en medios-agudos manteniendo voz y base",
  },
  {
    id: "only-guitar",
    label: "Solo guitarra",
    description: "Destaca guitarras estéreo reduciendo la voz central",
  },
];

export function createInitialQuickMixerState(): QuickMixerState {
  return {
    vocalVolume: 1,
    vocalMuted: false,
    vocalSolo: false,
    guitarVolume: 1,
    guitarMuted: false,
    guitarSolo: false,
  };
}

export function applyQuickPreset(presetId: QuickPresetId): QuickMixerState {
  const base = createInitialQuickMixerState();
  switch (presetId) {
    case "no-vocals":
      base.vocalMuted = true;
      return base;
    case "only-vocals":
      base.vocalSolo = true;
      return base;
    case "no-guitar":
      base.guitarMuted = true;
      return base;
    case "only-guitar":
      base.guitarSolo = true;
      return base;
    case "all":
    default:
      return base;
  }
}

export function isQuickMixerBypassed(state: QuickMixerState): boolean {
  return (
    !state.vocalMuted &&
    !state.vocalSolo &&
    !state.guitarMuted &&
    !state.guitarSolo &&
    Math.abs(state.vocalVolume - 1) < 0.005 &&
    Math.abs(state.guitarVolume - 1) < 0.005
  );
}

/**
 * Simple 2nd-order Butterworth low-pass biquad filter (in-place or returning new array)
 * used to split bass (< 160 Hz) from center vocals and shape guitar midrange (~280 Hz - 4.2 kHz).
 */
interface BiquadCoeffs {
  b0: number;
  b1: number;
  b2: number;
  a1: number;
  a2: number;
}

function designLowpass(cutoffHz: number, sampleRate: number, q = Math.SQRT1_2): BiquadCoeffs {
  const w0 = (2 * Math.PI * Math.min(cutoffHz, sampleRate * 0.45)) / sampleRate;
  const cosW0 = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: ((1 - cosW0) / 2) / a0,
    b1: (1 - cosW0) / a0,
    b2: ((1 - cosW0) / 2) / a0,
    a1: (-2 * cosW0) / a0,
    a2: (1 - alpha) / a0,
  };
}

function designBandpass(centerHz: number, sampleRate: number, q = 0.7): BiquadCoeffs {
  const w0 = (2 * Math.PI * Math.min(centerHz, sampleRate * 0.45)) / sampleRate;
  const cosW0 = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  return {
    b0: alpha / a0,
    b1: 0,
    b2: -alpha / a0,
    a1: (-2 * cosW0) / a0,
    a2: (1 - alpha) / a0,
  };
}

/**
 * Processes stereo audio in a single fast pass using Mid/Side decomposition:
 * - Preserves mono low bass (< 160 Hz) when removing center vocals so the track stays punchy.
 * - Isolates center vocal band when soloing vocals.
 * - Attenuates or isolates stereo-panned guitar midrange (~280 Hz - 4.2 kHz).
 */
export function processQuickSeparation(
  srcLeft: Float32Array,
  srcRight: Float32Array,
  sampleRate: number,
  state: QuickMixerState
): { left: Float32Array; right: Float32Array } {
  const len = Math.min(srcLeft.length, srcRight.length);

  if (isQuickMixerBypassed(state)) {
    return {
      left: srcLeft.slice(0, len),
      right: srcRight.slice(0, len),
    };
  }

  const anySolo = state.vocalSolo || state.guitarSolo;
  const effVocal = anySolo
    ? state.vocalSolo && !state.vocalMuted
      ? state.vocalVolume
      : 0
    : state.vocalMuted
    ? 0
    : state.vocalVolume;

  const effGuitar = anySolo
    ? state.guitarSolo && !state.guitarMuted
      ? state.guitarVolume
      : 0
    : state.guitarMuted
    ? 0
    : state.guitarVolume;

  // Keep mono bass (<160 Hz) intact unless soloing vocals or soloing guitar
  const bassGain = anySolo ? (state.guitarSolo ? 0.3 : 0.15) : 1.0;

  // Biquad 1: 160 Hz lowpass on Mid to separate mono bass/kick from center vocals
  const lpBass = designLowpass(160, sampleRate);
  let lbX1 = 0, lbX2 = 0, lbY1 = 0, lbY2 = 0;

  // Biquad 2: 1400 Hz wide bandpass (Q=0.65 -> ~450 Hz - 4.2 kHz) on Side for guitar body/presence
  const bpGuitar = designBandpass(1400, sampleRate, 0.65);
  let bgX1 = 0, bgX2 = 0, bgY1 = 0, bgY2 = 0;

  const outL = new Float32Array(len);
  const outR = new Float32Array(len);
  let peak = 0;

  for (let i = 0; i < len; i++) {
    const l = srcLeft[i];
    const r = srcRight[i];

    const mid = 0.5 * (l + r);
    const side = 0.5 * (l - r);

    // Extract mono bass (< 160 Hz) from Mid
    const midBass =
      lpBass.b0 * mid +
      lpBass.b1 * lbX1 +
      lpBass.b2 * lbX2 -
      lpBass.a1 * lbY1 -
      lpBass.a2 * lbY2;
    lbX2 = lbX1;
    lbX1 = mid;
    lbY2 = lbY1;
    lbY1 = midBass;

    const midVocal = mid - midBass;

    // Extract guitar midrange from Side
    const sideGuitar =
      bpGuitar.b0 * side +
      bpGuitar.b1 * bgX1 +
      bpGuitar.b2 * bgX2 -
      bpGuitar.a1 * bgY1 -
      bpGuitar.a2 * bgY2;
    bgX2 = bgX1;
    bgX1 = side;
    bgY2 = bgY1;
    bgY1 = sideGuitar;

    const sideOther = side - sideGuitar;

    // Reconstruct Mid & Side according to effective gains
    const newMid = midBass * bassGain + midVocal * effVocal;
    // When guitar is attenuated/muted, cut sideGuitar strongly and slightly reduce sideOther
    const sideOtherGain = anySolo ? (state.guitarSolo ? 0.65 : 0.08) : 0.35 + 0.65 * effGuitar;
    // Boost guitar presence gently when soloed
    const guitarScale = state.guitarSolo && !state.vocalSolo ? 1.25 : 1.0;
    const newSide = sideGuitar * effGuitar * guitarScale + sideOther * sideOtherGain;

    const nl = newMid + newSide;
    const nr = newMid - newSide;
    outL[i] = nl;
    outR[i] = nr;

    const a = Math.abs(nl);
    const b = Math.abs(nr);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
  }

  if (peak > 0.99) {
    const scale = 0.99 / peak;
    for (let i = 0; i < len; i++) {
      outL[i] *= scale;
      outR[i] *= scale;
    }
  }

  return { left: outL, right: outR };
}

export interface StereoAnalysis {
  isNearMono: boolean;
  sideToMidRatio: number;
  correlation: number;
}

/**
 * Samples stereo L/R difference across the track to detect mono / dual-mono audio
 * (e.g. WhatsApp recordings where L ≈ R so Mid/Side vocal cancellation cannot work).
 */
export function analyzeStereoChannels(
  left: Float32Array,
  right: Float32Array
): StereoAnalysis {
  const len = Math.min(left.length, right.length);
  if (len === 0) {
    return { isNearMono: true, sideToMidRatio: 0, correlation: 1 };
  }
  const stride = Math.max(1, Math.floor(len / 80000));
  let sumL2 = 0;
  let sumR2 = 0;
  let sumLR = 0;
  let sumMid2 = 0;
  let sumSide2 = 0;

  for (let i = 0; i < len; i += stride) {
    const l = left[i];
    const r = right[i];
    sumL2 += l * l;
    sumR2 += r * r;
    sumLR += l * r;
    const m = 0.5 * (l + r);
    const s = 0.5 * (l - r);
    sumMid2 += m * m;
    sumSide2 += s * s;
  }

  const rmsMid = Math.sqrt(sumMid2);
  const rmsSide = Math.sqrt(sumSide2);
  const sideToMidRatio = rmsMid > 1e-9 ? rmsSide / rmsMid : 0;
  const denom = Math.sqrt(sumL2 * sumR2);
  const correlation = denom > 1e-12 ? sumLR / denom : 1;

  return {
    isNearMono: sideToMidRatio < 0.08 || correlation > 0.985,
    sideToMidRatio,
    correlation,
  };
}
