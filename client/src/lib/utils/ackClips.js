const NEUTRAL_ACK_PHRASES = ['Okay.', 'Got it.', 'Noted.', 'Understood.'];

let ackIndex = 0;

/**
 * Picks the next neutral acknowledgment phrase deterministically (round-robin).
 *
 * @returns {string}
 */
export function getNextNeutralAck() {
  const phrase = NEUTRAL_ACK_PHRASES[ackIndex % NEUTRAL_ACK_PHRASES.length];
  ackIndex += 1;
  return phrase;
}

/**
 * Plays an immediate neutral acknowledgment cue on submit (0 API calls) to mask LLM latency.
 * Falls back cleanly to silent no-op if speechSynthesis is unavailable or muted.
 *
 * @param {{ enabled?: boolean }} [options]
 * @returns {string} The chosen neutral phrase
 */
export function playNeutralAckClip({ enabled = true } = {}) {
  const phrase = getNextNeutralAck();
  if (!enabled || typeof window === 'undefined' || !window.speechSynthesis) {
    return phrase;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(phrase);
    utterance.lang = 'en-IN';
    utterance.rate = 1.05;
    utterance.volume = 0.85;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Graceful no-op in restricted browser contexts
  }

  return phrase;
}
