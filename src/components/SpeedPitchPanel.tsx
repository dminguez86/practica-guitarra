import React from "react";
import { Gauge, Music2, RotateCcw } from "lucide-react";

interface SpeedPitchPanelProps {
  speedPct: number;
  semitones: number;
  cents: number;
  onSpeedChange: (pct: number) => void;
  onSemitonesChange: (st: number) => void;
  onCentsChange: (c: number) => void;
  onResetPitch: () => void;
}

const SPEED_PRESETS = [50, 75, 85, 100, 115];
const PITCH_QUICK = [-2, -1, 0, 1, 2];

export const SpeedPitchPanel: React.FC<SpeedPitchPanelProps> = ({
  speedPct,
  semitones,
  cents,
  onSpeedChange,
  onSemitonesChange,
  onCentsChange,
  onResetPitch,
}) => {
  const is432 = cents === -32;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* SPEED CARD */}
      <section className="pedal-card rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gauge className="h-5 w-5 text-amber-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
              Velocidad
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-zinc-900 px-2.5 py-1 font-mono text-lg font-bold text-amber-400 ring-1 ring-zinc-700">
              {speedPct}%
            </span>
            {speedPct !== 100 && (
              <button
                type="button"
                onClick={() => onSpeedChange(100)}
                title="Restablecer velocidad a 100 %"
                className="rounded-lg border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-400 hover:text-zinc-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <p className="mb-3 text-xs text-zinc-400">
          Cambia la velocidad (25 % – 150 %) sin alterar la afinación.
        </p>

        <input
          type="range"
          min={25}
          max={150}
          step={1}
          value={speedPct}
          onChange={(e) => onSpeedChange(parseInt(e.target.value, 10))}
          className="studio-slider w-full"
          aria-label="Velocidad de reproducción"
        />

        <div className="mt-2 flex justify-between font-mono text-[11px] text-zinc-500">
          <span>25%</span>
          <span>100%</span>
          <span>150%</span>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {SPEED_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onSpeedChange(preset)}
              className={`flex-1 rounded-xl px-2.5 py-2 font-mono text-xs font-semibold transition active:scale-95 ${
                speedPct === preset
                  ? "bg-amber-500 text-zinc-950 shadow shadow-amber-500/20"
                  : "border border-zinc-700/80 bg-zinc-900/90 text-zinc-300 hover:border-amber-500/50 hover:text-amber-300"
              }`}
            >
              {preset}%
            </button>
          ))}
        </div>
      </section>

      {/* PITCH CARD */}
      <section className="pedal-card rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Music2 className="h-5 w-5 text-amber-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
              Tono y afinación
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-zinc-900 px-2.5 py-1 font-mono text-sm font-bold text-amber-400 ring-1 ring-zinc-700">
              {semitones > 0 ? `+${semitones}` : semitones} st
              {cents !== 0 && (
                <span className="ml-1 text-xs text-zinc-300">
                  ({cents > 0 ? `+${cents}` : cents}c)
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={onResetPitch}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-500 hover:text-zinc-100"
              title="Restablecer tono y cents"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Semitones */}
        <div className="mb-1 flex items-center justify-between text-xs text-zinc-400">
          <span>Semitonos (-12 a +12)</span>
          <span className="font-mono text-zinc-300">
            {semitones === 0
              ? "Original"
              : semitones === -1
              ? "Medio tono abajo (Eb)"
              : semitones === -2
              ? "Un tono abajo (D)"
              : `${semitones > 0 ? "+" : ""}${semitones} semitonos`}
          </span>
        </div>
        <input
          type="range"
          min={-12}
          max={12}
          step={1}
          value={semitones}
          onChange={(e) => onSemitonesChange(parseInt(e.target.value, 10))}
          className="studio-slider w-full"
          aria-label="Semitonos"
        />

        <div className="mt-3 flex flex-wrap gap-1.5">
          {PITCH_QUICK.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => onSemitonesChange(st)}
              className={`flex-1 rounded-lg px-2 py-1.5 font-mono text-xs font-semibold transition active:scale-95 ${
                semitones === st
                  ? "bg-amber-500 text-zinc-950"
                  : "border border-zinc-700/80 bg-zinc-900/90 text-zinc-300 hover:border-amber-500/50"
              }`}
            >
              {st > 0 ? `+${st}` : st}
            </button>
          ))}
        </div>

        {/* Fine tuning in cents */}
        <div className="mt-4 border-t border-zinc-800 pt-3">
          <div className="mb-1 flex items-center justify-between text-xs">
            <span className="text-zinc-400">Ajuste fino (cents)</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onCentsChange(is432 ? 0 : -32)}
                className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold transition ${
                  is432
                    ? "bg-amber-500 text-zinc-950"
                    : "border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                }`}
              >
                432 Hz (-32c)
              </button>
              <span className="w-12 text-right font-mono text-zinc-300">
                {cents > 0 ? `+${cents}` : cents}c
              </span>
            </div>
          </div>
          <input
            type="range"
            min={-50}
            max={50}
            step={1}
            value={cents}
            onChange={(e) => onCentsChange(parseInt(e.target.value, 10))}
            className="studio-slider w-full"
            aria-label="Ajuste fino en cents"
          />
        </div>
      </section>
    </div>
  );
};
