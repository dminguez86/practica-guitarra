import { SimpleFilter, SoundTouch } from "soundtouchjs";
import {
  EQ_BANDS,
  computeBalanceGains,
  computeTotalSemitones,
} from "./math";
import { SliceBufferSource } from "./soundtouchOffline";

export interface AudioEngineCallbacks {
  onTimeUpdate: (timeSec: number) => void;
  onEnded: () => void;
  onLoopRestart: () => void;
}

/**
 * Live Web Audio playback engine with:
 * - Independent speed (tempo) and pitch (semitones + cents) via SoundTouchJS
 * - 5-band BiquadFilterNode EQ chain
 * - True dual-channel L/R stereo balance
 * - Glitch-free seeking, pausing, resuming, and A-B loop detection
 */
export class GuitarAudioEngine {
  private ctx: AudioContext | null = null;
  private audioBuffer: AudioBuffer | null = null;
  private srcLeft: Float32Array | null = null;
  private srcRight: Float32Array | null = null;

  private soundtouch: SoundTouch | null = null;
  private filter: SimpleFilter | null = null;
  private scriptNode: ScriptProcessorNode | null = null;

  private eqNodes: BiquadFilterNode[] = [];
  private leftGainNode: GainNode | null = null;
  private rightGainNode: GainNode | null = null;
  private masterGainNode: GainNode | null = null;

  private isPlaying = false;
  private currentFrame = 0;

  private speedPct = 100;
  private semitones = 0;
  private cents = 0;
  private eqGains: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  private balance = 0;
  private masterVolume = 0.9;

  private loopEnabled = false;
  private loopStartSec = 0;
  private loopEndSec = 0;

  private callbacks: AudioEngineCallbacks;
  private rafId: number | null = null;
  private loopTriggerPending = false;

  constructor(callbacks: AudioEngineCallbacks) {
    this.callbacks = callbacks;
  }

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
      this.buildOutputChain();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private buildOutputChain(): void {
    if (!this.ctx) return;

    this.eqNodes = EQ_BANDS.map((band, i) => {
      const node = this.ctx!.createBiquadFilter();
      node.type = band.type;
      node.frequency.value = band.frequency;
      if (band.q !== undefined) {
        node.Q.value = band.q;
      }
      node.gain.value = this.eqGains[i];
      return node;
    });

    for (let i = 0; i < this.eqNodes.length - 1; i++) {
      this.eqNodes[i].connect(this.eqNodes[i + 1]);
    }

    const splitter = this.ctx.createChannelSplitter(2);
    const merger = this.ctx.createChannelMerger(2);
    this.leftGainNode = this.ctx.createGain();
    this.rightGainNode = this.ctx.createGain();
    this.masterGainNode = this.ctx.createGain();

    const bal = computeBalanceGains(this.balance);
    this.leftGainNode.gain.value = bal.left;
    this.rightGainNode.gain.value = bal.right;
    this.masterGainNode.gain.value = this.masterVolume;

    this.eqNodes[this.eqNodes.length - 1].connect(splitter);
    splitter.connect(this.leftGainNode, 0);
    splitter.connect(this.rightGainNode, 1);
    this.leftGainNode.connect(merger, 0, 0);
    this.rightGainNode.connect(merger, 0, 1);
    merger.connect(this.masterGainNode);
    this.masterGainNode.connect(this.ctx.destination);
  }

  public async decodeFile(file: File): Promise<AudioBuffer> {
    const ctx = this.ensureContext();
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    this.loadBuffer(decoded);
    return decoded;
  }

  public loadBuffer(buffer: AudioBuffer): void {
    this.stop();
    this.audioBuffer = buffer;
    this.srcLeft = buffer.getChannelData(0);
    this.srcRight =
      buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : this.srcLeft;
    this.currentFrame = 0;
    this.callbacks.onTimeUpdate(0);
  }

  /**
   * Swaps the active AudioBuffer while preserving current playhead & playback state
   * (used for seamless live stem remixing).
   */
  public replaceBufferKeepPosition(buffer: AudioBuffer): void {
    const wasPlaying = this.isPlaying;
    const savedTime = this.getCurrentTime();
    this.audioBuffer = buffer;
    this.srcLeft = buffer.getChannelData(0);
    this.srcRight =
      buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : this.srcLeft;
    const clampedSec = Math.max(0, Math.min(buffer.duration, savedTime));
    this.currentFrame = Math.floor(clampedSec * buffer.sampleRate);

    if (wasPlaying) {
      this.play();
    } else {
      this.callbacks.onTimeUpdate(clampedSec);
    }
  }

  public getBuffer(): AudioBuffer | null {
    return this.audioBuffer;
  }

  public getDuration(): number {
    return this.audioBuffer ? this.audioBuffer.duration : 0;
  }

  public getCurrentTime(): number {
    if (!this.audioBuffer) return 0;
    return this.currentFrame / this.audioBuffer.sampleRate;
  }

  public setSpeed(speedPct: number): void {
    this.speedPct = Math.max(25, Math.min(150, speedPct));
    if (this.soundtouch) {
      this.soundtouch.tempo = this.speedPct / 100;
    }
  }

