// Pure helpers for natural, low-latency spoken playback (zero DOM dependency).

export function cleanForSpeech(raw: string): string {
  return raw
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[*_`#>]+/g, " ")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\b(About this|Care steps|Watch for|Quick question)\s*:/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

const ABBREV_RE = /\b(?:dr|mr|mrs|ms|prof|vs|etc|e\.g|i\.e|no|rs)\.\s*$/i;

export function popSpeakableSentence(
  buffer: string,
  flush: boolean,
): { sentence: string; rest: string } {
  if (flush) {
    const cleaned = cleanForSpeech(buffer);
    return { sentence: cleaned, rest: "" };
  }
  const matches = Array.from(buffer.matchAll(/[।!?](?=\s|$)|\.(?=\s)|\n+/gu));
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const cut = (m.index ?? 0) + m[0].length;
    const candidate = buffer.slice(0, cut);
    if (ABBREV_RE.test(candidate)) continue;
    const cleaned = cleanForSpeech(candidate);
    if (cleaned.length >= 18) {
      return { sentence: cleaned, rest: buffer.slice(cut) };
    }
  }
  return { sentence: "", rest: buffer };
}
