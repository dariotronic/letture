import { readFileSync } from 'fs';
import { join } from 'path';
import { gzip } from 'pako';

import { parseCsv } from '../csv';
import { cleanIsbn, parseGoodreadsCsv, splitSeries } from '../goodreads';
import { malBytesToXml, parseMalXml } from '../mal';

const fixture = (name: string) => readFileSync(join(__dirname, 'fixtures', name), 'utf8');

describe('parseCsv', () => {
  it('gestisce virgolette, virgolette doppie e a capo nei campi', () => {
    const rows = parseCsv('a,b\n"x, y","he said ""hi""\nline2"\r\n');
    expect(rows).toEqual([
      ['a', 'b'],
      ['x, y', 'he said "hi"\nline2'],
    ]);
  });
});

describe('Goodreads: manga mescolati ai libri', () => {
  const header = 'Book Id,Title,Author,Additional Authors,ISBN,ISBN13,My Rating,Publisher,Binding,Exclusive Shelf,Owned Copies';
  const csv = [
    header,
    '1,"Vagabond, Vol. 3",Takehiko Inoue,,,,4,Planet Manga,Paperback,read,1',
    '2,"Monster, Vol. 2",Naoki Urasawa,,,,0,VIZ Media LLC,Paperback,to-read,0',
    '3,"Storia d\'Italia, Vol. 3",Autore Qualsiasi,,,,0,Einaudi,Paperback,to-read,0',
    '4,Il nome della rosa,Umberto Eco,,,,5,Bompiani,Paperback,read,0',
    '5,"Pluto (Pluto, #8)",Naoki Urasawa,,,,0,Edizioni BD - J-Pop,Paperback,read,0',
  ].join('\n');
  const rows = parseGoodreadsCsv(csv);

  it('riconosce i manga dall’editore e segnala i volumi dubbi', () => {
    expect(rows.map((r) => r.manga)).toEqual(['yes', 'yes', 'maybe', 'no', 'yes']);
  });

  it('separa serie e numero di volume', () => {
    expect(rows.map((r) => [r.mangaSeries, r.volume])).toEqual([
      ['Vagabond', 3],
      ['Monster', 2],
      ["Storia d'Italia", 3],
      ['Il nome della rosa', null],
      ['Pluto', 8],
    ]);
  });
});

describe('Goodreads', () => {
  const books = parseGoodreadsCsv(fixture('goodreads-sample.csv'));

  it('legge tutte le righe', () => {
    expect(books).toHaveLength(4);
  });

  it('pulisce gli ISBN e converte il voto su 10', () => {
    const b = books[0];
    expect(b.isbn).toBe('8807880512');
    expect(b.isbn13).toBe('9788807880513');
    expect(b.rating).toBe(10);
    expect(books[1].rating).toBe(7);
    expect(books[2].rating).toBeNull();
  });

  it('mappa scaffali, date e recensione su più righe', () => {
    const b = books[0];
    expect(b.status).toBe('read');
    expect(b.dateRead).toBe('2026-03-19');
    expect(b.dateAdded).toBe('2026-03-01');
    expect(b.shelves).toEqual(['classici', 'sicilia']);
    expect(b.review).toBe('Il ballo finale, "indimenticabile".\nDa rileggere.');
    expect(b.readCount).toBe(2);
    expect(b.owned).toBe(true);
    expect(b.originalYear).toBe(1958);
    expect(books[1].status).toBe('reading');
    expect(books[2].status).toBe('to_read');
    expect(books[2].shelves).toEqual(['estate']);
    expect(books[3].status).toBe('abandoned');
    expect(books[3].pages).toBeNull();
  });

  it('separa la serie dal titolo', () => {
    expect(books[1].title).toBe('Fondazione');
    expect(books[1].series).toBe('Ciclo della Fondazione, #1');
    expect(books[1].contributors).toEqual(['Cesare Scaglia']);
    expect(splitSeries('Dune (Dune, #1)')).toEqual({ title: 'Dune', series: 'Dune, #1' });
    expect(splitSeries('Mantide (Italian Edition)')).toEqual({ title: 'Mantide', series: null });
    expect(splitSeries('Titolo (con parentesi)')).toEqual({ title: 'Titolo (con parentesi)', series: null });
  });

  it('ignora ISBN vuoti', () => {
    expect(cleanIsbn('=""')).toBeNull();
    expect(cleanIsbn('="884523794X"')).toBe('884523794X');
  });
});

describe('MyAnimeList', () => {
  const xml = fixture('mal-sample.xml');

  it('legge stati, voti, volumi e date', () => {
    const list = parseMalXml(xml);
    expect(list).toHaveLength(4);
    expect(list[0]).toMatchObject({
      malId: 656,
      title: 'Vagabond',
      totalVolumes: 37,
      readVolumes: 14,
      rating: 10,
      status: 'reading',
      startDate: '2025-06-01',
      finishDate: null,
      comments: 'Disegni & atmosfera',
    });
    expect(list[1]).toMatchObject({ status: 'completed', finishDate: '2024-11-12', rating: 9 });
    expect(list[2]).toMatchObject({ status: 'paused', totalVolumes: 0, readVolumes: 3, rating: null });
    expect(list[3]).toMatchObject({ status: 'planned', title: 'Da leggere & altro', comments: null });
  });

  it('decomprime il file .xml.gz', () => {
    const gz = gzip(new TextEncoder().encode(xml));
    expect(malBytesToXml(gz)).toBe(xml);
    expect(malBytesToXml(new TextEncoder().encode(xml))).toBe(xml);
  });
});
