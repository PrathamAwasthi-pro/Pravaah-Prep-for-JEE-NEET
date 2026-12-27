export type AmbientSoundId = 'off' | 'rain' | 'brown' | 'white' | 'library';

export const AMBIENT_SOUNDS: Array<{ id: AmbientSoundId; label: string; description: string }> = [
  { id: 'off', label: 'Off', description: 'Silent study mode' },
  { id: 'rain', label: 'Rain', description: 'Soft steady rainfall' },
  { id: 'brown', label: 'Brown', description: 'Deep warm low-frequency hum' },
  { id: 'white', label: 'White', description: 'Gentle air-filtered static' },
  { id: 'library', label: 'Library', description: 'Quiet room tone & soft swell' },
];

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sourceNodes: AudioNode[] = [];
  private lfoNodes: OscillatorNode[] = [];
  private activeSound: AmbientSoundId = 'off';
  private volume = 0.4;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, type: 'white' | 'pink' | 'brown'): AudioBuffer {
    const durationSec = 4;
    const length = ctx.sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (type === 'white') {
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    if (type === 'pink') {
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
        b6 = white * 0.115926;
      }
      return buffer;
    }

    // Brown noise
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.8;
    }
    return buffer;
  }

  private stopCurrentNodes(): void {
    for (const osc of this.lfoNodes) {
      try {
        osc.stop();
      } catch {
        // Already stopped
      }
      osc.disconnect();
    }
    this.lfoNodes = [];

    for (const node of this.sourceNodes) {
      if ('stop' in node && typeof (node as AudioBufferSourceNode).stop === 'function') {
        try {
          (node as AudioBufferSourceNode).stop();
        } catch {
          // Already stopped
        }
      }
      node.disconnect();
    }
    this.sourceNodes = [];

    if (this.masterGain) {
      this.masterGain.disconnect();
      this.masterGain = null;
    }
  }

  public setSound(sound: AmbientSoundId, volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (sound === 'off') {
      this.activeSound = 'off';
      if (this.masterGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0, now, 0.08);
        window.setTimeout(() => {
          if (this.activeSound === 'off') {
            this.stopCurrentNodes();
          }
        }, 280);
      } else {
        this.stopCurrentNodes();
      }
      return;
    }

    if (this.activeSound === sound && this.masterGain && this.ctx) {
      this.setVolume(this.volume);
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    this.stopCurrentNodes();
    this.activeSound = sound;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, ctx.currentTime);
    master.connect(ctx.destination);
    this.masterGain = master;

    if (sound === 'white') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'white');
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 3200;

      const trim = ctx.createGain();
      trim.gain.value = 0.22;

      src.connect(filter);
      filter.connect(trim);
      trim.connect(master);
      src.start();
      this.sourceNodes.push(src, filter, trim);
    } else if (sound === 'brown') {
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 'brown');
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 520;

      const trim = ctx.createGain();
      trim.gain.value = 0.55;

      src.connect(filter);
      filter.connect(trim);
      trim.connect(master);
      src.start();
      this.sourceNodes.push(src, filter, trim);
    } else if (sound === 'rain') {
      const pink = ctx.createBufferSource();
      pink.buffer = this.createNoiseBuffer(ctx, 'pink');
      pink.loop = true;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.value = 1150;
      bandpass.Q.value = 0.45;

      const highShelf = ctx.createBiquadFilter();
      highShelf.type = 'highshelf';
      highShelf.frequency.value = 3600;
      highShelf.gain.value = -5;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.14;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain);
      lfoGain.connect(bandpass.frequency);

      const trim = ctx.createGain();
      trim.gain.value = 0.85;

      pink.connect(bandpass);
      bandpass.connect(highShelf);
      highShelf.connect(trim);
      trim.connect(master);
      pink.start();
      lfo.start();

      this.sourceNodes.push(pink, bandpass, highShelf, lfoGain, trim);
      this.lfoNodes.push(lfo);
    } else if (sound === 'library') {
      const brown = ctx.createBufferSource();
      brown.buffer = this.createNoiseBuffer(ctx, 'brown');
      brown.loop = true;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 290;

      const brownTrim = ctx.createGain();
      brownTrim.gain.value = 0.42;

      const pink = ctx.createBufferSource();
      pink.buffer = this.createNoiseBuffer(ctx, 'pink');
      pink.loop = true;

      const murmurFilter = ctx.createBiquadFilter();
      murmurFilter.type = 'bandpass';
      murmurFilter.frequency.value = 620;
      murmurFilter.Q.value = 1.1;

      const murmurTrim = ctx.createGain();
      murmurTrim.gain.value = 0.25;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.08;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.09;
      lfo.connect(lfoDepth);
      lfoDepth.connect(murmurTrim.gain);

      brown.connect(lowpass);
      lowpass.connect(brownTrim);
      brownTrim.connect(master);

      pink.connect(murmurFilter);
      murmurFilter.connect(murmurTrim);
      murmurTrim.connect(master);

      brown.start();
      pink.start();
      lfo.start();

      this.sourceNodes.push(brown, lowpass, brownTrim, pink, murmurFilter, murmurTrim, lfoDepth);
      this.lfoNodes.push(lfo);
    }

    master.gain.setTargetAtTime(this.volume * 0.65, ctx.currentTime, 0.14);
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx && this.activeSound !== 'off') {
      this.masterGain.gain.setTargetAtTime(this.volume * 0.65, this.ctx.currentTime, 0.06);
    }
  }

  public playCompletionChime(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const tones = [
      { freq: 523.25, delay: 0, dur: 1.1, gain: 0.14 }, // C5
      { freq: 659.25, delay: 0.16, dur: 1.2, gain: 0.12 }, // E5
      { freq: 783.99, delay: 0.34, dur: 1.45, gain: 0.1 }, // G5
    ];

    for (const tone of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(tone.freq, now + tone.delay);

      gain.gain.setValueAtTime(0.0001, now + tone.delay);
      gain.gain.exponentialRampToValueAtTime(tone.gain, now + tone.delay + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + tone.delay + tone.dur);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + tone.delay);
      osc.stop(now + tone.delay + tone.dur + 0.05);
    }
  }
}

export const ambientAudio = new AmbientAudioEngine();
