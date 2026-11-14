import { randomInt } from "node:crypto";

// No ambiguous characters (0/O, 1/l/I) so passwords can be read aloud or typed.
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnpqrstuvwxyz";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%*-_";
const ALL = UPPER + LOWER + DIGITS + SYMBOLS;
const LENGTH = 14;

function pick(alphabet: string): string {
  return alphabet[randomInt(alphabet.length)];
}

/** Cryptographically random temporary password with every character class present. */
export function generateTemporaryPassword(): string {
  const required = [pick(UPPER), pick(LOWER), pick(DIGITS), pick(SYMBOLS)];
  const rest = Array.from({ length: LENGTH - required.length }, () => pick(ALL));
  const chars = [...required, ...rest];
  // Fisher–Yates shuffle with a CSPRNG.
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
