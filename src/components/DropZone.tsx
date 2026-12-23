import React, { useRef, useState } from "react";
import { Upload, Sparkles, Music4, ShieldCheck } from "lucide-react";

interface DropZoneProps {
  onSelectFile: (file: File) => void;
  onLoadDemo: () => void;
  isLoading: boolean;
  error: string | null;
}

export const DropZone: React.FC<DropZoneProps> = ({
  onSelectFile,
  onLoadDemo,
  isLoading,
  error,
}) => {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file) onSelectFile(file);
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      className={`pedal-card relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-all sm:py-16 ${
        dragging
          ? "border-amber-400 bg-amber-500/10 scale-[1.01]"
          : "border-zinc-700/90 hover:border-amber-500/50"
      }`}
    >
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30">
        <Music4 className="h-8 w-8" />
      </div>

      <h2 className="text-xl font-bold text-zinc-100 sm:text-2xl">
        Carga una canción o pista de guitarra
      </h2>
      <p className="mt-2 max-w-md text-sm text-zinc-400">
        Arrastra aquí tu archivo <span className="text-zinc-200">MP3, WAV, M4A, OGG o FLAC</span> o selecciónalo desde tu dispositivo. También puedes probar al instante con el riff de ejemplo.
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={isLoading}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-semibold text-zinc-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400 active:scale-[0.98] disabled:opacity-50"
        >
          <Upload className="h-4 w-4" />
          <span>{isLoading ? "Decodificando audio..." : "Seleccionar archivo"}</span>
        </button>

        <button
          type="button"
          onClick={onLoadDemo}
          disabled={isLoading}
          className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-5 py-3 text-sm font-semibold text-amber-300 transition hover:bg-amber-500/20 active:scale-[0.98] disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          <span>Cargar riff de ejemplo</span>
        </button>
      </div>

      <div className="mt-6 flex items-center gap-1.5 text-xs text-zinc-500">
        <ShieldCheck className="h-4 w-4 text-emerald-500/80" />
        <span>Todo el audio se procesa en tu navegador; no se sube nada a internet.</span>
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-xs text-red-300">
          {error}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
};
