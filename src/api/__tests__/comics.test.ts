import type { AppleBook } from '../books';
import { fromGcd, groupComics, rankGcd } from '../comics';

const ap = (trackName: string, artistName = 'Hugo Pratt', id = Math.random()): AppleBook => ({
  trackName,
  artistName,
  trackId: id,
  artworkUrl100: `https://example.com/${encodeURIComponent(trackName)}/100x100bb.jpg`,
  genreIds: ['9026', '38'],
  releaseDate: '2020-01-01T00:00:00Z',
});

describe('groupComics', () => {
  it('raggruppa i volumi per serie, una volta per numero, con il totale dal titolo', () => {
    const g = groupComics([
      ap('Corto Maltese - 4. Tango'),
      ap('Corto Maltese - 1. La giovinezza'),
      ap('Corto Maltese - 1. La giovinezza (edizione colore)'),
      ap('The Boys Deluxe 2 (di 6)', 'Garth Ennis & Darick Robertson'),
      ap('Blankets', 'Craig Thompson'),
    ]);
    expect(g.map((x) => x.title)).toEqual(['Corto Maltese', 'The Boys Deluxe', 'Blankets']);
    expect(g[0].volumes.map((v) => v.n)).toEqual([1, 4]);
    expect(g[0].total_volumes).toBe(4);
    // La copertina è quella del primo volume.
    expect(g[0].cover_url).toContain('giovinezza');
    expect(g[1].total_volumes).toBe(6);
    expect(g[1].authors).toEqual(['Garth Ennis', 'Darick Robertson']);
    // Senza numero: graphic novel, un volume.
    expect(g[2].total_volumes).toBe(1);
    expect(g[2].volumes[0].n).toBeNull();
  });
});

describe('rankGcd', () => {
  const s = (name: string, language: string, issues: number, year = 2000) =>
    fromGcd({
      api_url: `https://www.comics.org/api/series/${Math.floor(Math.random() * 1e6)}/?format=json`,
      name,
      language,
      active_issues: Array.from({ length: issues }, (_, i) => `https://www.comics.org/api/issue/${i}/?format=json`),
      publishing_format: 'was ongoing series',
      year_began: year,
      year_ended: 2010,
    });

  it('mette prima il titolo esatto e la lingua dell’app, scarta i titoli che non c’entrano', () => {
    const r = rankGcd([s('Adventures of Dylan Dog', 'en', 3), s('Dylan Dog', 'fr', 20), s('Dylan Dog', 'it', 400), s('Kiss All the Boys', 'en', 1)], 'dylan dog', 'it');
    expect(r.map((x) => `${x.title}|${x.language}`)).toEqual(['Dylan Dog|it', 'Dylan Dog|fr', 'Adventures of Dylan Dog|en']);
    expect(r[0].pub_status).toBe('finished');
    expect(r[0].total_volumes).toBe(400);
  });
});
