// Reads text aloud with the voices of the device. Nothing is recorded or stored.
import { langOf, sayable } from './lib.js';

const synth = window.speechSynthesis;
export const can = !!synth && 'SpeechSynthesisUtterance' in window;
if (can) synth.getVoices(); // some browsers load the list only once it is asked for

// Android writes iw_IL where others write he-IL.
const plain = l => l.toLowerCase().replace('_', '-').replace(/^iw\b/, 'he');
// The device's own voices come first: some browsers also list voices that send the text to a server.
function voiceFor(lang) {
  const home = plain(navigator.language), fit = synth.getVoices().filter(v => plain(v.lang).split('-')[0] === lang);
  const rank = v => (v.localService ? 4 : 0) + (plain(v.lang) === home ? 2 : 0) + (v.default ? 1 : 0);
  return fit.sort((a, b) => rank(b) - rank(a))[0];
}

export class Speaker {
  // items: [{text() -> [part, ...]}], each part a text in one language. changed() runs when the state does.
  // `done` is set after the last one.
  constructor(items, changed) { Object.assign(this, { items, changed, at: -1, playing: false, done: false, trouble: '', turn: 0 }); }
  play() {
    if (this.playing || !this.items.length) return;
    this.playing = true;
    if (this.at < 0) this.open(0);
    this.awake();
    this.say();
  }
  // Not the browser's own pause, which on Android ends the speech. Going on starts the last sentence again.
  pause() { this.playing = false; this.hush(); this.changed(); }
  stop() { this.changed = () => {}; this.pause(); }
  next() { if (this.at < this.items.length - 1) this.move(this.at + 1); }
  // Back starts this one again, or goes to the one before when it has only just started.
  back() { this.move(Date.now() - this.since < 3000 ? Math.max(0, this.at - 1) : this.at); }
  move(to) { this.hush(); this.open(to); if (this.playing) this.say(); else this.changed(); }
  open(i) {
    this.at = i; this.n = 0; this.since = Date.now(); this.trouble = '';
    this.lines = this.items[i].text().flatMap(t => { const lang = langOf(t, navigator.language); return sayable(t).map(text => ({ text, lang })); });
  }
  hush() { this.turn++; this.now = null; synth.cancel(); }
  say() {
    if (this.n >= this.lines.length) {
      if (this.at < this.items.length - 1) { this.open(this.at + 1); return this.say(); }
      this.done = true;
      return this.pause();
    }
    const { text, lang } = this.lines[this.n], voice = voiceFor(lang), turn = ++this.turn;
    if (!voice && synth.getVoices().length) {
      this.trouble = `This device has no voice for ${new Intl.DisplayNames(undefined, { type: 'language' }).of(lang)}. You can add one in its text-to-speech settings.`;
      return this.pause();
    }
    const u = this.now = new SpeechSynthesisUtterance(text); // kept, because Chrome drops the end of speech nobody holds
    u.lang = voice ? voice.lang.replace('_', '-') : lang;
    if (voice) u.voice = voice;
    u.onend = () => { if (turn === this.turn) { this.n++; this.say(); } };
    u.onerror = () => { if (turn === this.turn) { this.trouble = 'Reading aloud stopped. Tap play to go on.'; this.pause(); } };
    // Right after a cancel Chrome can lose what comes next. The first time must be at once, or iPhones refuse it.
    if (synth.speaking || synth.pending) setTimeout(() => { if (turn === this.turn) synth.speak(u); }, 80); else synth.speak(u);
    this.changed();
  }
  // Keeps the screen on, because phones stop reading when it goes off.
  async awake() {
    try {
      const lock = await navigator.wakeLock.request('screen'), wait = setInterval(() => { if (!this.playing) { clearInterval(wait); lock.release(); } }, 1000);
      lock.onrelease = () => clearInterval(wait);
    } catch { /* not every browser can */ }
  }
}
