import React, { useState } from "react";
import {
  Repeat,
  Trash2,
  TrendingUp,
  Bookmark,
  Plus,
  Minus,
  X,
} from "lucide-react";
import {
  formatTime,
  MARKER_PRESETS,
  type SectionMarker,
} from "../audio/math";

interface LoopMarkersPanelProps {
  duration: number;
  currentTime: number;
  loopA: number | null;
  loopB: number | null;
  loopEnabled: boolean;
  progressiveEnabled: boolean;
  progressiveStep: number;
  progressiveEvery: number;
  progressiveTarget: number;
  loopCounter: number;
  markers: SectionMarker[];
  onSetA: () => void;
  onSetB: () => void;
  onNudgeA: (delta: number) => void;
  onNudgeB: (delta: number) => void;
  onToggleLoop: () => void;
  onClearLoop: () => void;
  onProgressiveEnabledChange: (v: boolean) => void;
  onProgressiveStepChange: (v: number) => void;
  onProgressiveEveryChange: (v: number) => void;
  onProgressiveTargetChange: (v: number) => void;
  onAddMarker: (label: string) => void;
  onRenameMarker: (id: string, label: string) => void;
  onDeleteMarker: (id: string) => void;
  onJumpToMarker: (timeSec: number) => void;
}

export const LoopMarkersPanel: React.FC<LoopMarkersPanelProps> = ({
  duration,
  currentTime,
  loopA,
  loopB,
  loopEnabled,
  progressiveEnabled,
  progressiveStep,
  progressiveEvery,
  progressiveTarget,
  loopCounter,
  markers,
  onSetA,
  onSetB,
  onNudgeA,
  onNudgeB,
  onToggleLoop,
  onClearLoop,
  onProgressiveEnabledChange,
  onProgressiveStepChange,
  onProgressiveEveryChange,
  onProgressiveTargetChange,
  onAddMarker,
  onRenameMarker,
  onDeleteMarker,
  onJumpToMarker,
}) => {
  const [newLabel, setNewLabel] = useState("Solo");
  const hasValidLoop = loopA !== null && loopB !== null && loopB > loopA + 0.05;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* A-B LOOP CARD */}
      <section className="pedal-card rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Repeat className="h-5 w-5 text-amber-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
              Bucle A-B
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLoop}
              disabled={!hasValidLoop}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition active:scale-95 disabled:opacity-40 ${
                loopEnabled && hasValidLoop
                  ? "bg-amber-500 text-zinc-950 shadow shadow-amber-500/20"
                  : "border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-amber-500/50"
              }`}
            >
              {loopEnabled && hasValidLoop ? "Bucle ACTIVO" : "Activar bucle"}
            </button>
            {(loopA !== null || loopB !== null) && (
              <button
                type="button"
                onClick={onClearLoop}
                title="Limpiar bucle A-B"
                className="rounded-lg border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-400 hover:border-red-500/50 hover:text-red-400"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Set A / Set B + Nudge */}
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={onSetA}
                className="shrink-0 whitespace-nowrap rounded-lg bg-amber-500/15 px-2 py-1.5 text-xs font-bold text-amber-300 ring-1 ring-amber-500/40 transition hover:bg-amber-500/25 active:scale-95"
              >
                Marcar A
              </button>
              <span className="whitespace-nowrap font-mono text-xs font-semibold text-zinc-200 sm:text-sm">
                {loopA !== null ? formatTime(loopA, true) : "--:--.-"}
              </span>
            </div>
            <div className="mt-2.5 flex items-center gap-1.5">
              <button
                type="button"
                disabled={loopA === null}
                onClick={() => onNudgeA(-0.1)}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 py-1.5 font-mono text-[11px] text-zinc-300 hover:border-zinc-500 disabled:opacity-40"
              >
                <Minus className="h-3 w-3" /> 0.1s
              </button>
              <button
                type="button"
                disabled={loopA === null}
                onClick={() => onNudgeA(0.1)}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 py-1.5 font-mono text-[11px] text-zinc-300 hover:border-zinc-500 disabled:opacity-40"
              >
                <Plus className="h-3 w-3" /> 0.1s
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={onSetB}
                className="shrink-0 whitespace-nowrap rounded-lg bg-amber-500/15 px-2 py-1.5 text-xs font-bold text-amber-300 ring-1 ring-amber-500/40 transition hover:bg-amber-500/25 active:scale-95"
              >
                Marcar B
              </button>
              <span className="whitespace-nowrap font-mono text-xs font-semibold text-zinc-200 sm:text-sm">
                {loopB !== null ? formatTime(loopB, true) : "--:--.-"}
              </span>
            </div>
            <div className="mt-2.5 flex items-center gap-1.5">
              <button
                type="button"
                disabled={loopB === null}
                onClick={() => onNudgeB(-0.1)}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 py-1.5 font-mono text-[11px] text-zinc-300 hover:border-zinc-500 disabled:opacity-40"
              >
                <Minus className="h-3 w-3" /> 0.1s
              </button>
              <button
                type="button"
                disabled={loopB === null}
                onClick={() => onNudgeB(0.1)}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-950 py-1.5 font-mono text-[11px] text-zinc-300 hover:border-zinc-500 disabled:opacity-40"
              >
                <Plus className="h-3 w-3" /> 0.1s
              </button>
            </div>
          </div>
        </div>

        {/* Progressive Speed-Up */}
        <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
          <div className="flex items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-zinc-200">
              <input
                type="checkbox"
                checked={progressiveEnabled}
                onChange={(e) => onProgressiveEnabledChange(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-600 bg-zinc-800 accent-amber-500"
              />
              <TrendingUp className="h-4 w-4 text-amber-400" />
              <span>Aceleración progresiva</span>
            </label>
            {progressiveEnabled && loopEnabled && (
              <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                Vuelta {loopCounter + 1}
              </span>
            )}
          </div>

          {progressiveEnabled && (
            <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
              <div>
                <span className="block text-[11px] text-zinc-400">Subir</span>
                <select
                  value={progressiveStep}
                  onChange={(e) =>
                    onProgressiveStepChange(parseInt(e.target.value, 10))
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 font-mono text-zinc-200"
                >
                  {[2, 5, 10, 15].map((s) => (
                    <option key={s} value={s}>
                      +{s}%
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <span className="block text-[11px] text-zinc-400">
                  Cada vueltas
                </span>
                <select
                  value={progressiveEvery}
                  onChange={(e) =>
                    onProgressiveEveryChange(parseInt(e.target.value, 10))
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 font-mono text-zinc-200"
                >
                  {[1, 2, 3, 4, 6, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "vuelta" : "vueltas"}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <span className="block text-[11px] text-zinc-400">Hasta</span>
                <select
                  value={progressiveTarget}
                  onChange={(e) =>
                    onProgressiveTargetChange(parseInt(e.target.value, 10))
                  }
                  className="mt-1 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 font-mono text-zinc-200"
                >
                  {[80, 90, 100, 110, 125, 150].map((t) => (
                    <option key={t} value={t}>
                      {t}%
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {duration > 0 && hasValidLoop && (
          <p className="mt-2 text-[11px] text-zinc-500">
            Duración del bucle:{" "}
            <span className="font-mono text-zinc-300">
              {formatTime(loopB! - loopA!, true)}
            </span>
          </p>
        )}
      </section>

      {/* SECTION MARKERS CARD */}
      <section className="pedal-card rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bookmark className="h-5 w-5 text-sky-400" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
              Marcadores de secciones
            </h2>
          </div>
          <span className="font-mono text-xs text-zinc-400">
            Posición: {formatTime(currentTime, true)}
          </span>
        </div>

        {/* Preset quick chips */}
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {MARKER_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setNewLabel(preset);
                onAddMarker(preset);
              }}
              className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-300 transition hover:bg-sky-500/20 active:scale-95"
            >
              + {preset}
            </button>
          ))}
        </div>

        {/* Custom marker input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = newLabel.trim() || "Sección";
            onAddMarker(trimmed);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={newLabel}
            onChange={(e) => setNewLabel(e.target.value)}
            placeholder="Nombre del marcador..."
            maxLength={32}
            className="flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:border-sky-400 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1 rounded-xl bg-sky-500 px-3.5 py-2 text-xs font-bold text-zinc-950 transition hover:bg-sky-400 active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Añadir aquí</span>
          </button>
        </form>

        {/* Markers list */}
        <div className="mt-3 max-h-44 space-y-1.5 overflow-y-auto pr-1">
          {markers.length === 0 ? (
            <p className="rounded-xl border border-dashed border-zinc-800 py-5 text-center text-xs text-zinc-500">
              Aún no hay marcadores. Añade uno en el punto actual para saltar rápido a cualquier parte.
            </p>
          ) : (
            markers.map((m) => (
              <div
                key={m.id}
                className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/70 px-2.5 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => onJumpToMarker(m.time)}
                  className="rounded-md bg-sky-500/15 px-2 py-1 font-mono text-xs font-semibold text-sky-300 hover:bg-sky-500/25"
                  title="Saltar a este marcador"
                >
                  {formatTime(m.time, true)}
                </button>
                <input
                  type="text"
                  value={m.label}
                  onChange={(e) => onRenameMarker(m.id, e.target.value)}
                  maxLength={32}
                  aria-label="Etiqueta del marcador"
                  className="min-w-0 flex-1 bg-transparent text-xs font-medium text-zinc-200 focus:border-b focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => onDeleteMarker(m.id)}
                  title="Eliminar marcador"
                  className="rounded-md p-1 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
};
