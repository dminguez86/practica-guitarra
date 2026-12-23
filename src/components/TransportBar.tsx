import React from "react";
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";

interface TransportBarProps {
  isPlaying: boolean;
  countInBeat: number | null;
  volume: number;
  onPlayPause: () => void;
  onStop: () => void;
  onSkip: (deltaSec: number) => void;
  onVolumeChange: (vol: number) => void;
}

export const TransportBar: React.FC<TransportBarProps> = ({
  isPlaying,
  countInBeat,
  volume,
  onPlayPause,
  onStop,
  onSkip,
  onVolumeChange,
}) => {
  return (
    <div className="pedal-card flex flex-wrap items-center justify-between gap-4 rounded-2xl px-4 py-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onStop}
          title="Detener y volver al inicio"
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-300 transition hover:border-zinc-500 hover:text-zinc-100 active:scale-95"
        >
          <Square className="h-4 w-4 fill-current" />
        </button>

        <button
          type="button"
          onClick={() => onSkip(-5)}
          title="Retroceder 5 segundos"
          className="flex h-11 items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-xs font-semibold text-zinc-300 transition hover:border-zinc-500 hover:text-zinc-100 active:scale-95"
        >
          <RotateCcw className="h-4 w-4" />
          <span>-5s</span>
        </button>

        <button
          type="button"
          onClick={onPlayPause}
          className="flex h-12 min-w-[126px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 text-sm font-bold text-zinc-950 shadow-lg shadow-amber-500/25 transition hover:bg-amber-400 active:scale-95"
        >
          {countInBeat !== null ? (
            <>
              <span className="inline-flex h-6 w-6 animate-pulse items-center justify-center rounded-full bg-zinc-950 text-xs font-black text-amber-400">
                {countInBeat}
              </span>
              <span>Cuenta...</span>
            </>
          ) : isPlaying ? (
            <>
              <Pause className="h-5 w-5 fill-current" />
              <span>Pausar</span>
            </>
          ) : (
            <>
              <Play className="h-5 w-5 fill-current" />
              <span>Reproducir</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onSkip(5)}
          title="Avanzar 5 segundos"
          className="flex h-11 items-center gap-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 text-xs font-semibold text-zinc-300 transition hover:border-zinc-500 hover:text-zinc-100 active:scale-95"
        >
          <span>+5s</span>
          <RotateCw className="h-4 w-4" />
        </button>
      </div>

      <div className="flex min-w-[160px] flex-1 items-center justify-end gap-2.5 sm:max-w-[220px]">
        <button
          type="button"
          onClick={() => onVolumeChange(volume > 0 ? 0 : 0.9)}
          className="text-zinc-400 hover:text-amber-400"
          title={volume > 0 ? "Silenciar" : "Activar sonido"}
        >
          {volume === 0 ? (
            <VolumeX className="h-5 w-5 text-red-400" />
          ) : (
            <Volume2 className="h-5 w-5" />
          )}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
          className="studio-slider w-full"
          aria-label="Volumen general"
        />
        <span className="w-9 text-right font-mono text-xs text-zinc-400">
          {Math.round(volume * 100)}%
        </span>
      </div>
    </div>
  );
};
