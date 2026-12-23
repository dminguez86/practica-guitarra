import React, { useState } from "react";
import {
  Wand2,
  Cpu,
  X,
  RotateCcw,
  Loader2,
  Layers,
  Zap,
  AlertTriangle,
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
  type BackendPreference,
  type InferenceBackend,
  type SeparationProgress,
} from "../audio/stemSeparator";
import {
  QUICK_PRESETS,
  type QuickMixerState,
  type QuickPresetId,
} from "../audio/quickSeparator";
import { formatTime } from "../audio/math";

export type SeparatorMode = "quick" | "ai";

interface StemSeparatorPanelProps {
  isMobile: boolean;
  isNearMono: boolean;
  mode: SeparatorMode;
  onModeChange: (mode: SeparatorMode) => void;
  // Quick mode props
  quickState: QuickMixerState;
  activeQuickPreset: QuickPresetId | null;
  onApplyQuickPreset: (presetId: QuickPresetId) => void;
  onQuickVocalVolume: (vol: number) => void;
  onQuickGuitarVolume: (vol: number) => void;
  onQuickToggleVocalMute: () => void;
  onQuickToggleVocalSolo: () => void;
  onQuickToggleGuitarMute: () => void;
  onQuickToggleGuitarSolo: () => void;
  // AI mode props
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
  backendPreference: BackendPreference;
  onBackendPreferenceChange: (pref: BackendPreference) => void;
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
  isMobile,
  isNearMono,
  mode,
  onModeChange,
  quickState,
  activeQuickPreset,
  onApplyQuickPreset,
  onQuickVocalVolume,
  onQuickGuitarVolume,
  onQuickToggleVocalMute,
  onQuickToggleVocalSolo,
  onQuickToggleGuitarMute,
  onQuickToggleGuitarSolo,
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
  backendPreference,
  onBackendPreferenceChange,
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
  const [confirmLongMobile, setConfirmLongMobile] = useState(false);
  const anyAiSolo = STEM_DISPLAY_LIST.some((s) => mixerState[s.id].solo);
  const isLongOnMobile = isMobile && duration > 60;

