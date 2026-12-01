export const RECORDED_CROSSFADE_MS = 550;

export type MusicElement = Pick<HTMLAudioElement,
  'loop' | 'muted' | 'volume' | 'preload' | 'onerror' | 'play' | 'pause' | 'load' | 'removeAttribute'>;

interface Track {
  url: string;
  audio: MusicElement;
  rememberPosition: boolean;
  state: 'paused' | 'pending' | 'playing' | 'blocked';
  attempt: number;
  level: number;
  fade?: { from: number; to: number; startedAt: number };
}

/**
 * Media elements play ordinary web assets, Electron file URLs and embedded offline tracks
 * through the same path. Apply our own music gain to avoid media-element source CORS rules.
 */
export class RecordedMusic {
  private readonly tracks = new Map<string, Track>();
  private readonly failed = new Set<string>();
  private requested?: Track;
  private active?: Track;
  private prefetched?: Track;
  private timer?: ReturnType<typeof setInterval>;
  private volume = 0;

  constructor(
    private readonly createAudio: (url: string) => MusicElement | null,
    private readonly onPlaying: () => void,
    private readonly onFailure: (crossfade: boolean) => void
  ) {}

  get hasActiveTrack(): boolean {
    return this.active !== undefined;
  }

  setVolume(volume: number): void {
    this.volume = volume;
    for (const track of this.tracks.values()) this.applyVolume(track);
  }

  select(url: string, rememberPosition: boolean, fromGesture: boolean): boolean {
    if (this.requested?.url !== url) this.discardRequest();
    const track = this.getTrack(url, rememberPosition);
    if (!track) return false;
    if (track === this.prefetched) this.prefetched = undefined;
    this.requested = track;
    if (track.state === 'playing') {
      this.promote(track);
      return true;
    }
    if (track.state === 'pending') return true;
    if (track.state === 'blocked' && !fromGesture) return false;

    track.state = 'pending';
    const entry = track;
    const attempt = ++track.attempt;
    try {
      void Promise.resolve(track.audio.play()).then(() => {
        if (entry.attempt !== attempt || this.requested !== entry) return;
        entry.state = 'playing';
        this.promote(entry);
      }, (error: unknown) => {
        if (entry.attempt === attempt) this.fail(entry, error);
      });
    } catch (error) {
      this.fail(track, error);
      return false;
    }
    return true;
  }

  prefetch(url: string, rememberPosition: boolean): void {
    if (this.tracks.has(url) || this.failed.has(url)) return;
    if (this.prefetched) this.release(this.prefetched);
    const track = this.getTrack(url, rememberPosition);
    if (!track) return;
    this.prefetched = track;
    track.audio.load();
  }

  fadeOut(): boolean {
    const wasAudible = this.active !== undefined;
    this.active = undefined;
    for (const track of this.tracks.values()) {
      if (track.state === 'playing') this.fadeTo(track, 0);
    }
    return wasAudible;
  }

  clear(): boolean {
    this.discardRequest();
    return this.fadeOut();
  }

  pause(): void {
    this.active = undefined;
    this.stopTimer();
    if (this.prefetched) this.release(this.prefetched);
    for (const track of this.tracks.values()) {
      if (track === this.requested || track.rememberPosition) this.pauseTrack(track);
      else this.release(track);
    }
  }

  destroy(): void {
    this.requested = undefined;
    this.active = undefined;
    this.stopTimer();
    for (const track of this.tracks.values()) this.release(track);
    this.failed.clear();
  }

  private discardRequest(): void {
    const track = this.requested;
    this.requested = undefined;
    if (!track || track.state === 'playing') return;
    if (track.rememberPosition) this.pauseTrack(track);
    else this.release(track);
  }

  private getTrack(url: string, rememberPosition: boolean): Track | undefined {
    if (this.failed.has(url)) return;
    const existing = this.tracks.get(url);
    if (existing) return existing;
    try {
      const audio = this.createAudio(url);
      if (!audio) return;
      audio.preload = 'auto';
      audio.loop = true;
      const track: Track = { url, audio, rememberPosition, level: 0, state: 'paused', attempt: 0 };
      audio.onerror = () => this.fail(track);
      this.tracks.set(url, track);
      this.applyVolume(track);
      return track;
    } catch {
      this.failed.add(url);
    }
  }

  private promote(track: Track): void {
    if (track === this.active) return;
    this.active = track;
    for (const other of this.tracks.values()) {
      if (other.state === 'playing') this.fadeTo(other, other === track ? 1 : 0);
    }
    this.onPlaying();
  }

  private fail(track: Track, error?: unknown): void {
    const requested = track === this.requested;
    const blocked = !!error && typeof error === 'object' && 'name' in error && error.name === 'NotAllowedError';
    if (blocked) {
      this.pauseTrack(track);
      track.state = 'blocked';
    } else {
      this.failed.add(track.url);
      this.release(track);
      if (requested) this.requested = undefined;
    }
    if (requested) this.onFailure(this.fadeOut());
    else if (track === this.active) this.active = undefined;
  }

  private fadeTo(track: Track, to: number): void {
    if (track.fade?.to === to) return;
    if (!track.fade && track.level === to) {
      if (to === 0) this.retire(track);
      return;
    }
    track.fade = { from: track.level, to, startedAt: performance.now() };
    this.timer ??= setInterval(() => this.advance(), 16);
  }

  private advance(): void {
    const now = performance.now();
    for (const track of this.tracks.values()) {
      const fade = track.fade;
      if (!fade) continue;
      const fraction = Math.min(1, (now - fade.startedAt) / RECORDED_CROSSFADE_MS);
      track.level = fade.from + (fade.to - fade.from) * fraction;
      this.applyVolume(track);
      if (fraction >= 1) {
        track.fade = undefined;
        if (fade.to === 0) this.retire(track);
      }
    }
    if (![...this.tracks.values()].some(track => track.fade)) this.stopTimer();
  }

  private retire(track: Track): void {
    if (track.rememberPosition) this.pauseTrack(track);
    else this.release(track);
  }

  private pauseTrack(track: Track): void {
    track.attempt++;
    track.state = 'paused';
    track.fade = undefined;
    track.level = 0;
    this.applyVolume(track);
    track.audio.pause();
  }

  private release(track: Track): void {
    if (track === this.prefetched) this.prefetched = undefined;
    track.audio.onerror = null;
    this.pauseTrack(track);
    track.audio.removeAttribute('src');
    track.audio.load();
    this.tracks.delete(track.url);
  }

  private applyVolume(track: Track): void {
    track.audio.volume = this.volume * track.level;
    track.audio.muted = this.volume <= 0;
  }

  private stopTimer(): void {
    if (this.timer !== undefined) clearInterval(this.timer);
    this.timer = undefined;
  }
}
