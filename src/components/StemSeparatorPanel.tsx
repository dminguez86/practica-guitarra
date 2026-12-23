import React from "react";
import {
  Wand2,
  Cpu,
  X,
  RotateCcw,
  Loader2,
  Layers,
  Info,
} from "lucide-react";
import {
  STEM_DISPLAY_LIST,
  STEM_PRESETS,
  type StemId,
  type StemMixerState,
  type StemPresetId,
} from "../audio/stemMixer";
import {
  STEM_MODEL_NAME,
  STEM_MODEL_SIZE_MB,
  type InferenceBackend,
  type SeparationProgress,
} from "../audio/stemSeparator";
import { formatTime } from "../audio/math";

interface StemSeparatorPanelProps {
  hasValidLoop: boolean;
  loopA: number | null;
  loopB: number | null;
  duration: number;
  isSeparating: boolean;
  progress: SeparationProgress | null;
  error: string | null;
  hasStems: boolean;
  stemsAreLoopOnly: boolean;
  separatedRange: { startTime: number; endTime: number } | null;
  backend: InferenceBackend | null;
  mixerState: StemMixerState;
  activePreset: StemPresetId | null;
  onSeparateFull: () => void;
  onSeparateLoop: () => void;
  onCancel: () => void;
  onClearStems: () => void;
  onApplyPreset: (presetId: StemPresetId) => void;
  onStemVolumeChange: (id: StemId, volume: number) => void;
  onToggleMute: (id: StemId) => void;
  onToggleSolo: (id: StemId) => void;
}

