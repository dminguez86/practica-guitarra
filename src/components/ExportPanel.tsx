import React from "react";
import { Download, Loader2, CheckCircle2 } from "lucide-react";
import { buildExportFilename } from "../audio/math";

interface ExportPanelProps {
  fileName: string;
  speedPct: number;
  semitones: number;
  cents: number;
  hasValidLoop: boolean;
  isExporting: boolean;
  exportProgress: number;
  exportError: string | null;
  lastExportName: string | null;
  onExport: (onlyLoop: boolean) => void;
}

export const ExportPanel: React.FC<ExportPanelProps> = ({
  fileName,
  speedPct,
  semitones,
  cents,
  hasValidLoop,
  isExporting,
  exportProgress,
  exportError,
  lastExportName,
  onExport,
}) => {
  const fullPreviewName = buildExportFilename(
    fileName,
    speedPct,
    semitones,
    cents,
    false
  );
  const loopPreviewName = buildExportFilename(
    fileName,
    speedPct,
    semitones,
    cents,
    true
  );

  return (
    <section className="pedal-card rounded-2xl p-4 sm:p-5">
      <div className="mb-2 flex items-center gap-2">
        <Download className="h-5 w-5 text-amber-400" />
        <h2 className="text-sm font-bold uppercase tracking-wider text-zinc-200">
          Exportar audio modificado (WAV 16-bit)
        </h2>
      </div>
      <p className="mb-4 text-xs text-zinc-400">
        Aplica sin conexión la velocidad ({speedPct}%), tono (
        {semitones > 0 ? `+${semitones}` : semitones} st
        {cents !== 0 ? `, ${cents > 0 ? "+" : ""}${cents}c` : ""}), ecualizador de 5 bandas y balance L/R.
      </p>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          disabled={isExporting}
          onClick={() => onExport(false)}
          className="flex flex-col items-start gap-1 rounded-xl bg-amber-500 px-4 py-3 text-left text-zinc-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400 active:scale-[0.99] disabled:opacity-50"
        >
          <span className="inline-flex items-center gap-2 text-sm font-bold">
            {isExporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Descargar canción completa
          </span>
          <span className="w-full truncate font-mono text-[11px] text-zinc-900/80">
            {fullPreviewName}
          </span>
        </button>

        <button
          type="button"
          disabled={isExporting || !hasValidLoop}
          onClick={() => onExport(true)}
          className="flex flex-col items-start gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-left text-amber-200 transition hover:bg-amber-500/20 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="inline-flex items-center gap-2 text-sm font-bold">
            {isExporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Descargar solo bucle A-B
          </span>
          <span className="w-full truncate font-mono text-[11px] text-amber-300/70">
            {hasValidLoop
              ? loopPreviewName
              : "Marca los puntos A y B para activar"}
          </span>
        </button>
      </div>

      {isExporting && (
        <div className="mt-4">
          <div className="mb-1 flex justify-between text-xs text-zinc-300">
            <span>Procesando audio...</span>
            <span className="font-mono font-bold text-amber-400">
              {exportProgress}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-150"
              style={{ width: `${exportProgress}%` }}
            />
          </div>
        </div>
      )}

      {!isExporting && lastExportName && !exportError && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="truncate">
            Exportado correctamente: <strong className="font-mono">{lastExportName}</strong>
          </span>
        </div>
      )}

      {exportError && (
        <div className="mt-3 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {exportError}
        </div>
      )}
    </section>
  );
};
