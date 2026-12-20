import { mergeBookResults, titleScore, type BookResult } from '../books';

const b = (title: string, author: string, source: 'openlibrary' | 'apple', extra: Partial<BookResult> = {}): BookResult => ({
  key: `${source}:${title}:${author}`,
  title,
  authors: author ? [author] : [],
  source,
  cover_url: 'https://example.com/c.jpg',
  ...extra,
});

describe('titleScore', () => {
  it('premia il titolo uguale, poi quello che inizia così', () => {
    expect(titleScore('il nome della rosa', 'Il nome della rosa')).toBe(100);
    expect(titleScore('dune', 'Dune Messiah')).toBeGreaterThan(titleScore('dune', 'Children of Dune'));
    expect(titleScore('the boys', 'To All the Boys I Loved Before')).toBeLessThan(50);
    expect(titleScore('gattopardo', 'Il barone rampante')).toBe(0);
  });
});

describe('mergeBookResults', () => {
  it('unisce le due fonti, toglie i doppioni e ordina con un criterio unico', () => {
    const ol = [
      b('"Il nome della rosa"', 'Margherita Ganeri', 'openlibrary', { cover_url: null }),
      b('Il nome della rosa', 'Umberto Eco', 'openlibrary', { isbn13: '9788845292613', cover_url: null }),
      b('Il nome della rosa', '', 'openlibrary', { cover_url: null }),
    ];
    const ap = [
      b('Il nome della rosa di Umberto Eco (Analisi del libro)', 'Claire Mathot', 'apple'),
      b('Il nome della rosa', 'Umberto Eco', 'apple', { description: 'Trama' }),
    ];
    const r = mergeBookResults('il nome della rosa', ol, ap, 'it');
    expect(r[0]).toMatchObject({ title: 'Il nome della rosa', authors: ['Umberto Eco'], isbn13: '9788845292613', description: 'Trama' });
    // Il doppione di Apple ha dato copertina e trama al risultato di Open Library.
    expect(r[0].cover_url).toBe('https://example.com/c.jpg');
    expect(r.filter((x) => x.authors?.[0] === 'Umberto Eco')).toHaveLength(1);
    // Le guide allo studio vanno in fondo.
    expect(r[r.length - 1].title).toContain('Analisi del libro');
  });

  it('preferisce la copertina di Apple, che è dell’edizione nella lingua dell’app', () => {
    const r = mergeBookResults(
      'il nome della rosa',
      [b('Il nome della rosa', 'Umberto Eco', 'openlibrary', { cover_url: 'https://ol/the-name-of-the-rose.jpg' })],
      [b('Il nome della rosa', 'Umberto Eco', 'apple', { cover_url: 'https://apple/il-nome-della-rosa.jpg' })],
      'it',
    );
    expect(r[0].cover_url).toBe('https://apple/il-nome-della-rosa.jpg');
  });

  it('riconosce il cognome dell’autore nella ricerca', () => {
    const r = mergeBookResults('eco pendolo', [b('Colloqui con Umberto Eco', 'Thomas Stauder', 'openlibrary')], [b('Il pendolo di Foucault', 'Umberto Eco', 'apple')], 'it');
    expect(r[0].title).toBe('Il pendolo di Foucault');
  });
});
