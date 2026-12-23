import React, { useEffect, useMemo, useRef, useState } from "react";
import { formatTime, type SectionMarker } from "../audio/math";

interface WaveformCanvasProps {
  audioBuffer: AudioBuffer;
  currentTime: number;
  duration: number;
  loopA: number | null;
  loopB: number | null;
  loopEnabled: boolean;
  markers: SectionMarker[];
  onSeek: (timeSec: number) => void;
  onChangeLoopA: (timeSec: number) => void;
  onChangeLoopB: (timeSec: number) => void;
}

type DragTarget = "seek" | "handleA" | "handleB" | null;

export const WaveformCanvas: React.FC<WaveformCanvasProps> = ({
  audioBuffer,
  currentTime,
  duration,
  loopA,
  loopB,
  loopEnabled,
  markers,
  onSeek,
  onChangeLoopA,
  onChangeLoopB,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasWidth, setCanvasWidth] = useState(800);
  const dragRef = useRef<DragTarget>(null);

  const canvasHeight = 152;
  const headerBand = 24; // top area for marker badges

  // Precompute normalized peak amplitudes once per AudioBuffer
  const peaks = useMemo(() => {
    const barCount = 560;
    const ch0 = audioBuffer.getChannelData(0);
    const ch1 =
      audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : ch0;
    const samplesPerBar = Math.max(1, Math.floor(ch0.length / barCount));
    const arr = new Float32Array(barCount);
    let maxPeak = 0.001;

    for (let i = 0; i < barCount; i++) {
      const start = i * samplesPerBar;
      const end = Math.min(ch0.length, start + samplesPerBar);
      let peak = 0;
      const step = Math.max(1, Math.floor((end - start) / 48));
      for (let s = start; s < end; s += step) {
        const v = Math.max(Math.abs(ch0[s]), Math.abs(ch1[s]));
        if (v > peak) peak = v;
      }
      arr[i] = peak;
      if (peak > maxPeak) maxPeak = peak;
    }

    for (let i = 0; i < barCount; i++) {
      arr[i] = arr[i] / maxPeak;
    }
    return arr;
  }, [audioBuffer]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          setCanvasWidth(Math.floor(entry.contentRect.width));
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || duration <= 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(canvasWidth * dpr);
    canvas.height = Math.floor(canvasHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const w = canvasWidth;
    const h = canvasHeight;
    const waveTop = headerBand;
    const waveHeight = h - headerBand;
    const midY = waveTop + waveHeight / 2;

    // Background
    ctx.fillStyle = "#121215";
    ctx.fillRect(0, 0, w, h);

    // Marker header band separator
    ctx.fillStyle = "#18181c";
    ctx.fillRect(0, 0, w, headerBand);
    ctx.strokeStyle = "#27272a";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, headerBand);
    ctx.lineTo(w, headerBand);
    ctx.stroke();

    // Subtle center line
    ctx.strokeStyle = "rgba(63, 63, 70, 0.5)";
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    // Highlight A-B loop region
    const hasLoop = loopA !== null && loopB !== null && loopB > loopA;
    if (hasLoop) {
      const xA = (loopA / duration) * w;
      const xB = (loopB / duration) * w;
      ctx.fillStyle = loopEnabled
        ? "rgba(245, 158, 11, 0.16)"
        : "rgba(161, 161, 170, 0.10)";
      ctx.fillRect(xA, waveTop, Math.max(2, xB - xA), waveHeight);
    }

    // Draw waveform bars
    const playheadX = (currentTime / duration) * w;
    const barCount = peaks.length;
    const barStep = w / barCount;
    const barW = Math.max(1, barStep * 0.72);
    const maxAmp = waveHeight * 0.43;

    for (let i = 0; i < barCount; i++) {
      const x = i * barStep;
      const amp = Math.max(2, peaks[i] * maxAmp);
      const isPlayed = x <= playheadX;

      if (hasLoop && loopEnabled) {
        const xA = (loopA! / duration) * w;
        const xB = (loopB! / duration) * w;
        if (x >= xA && x <= xB) {
          ctx.fillStyle = isPlayed ? "#fbbf24" : "#d97706";
        } else {
          ctx.fillStyle = isPlayed ? "#a16207" : "#3f3f46";
        }
      } else {
        ctx.fillStyle = isPlayed ? "#f59e0b" : "#52525b";
      }

      ctx.fillRect(x, midY - amp, barW, amp * 2);
    }

    // Draw Section Markers
    for (const m of markers) {
      const mx = (m.time / duration) * w;
      ctx.strokeStyle = "rgba(56, 189, 248, 0.75)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(mx, headerBand);
      ctx.lineTo(mx, h);
      ctx.stroke();
      ctx.setLineDash([]);

      // Label pill in header band
      ctx.font = "600 10px ui-sans-serif, system-ui, sans-serif";
      const textW = ctx.measureText(m.label).width;
      const pillW = Math.min(90, textW + 10);
      const pillX = Math.max(2, Math.min(w - pillW - 2, mx - pillW / 2));
      ctx.fillStyle = "#0ea5e9";
      ctx.beginPath();
      ctx.roundRect(pillX, 4, pillW, 16, 4);
      ctx.fill();

      ctx.fillStyle = "#09090b";
      ctx.fillText(m.label, pillX + 5, 15, pillW - 10);
    }

    // Draw A and B handles
    const drawHandle = (sec: number, tag: "A" | "B", active: boolean) => {
      const hx = (sec / duration) * w;
      ctx.strokeStyle = active ? "#fbbf24" : "#a1a1aa";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hx, waveTop);
      ctx.lineTo(hx, h);
      ctx.stroke();

      // Draggable badge
      const pillW = 20;
      const pillH = 20;
      const px = Math.max(2, Math.min(w - pillW - 2, hx - pillW / 2));
      const py = tag === "A" ? waveTop + 4 : h - pillH - 4;
      ctx.fillStyle = active ? "#f59e0b" : "#71717a";
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, 5);
      ctx.fill();

      ctx.fillStyle = "#09090b";
      ctx.font = "bold 11px ui-sans-serif, system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(tag, px + pillW / 2, py + 14);
      ctx.textAlign = "start";
    };

    if (loopA !== null) drawHandle(loopA, "A", loopEnabled);
    if (loopB !== null) drawHandle(loopB, "B", loopEnabled);

    // Draw live playhead
    ctx.strokeStyle = "#fef3c7";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(playheadX, waveTop);
    ctx.lineTo(playheadX, h);
    ctx.stroke();

    // Playhead top triangle
    ctx.fillStyle = "#fef3c7";
    ctx.beginPath();
    ctx.moveTo(playheadX, waveTop + 7);
    ctx.lineTo(playheadX - 5, waveTop);
    ctx.lineTo(playheadX + 5, waveTop);
    ctx.closePath();
    ctx.fill();
  }, [
    peaks,
    canvasWidth,
    currentTime,
    duration,
    loopA,
    loopB,
    loopEnabled,
    markers,
  ]);

  const getTimeFromClientX = (clientX: number): number => {
    const canvas = canvasRef.current;
    if (!canvas || duration <= 0) return 0;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * duration;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || duration <= 0) return;
    canvas.setPointerCapture(e.pointerId);

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Check if clicking a marker in the top header band
    if (y <= headerBand + 4 && markers.length > 0) {
      let closest: SectionMarker | null = null;
      let closestDist = 28;
      for (const m of markers) {
        const mx = (m.time / duration) * rect.width;
        const d = Math.abs(x - mx);
        if (d < closestDist) {
          closestDist = d;
          closest = m;
        }
      }
      if (closest) {
        onSeek(closest.time);
        return;
      }
    }

    // Check if grabbing handle A or B (generous 18px touch hitbox)
    const xA = loopA !== null ? (loopA / duration) * rect.width : -999;
    const xB = loopB !== null ? (loopB / duration) * rect.width : -999;
    const distA = Math.abs(x - xA);
    const distB = Math.abs(x - xB);

    if (loopA !== null && distA <= 18 && distA <= distB) {
      dragRef.current = "handleA";
      onChangeLoopA(getTimeFromClientX(e.clientX));
      return;
    }
    if (loopB !== null && distB <= 18) {
      dragRef.current = "handleB";
      onChangeLoopB(getTimeFromClientX(e.clientX));
      return;
    }

    dragRef.current = "seek";
    onSeek(getTimeFromClientX(e.clientX));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current) return;
    const t = getTimeFromClientX(e.clientX);
    if (dragRef.current === "handleA") {
      onChangeLoopA(t);
    } else if (dragRef.current === "handleB") {
      onChangeLoopB(t);
    } else {
      onSeek(t);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current) {
      try {
        canvasRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      dragRef.current = null;
    }
  };

  return (
    <div className="pedal-card overflow-hidden rounded-2xl p-3 sm:p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
        <span className="font-medium text-zinc-300">
          Forma de onda interactiva
        </span>
        <span className="text-[11px] text-zinc-500">
          Toca para moverte · Arrastra las asas A y B para ajustar el bucle
        </span>
      </div>

      <div
        ref={containerRef}
        className="relative w-full overflow-hidden rounded-xl border border-zinc-800"
      >
        <canvas
          ref={canvasRef}
          style={{ width: "100%", height: `${canvasHeight}px`, touchAction: "none" }}
          className="block cursor-pointer select-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        />
      </div>

      <div className="mt-2 flex items-center justify-between font-mono text-xs text-zinc-400">
        <span className="text-amber-400 font-semibold">
          {formatTime(currentTime, true)}
        </span>
        <span>{formatTime(duration, true)}</span>
      </div>
    </div>
  );
};
