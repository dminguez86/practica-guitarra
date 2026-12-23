import React, { useRef } from "react";
import { Timer, Minus, Plus, Hand, Volume2 } from "lucide-react";
import { getBeatsPerBar, type TimeSignature } from "../audio/math";

interface MetronomePanelProps {
  isRunning: boolean;
  bpm: number;
  timeSignature: TimeSignature;
  volume: number;
  activeBeat: number | null;
  countInBars: number;
  onToggle: () => void;
  onBpmChange: (bpm: number) => void;
  onTimeSignatureChange: (sig: TimeSignature) => void;
  onVolumeChange: (vol: number) => void;
  onCountInBarsChange: (bars: number) => void;
}

const TIME_SIGNATURES: TimeSignature[] = ["4/4", "3/4", "6/8"];

export const MetronomePanel: React.FC<MetronomePanelProps> = ({
  isRunning,
  bpm,
  timeSignature,
  volume,
  activeBeat,
  countInBars,
  onToggle,
  onBpmChange,
  onTimeSignatureChange,
  onVolumeChange,
  onCountInBarsChange,
}) => {
  const tapTimesRef = useRef<number[]>([]);
  const beatsPerBar = getBeatsPerBar(timeSignature);

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    tapTimesRef.current = recent.slice(-6);

    if (recent.length >= 2) {
      let sum = 0;
      for (let i = 1; i < recent.length; i++) {
        sum += recent[i] - recent[i - 1];
      }
      const avgMs = sum / (recent.length - 1);
      const calcBpm = Math.round(60000 / avgMs);
      onBpmChange(Math.max(40, Math.min(240, calcBpm)));
    }
  };

  return (
    <section className="pedal-card rounded-2xl p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Timer className="h-5 w-5 text-amber-400" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
            Metrónomo y cuenta atrás
          </h2>
        </div>

        <button
          type="button"
          onClick={onToggle}
          className={`rounded-xl px-4 py-1.5 text-xs font-bold transition active:scale-95 ${
            isRunning
              ? "bg-amber-500 text-zinc-950 shadow shadow-amber-500/25"
              : "border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-amber-500/50"
          }`}
        >
          {isRunning ? "Detener claqueta" : "Iniciar claqueta"}
        </button>
      </div>

      {/* Visual Beat LEDs */}
      <div className="mb-4 flex items-center justify-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-950/70 py-3">
        {Array.from({ length: beatsPerBar }).map((_, idx) => {
          const isLit = isRunning && activeBeat === idx;
          const isAccent = idx === 0 || (timeSignature === "6/8" && idx === 3);
          return (
            <div
              key={idx}
              className={`flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs font-bold transition-all ${
                isLit
                  ? isAccent
                    ? "scale-110 bg-amber-400 text-zinc-950 shadow-lg shadow-amber-400/50"
                    : "scale-105 bg-emerald-400 text-zinc-950 shadow-md shadow-emerald-400/40"
                  : isAccent
                  ? "border border-amber-500/40 bg-zinc-900 text-amber-400/70"
                  : "border border-zinc-700 bg-zinc-900 text-zinc-500"
              }`}
            >
              {idx + 1}
            </div>
          );
        })}
      </div>

      {/* BPM Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onBpmChange(Math.max(40, bpm - 1))}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500 active:scale-95"
            aria-label="Bajar 1 BPM"
          >
            <Minus className="h-4 w-4" />
          </button>
          <div className="min-w-[84px] rounded-lg bg-zinc-950 px-3 py-1.5 text-center ring-1 ring-zinc-800">
            <span className="font-mono text-lg font-bold text-amber-400">
              {bpm}
            </span>
            <span className="ml-1 text-[11px] text-zinc-400">BPM</span>
          </div>
          <button
            type="button"
            onClick={() => onBpmChange(Math.min(240, bpm + 1))}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500 active:scale-95"
            aria-label="Subir 1 BPM"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleTapTempo}
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20 active:scale-95"
        >
          <Hand className="h-4 w-4" />
          <span>Tap Tempo</span>
        </button>
      </div>

      <input
        type="range"
        min={40}
        max={240}
        step={1}
        value={bpm}
        onChange={(e) => onBpmChange(parseInt(e.target.value, 10))}
        className="studio-slider mt-3 w-full"
        aria-label="Tempo BPM"
      />

      {/* Time signature + Volume */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <span className="mb-1.5 block text-xs text-zinc-400">Compás</span>
          <div className="flex gap-1.5">
            {TIME_SIGNATURES.map((sig) => (
              <button
                key={sig}
                type="button"
                onClick={() => onTimeSignatureChange(sig)}
                className={`flex-1 rounded-lg py-1.5 font-mono text-xs font-bold transition ${
                  timeSignature === sig
                    ? "bg-amber-500 text-zinc-950"
                    : "border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
                }`}
              >
                {sig}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-xs text-zinc-400">
            <span className="flex items-center gap-1">
              <Volume2 className="h-3.5 w-3.5" /> Volumen claqueta
            </span>
            <span className="font-mono text-zinc-300">
              {Math.round(volume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
            className="studio-slider w-full"
            aria-label="Volumen del metrónomo"
          />
        </div>
      </div>

      {/* Count-in selector */}
      <div className="mt-4 border-t border-zinc-800 pt-3">
        <span className="mb-1.5 block text-xs text-zinc-400">
          Cuenta atrás antes de reproducir o repetir el bucle
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { bars: 0, label: "Sin cuenta" },
            { bars: 1, label: "1 compás" },
            { bars: 2, label: "2 compases" },
          ].map((opt) => (
            <button
              key={opt.bars}
              type="button"
              onClick={() => onCountInBarsChange(opt.bars)}
              className={`rounded-lg py-2 text-xs font-semibold transition active:scale-95 ${
                countInBars === opt.bars
                  ? "bg-amber-500 text-zinc-950"
                  : "border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-amber-500/50"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
