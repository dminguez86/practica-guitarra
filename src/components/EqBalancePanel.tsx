import React from "react";
import { Sliders, Headphones, RotateCcw } from "lucide-react";
import { EQ_BANDS, EQ_PRESETS } from "../audio/math";

interface EqBalancePanelProps {
  eqGains: [number, number, number, number, number];
  activePresetId: string | null;
  balance: number;
  onEqBandChange: (index: number, gainDb: number) => void;
  onApplyPreset: (presetId: string) => void;
  onBalanceChange: (val: number) => void;
}

export const EqBalancePanel: React.FC<EqBalancePanelProps> = ({
  eqGains,
  activePresetId,
  balance,
  onEqBandChange,
  onApplyPreset,
  onBalanceChange,
}) => {
  const balanceLabel =
    Math.abs(balance) < 0.03
      ? "Centro"
      : balance < 0
      ? `Izq ${Math.round(Math.abs(balance) * 100)}%`
      : `Der ${Math.round(balance * 100)}%`;

  return (
    <section className="pedal-card rounded-2xl p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sliders className="h-5 w-5 text-amber-400" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
            Ecualizador 5 bandas y balance L/R
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            onApplyPreset("flat");
            onBalanceChange(0);
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-300 hover:border-zinc-500 hover:text-zinc-100"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Restablecer</span>
        </button>
      </div>

      {/* Presets */}
      <div className="mb-4 flex flex-wrap gap-1.5">
        {EQ_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            title={preset.description}
            onClick={() => onApplyPreset(preset.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
              activePresetId === preset.id
                ? "bg-amber-500 text-zinc-950 shadow shadow-amber-500/20"
                : "border border-zinc-700/80 bg-zinc-900/90 text-zinc-300 hover:border-amber-500/50 hover:text-amber-300"
            }`}
          >
            {preset.name}
          </button>
        ))}
      </div>

      {/* 5-band sliders */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
        {EQ_BANDS.map((band, i) => {
          const val = eqGains[i];
          return (
            <div
              key={band.id}
              className="flex flex-row items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2.5 sm:flex-col sm:py-3"
            >
              <span className="w-14 text-xs font-semibold text-zinc-300 sm:w-auto sm:text-center">
                {band.label}
              </span>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={val}
                onChange={(e) => onEqBandChange(i, parseFloat(e.target.value))}
                className="studio-slider flex-1 sm:w-full"
                aria-label={`Ecualizador ${band.label}`}
              />
              <span
                className={`w-14 text-right font-mono text-xs font-semibold sm:w-auto sm:text-center ${
                  val === 0
                    ? "text-zinc-400"
                    : val > 0
                    ? "text-amber-400"
                    : "text-sky-400"
                }`}
              >
                {val > 0 ? `+${val}` : val} dB
              </span>
            </div>
          );
        })}
      </div>

      {/* True Dual-Channel Stereo Balance */}
      <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
            <Headphones className="h-4 w-4 text-amber-400" />
            <span>Balance estéreo (aislar canal L / R)</span>
          </div>
          <span className="font-mono text-xs font-bold text-amber-400">
            {balanceLabel}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onBalanceChange(-1)}
            className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold transition ${
              balance <= -0.95
                ? "bg-amber-500 text-zinc-950"
                : "border border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-amber-500/50"
            }`}
          >
            Solo L
          </button>

          <input
            type="range"
            min={-1}
            max={1}
            step={0.05}
            value={balance}
            onChange={(e) => onBalanceChange(parseFloat(e.target.value))}
            className="studio-slider flex-1"
            aria-label="Balance izquierda derecha"
          />

          <button
            type="button"
            onClick={() => onBalanceChange(0)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              Math.abs(balance) < 0.03
                ? "bg-zinc-700 text-zinc-100"
                : "border border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-zinc-500"
            }`}
          >
            Centro
          </button>

          <button
            type="button"
            onClick={() => onBalanceChange(1)}
            className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold transition ${
              balance >= 0.95
                ? "bg-amber-500 text-zinc-950"
                : "border border-zinc-700 bg-zinc-950 text-zinc-300 hover:border-amber-500/50"
            }`}
          >
            Solo R
          </button>
        </div>
      </div>
    </section>
  );
};
