import type { AudioBufferSourceNodeLike, AudioContextLike, GainNodeLike } from './AudioSystem';
import { musicFadeLevel, type MusicFade, type MusicPlayback } from './RecordedMusic';

type BufferContext = AudioContextLike & Required<Pick<AudioContextLike, 'createBufferSource' | 'decodeAudioData'>>;

export function createBufferedMusic(ctx: AudioContextLike | null, url: string): MusicPlayback | null {
  if (!ctx?.createBufferSource || !ctx.decodeAudioData || typeof fetch !== 'function') return null;
  try {
    return new BufferedMusic(ctx as BufferContext, url);
  } catch {
    return null;
  }
}

/** The audio rendering thread wraps the decoded track with no media seek or timer at the seam. */
class BufferedMusic implements MusicPlayback {
  private readonly envelope: GainNodeLike;
  private readonly volume: GainNodeLike;
  private readonly abort = new AbortController();
  private loading?: Promise<AudioBuffer>;
  private source?: { node: AudioBufferSourceNodeLike; startedAt: number; duration: number };
  private attempt = 0;
  private position = 0;

  constructor(private readonly ctx: BufferContext, private readonly url: string) {
    this.envelope = ctx.createGain();
    this.volume = ctx.createGain();
    this.envelope.gain.value = 0;
    this.volume.gain.value = 0;
    this.envelope.connect(this.volume);
    this.volume.connect(ctx.destination);
  }

  get clock(): object {
    return this.ctx;
  }

  now(): number {
    return this.ctx.currentTime * 1000;
  }

  preload(): void {
    void this.load().catch(() => { /* Report through play if the track is selected. */ });
  }

  async play(): Promise<void> {
    const attempt = ++this.attempt;
    const buffer = await this.load();
    if (attempt !== this.attempt) return;
    if (this.ctx.state === 'closed') throw new Error('The audio context is closed');
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    // An endpoint just inside the last frame boundary avoids a repeated render quantum in Chromium.
    source.loopEnd = (buffer.length - 0.000001) / buffer.sampleRate;
    const now = this.ctx.currentTime;
    try {
      source.connect(this.envelope);
      source.start(now, this.position);
    } catch (error) {
      source.disconnect?.();
      throw error;
    }
    this.source = { node: source, startedAt: now, duration: buffer.duration };
  }

  pause(at = this.now()): void {
    this.attempt++;
    const source = this.source;
    if (!source) return;
    const elapsed = Math.max(0, at / 1000 - source.startedAt);
    this.position = (this.position + elapsed) % source.duration;
    source.node.stop();
    source.node.disconnect?.();
    this.source = undefined;
  }

  release(): void {
    this.abort.abort();
    this.pause();
    this.volume.disconnect?.();
    this.envelope.disconnect?.();
  }

  setVolume(volume: number): void {
    this.volume.gain.value = volume;
  }

  setLevel(level: number): void {
    const gain = this.envelope.gain;
    const now = this.ctx.currentTime;
    gain.cancelScheduledValues?.(now);
    if (gain.setValueAtTime) gain.setValueAtTime(level, now);
    else gain.value = level;
  }

  scheduleFade(fade: MusicFade): void {
    const gain = this.envelope.gain;
    const start = fade.startedAt / 1000;
    const duration = fade.duration / 1000;
    gain.cancelScheduledValues?.(start);
    gain.setValueAtTime?.(fade.from, start);
    // Short linear ramps approximate equal power and can be interrupted at any audio-clock time.
    const segments = 48;
    for (let step = 1; step <= segments; step++) {
      const fraction = step / segments;
      gain.linearRampToValueAtTime?.(musicFadeLevel(fade, fraction), start + duration * fraction);
    }
  }

  private load(): Promise<AudioBuffer> {
    return this.loading ??= this.fetchBuffer();
  }

  private async fetchBuffer(): Promise<AudioBuffer> {
    const response = await fetch(this.url, { signal: this.abort.signal });
    if (!response.ok) throw new Error(`Recording could not be read (${response.status})`);
    const bytes = await response.arrayBuffer();
    if (this.abort.signal.aborted) throw this.abort.signal.reason;
    return this.ctx.decodeAudioData(bytes);
  }
}
