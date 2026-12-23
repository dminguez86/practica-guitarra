import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GuitarAudioEngine } from "./audio/audioEngine";
import { createDemoGuitarAudioBuffer } from "./audio/demoRiff";
import {
  EQ_PRESETS,
  buildExportFilename,
  clampSpeed,
  computeNextProgressiveSpeed,
  type SectionMarker,
  type TimeSignature,
} from "./audio/math";
import { MetronomeEngine } from "./audio/metronome";
import {
  analyzeStereoChannels,
  applyQuickPreset,
  createInitialQuickMixerState,
  isQuickMixerBypassed,
  processQuickSeparation,
  type QuickMixerState,
  type QuickPresetId,
} from "./audio/quickSeparator";
import { exportProcessedWav } from "./audio/soundtouchOffline";
import {
  applyStemPreset,
  createInitialStemMixerState,
  remixStemsStereo,
  resampleStereoLinear,
  spliceRegionIntoStereo,
  type StemId,
  type StemMixerState,
  type StemPresetId,
} from "./audio/stemMixer";
import {
  isMobileDevice,
  separateStemsInBrowser,
  type BackendPreference,
  type InferenceBackend,
  type SeparationOutput,
  type SeparationProgress,
} from "./audio/stemSeparator";
import { DropZone } from "./components/DropZone";
import { EqBalancePanel } from "./components/EqBalancePanel";
import { ExportPanel } from "./components/ExportPanel";
import { Header } from "./components/Header";
import { LoopMarkersPanel } from "./components/LoopMarkersPanel";
import { MetronomePanel } from "./components/MetronomePanel";
import { SpeedPitchPanel } from "./components/SpeedPitchPanel";
import {
  StemSeparatorPanel,
  type SeparatorMode,
} from "./components/StemSeparatorPanel";
import { TransportBar } from "./components/TransportBar";
import { WaveformCanvas } from "./components/WaveformCanvas";

