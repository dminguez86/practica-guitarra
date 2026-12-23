export interface EqBandConfig {
  id: string;
  label: string;
  frequency: number;
  type: BiquadFilterType;
  q?: number;
}

export const EQ_BANDS: EqBandConfig[] = [
  { id: "60", label: "60 Hz", frequency: 60, type: "lowshelf" },
  { id: "250", label: "250 Hz", frequency: 250, type: "peaking", q: 1.1 },
  { id: "1000", label: "1 kHz", frequency: 1000, type: "peaking", q: 1.1 },
  { id: "3500", label: "3.5 kHz", frequency: 3500, type: "peaking", q: 1.2 },
  { id: "10000", label: "10 kHz", frequency: 10000, type: "highshelf" },
];

export interface EqPreset {
  id: string;
  name: string;
  description: string;
  gains: [number, number, number, number, number];
}

export const EQ_PRESETS: EqPreset[] = [
  {
    id: "flat",
    name: "Plano",
    description: "Sin alteración de frecuencias",
    gains: [0, 0, 0, 0, 0],
  },
  {
    id: "guitar",
    name: "Destacar guitarra",
    description: "Realza medios-agudos y presencia de púa",
    gains: [-2, 1, 3, 6, 3],
  },
  {
    id: "reduce-vocal",
    name: "Reducir voz",
    description: "Atenúa frecuencias vocales centrales",
    gains: [2, -2, -9, -6, 2],
  },
  {
    id: "bass",
    name: "Graves / Bajo",
    description: "Refuerza cuerpo y línea de bajo",
    gains: [7, 4, -2, -3, -2],
  },
  {
    id: "bright",
    name: "Brillo",
    description: "Más definición en cuerdas agudas y armónicos",
    gains: [-2, -1, 1, 4, 7],
  },
];

export interface SectionMarker {
  id: string;
  time: number;
  label: string;
}

export const MARKER_PRESETS = [
  "Intro",
  "Estrofa",
  "Estribillo",
  "Solo",
  "Puente",
] as const;

export type TimeSignature = "4/4" | "3/4" | "6/8";

export function getBeatsPerBar(sig: TimeSignature): number {
  switch (sig) {
    case "3/4":
      return 3;
    case "6/8":
      return 6;
    case "4/4":
    default:
      return 4;
  }
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function clampSpeed(speedPct: number): number {
  return clamp(Math.round(speedPct), 25, 150);
}

export function computeTotalSemitones(semitones: number, cents: number): number {
  return semitones + cents / 100;
}

export function computePitchRatio(semitones: number, cents: number): number {
  return Math.pow(2, computeTotalSemitones(semitones, cents) / 12);
}

/**
 * True dual-channel stereo L/R balance.
 * balance = -1 -> only Left (L=1, R=0)
 * balance =  0 -> Center (L=1, R=1)
 * balance = +1 -> only Right (L=0, R=1)
 */
export function computeBalanceGains(balance: number): { left: number; right: number } {
  const b = clamp(balance, -1, 1);
  if (b < 0) {
    return { left: 1, right: 1 + b };
  }
  return { left: 1 - b, right: 1 };
}

export function formatTime(seconds: number, showTenths = false): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return showTenths ? "0:00.0" : "0:00";
  }
  const mins = Math.floor(seconds / 60);
  const secs = seconds - mins * 60;
  if (showTenths) {
    const whole = Math.floor(secs);
    const tenths = Math.floor((secs - whole) * 10);
    return `${mins}:${String(whole).padStart(2, "0")}.${tenths}`;
  }
  const whole = Math.floor(secs);
  return `${mins}:${String(whole).padStart(2, "0")}`;
}

export function computeNextProgressiveSpeed(
  currentSpeed: number,
  stepPct: number,
  targetSpeed: number
): number {
  if (stepPct <= 0 || currentSpeed >= targetSpeed) {
    return clampSpeed(currentSpeed);
  }
  return clampSpeed(Math.min(targetSpeed, currentSpeed + stepPct));
}

export function sanitizeFilenameBase(name: string): string {
  const withoutExt = name.replace(/\.[^/.]+$/, "");
  const cleaned = withoutExt
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  return cleaned || "audio_guitarra";
}

export function buildExportFilename(
  originalName: string,
  speedPct: number,
  semitones: number,
  cents: number,
  isLoop: boolean
): string {
  const base = sanitizeFilenameBase(originalName);
  const parts: string[] = [base, `${Math.round(speedPct)}pct`];
  if (semitones !== 0) {
    parts.push(`${semitones > 0 ? "+" : ""}${semitones}st`);
  }
  if (cents !== 0) {
    parts.push(`${cents > 0 ? "+" : ""}${cents}c`);
  }
  if (isLoop) {
    parts.push("bucle");
  }
  return `${parts.join("_")}.wav`;
}