export const StemSeparatorPanel: React.FC<StemSeparatorPanelProps> = ({
  hasValidLoop,
  loopA,
  loopB,
  duration,
  isSeparating,
  progress,
  error,
  hasStems,
  stemsAreLoopOnly,
  separatedRange,
  backend,
  mixerState,
  activePreset,
  onSeparateFull,
  onSeparateLoop,
  onCancel,
  onClearStems,
  onApplyPreset,
  onStemVolumeChange,
  onToggleMute,
  onToggleSolo,
}) => {
  const anySolo = STEM_DISPLAY_LIST.some((s) => mixerState[s.id].solo);

  return (
    <section className="pedal-card rounded-2xl p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wand2 className="h-5 w-5 text-amber-400" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
            Separador de pistas (IA en local)
          </h2>
        </div>

        <div className="flex items-center gap-2">
          {backend && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
              <Cpu className="h-3 w-3" />
              {backend === "webgpu" ? "WebGPU" : "WASM"}
            </span>
          )}
          <span className="rounded-lg border border-zinc-700/80 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-400">
            {STEM_MODEL_NAME} · 6 pistas
          </span>
        </div>
      </div>

      <p className="mb-3 text-xs text-zinc-400">
        Separa <strong className="text-zinc-200">guitarra, voz, bajo, batería, piano y otros</strong> directamente en tu navegador (gratis, sin servidores). La primera vez descarga ~{STEM_MODEL_SIZE_MB} MB y queda guardado en caché.
      </p>

      {/* Action Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          disabled={isSeparating}
          onClick={onSeparateFull}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-zinc-950 shadow-md shadow-amber-500/20 transition hover:bg-amber-400 active:scale-[0.98] disabled:opacity-50"
        >
          {isSeparating ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Layers className="h-4 w-4" />
          )}
          <span>Separar canción ({formatTime(duration)})</span>
        </button>

        <button
          type="button"
          disabled={isSeparating || !hasValidLoop}
          onClick={onSeparateLoop}
          title={
            hasValidLoop
              ? "Ideal para móvil: separa solo el fragmento del bucle A-B mucho más rápido"
              : "Marca los puntos A y B en la onda para habilitar esta opción"
          }
          className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Wand2 className="h-4 w-4" />
          <span>
            Separar bucle A-B
            {hasValidLoop && loopA !== null && loopB !== null
              ? ` (${formatTime(loopB - loopA)})`
              : ""}
          </span>
        </button>

        {isSeparating && (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs font-bold text-red-300 transition hover:bg-red-500/20"
          >
            <X className="h-4 w-4" />
            <span>Cancelar</span>
          </button>
        )}

        {hasStems && !isSeparating && (
          <button
            type="button"
            onClick={onClearStems}
            className="ml-auto inline-flex items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-500 hover:text-zinc-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Volver al audio original</span>
          </button>
        )}
      </div>

      {!hasStems && !isSeparating && duration > 45 && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-zinc-800 bg-zinc-900/50 px-3 py-2 text-[11px] text-zinc-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span>
            Consejo para móvil: en canciones largas, marca un <strong className="text-zinc-200">bucle A-B</strong> (por ejemplo un solo de 15–30 s) y pulsa <strong className="text-zinc-200">Separar bucle A-B</strong> para obtenerlo en segundos y usar menos memoria.
          </span>
        </div>
      )}

      {/* Progress Bar */}
      {isSeparating && progress && (
        <div className="mt-4 rounded-xl border border-amber-500/30 bg-zinc-950/80 p-3">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-zinc-200">{progress.message}</span>
            <span className="font-mono font-bold text-amber-400">
              {progress.percent}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-200"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      )}

      {error && (
        <div className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Stem Mixer */}
      {hasStems && (
        <div className="mt-4 border-t border-zinc-800 pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Mezclador de pistas
              {stemsAreLoopOnly && separatedRange
                ? ` · Bucle ${formatTime(separatedRange.startTime, true)} – ${formatTime(separatedRange.endTime, true)}`
                : " · Canción completa"}
            </span>
            <span className="text-[11px] text-zinc-400">
              Los cambios se aplican a velocidad, tono, EQ y exportación WAV
            </span>
          </div>

          {/* 1-tap Presets */}
          <div className="mb-4 flex flex-wrap gap-1.5">
            {STEM_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={preset.description}
                onClick={() => onApplyPreset(preset.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                  activePreset === preset.id
                    ? "bg-amber-500 text-zinc-950 shadow shadow-amber-500/20"
                    : "border border-zinc-700/80 bg-zinc-900/90 text-zinc-200 hover:border-amber-500/50 hover:text-amber-300"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Per-stem sliders + M / S */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {STEM_DISPLAY_LIST.map((stem) => {
              const st = mixerState[stem.id];
              const isSilenced =
                st.muted || (anySolo && !st.solo) || st.volume === 0;

              return (
                <div
                  key={stem.id}
                  className={`rounded-xl border px-3 py-2.5 transition ${
                    isSilenced
                      ? "border-zinc-800/80 bg-zinc-950/60 opacity-65"
                      : "border-zinc-700/80 bg-zinc-900/80"
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-zinc-100">
                      {stem.label}
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="mr-1 font-mono text-[11px] text-zinc-400">
                        {Math.round(st.volume * 100)}%
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleMute(stem.id)}
                        title={`Silenciar ${stem.label}`}
                        className={`flex h-7 w-7 items-center justify-center rounded-md font-mono text-xs font-black transition active:scale-95 ${
                          st.muted
                            ? "bg-red-500 text-zinc-950"
                            : "border border-zinc-700 bg-zinc-950 text-zinc-400 hover:border-red-400 hover:text-red-300"
                        }`}
                      >
                        M
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSolo(stem.id)}
                        title={`Solo ${stem.label}`}
                        className={`flex h-7 w-7 items-center justify-center rounded-md font-mono text-xs font-black transition active:scale-95 ${
                          st.solo
                            ? "bg-amber-400 text-zinc-950"
                            : "border border-zinc-700 bg-zinc-950 text-zinc-400 hover:border-amber-400 hover:text-amber-300"
                        }`}
                      >
                        S
                      </button>
                    </div>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={st.volume}
                    onChange={(e) =>
                      onStemVolumeChange(stem.id, parseFloat(e.target.value))
                    }
                    className="studio-slider w-full"
                    aria-label={`Volumen de ${stem.label}`}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