export const App: React.FC = () => {
  const isMobile = useMemo(() => isMobileDevice(), []);

  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const originalBufferRef = useRef<AudioBuffer | null>(null);

  const [fileName, setFileName] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [masterVolume, setMasterVolume] = useState(0.9);

  // Speed & Pitch
  const [speedPct, setSpeedPct] = useState(100);
  const [semitones, setSemitones] = useState(0);
  const [cents, setCents] = useState(0);

  // A-B Loop & Progressive speed-up
  const [loopA, setLoopA] = useState<number | null>(null);
  const [loopB, setLoopB] = useState<number | null>(null);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [progressiveEnabled, setProgressiveEnabled] = useState(false);
  const [progressiveStep, setProgressiveStep] = useState(5);
  const [progressiveEvery, setProgressiveEvery] = useState(2);
  const [progressiveTarget, setProgressiveTarget] = useState(100);
  const [loopCounter, setLoopCounter] = useState(0);

  // Section Markers
  const [markers, setMarkers] = useState<SectionMarker[]>([]);

  // 5-Band EQ & L/R Balance
  const [eqGains, setEqGains] = useState<[number, number, number, number, number]>([
    0, 0, 0, 0, 0,
  ]);
  const [activePresetId, setActivePresetId] = useState<string | null>("flat");
  const [balance, setBalance] = useState(0);

  // Metronome & Count-in
  const [metroRunning, setMetroRunning] = useState(false);
  const [bpm, setBpm] = useState(100);
  const [timeSignature, setTimeSignature] = useState<TimeSignature>("4/4");
  const [metroVolume, setMetroVolume] = useState(0.7);
  const [activeBeat, setActiveBeat] = useState<number | null>(null);
  const [countInBars, setCountInBars] = useState(0);
  const [countInBeat, setCountInBeat] = useState<number | null>(null);

  // Separator Mode (auto-switches to AI mode when a mono/dual-mono audio is loaded)
  const [sepMode, setSepMode] = useState<SeparatorMode>("quick");
  const [isNearMono, setIsNearMono] = useState(false);

  // Quick Mode (Mid/Side instant)
  const [quickState, setQuickState] = useState<QuickMixerState>(() =>
    createInitialQuickMixerState()
  );
  const [activeQuickPreset, setActiveQuickPreset] = useState<QuickPresetId | null>(
    "all"
  );

  // AI Stem Separation
  const [isSeparating, setIsSeparating] = useState(false);
  const [sepProgress, setSepProgress] = useState<SeparationProgress | null>(null);
  const [sepError, setSepError] = useState<string | null>(null);
  const [sepOutput, setSepOutput] = useState<SeparationOutput | null>(null);
  const [sepBackend, setSepBackend] = useState<InferenceBackend | null>(null);
  const [backendPref, setBackendPref] = useState<BackendPreference>("auto");
  const [stemMixerState, setStemMixerState] = useState<StemMixerState>(() =>
    createInitialStemMixerState()
  );
  const [activeStemPreset, setActiveStemPreset] = useState<StemPresetId | null>("all");
  const sepAbortRef = useRef<AbortController | null>(null);

  // Export
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [lastExportName, setLastExportName] = useState<string | null>(null);

  // Refs for fresh state inside engine callbacks
  const stateRef = useRef({
    loopA,
    loopB,
    loopEnabled,
    progressiveEnabled,
    progressiveStep,
    progressiveEvery,
    progressiveTarget,
    speedPct,
    countInBars,
    loopCounter,
  });
  stateRef.current = {
    loopA,
    loopB,
    loopEnabled,
    progressiveEnabled,
    progressiveStep,
    progressiveEvery,
    progressiveTarget,
    speedPct,
    countInBars,
    loopCounter,
  };

  const engineRef = useRef<GuitarAudioEngine | null>(null);
  const metroRef = useRef<MetronomeEngine | null>(null);

  const startPlaybackWithOptionalCountIn = useCallback(
    async (seekTargetSec?: number) => {
      const engine = engineRef.current;
      const metro = metroRef.current;
      if (!engine || !metro) return;

      engine.ensureContext();
      metro.unlock();

      if (seekTargetSec !== undefined) {
        engine.seek(seekTargetSec);
      }

      const bars = stateRef.current.countInBars;
      if (bars > 0) {
        engine.pause();
        setIsPlaying(false);
        const completed = await metro.runCountIn(bars, (remaining) => {
          setCountInBeat(remaining);
        });
        setCountInBeat(null);
        if (!completed) return;
      }

      engine.play();
      setIsPlaying(true);
    },
    []
  );

  // Initialize audio & metronome engines once
  useEffect(() => {
    const metro = new MetronomeEngine();
    metro.setBeatCallback((beat) => setActiveBeat(beat));
    metroRef.current = metro;

    const engine = new GuitarAudioEngine({
      onTimeUpdate: (t) => setCurrentTime(t),
      onEnded: () => {
        setIsPlaying(false);
      },
      onLoopRestart: () => {
        const s = stateRef.current;
        if (s.loopA === null || s.loopB === null || !s.loopEnabled) return;

        const nextCount = s.loopCounter + 1;
        setLoopCounter(nextCount);

        if (
          s.progressiveEnabled &&
          s.progressiveEvery > 0 &&
          nextCount % s.progressiveEvery === 0
        ) {
          const nextSpeed = computeNextProgressiveSpeed(
            s.speedPct,
            s.progressiveStep,
            s.progressiveTarget
          );
          if (nextSpeed !== s.speedPct) {
            setSpeedPct(nextSpeed);
            engine.setSpeed(nextSpeed);
          }
        }

        if (s.countInBars > 0) {
          engine.pause();
          void startPlaybackWithOptionalCountIn(s.loopA);
        } else {
          engine.seek(s.loopA);
          engine.play();
        }
      },
    });
    engineRef.current = engine;

    return () => {
      sepAbortRef.current?.abort();
      engine.dispose();
      metro.dispose();
    };
  }, [startPlaybackWithOptionalCountIn]);

  // Sync audio parameters to engines
  useEffect(() => {
    engineRef.current?.setSpeed(speedPct);
  }, [speedPct]);

  useEffect(() => {
    engineRef.current?.setPitch(semitones, cents);
  }, [semitones, cents]);

  useEffect(() => {
    engineRef.current?.setEqGains(eqGains);
  }, [eqGains]);

  useEffect(() => {
    engineRef.current?.setBalance(balance);
  }, [balance]);

  useEffect(() => {
    engineRef.current?.setMasterVolume(masterVolume);
  }, [masterVolume]);

  useEffect(() => {
    const valid = loopA !== null && loopB !== null && loopB > loopA + 0.05;
    engineRef.current?.setLoop(
      loopEnabled && valid,
      loopA ?? 0,
      loopB ?? 0
    );
  }, [loopEnabled, loopA, loopB]);

  useEffect(() => {
    metroRef.current?.setBpm(bpm);
  }, [bpm]);

  useEffect(() => {
    metroRef.current?.setTimeSignature(timeSignature);
  }, [timeSignature]);

  useEffect(() => {
    metroRef.current?.setVolume(metroVolume);
  }, [metroVolume]);

  // Apply Quick Mode (instant Mid/Side) into active AudioBuffer
  const applyQuickMixToEngine = useCallback((nextQuick: QuickMixerState) => {
    const engine = engineRef.current;
    const orig = originalBufferRef.current;
    if (!engine || !orig) return;

    if (isQuickMixerBypassed(nextQuick)) {
      engine.replaceBufferKeepPosition(orig);
      setAudioBuffer(orig);
      return;
    }

    const ctx = engine.ensureContext();
    const origL = orig.getChannelData(0);
    const origR = orig.numberOfChannels > 1 ? orig.getChannelData(1) : origL;
    const processed = processQuickSeparation(
      origL,
      origR,
      orig.sampleRate,
      nextQuick
    );
    const nextBuf = ctx.createBuffer(2, processed.left.length, orig.sampleRate);
    nextBuf.getChannelData(0).set(processed.left);
    nextBuf.getChannelData(1).set(processed.right);

    engine.replaceBufferKeepPosition(nextBuf);
    setAudioBuffer(nextBuf);
  }, []);

  // Apply AI stem mix into active AudioBuffer
  const applyStemMixToEngine = useCallback(
    (output: SeparationOutput, nextState: StemMixerState) => {
      const engine = engineRef.current;
      const orig = originalBufferRef.current;
      if (!engine || !orig) return;

      const ctx = engine.ensureContext();
      const mixed44k = remixStemsStereo(output.stems, nextState);
      const resampled = resampleStereoLinear(
        mixed44k.left,
        mixed44k.right,
        output.sampleRate,
        orig.sampleRate
      );

      let finalLeft: Float32Array;
      let finalRight: Float32Array;

      if (output.isLoopOnly) {
        const origL = orig.getChannelData(0);
        const origR =
          orig.numberOfChannels > 1 ? orig.getChannelData(1) : origL;
        const startFrame = Math.floor(output.startTime * orig.sampleRate);
        const spliced = spliceRegionIntoStereo(
          origL,
          origR,
          resampled.left,
          resampled.right,
          startFrame,
          orig.sampleRate
        );
        finalLeft = spliced.left;
        finalRight = spliced.right;
      } else {
        finalLeft = resampled.left;
        finalRight = resampled.right;
      }

      const nextBuf = ctx.createBuffer(2, finalLeft.length, orig.sampleRate);
      nextBuf.getChannelData(0).set(finalLeft);
      nextBuf.getChannelData(1).set(finalRight);

      engine.replaceBufferKeepPosition(nextBuf);
      setAudioBuffer(nextBuf);
    },
    []
  );

  const clearStemState = useCallback(() => {
    sepAbortRef.current?.abort();
    sepAbortRef.current = null;
    setIsSeparating(false);
    setSepProgress(null);
    setSepError(null);
    setSepOutput(null);
    setStemMixerState(createInitialStemMixerState());
    setActiveStemPreset("all");
  }, []);

  const resetTrackState = (
    buffer: AudioBuffer,
    name: string,
    demoMarkers?: SectionMarker[]
  ) => {
    clearStemState();
    setQuickState(createInitialQuickMixerState());
    setActiveQuickPreset("all");
    metroRef.current?.cancelCountIn();
    setCountInBeat(null);
    originalBufferRef.current = buffer;
    setAudioBuffer(buffer);
    const chL = buffer.getChannelData(0);
    const chR = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : chL;
    const stereo = analyzeStereoChannels(chL, chR);
    setIsNearMono(stereo.isNearMono);
    setSepMode(stereo.isNearMono ? "ai" : "quick");
    setFileName(name);
    setDuration(buffer.duration);
    setCurrentTime(0);
    setIsPlaying(false);
    setLoopA(null);
    setLoopB(null);
    setLoopEnabled(false);
    setLoopCounter(0);
    setMarkers(demoMarkers ?? []);
    setLastExportName(null);
    setExportError(null);
  };

  const handleSelectFile = async (file: File) => {
    if (!engineRef.current) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const decoded = await engineRef.current.decodeFile(file);
      resetTrackState(decoded, file.name);
    } catch {
      setLoadError(
        "No se pudo decodificar el archivo. Prueba con un MP3, WAV, M4A, OGG o FLAC válido."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoadDemo = () => {
    if (!engineRef.current) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const ctx = engineRef.current.ensureContext();
      const buffer = createDemoGuitarAudioBuffer(ctx);
      engineRef.current.loadBuffer(buffer);
      resetTrackState(buffer, "riff_guitarra_ejemplo_100bpm.wav", [
        { id: "m1", time: 0, label: "Em (Compás 1)" },
        { id: "m2", time: 2.4, label: "C (Compás 2)" },
        { id: "m3", time: 4.8, label: "G (Compás 3)" },
        { id: "m4", time: 7.2, label: "D (Compás 4)" },
      ]);
      setBpm(100);
    } finally {
      setIsLoading(false);
    }
  };

  const handleModeChange = (nextMode: SeparatorMode) => {
    setSepMode(nextMode);
    if (nextMode === "quick") {
      applyQuickMixToEngine(quickState);
    } else if (sepOutput) {
      applyStemMixToEngine(sepOutput, stemMixerState);
    } else if (originalBufferRef.current && engineRef.current) {
      engineRef.current.replaceBufferKeepPosition(originalBufferRef.current);
      setAudioBuffer(originalBufferRef.current);
    }
  };

  // Quick mode handlers
  const handleApplyQuickPreset = (presetId: QuickPresetId) => {
    const next = applyQuickPreset(presetId);
    setQuickState(next);
    setActiveQuickPreset(presetId);
    applyQuickMixToEngine(next);
  };

  const updateQuick = (patch: Partial<QuickMixerState>) => {
    const next = { ...quickState, ...patch };
    setQuickState(next);
    setActiveQuickPreset(null);
    applyQuickMixToEngine(next);
  };

  // AI mode handlers
  const handleRunSeparation = async (onlyLoop: boolean) => {
    const orig = originalBufferRef.current;
    if (!orig) return;

    const range =
      onlyLoop && loopA !== null && loopB !== null && loopB > loopA + 0.05
        ? { startTime: loopA, endTime: loopB }
        : null;

    sepAbortRef.current?.abort();
    const controller = new AbortController();
    sepAbortRef.current = controller;

    setIsSeparating(true);
    setSepError(null);
    setSepProgress({
      phase: "downloading",
      percent: 0,
      message: "Preparando separador IA...",
    });

    try {
      const output = await separateStemsInBrowser(
        orig,
        range,
        (p) => {
          setSepProgress(p);
          if (p.backend) setSepBackend(p.backend);
        },
        controller.signal,
        backendPref
      );

      const initialMixer = createInitialStemMixerState();
      setSepOutput(output);
      setSepBackend(output.backend);
      setStemMixerState(initialMixer);
      setActiveStemPreset("all");
      applyStemMixToEngine(output, initialMixer);
    } catch (err) {
      if ((err as { name?: string })?.name === "AbortError") {
        setSepError("Separación cancelada.");
      } else {
        setSepError(
          err instanceof Error
            ? `Error al separar pistas: ${err.message}`
            : "No se pudieron separar las pistas. En móvil prueba con Separar bucle A-B o el Modo rápido."
        );
      }
    } finally {
      setIsSeparating(false);
      sepAbortRef.current = null;
    }
  };

  const handleRestoreOriginalAudio = () => {
    const orig = originalBufferRef.current;
    clearStemState();
    setQuickState(createInitialQuickMixerState());
    setActiveQuickPreset("all");
    if (orig && engineRef.current) {
      engineRef.current.replaceBufferKeepPosition(orig);
      setAudioBuffer(orig);
    }
  };

  const handleApplyStemPreset = (presetId: StemPresetId) => {
    if (!sepOutput) return;
    const next = applyStemPreset(presetId);
    setStemMixerState(next);
    setActiveStemPreset(presetId);
    applyStemMixToEngine(sepOutput, next);
  };

  const handleStemVolumeChange = (id: StemId, volume: number) => {
    if (!sepOutput) return;
    const next: StemMixerState = {
      ...stemMixerState,
      [id]: { ...stemMixerState[id], volume },
    };
    setStemMixerState(next);
    setActiveStemPreset(null);
    applyStemMixToEngine(sepOutput, next);
  };

  const handleToggleStemMute = (id: StemId) => {
    if (!sepOutput) return;
    const next: StemMixerState = {
      ...stemMixerState,
      [id]: { ...stemMixerState[id], muted: !stemMixerState[id].muted },
    };
    setStemMixerState(next);
    setActiveStemPreset(null);
    applyStemMixToEngine(sepOutput, next);
  };

  const handleToggleStemSolo = (id: StemId) => {
    if (!sepOutput) return;
    const next: StemMixerState = {
      ...stemMixerState,
      [id]: { ...stemMixerState[id], solo: !stemMixerState[id].solo },
    };
    setStemMixerState(next);
    setActiveStemPreset(null);
    applyStemMixToEngine(sepOutput, next);
  };

  const handlePlayPause = useCallback(() => {
    const engine = engineRef.current;
    const metro = metroRef.current;
    if (!engine || !metro || !audioBuffer) return;

    if (countInBeat !== null) {
      metro.cancelCountIn();
      setCountInBeat(null);
      return;
    }

    if (isPlaying) {
      engine.pause();
      setIsPlaying(false);
    } else {
      const startAt =
        loopEnabled &&
        loopA !== null &&
        loopB !== null &&
        loopB > loopA + 0.05 &&
        (currentTime < loopA || currentTime >= loopB)
          ? loopA
          : undefined;
      void startPlaybackWithOptionalCountIn(startAt);
    }
  }, [
    audioBuffer,
    countInBeat,
    isPlaying,
    loopEnabled,
    loopA,
    loopB,
    currentTime,
    startPlaybackWithOptionalCountIn,
  ]);

  const handleStop = () => {
    metroRef.current?.cancelCountIn();
    setCountInBeat(null);
    engineRef.current?.stop();
    setIsPlaying(false);
    setLoopCounter(0);
  };

  const handleSeek = (t: number) => {
    engineRef.current?.seek(t);
  };

  const handleSetA = useCallback(() => {
    if (!audioBuffer) return;
    const t = engineRef.current?.getCurrentTime() ?? currentTime;
    setLoopA(t);
    if (loopB !== null && loopB <= t + 0.1) {
      setLoopB(Math.min(duration, t + 2));
    }
  }, [audioBuffer, currentTime, loopB, duration]);

  const handleSetB = useCallback(() => {
    if (!audioBuffer) return;
    const t = engineRef.current?.getCurrentTime() ?? currentTime;
    if (loopA === null) {
      setLoopA(0);
      setLoopB(Math.max(0.2, t));
      setLoopEnabled(true);
    } else if (t > loopA + 0.05) {
      setLoopB(t);
      setLoopEnabled(true);
    } else {
      setLoopB(loopA);
      setLoopA(t);
      setLoopEnabled(true);
    }
  }, [audioBuffer, currentTime, loopA]);

  const handleToggleLoop = useCallback(() => {
    if (loopA !== null && loopB !== null && loopB > loopA + 0.05) {
      setLoopEnabled((v) => !v);
      setLoopCounter(0);
    }
  }, [loopA, loopB]);

  const handleChangeLoopA = (t: number) => {
    const maxA = loopB !== null ? Math.max(0, loopB - 0.1) : duration;
    setLoopA(Math.max(0, Math.min(maxA, t)));
  };

  const handleChangeLoopB = (t: number) => {
    const minB = loopA !== null ? Math.min(duration, loopA + 0.1) : 0.1;
    setLoopB(Math.max(minB, Math.min(duration, t)));
  };

  const handleAddMarker = (label: string) => {
    const t = engineRef.current?.getCurrentTime() ?? currentTime;
    setMarkers((prev) =>
      [...prev, { id: crypto.randomUUID(), time: t, label }].sort(
        (a, b) => a.time - b.time
      )
    );
  };

  const handleApplyEqPreset = (presetId: string) => {
    const preset = EQ_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setEqGains([...preset.gains]);
    setActivePresetId(preset.id);
  };

  const handleEqBandChange = (index: number, gainDb: number) => {
    setEqGains((prev) => {
      const next: [number, number, number, number, number] = [...prev];
      next[index] = gainDb;
      return next;
    });
    setActivePresetId(null);
  };

  const handleToggleMetronome = () => {
    const metro = metroRef.current;
    if (!metro) return;
    if (metroRunning) {
      metro.stop();
      setMetroRunning(false);
      setActiveBeat(null);
    } else {
      metro.start();
      setMetroRunning(true);
    }
  };

  const handleExport = async (onlyLoop: boolean) => {
    if (!audioBuffer || !fileName) return;
    const startTime = onlyLoop && loopA !== null ? loopA : 0;
    const endTime = onlyLoop && loopB !== null ? loopB : audioBuffer.duration;
    if (endTime <= startTime + 0.05) return;

    setIsExporting(true);
    setExportProgress(0);
    setExportError(null);
    setLastExportName(null);

    try {
      const blob = await exportProcessedWav(
        audioBuffer,
        {
          startTime,
          endTime,
          speedPct,
          semitones,
          cents,
          eqGains,
          balance,
        },
        (pct) => setExportProgress(pct)
      );

      const outName = buildExportFilename(
        fileName,
        speedPct,
        semitones,
        cents,
        onlyLoop
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      setLastExportName(outName);
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : "Error al exportar el archivo WAV."
      );
    } finally {
      setIsExporting(false);
    }
  };

  // Keyboard shortcuts (Space, A, B, L) — ignored when typing in inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!audioBuffer) return;

      if (e.code === "Space") {
        e.preventDefault();
        handlePlayPause();
      } else if (e.key === "a" || e.key === "A") {
        e.preventDefault();
        handleSetA();
      } else if (e.key === "b" || e.key === "B") {
        e.preventDefault();
        handleSetB();
      } else if (e.key === "l" || e.key === "L") {
        e.preventDefault();
        handleToggleLoop();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [audioBuffer, handlePlayPause, handleSetA, handleSetB, handleToggleLoop]);

  const hasValidLoop =
    loopA !== null && loopB !== null && loopB > loopA + 0.05;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <Header
        fileName={fileName}
        onSelectFile={handleSelectFile}
        onLoadDemo={handleLoadDemo}
        isLoading={isLoading}
      />

      <main className="mx-auto max-w-6xl space-y-4 px-4 py-5 pb-14">
        {!audioBuffer ? (
          <DropZone
            onSelectFile={handleSelectFile}
            onLoadDemo={handleLoadDemo}
            isLoading={isLoading}
            error={loadError}
          />
        ) : (
          <>
            {loadError && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
                {loadError}
              </div>
            )}

            <WaveformCanvas
              audioBuffer={audioBuffer}
              currentTime={currentTime}
              duration={duration}
              loopA={loopA}
              loopB={loopB}
              loopEnabled={loopEnabled}
              markers={markers}
              onSeek={handleSeek}
              onChangeLoopA={handleChangeLoopA}
              onChangeLoopB={handleChangeLoopB}
            />

            <TransportBar
              isPlaying={isPlaying}
              countInBeat={countInBeat}
              volume={masterVolume}
              onPlayPause={handlePlayPause}
              onStop={handleStop}
              onSkip={(delta) => handleSeek(currentTime + delta)}
              onVolumeChange={setMasterVolume}
            />

            <SpeedPitchPanel
              speedPct={speedPct}
              semitones={semitones}
              cents={cents}
              onSpeedChange={(pct) => setSpeedPct(clampSpeed(pct))}
              onSemitonesChange={setSemitones}
              onCentsChange={setCents}
              onResetPitch={() => {
                setSemitones(0);
                setCents(0);
              }}
            />

            <StemSeparatorPanel
              isMobile={isMobile}
              isNearMono={isNearMono}
              mode={sepMode}
              onModeChange={handleModeChange}
              quickState={quickState}
              activeQuickPreset={activeQuickPreset}
              onApplyQuickPreset={handleApplyQuickPreset}
              onQuickVocalVolume={(v) => updateQuick({ vocalVolume: v })}
              onQuickGuitarVolume={(v) => updateQuick({ guitarVolume: v })}
              onQuickToggleVocalMute={() =>
                updateQuick({ vocalMuted: !quickState.vocalMuted })
              }
              onQuickToggleVocalSolo={() =>
                updateQuick({ vocalSolo: !quickState.vocalSolo })
              }
              onQuickToggleGuitarMute={() =>
                updateQuick({ guitarMuted: !quickState.guitarMuted })
              }
              onQuickToggleGuitarSolo={() =>
                updateQuick({ guitarSolo: !quickState.guitarSolo })
              }
              hasValidLoop={hasValidLoop}
              loopA={loopA}
              loopB={loopB}
              duration={duration}
              isSeparating={isSeparating}
              progress={sepProgress}
              error={sepError}
              hasStems={sepOutput !== null}
              stemsAreLoopOnly={sepOutput?.isLoopOnly ?? false}
              separatedRange={
                sepOutput
                  ? { startTime: sepOutput.startTime, endTime: sepOutput.endTime }
                  : null
              }
              backend={sepBackend}
              backendPreference={backendPref}
              onBackendPreferenceChange={setBackendPref}
              mixerState={stemMixerState}
              activePreset={activeStemPreset}
              onSeparateFull={() => void handleRunSeparation(false)}
              onSeparateLoop={() => void handleRunSeparation(true)}
              onCancel={() => sepAbortRef.current?.abort()}
              onClearStems={handleRestoreOriginalAudio}
              onApplyPreset={handleApplyStemPreset}
              onStemVolumeChange={handleStemVolumeChange}
              onToggleMute={handleToggleStemMute}
              onToggleSolo={handleToggleStemSolo}
            />

            <LoopMarkersPanel
              duration={duration}
              currentTime={currentTime}
              loopA={loopA}
              loopB={loopB}
              loopEnabled={loopEnabled}
              progressiveEnabled={progressiveEnabled}
              progressiveStep={progressiveStep}
              progressiveEvery={progressiveEvery}
              progressiveTarget={progressiveTarget}
              loopCounter={loopCounter}
              markers={markers}
              onSetA={handleSetA}
              onSetB={handleSetB}
              onNudgeA={(d) => loopA !== null && handleChangeLoopA(loopA + d)}
              onNudgeB={(d) => loopB !== null && handleChangeLoopB(loopB + d)}
              onToggleLoop={handleToggleLoop}
              onClearLoop={() => {
                setLoopA(null);
                setLoopB(null);
                setLoopEnabled(false);
                setLoopCounter(0);
              }}
              onProgressiveEnabledChange={setProgressiveEnabled}
              onProgressiveStepChange={setProgressiveStep}
              onProgressiveEveryChange={setProgressiveEvery}
              onProgressiveTargetChange={setProgressiveTarget}
              onAddMarker={handleAddMarker}
              onRenameMarker={(id, label) =>
                setMarkers((prev) =>
                  prev.map((m) => (m.id === id ? { ...m, label } : m))
                )
              }
              onDeleteMarker={(id) =>
                setMarkers((prev) => prev.filter((m) => m.id !== id))
              }
              onJumpToMarker={handleSeek}
            />

            <EqBalancePanel
              eqGains={eqGains}
              activePresetId={activePresetId}
              balance={balance}
              onEqBandChange={handleEqBandChange}
              onApplyPreset={handleApplyEqPreset}
              onBalanceChange={setBalance}
            />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <MetronomePanel
                isRunning={metroRunning}
                bpm={bpm}
                timeSignature={timeSignature}
                volume={metroVolume}
                activeBeat={activeBeat}
                countInBars={countInBars}
                onToggle={handleToggleMetronome}
                onBpmChange={setBpm}
                onTimeSignatureChange={setTimeSignature}
                onVolumeChange={setMetroVolume}
                onCountInBarsChange={setCountInBars}
              />

              <ExportPanel
                fileName={fileName ?? "audio_guitarra.wav"}
                speedPct={speedPct}
                semitones={semitones}
                cents={cents}
                hasValidLoop={hasValidLoop}
                isExporting={isExporting}
                exportProgress={exportProgress}
                exportError={exportError}
                lastExportName={lastExportName}
                onExport={handleExport}
              />
            </div>
          </>
        )}

        {!audioBuffer && (
          <MetronomePanel
            isRunning={metroRunning}
            bpm={bpm}
            timeSignature={timeSignature}
            volume={metroVolume}
            activeBeat={activeBeat}
            countInBars={countInBars}
            onToggle={handleToggleMetronome}
            onBpmChange={setBpm}
            onTimeSignatureChange={setTimeSignature}
            onVolumeChange={setMetroVolume}
            onCountInBarsChange={setCountInBars}
          />
        )}
      </main>
    </div>
  );
};