  return (
    <section className="pedal-card rounded-2xl p-4 sm:p-5">
      {/* Header + Mode Switcher */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wand2 className="h-5 w-5 text-amber-400" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
            Separar guitarra y voz
          </h2>
        </div>

        {/* Mode Tabs */}
        <div className="inline-flex rounded-xl border border-zinc-700/90 bg-zinc-950 p-1">
          <button
            type="button"
            onClick={() => onModeChange("quick")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              mode === "quick"
                ? "bg-amber-500 text-zinc-950 shadow"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            <span>Modo rápido (al instante)</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange("ai")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
              mode === "ai"
                ? "bg-amber-500 text-zinc-950 shadow"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Modo IA (6 pistas)</span>
          </button>
        </div>
      </div>

      {/* ==================== QUICK MODE (INSTANT, ZERO-CRASH) ==================== */}
      {mode === "quick" && (
        <div>
          {isNearMono && (
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <strong>Audio mono detectado (L = R):</strong> el Modo rápido necesita audio estéreo para cancelar la voz del centro, por lo que no puede separar guitarra y voz en este archivo.{" "}
                <button
                  type="button"
                  onClick={() => onModeChange("ai")}
                  className="font-bold text-amber-300 underline hover:text-amber-100"
                >
                  Usar Modo IA (6 pistas)
                </button>{" "}
                (funciona incluso en grabaciones mono).
              </div>
            </div>
          )}
          <p className="mb-3 text-xs text-zinc-400">
            Procesado instantáneo sin descargas ni consumo extra de memoria (ideal para canciones largas en el móvil). Separa la <strong className="text-zinc-200">voz central</strong> de las <strong className="text-zinc-200">guitarras e instrumentos estéreo</strong> conservando los graves.
          </p>

          {/* Quick 1-tap Presets */}
          <div className="mb-4 flex flex-wrap gap-1.5">
            {QUICK_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={preset.description}
                onClick={() => onApplyQuickPreset(preset.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition active:scale-95 ${
                  activeQuickPreset === preset.id
                    ? "bg-amber-500 text-zinc-950 shadow shadow-amber-500/20"
                    : "border border-zinc-700/80 bg-zinc-900/90 text-zinc-200 hover:border-amber-500/50 hover:text-amber-300"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* 2 Clean Sliders: Voz (Centro) & Guitarra / Estéreo */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* Voz (Centro) */}
            <div
              className={`rounded-xl border px-3.5 py-3 transition ${
                quickState.vocalMuted ||
                (quickState.guitarSolo && !quickState.vocalSolo) ||
                quickState.vocalVolume === 0
                  ? "border-zinc-800/80 bg-zinc-950/60 opacity-65"
                  : "border-zinc-700/80 bg-zinc-900/80"
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-zinc-100">
                    Voz (Centro / Mid)
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="mr-1 font-mono text-[11px] text-zinc-400">
                    {Math.round(quickState.vocalVolume * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={onQuickToggleVocalMute}
                    title="Quitar / silenciar voz"
                    className={`flex h-7 w-7 items-center justify-center rounded-md font-mono text-xs font-black transition active:scale-95 ${
                      quickState.vocalMuted
                        ? "bg-red-500 text-zinc-950"
                        : "border border-zinc-700 bg-zinc-950 text-zinc-400 hover:border-red-400 hover:text-red-300"
                    }`}
                  >
                    M
                  </button>
                  <button
                    type="button"
                    onClick={onQuickToggleVocalSolo}
                    title="Solo voz"
                    className={`flex h-7 w-7 items-center justify-center rounded-md font-mono text-xs font-black transition active:scale-95 ${
                      quickState.vocalSolo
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
                value={quickState.vocalVolume}
                onChange={(e) => onQuickVocalVolume(parseFloat(e.target.value))}
                className="studio-slider w-full"
                aria-label="Volumen de voz central"
              />
            </div>

            {/* Guitarra / Estéreo */}
            <div
              className={`rounded-xl border px-3.5 py-3 transition ${
                quickState.guitarMuted ||
                (quickState.vocalSolo && !quickState.guitarSolo) ||
                quickState.guitarVolume === 0
                  ? "border-zinc-800/80 bg-zinc-950/60 opacity-65"
                  : "border-zinc-700/80 bg-zinc-900/80"
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-zinc-100">
                    Guitarra / Estéreo (Side)
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="mr-1 font-mono text-[11px] text-zinc-400">
                    {Math.round(quickState.guitarVolume * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={onQuickToggleGuitarMute}
                    title="Quitar / silenciar guitarra"
                    className={`flex h-7 w-7 items-center justify-center rounded-md font-mono text-xs font-black transition active:scale-95 ${
                      quickState.guitarMuted
                        ? "bg-red-500 text-zinc-950"
                        : "border border-zinc-700 bg-zinc-950 text-zinc-400 hover:border-red-400 hover:text-red-300"
                    }`}
                  >
                    M
                  </button>
                  <button
                    type="button"
                    onClick={onQuickToggleGuitarSolo}
                    title="Solo guitarra"
                    className={`flex h-7 w-7 items-center justify-center rounded-md font-mono text-xs font-black transition active:scale-95 ${
                      quickState.guitarSolo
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
                value={quickState.guitarVolume}
                onChange={(e) => onQuickGuitarVolume(parseFloat(e.target.value))}
                className="studio-slider w-full"
                aria-label="Volumen de guitarra e instrumentos estéreo"
              />
            </div>
          </div>

          <p className="mt-2.5 text-[11px] text-zinc-500">
            Funciona al momento con velocidad, tono, bucle A-B, EQ y exportación WAV. Para separación más limpia de 6 pistas, cambia a <strong className="text-zinc-300">Modo IA (6 pistas)</strong>.
          </p>
        </div>
      )}

      {/* ==================== AI MODE (6-STEM HTDEMUCS) ==================== */}
      {mode === "ai" && (
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-zinc-400">
              Modelo <strong className="text-zinc-200">{STEM_MODEL_NAME}</strong> (~{STEM_MODEL_SIZE_MB} MB, caché local). Separa guitarra, voz, bajo, batería, piano y otros.
            </p>

            {/* Motor selector pill: Auto / WASM / WebGPU */}
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                <Cpu className="h-3.5 w-3.5 text-amber-400" />
                Motor:
              </span>
              <div className="inline-flex rounded-lg border border-zinc-700 bg-zinc-950 p-0.5 text-[11px] font-semibold">
                {(["auto", "wasm", "webgpu"] as BackendPreference[]).map((pref) => (
                  <button
                    key={pref}
                    type="button"
                    disabled={isSeparating}
                    onClick={() => onBackendPreferenceChange(pref)}
                    className={`rounded-md px-2 py-0.5 uppercase transition ${
                      backendPreference === pref
                        ? "bg-amber-500 text-zinc-950"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {pref}
                  </button>
                ))}
              </div>
              {backend && (
                <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                  {backend.toUpperCase()}
                </span>
              )}
            </div>
          </div>

          {/* Mobile Long Track Guard */}
          {isLongOnMobile && !isSeparating && (
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <strong>Aviso en móvil ({formatTime(duration)}):</strong> separar una canción entera con IA en el navegador del móvil puede superar la memoria RAM de la pestaña. Usa{" "}
                <strong>Separar bucle A-B</strong> (15–30 s) o el{" "}
                <button
                  type="button"
                  onClick={() => onModeChange("quick")}
                  className="underline font-bold text-amber-300 hover:text-amber-100"
                >
                  Modo rápido (al instante)
                </button>
                .
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isSeparating || !hasValidLoop}
              onClick={onSeparateLoop}
              title={
                hasValidLoop
                  ? "Recomendado en móvil: separa solo el fragmento del bucle A-B"
                  : "Marca los puntos A y B en la onda para habilitar esta opción"
              }
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-zinc-950 shadow-md shadow-amber-500/20 transition hover:bg-amber-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSeparating ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Wand2 className="h-4 w-4" />
              )}
              <span>
                Separar bucle A-B
                {hasValidLoop && loopA !== null && loopB !== null
                  ? ` (${formatTime(loopB - loopA)})`
                  : " (marca A y B)"}
              </span>
            </button>

            <button
              type="button"
              disabled={isSeparating}
              onClick={() => {
                if (isLongOnMobile && !confirmLongMobile) {
                  setConfirmLongMobile(true);
                  return;
                }
                setConfirmLongMobile(false);
                onSeparateFull();
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20 active:scale-[0.98] disabled:opacity-50"
            >
              <Layers className="h-4 w-4" />
              <span>
                {confirmLongMobile
                  ? `Confirmar canción completa (${formatTime(duration)})`
                  : `Separar canción (${formatTime(duration)})`}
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
                <span>Volver al original</span>
              </button>
            )}
          </div>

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

          {/* 6-Stem AI Mixer */}
          {hasStems && (
            <div className="mt-4 border-t border-zinc-800 pt-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Mezclador IA (6 pistas)
                  {stemsAreLoopOnly && separatedRange
                    ? ` · Bucle ${formatTime(separatedRange.startTime, true)} – ${formatTime(separatedRange.endTime, true)}`
                    : " · Canción completa"}
                </span>
                <span className="text-[11px] text-zinc-400">
                  Integrado con velocidad, tono, EQ y exportación WAV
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
                    st.muted || (anyAiSolo && !st.solo) || st.volume === 0;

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
        </div>
      )}
    </section>
  );
};
