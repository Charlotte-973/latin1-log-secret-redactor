import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// The patterns only name ASCII characters, and every byte of a multi-byte
// UTF-8 character is >= 0x80, which no pattern matches and which is not a
// word character. So the log can be handled byte-wise as latin1: each byte
// becomes one character, matches are the same as on the decoded text, and
// writing latin1 reproduces every untouched byte exactly. This skips the
// UTF-8 decode/encode of a multi-megabyte log.

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const name = readdirSync(inDir)[0];
let text = readFileSync(inDir + '/' + name, 'latin1');

// Pass 1: API keys.
text = text.replace(/(sk|pk|mfk)_[A-Za-z0-9_-]{12,}/g, '[KEY]');

// Pass 2: emails, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g.
// The regex backtracks heavily on ordinary log text, so this pass scans by
// hand around each '@' (every match holds exactly one, since neither side
// of the pattern allows '@'). It reproduces the regex exactly:
//  - '@'s are considered left to right, resuming after each match, which
//    gives the leftmost match first (a match using a later '@' must start
//    after the earlier '@', so it cannot start earlier than a match that
//    uses the earlier one).
//  - The local part is the whole run of local characters ending at the
//    '@', cut at the resume point: the regex's greedy local part can only
//    succeed at its full length, because backing it up would put a local
//    character where the '@' must be.
//  - The domain is the run of domain characters after the '@'; the greedy
//    domain part backtracks to the rightmost dot that has at least one
//    domain character before it and at least two letters after it, and the
//    match ends after the full run of letters following that dot.
const LOCAL = new Uint8Array(256);
const DOMAIN = new Uint8Array(256);
const LETTER = new Uint8Array(256);
for (let c = 0; c < 256; c++) {
  const digit = c >= 48 && c <= 57;
  const letter = (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
  if (letter) LETTER[c] = 1;
  if (digit || letter || c === 46 || c === 95 || c === 37 || c === 43 || c === 45) LOCAL[c] = 1;
  if (digit || letter || c === 46 || c === 45) DOMAIN[c] = 1;
}

{
  const n = text.length;
  let pieces = null;
  let last = 0; // start of the not-yet-copied span
  let resume = 0; // regex search resumes here after a match
  let pos = 0;
  for (;;) {
    const at = text.indexOf('@', pos);
    if (at < 0) break;
    pos = at + 1;
    if (at <= resume) continue;
    let s = at - 1;
    while (s >= resume && LOCAL[text.charCodeAt(s)]) s--;
    s++;
    if (s === at) continue; // empty local part
    let q = at + 1;
    while (q < n && DOMAIN[text.charCodeAt(q)]) q++;
    let end = -1;
    for (let d = q - 3; d >= at + 2; d--) {
      if (text.charCodeAt(d) === 46 && LETTER[text.charCodeAt(d + 1)] && LETTER[text.charCodeAt(d + 2)]) {
        end = d + 3;
        while (end < n && LETTER[text.charCodeAt(end)]) end++;
        break;
      }
    }
    if (end < 0) continue;
    if (pieces === null) pieces = [];
    pieces.push(text.slice(last, s), '[EMAIL]');
    last = end;
    resume = end;
    pos = end;
  }
  if (pieces !== null) {
    pieces.push(text.slice(last));
    text = pieces.join('');
  }
}

// Pass 3: card numbers.
text = text.replace(/\b(?:\d{4}[- ]?){3}\d{4}\b/g, '[CARD]');

writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', text, 'latin1');
