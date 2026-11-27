const blockedWords = new Set([
  "asshole",
  "banchod",
  "bastard",
  "bainchod",
  "bitch",
  "bokachoda",
  "bullshit",
  "cunt",
  "dickhead",
  "dumbass",
  "fucker",
  "fucking",
  "fuck",
  "harami",
  "idiot",
  "khanki",
  "madarchod",
  "moron",
  "motherfucker",
  "prick",
  "retard",
  "shit",
  "slut",
  "whore",
  "খানকি",
  "মাদারচোদ",
  "হারামি",
]);

const substitutions: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  "$": "s",
  "!": "i",
};

function normalizeComment(comment: string) {
  return comment
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[013457@$!]/g, (character) => substitutions[character])
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/(.)\1{2,}/gu, "$1")
    .trim();
}

export function containsAbusiveLanguage(comment: string) {
  const words = normalizeComment(comment).split(/\s+/).filter(Boolean);

  if (words.some((word) => blockedWords.has(word))) return true;

  // Catch short separated fragments such as "f.u.c.k" and "sh!t".
  for (let start = 0; start < words.length; start += 1) {
    let joined = "";
    for (let end = start; end < Math.min(start + 4, words.length); end += 1) {
      if (words[end].length > 2) break;
      joined += words[end];
      if (blockedWords.has(joined)) return true;
    }
  }

  return false;
}
