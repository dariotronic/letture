import { mergeBookResults, type BookResult } from '../books';
import { fromSbn, sbnAuthor, sbnPublication, toIsbn13 } from '../sbn';

describe('catalogo SBN', () => {
  it('converte l’ISBN-10 in ISBN-13', () => {
    expect(toIsbn13('8806116053')).toBe('9788806116057');
    expect(toIsbn13('880621935X')).toMatch(/^978880621935\d$/);
    expect(toIsbn13('123')).toBeNull();
  });

  it('rimette il nome prima del cognome', () => {
    expect(sbnAuthor('Cognetti, Paolo <1978-    >')).toBe('Paolo Cognetti');
    expect(sbnAuthor('Levi, Primo <1919-1987>')).toBe('Primo Levi');
    expect(sbnAuthor('Omero')).toBe('Omero');
  });

  it('separa editore e anno', () => {
    expect(sbnPublication('Torino : Einaudi, 2016')).toEqual({ publisher: 'Einaudi', year: 2016 });
    expect(sbnPublication('Torino : Einaudi, c1980')).toEqual({ publisher: 'Einaudi', year: 1980 });
    expect(sbnPublication('Milano : CDE, stampa 1998')).toEqual({ publisher: 'CDE', year: 1998 });
    expect(sbnPublication('Milano, Salani Editore. 2001')).toEqual({ publisher: 'Salani Editore', year: 2001 });
    expect(sbnPublication('Milano : Bompiani ; Firenze : Giunti Editore, 2019')).toEqual({ publisher: 'Bompiani', year: 2019 });
    expect(sbnPublication(undefined)).toEqual({ publisher: null, year: null });
  });

  it('legge una scheda', () => {
    expect(
      fromSbn({
        codiceIdentificativo: 'IT\\ICCU\\TO0\\1977470',
        isbn: '978-88-06-21935-2',
        autorePrincipale: 'Levi, Primo <1919-1987>',
        titolo: 'Se questo è un uomo / Primo Levi ; postfazione di Cesare Segre',
        pubblicazione: 'Torino : Einaudi, 2015',
        tipo: 'Testo a stampa',
      }),
    ).toMatchObject({ title: 'Se questo è un uomo', authors: ['Primo Levi'], publisher: 'Einaudi', year: 2015, isbn13: '9788806219352', source: 'sbn' });
  });

  it('prende l’autore dalla responsabilità se manca quello principale, e sistema articoli e maiuscole', () => {
    expect(fromSbn({ titolo: 'il nome della rosa / Umberto Eco', tipo: 'Testo a stampa' })).toMatchObject({ title: 'Il nome della rosa', authors: ['Umberto Eco'] });
    expect(fromSbn({ titolo: 'Se questo è un uomo ; La*tregua / Primo Levi', tipo: 'Testo a stampa' })?.title).toBe('Se questo è un uomo ; La tregua');
    expect(fromSbn({ titolo: 'Il signore degli anelli : trilogia', tipo: 'Testo a stampa' })?.title).toBe('Il signore degli anelli');
  });

  it('scarta videogiochi, film e giochi', () => {
    expect(fromSbn({ titolo: 'Harry Potter e la pietra filosofale', tipo: 'Risorsa elettronica' })).toBeNull();
    expect(fromSbn({ titolo: 'Harry Potter : anni 1-5', tipo: 'Documento da proiettare o video' })).toBeNull();
  });

  it('un libro che c’è solo su SBN compare tra i risultati, e prende la copertina se un’altra fonte la ha', () => {
    const b = (title: string, author: string, source: string, extra: Partial<BookResult> = {}): BookResult => ({ key: `${source}:${title}`, title, authors: [author], source, ...extra });
    const only = mergeBookResults('le otto montagne', [], [], 'it', [b('Le otto montagne', 'Paolo Cognetti', 'sbn', { isbn13: '9788806226725' })]);
    expect(only.map((r) => r.title)).toEqual(['Le otto montagne']);
    const both = mergeBookResults(
      'le otto montagne',
      [],
      [b('Le otto montagne', 'Paolo Cognetti', 'apple', { cover_url: 'https://x/cover.jpg' })],
      'it',
      [b('Le otto montagne', 'Paolo Cognetti', 'sbn', { isbn13: '9788806226725', publisher: 'Einaudi' })],
    );
    expect(both).toHaveLength(1);
    expect(both[0]).toMatchObject({ isbn13: '9788806226725', publisher: 'Einaudi', cover_url: 'https://x/cover.jpg' });
  });
});
