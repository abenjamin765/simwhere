/**
 * Original procedural Web Audio soundscape & tactile UI sounds.
 * Zero external audio files. Activates cleanly on first user gesture and can be muted.
 */

export class DioramaAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private riverGain: GainNode | null = null;
  private muted = false;
  private started = false;

  public get isMuted(): boolean {
    return this.muted;
  }

  public ensureStarted(): void {
    if (this.started || typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.32;
    this.masterGain.connect(this.ctx.destination);

    // Subtle filtered pink-ish noise for the valley river murmur
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2) * 0.55;
    }

    const riverSource = this.ctx.createBufferSource();
    riverSource.buffer = noiseBuffer;
    riverSource.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 460;
    filter.Q.value = 0.7;

    this.riverGain = this.ctx.createGain();
    this.riverGain.gain.value = 0.16;

    riverSource.connect(filter);
    filter.connect(this.riverGain);
    this.riverGain.connect(this.masterGain);
    riverSource.start();
    this.started = true;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.32, this.ctx.currentTime, 0.08);
    }
    return this.muted;
  }

  /** Soft wooden click when selecting a tool or inspecting an object. */
  public playWoodClick(): void {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.045);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  /** Tactile gravel crunch when laying a road. */
  public playRoadCrunch(tileCount: number): void {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const count = Math.min(6, Math.max(1, tileCount));
    for (let i = 0; i < count; i++) {
      const t = this.ctx.currentTime + i * 0.045;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(175 + i * 18, t);
      osc.frequency.exponentialRampToValueAtTime(95, t + 0.06);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.07);
    }
  }

  /** Warm two-note chime when a family arrives or the Old Mill reopens. */
  public playGentleChime(): void {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const notes = [523.25, 659.25]; // C5 -> E5
    notes.forEach((freq, idx) => {
      const t = this.ctx!.currentTime + idx * 0.12;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.48);
    });
  }

  public dispose(): void {
    this.ctx?.close();
    this.ctx = null;
  }
}
