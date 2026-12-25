/**
 * Accès au panel administrateur.
 * Le code secret n'est jamais stocké en clair ni affiché dans l'interface :
 * seule son empreinte (cyrb53 salée) est conservée ici, et les actions
 * d'administration revérifient l'empreinte avant toute modification.
 */
const SALT = "horse-legends-admin-v1:";
const EXPECTED_HASH = "811adca9d81e1890";

function cyrb53(str: string, seed = 0): string {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

/** Vrai si le code saisi est le code administrateur. */
export function verifyAdminCode(input: string): boolean {
  const candidate = cyrb53(SALT + input.trim());
  let diff = candidate.length ^ EXPECTED_HASH.length;
  for (let i = 0; i < candidate.length; i++) diff |= candidate.charCodeAt(i) ^ EXPECTED_HASH.charCodeAt(i);
  return diff === 0;
}
