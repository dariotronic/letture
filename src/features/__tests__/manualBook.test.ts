/**
 * @jest-environment node
 */
import { manualBook, manualDraft } from '@/features/manualBook';

const empty = { title: '', authors: '', pages: '', year: '', publisher: '', isbn: '' };

describe('inserimento a mano', () => {
  it('riempie il campo giusto con quello che si è cercato', () => {
    expect(manualDraft('978-88-06-21935-2')).toEqual({ title: '', isbn: '9788806219352' });
    expect(manualDraft('  Se questo è un uomo ')).toEqual({ title: 'Se questo è un uomo', isbn: '' });
  });

  it('pulisce i campi e mette l’ISBN nella colonna giusta', () => {
    expect(
      manualBook({ ...empty, title: ' Il libro ', authors: 'Anna Rossi,  Luca Bianchi, ', pages: '320 pp', year: '2019', publisher: ' ', isbn: '978-88-06-21935-2' }),
    ).toMatchObject({ title: 'Il libro', authors: ['Anna Rossi', 'Luca Bianchi'], pages: 320, year: 2019, publisher: null, isbn: null, isbn13: '9788806219352', source: 'manual' });
    expect(manualBook({ ...empty, title: 'X', isbn: '880621935x' })).toMatchObject({ isbn: '880621935X', isbn13: null });
  });

  it('rifiuta un ISBN sbagliato ma accetta il campo vuoto', () => {
    expect(manualBook({ ...empty, title: 'X', isbn: '12345' })).toBe('bad-isbn');
    expect(manualBook({ ...empty, title: 'X' })).toMatchObject({ isbn: null, isbn13: null, pages: null, year: null });
  });
});
