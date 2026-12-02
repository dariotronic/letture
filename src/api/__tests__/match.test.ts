import { authorMatches, mainTitle, splitVolume, titleMatches } from '../match';

describe('titleMatches', () => {
  it('ignora sottotitoli, serie, accenti e articoli', () => {
    expect(mainTitle('Il nome della rosa: edizione speciale')).toBe('nome della rosa');
    expect(titleMatches('La città e le sue mura incerte', 'Città e le sue mura incerte')).toBe(true);
    expect(titleMatches('Dune (Dune Chronicles, #1)', 'Dune')).toBe(true);
    expect(titleMatches('Dune', 'Dune Messiah')).toBe(true);
    expect(titleMatches('Ma gli androidi sognano pecore elettriche?', 'Gli androidi sognano pecore elettriche?')).toBe(true);
  });
  it('scarta titoli diversi', () => {
    expect(titleMatches('Il Gattopardo', 'Il barone rampante')).toBe(false);
    expect(titleMatches('Bay City', 'Altered Carbon')).toBe(false);
    expect(titleMatches('Io', 'Dio')).toBe(false);
  });
});

describe('authorMatches', () => {
  it('confronta il cognome', () => {
    expect(authorMatches(['Umberto Eco'], 'Eco, Umberto')).toBe(true);
    expect(authorMatches(['Italo Calvino'], 'Elsa Morante')).toBe(false);
    expect(authorMatches([], 'chiunque')).toBe(true);
  });
});

describe('splitVolume', () => {
  it.each([
    ['Mujina into the Deep, Vol. 1', 'Mujina into the Deep', 1],
    ['I diari della Speziale, Vol. 1', 'I diari della Speziale', 1],
    ['薬屋のひとりごと 1', '薬屋のひとりごと', 1],
    ['Vagabond n. 12', 'Vagabond', 12],
    ['Monster #3', 'Monster', 3],
    ['Pluto (Vol. 8)', 'Pluto', 8],
    ['I diari della speziale. Con Diario (Vol. 1)', 'I diari della speziale. Con Diario', 1],
    ['The Boys Deluxe 1 (di 6)', 'The Boys Deluxe', 1],
    ['Corto Maltese - 4. Tango', 'Corto Maltese', 4],
    ['The Boys volume 1: Le regole del gioco (Collection)', 'The Boys', 1],
    ['Watchmen (1986-) #1', 'Watchmen', 1],
    ['Batman/Dylan Dog (2024) #2', 'Batman/Dylan Dog', 2],
    ['Catch-22', 'Catch-22', null],
    ['Dune', 'Dune', null],
    ['Fahrenheit 451', 'Fahrenheit 451', null],
  ])('%s', (title, series, volume) => {
    expect(splitVolume(title)).toEqual({ series, volume });
  });
});
