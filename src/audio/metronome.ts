import { getBeatsPerBar, type TimeSignature } from "./math";

export type BeatCallback = (beatIndex: number, isAccent: boolean) => void;

/**
 * Independent Web Audio synthesized click metronome with lookahead scheduling
 * and reusable count-in helper.
 */
export class MetronomeEngine {
  private ctx: AudioContext | null = null;
  private isRunning = false;
  private bpm = 100;
  private timeSignature: TimeSignature = "4/4";
  private volume = 0.7;

  private currentBeat = 0;
  private nextNoteTime = 0;
  private timerId: number | null = null;
  private onBeat: BeatCallback | null = null;

  private countInTimers: number[] = [];
  private countInCancel: (() => void) | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setBpm(bpm: number): void {
    this.bpm = Math.max(40, Math.min(240, Math.round(bpm)));
  }

  public setTimeSignature(sig: TimeSignature): void {
    this.timeSignature = sig;
    this.currentBeat = 0;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
  }

  public setBeatCallback(cb: BeatCallback | null): void {
    this.onBeat = cb;
  }

  private scheduleClick(time: number, isAccent: boolean): void {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(isAccent ? 1320 : 880, time);
    osc.frequency.exponentialRampToValueAtTime(isAccent ? 660 : 440, time + 0.035);

    const peak = Math.max(0.001, this.volume * (isAccent ? 0.9 : 0.55));
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(time);
    osc.stop(time + 0.05);
  }

  private getStepSeconds(): number {
    // For 6/8, each click is an eighth note at compound feel (or quarter/2)
    if (this.timeSignature === "6/8") {
      return 60 / this.bpm / 2;
    }
    return 60 / this.bpm;
  }

  public start(): void {
    if (this.isRunning) return;
    const ctx = this.ensureContext();
    this.isRunning = true;
    this.currentBeat = 0;
    this.nextNoteTime = ctx.currentTime + 0.04;

    const lookaheadMs = 25;
    const scheduleAheadSec = 0.12;

    this.timerId = window.setInterval(() => {
      if (!this.isRunning || !this.ctx) return;
      const beatsPerBar = getBeatsPerBar(this.timeSignature);
      while (this.nextNoteTime < this.ctx.currentTime + scheduleAheadSec) {
        const beat = this.currentBeat;
        const isAccent =
          beat === 0 || (this.timeSignature === "6/8" && beat === 3);
        const fireTime = this.nextNoteTime;

        this.scheduleClick(fireTime, isAccent);

        const delayMs = Math.max(0, (fireTime - this.ctx.currentTime) * 1000);
        window.setTimeout(() => {
          if (this.isRunning) {
            this.onBeat?.(beat, isAccent);
          }
        }, delayMs);

        this.nextNoteTime += this.getStepSeconds();
        this.currentBeat = (this.currentBeat + 1) % beatsPerBar;
      }
    }, lookaheadMs);
  }

  public stop(): void {
    this.isRunning = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  public cancelCountIn(): void {
    for (const id of this.countInTimers) {
      window.clearTimeout(id);
    }
    this.countInTimers = [];
    if (this.countInCancel) {
      this.countInCancel();
      this.countInCancel = null;
    }
  }

  /**
   * Plays a count-in of `bars` bars at current BPM & time signature.
   * Resolves true if completed, false if cancelled.
   */
  public runCountIn(
    bars: number,
    onTick: (remainingBeats: number, currentBeatInBar: number, totalBeats: number) => void
  ): Promise<boolean> {
    this.cancelCountIn();
    if (bars <= 0) return Promise.resolve(true);

    const ctx = this.ensureContext();
    const beatsPerBar = getBeatsPerBar(this.timeSignature);
    const totalBeats = bars * beatsPerBar;
    const stepSec = this.getStepSeconds();
    const startTime = ctx.currentTime + 0.05;

    return new Promise<boolean>((resolve) => {
      let settled = false;
      this.countInCancel = () => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      };

      for (let i = 0; i < totalBeats; i++) {
        const beatInBar = i % beatsPerBar;
        const isAccent =
          beatInBar === 0 || (this.timeSignature === "6/8" && beatInBar === 3);
        const fireTime = startTime + i * stepSec;
        this.scheduleClick(fireTime, isAccent);

        const delayMs = Math.max(0, (fireTime - ctx.currentTime) * 1000);
        const tid = window.setTimeout(() => {
          if (!settled) {
            onTick(totalBeats - i, beatInBar + 1, totalBeats);
          }
        }, delayMs);
        this.countInTimers.push(tid);
      }

      const endDelayMs = Math.max(
        0,
        (startTime + totalBeats * stepSec - ctx.currentTime) * 1000
      );
      const endId = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.countInCancel = null;
          this.countInTimers = [];
          resolve(true);
        }
      }, endDelayMs);
      this.countInTimers.push(endId);
    });
  }

  public dispose(): void {
    this.stop();
    this.cancelCountIn();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
