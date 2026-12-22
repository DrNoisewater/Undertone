const normal = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const split = (text: string) => text.split(/\s+/u).filter(Boolean);
/** Spoken words shown ahead of the rewrite; more than the overlay's visible lines hold. */
const AHEAD = 30;
/** How far ahead to look for a rewritten word among the spoken ones (dropped fillers, reordered phrases). */
const REACH = 8;

/**
 * What the overlay shows during a rewrite: the words written so far, then the spoken words still to come.
 * `from` is the index of the first of those spoken words, so each keeps its identity as the rewrite advances.
 */
export function liveText(spoken: string, written: string): {written: string[]; ahead: string[]; from: number} {
  const raw = split(spoken), done = split(written);
  let from = 0;
  done.forEach((word, index) => {
    const want = normal(word);
    if (!want) return;
    const last = index === done.length - 1;
    for (let i = from; i < Math.min(raw.length, from + REACH); i++) {
      const have = normal(raw[i]);
      // The newest word may only be half written.
      if (have === want || (last && i === from && have.startsWith(want))) { from = i + 1; break; }
    }
  });
  return {written: done, ahead: raw.slice(from, from + AHEAD), from};
}
