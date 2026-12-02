import { checkMangaTitles } from '../manga';

const media = (format: string, romaji: string, staff: string[], synonyms: string[] = []) => ({
  format,
  title: { romaji, english: null, native: null },
  synonyms,
  staff: { edges: staff.map((full) => ({ node: { name: { full } } })) },
});

describe('checkMangaTitles', () => {
  it('distingue manga, solo titolo e romanzi', async () => {
    global.fetch = jest.fn(async (_url: unknown, init?: { body?: string }) => {
      const vars = JSON.parse(init?.body ?? '{}').variables as Record<string, string>;
      expect(Object.keys(vars)).toEqual(['q0', 'q1', 'q2', 'q3']);
      return {
        ok: true,
        json: async () => ({
          data: {
            m0: { media: [media('MANGA', 'MUJINA INTO THE DEEP', ['Inio Asano'])] },
            m1: { media: [media('MANGA', 'Kusuriya no Hitorigoto', ['Erika Ikeda'], ['I diari della speziale'])] },
            m2: { media: [media('NOVEL', 'Dune', ['Frank Herbert'])] },
            m3: { media: [media('MANGA', 'Toaru Kagaku no Dark Matter', ['Kazuma Kamachi'])] },
          },
        }),
      };
    }) as unknown as typeof fetch;

    const r = await checkMangaTitles([
      { title: 'Mujina into the Deep', authors: ['Inio Asano'] },
      { title: 'I diari della Speziale', authors: ['Nekokurage'] },
      { title: 'Dune', authors: ['Frank Herbert'] },
      { title: 'Dark Matter', authors: ['Blake Crouch'] },
    ]);
    expect(r).toEqual(['manga', 'title', 'no', 'no']);
  });
});