  public setPitch(semitones: number, cents: number): void {
    this.semitones = semitones;
    this.cents = cents;
    if (this.soundtouch) {
      this.soundtouch.pitchSemitones = computeTotalSemitones(semitones, cents);
    }
  }

  public setEqGains(gains: [number, number, number, number, number]): void {
    this.eqGains = [...gains];
    if (this.ctx) {
      const now = this.ctx.currentTime;
      for (let i = 0; i < this.eqNodes.length; i++) {
        this.eqNodes[i].gain.setTargetAtTime(gains[i], now, 0.015);
      }
    }
  }

  public setBalance(balance: number): void {
    this.balance = balance;
    if (this.ctx && this.leftGainNode && this.rightGainNode) {
      const now = this.ctx.currentTime;
      const g = computeBalanceGains(balance);
      this.leftGainNode.gain.setTargetAtTime(g.left, now, 0.015);
      this.rightGainNode.gain.setTargetAtTime(g.right, now, 0.015);
    }
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.masterGainNode) {
      this.masterGainNode.gain.setTargetAtTime(
        this.masterVolume,
        this.ctx.currentTime,
        0.015
      );
    }
  }

  public setLoop(enabled: boolean, startSec: number, endSec: number): void {
    this.loopEnabled = enabled;
    this.loopStartSec = startSec;
    this.loopEndSec = endSec;
  }

  public seek(timeSec: number): void {
    if (!this.audioBuffer) return;
    const clamped = Math.max(0, Math.min(this.audioBuffer.duration, timeSec));
    this.currentFrame = Math.floor(clamped * this.audioBuffer.sampleRate);
    if (this.filter) {
      this.filter.sourcePosition = this.currentFrame;
    }
    this.callbacks.onTimeUpdate(clamped);
  }

  private tearDownProcessor(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.scriptNode) {
      this.scriptNode.onaudioprocess = null;
      try {
        this.scriptNode.disconnect();
      } catch {
        // ignore if already disconnected
      }
      this.scriptNode = null;
    }
    this.filter = null;
    this.soundtouch = null;
  }

  public play(): void {
    if (!this.audioBuffer || !this.srcLeft || !this.srcRight) return;
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    this.tearDownProcessor();

    // If at the very end, restart from 0 (or loop A)
    if (this.currentFrame >= this.audioBuffer.length - 512) {
      this.currentFrame =
        this.loopEnabled && this.loopEndSec > this.loopStartSec
          ? Math.floor(this.loopStartSec * this.audioBuffer.sampleRate)
          : 0;
    }

    const bufferSize = 2048;
    const source = new SliceBufferSource(
      this.srcLeft,
      this.srcRight,
      0,
      this.audioBuffer.length,
      16384
    );

    const st = new SoundTouch();
    st.tempo = this.speedPct / 100;
    st.pitchSemitones = computeTotalSemitones(this.semitones, this.cents);

    const filter = new SimpleFilter(source, st);
    filter.sourcePosition = this.currentFrame;

    const scriptNode = ctx.createScriptProcessor(bufferSize, 0, 2);
    const interleaved = new Float32Array(bufferSize * 2);

    this.soundtouch = st;
    this.filter = filter;
    this.scriptNode = scriptNode;
    this.isPlaying = true;
    this.loopTriggerPending = false;

    const sampleRate = this.audioBuffer.sampleRate;

    scriptNode.onaudioprocess = (event) => {
      const outL = event.outputBuffer.getChannelData(0);
      const outR = event.outputBuffer.getChannelData(1);

      if (!this.isPlaying || !this.filter || !this.audioBuffer) {
        outL.fill(0);
        outR.fill(0);
        return;
      }

      const framesExtracted = this.filter.extract(interleaved, bufferSize);
      for (let i = 0; i < framesExtracted; i++) {
        outL[i] = interleaved[i * 2];
        outR[i] = interleaved[i * 2 + 1];
      }
      if (framesExtracted < bufferSize) {
        outL.fill(0, framesExtracted);
        outR.fill(0, framesExtracted);
      }

      this.currentFrame = Math.min(
        this.audioBuffer.length,
        this.filter.sourcePosition
      );

      const currentSec = this.currentFrame / sampleRate;

      // Check A-B loop boundary
      if (
        this.loopEnabled &&
        this.loopEndSec > this.loopStartSec + 0.05 &&
        currentSec >= this.loopEndSec &&
        !this.loopTriggerPending
      ) {
        this.loopTriggerPending = true;
        // Let App handle loop restart (supports count-in & progressive speed-up)
        window.setTimeout(() => {
          this.callbacks.onLoopRestart();
        }, 0);
        return;
      }

      if (framesExtracted === 0) {
        this.pause();
        window.setTimeout(() => {
          this.callbacks.onEnded();
        }, 0);
      }
    };

    scriptNode.connect(this.eqNodes[0]);

    const tick = () => {
      if (!this.isPlaying) return;
      this.callbacks.onTimeUpdate(this.getCurrentTime());
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public pause(): void {
    this.isPlaying = false;
    this.tearDownProcessor();
  }

  public stop(): void {
    this.pause();
    this.currentFrame = 0;
    this.callbacks.onTimeUpdate(0);
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
