// Records the microphone in pieces of a minute or two, cut where the speaker pauses, so a long memo is turned into
// text while it is still being spoken, and little is lost if the page is closed.
const FROM = 60, LIMIT = 150, QUIET = 0.012, HUSH = 450; // seconds, seconds, loudness, milliseconds

export class Recorder {
  // on: {piece(blob), level(0..1, seconds), ended()}
  constructor(on) { this.on = on; this.ran = 0; this.since = 0; this.paused = false; this.pending = []; }

  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    this.stream.getAudioTracks()[0].onended = () => this.on.ended();
    this.ctx = new AudioContext();
    this.ctx.resume?.().catch(() => {});
    this.ear = this.ctx.createAnalyser();
    this.ear.fftSize = 1024;
    this.ctx.createMediaStreamSource(this.stream).connect(this.ear);
    this.wave = new Float32Array(this.ear.fftSize);
    this.type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t));
    this.roll();
    this.since = performance.now();
    this.timer = setInterval(() => this.tick(), 60);
    this.hide = () => { if (document.hidden && !this.paused) this.cut(); };
    document.addEventListener('visibilitychange', this.hide);
    this.awake();
  }
  async awake() { try { this.lock = await navigator.wakeLock?.request('screen'); } catch { /* the screen may turn off */ } }

  get seconds() { return (this.ran + (this.paused || !this.since ? 0 : performance.now() - this.since)) / 1000; }

  roll() {
    const parts = [], r = new MediaRecorder(this.stream, { ...(this.type ? { mimeType: this.type } : {}), audioBitsPerSecond: 48000 });
    r.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    this.pending.push(new Promise(ok => { r.onstop = () => { if (parts.length && !this.dropped) this.on.piece(new Blob(parts, { type: r.mimeType })); ok(); }; }));
    r.start();
    this.rec = r;
    this.from = this.seconds;
    this.quiet = 0;
  }
  cut() { if (this.rec?.state !== 'recording' || this.seconds - this.from < 1) return; this.rec.stop(); this.roll(); }

  tick() {
    if (this.paused) return;
    this.ear.getFloatTimeDomainData(this.wave);
    const loud = Math.sqrt(this.wave.reduce((s, x) => s + x * x, 0) / this.wave.length), now = performance.now();
    this.quiet = loud < QUIET ? this.quiet || now : 0;
    const len = this.seconds - this.from;
    if (len > LIMIT || (len > FROM && this.quiet && now - this.quiet > HUSH)) this.cut();
    this.on.level(Math.min(1, loud * 7), this.seconds);
  }
  pause() { if (this.paused) return; this.ran = this.seconds * 1000; this.paused = true; if (this.rec.state === 'recording') this.rec.pause(); }
  resume() { if (!this.paused) return; this.since = performance.now(); this.paused = false; if (this.rec.state === 'paused') this.rec.resume(); this.awake(); }

  // Resolves when the last piece has been handed over. drop: the recording is thrown away.
  async stop(drop) {
    this.dropped = drop;
    this.pause();
    clearInterval(this.timer);
    document.removeEventListener('visibilitychange', this.hide);
    if (this.rec && this.rec.state !== 'inactive') this.rec.stop();
    await Promise.all(this.pending);
    this.stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
    this.ctx?.close().catch(() => {});
    this.lock?.release().catch(() => {});
  }
}

// The same sound as plain 16 kHz WAV, for when the server cannot read this browser's own format.
export async function toWav(blob) {
  const ctx = new OfflineAudioContext(1, 1, 16000), sound = await ctx.decodeAudioData(await blob.arrayBuffer());
  const mix = new OfflineAudioContext(1, Math.ceil(sound.duration * 16000), 16000), src = mix.createBufferSource();
  src.buffer = sound; src.connect(mix.destination); src.start();
  const pcm = (await mix.startRendering()).getChannelData(0), v = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const word = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); word(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); word(36, 'data'); v.setUint32(40, pcm.length * 2, true);
  pcm.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return new Blob([v], { type: 'audio/wav' });
}
