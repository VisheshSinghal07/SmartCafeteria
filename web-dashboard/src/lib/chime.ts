/** A soft two-note chime, made in the browser so there is no sound file to ship. */
let context: AudioContext | null = null;

const audio = () => (context ??= new AudioContext());

/** Browsers keep sound off until the page has been clicked or typed on; call this from either. */
export const unlockSound = () => void audio().resume().catch(() => undefined);

export const soundBlocked = () => audio().state !== 'running';

const ring = (ctx: AudioContext, level: number) => {
  [660, 880, 660, 880].forEach((frequency, i) => {
    const start = ctx.currentTime + 0.02 + i * 0.2;
    const tone = ctx.createOscillator();
    const volume = ctx.createGain();
    tone.type = 'sine';
    tone.frequency.value = frequency;
    // A gentle fade in and out so it never clicks or startles.
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(level, start + 0.03);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
    tone.connect(volume).connect(ctx.destination);
    tone.start(start);
    tone.stop(start + 0.5);
  });
};

/** `volume` is the slider position, 0 to 100. */
export const playChime = (volume: number) => {
  if (volume <= 0) return;
  const ctx = audio();
  const level = (volume / 100) * 0.6;
  if (ctx.state === 'running') return ring(ctx, level);
  // The browser may have paused the audio while the tab sat idle. Wake it, but
  // don't play a stale chime much later if it is still blocked.
  const asked = Date.now();
  void ctx
    .resume()
    .then(() => Date.now() - asked < 1500 && ring(ctx, level))
    .catch(() => undefined);
};
