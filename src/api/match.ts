/** Confronto tollerante tra titoli e autori, per scegliere il risultato giusto in una ricerca per testo. */

export function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' e ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Titolo principale: senza sottotitolo, serie tra parentesi e articoli iniziali. */
export function mainTitle(s: string): string {
  const base = s.split(/[:(\[]/)[0] ?? s;
  return norm(base).replace(/^(il|lo|la|i|gli|le|l|un|uno|una|the|a|an) /, '');
}

export function titleMatches(wanted: string, found: string): boolean {
  const a = mainTitle(wanted);
  const b = mainTitle(found);
  if (!a || !b) return false;
  if (a === b || b.startsWith(a) || a.startsWith(b)) return true;
  // "Ma gli androidi sognano…" contiene "Gli androidi sognano…": vale solo per titoli lunghi.
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return short.length >= 12 && long.includes(short);
}

/** Vero se almeno un cognome dell'autore cercato compare tra gli autori trovati (o se non si sa l'autore). */
export function authorMatches(wanted: string[], found: string): boolean {
  if (wanted.length === 0) return true;
  const f = norm(found);
  return wanted.some((w) => {
    const parts = norm(w).split(' ').filter((p) => p.length > 2);
    const last = parts[parts.length - 1];
    return !!last && f.includes(last);
  });
}
