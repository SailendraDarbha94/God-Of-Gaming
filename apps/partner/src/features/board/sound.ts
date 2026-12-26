/**
 * The alert sound: two short tones from the Web Audio API, so there is no file to load. A browser plays
 * nothing before someone has touched the page, so sound is on only while the audio context says that it
 * runs (docs/spec/09-partner-app.md, The board).
 */

const TURNED_ON_KEY = 'gog-partner-sound';

/** Two rising notes, which carry over a room of games better than one. */
const NOTES = [
  { afterSeconds: 0, hertz: 880 },
  { afterSeconds: 0.22, hertz: 1175 },
] as const;
const NOTE_SECONDS = 0.18;
/** Short enough not to be heard, long enough to take the click off a note's start and end. */
const FADE_SECONDS = 0.01;
const LOUDNESS = 0.6;

let context: AudioContext | undefined;

/** One per tab, so sound that was turned on stays on from page to page. */
function audio(): AudioContext {
  context ??= new AudioContext();
  return context;
}

export function isSoundOn(): boolean {
  return audio().state === 'running';
}

export function onSoundChange(listener: () => void): () => void {
  const changing = audio();
  changing.addEventListener('statechange', listener);
  return () => {
    changing.removeEventListener('statechange', listener);
  };
}

/** Works only from a tap or a key press; the state changes once the browser allows it. */
export function turnSoundOn(): void {
  try {
    localStorage.setItem(TURNED_ON_KEY, 'on');
  } catch (error) {
    // Storage is blocked or full: sound works all the same, and the banner asks again next time.
    console.warn('Could not remember that sound is on', error);
  }
  audio()
    .resume()
    .catch((error: unknown) => {
      console.error('Could not turn sound on', error);
    });
}

/** Whether someone turned sound on in this browser before, so that any tap may do it again. */
export function wasSoundTurnedOnHere(): boolean {
  try {
    return localStorage.getItem(TURNED_ON_KEY) !== null;
  } catch {
    return false;
  }
}

export function playAlert(): void {
  const output = audio();
  for (const { afterSeconds, hertz } of NOTES) {
    const start = output.currentTime + afterSeconds;
    const end = start + NOTE_SECONDS;
    const note = new OscillatorNode(output, { type: 'triangle', frequency: hertz });
    const volume = new GainNode(output, { gain: 0 });
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(LOUDNESS, start + FADE_SECONDS);
    volume.gain.setValueAtTime(LOUDNESS, end - FADE_SECONDS);
    volume.gain.linearRampToValueAtTime(0, end);
    note.connect(volume).connect(output.destination);
    note.start(start);
    note.stop(end);
  }
}
