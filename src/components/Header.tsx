import React, { useRef } from "react";
import { Guitar, Upload, Sparkles, Keyboard } from "lucide-react";

interface HeaderProps {
  fileName: string | null;
  onSelectFile: (file: File) => void;
  onLoadDemo: () => void;
  isLoading: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  fileName,
  onSelectFile,
  onLoadDemo,
  isLoading,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-zinc-950 shadow-lg shadow-amber-500/20">
            <Guitar className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-zinc-100 sm:text-lg">
              Práctica Guitarra
            </h1>
            <p className="text-xs text-zinc-400">
              {fileName ? (
                <span className="truncate font-medium text-amber-400">
                  {fileName}
                </span>
              ) : (
                "Velocidad, tono, bucles A-B y EQ · 100 % local"
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="hidden items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/70 px-2.5 py-1.5 text-[11px] text-zinc-400 lg:flex"
            title="Atajos de teclado"
          >
            <Keyboard className="h-3.5 w-3.5 text-amber-400" />
            <span>Espacio: Play</span>
            <span className="text-zinc-600">·</span>
            <span>A/B: Bucle</span>
            <span className="text-zinc-600">·</span>
            <span>L: Activar</span>
          </div>

          <button
            type="button"
            onClick={onLoadDemo}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20 active:scale-[0.98] disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Riff de ejemplo</span>
          </button>

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-zinc-950 shadow-sm shadow-amber-500/20 transition hover:bg-amber-400 active:scale-[0.98] disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Cargar audio</span>
          </button>

          <input
            ref={inputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onSelectFile(file);
                e.target.value = "";
              }
            }}
          />
        </div>
      </div>
    </header>
  );
};
