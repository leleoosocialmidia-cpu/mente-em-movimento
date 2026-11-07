import { describe, expect, it } from 'vitest';

import { shouldSaveNote } from '../src/lib/note-save.ts';

describe('shouldSaveNote', () => {
  it('salva ao apagar uma anotação existente', () => {
    expect(shouldSaveNote('', 'AAA')).toBe(true);
    expect(shouldSaveNote('   ', 'AAA')).toBe(true);
  });

  it('salva ao voltar a um texto anterior, diferente do último salvo', () => {
    expect(shouldSaveNote('AAA', 'BBB')).toBe(true);
  });

  it('salva um texto novo', () => {
    expect(shouldSaveNote('AAA', '')).toBe(true);
  });

  it('não salva quando o texto é igual ao último salvo', () => {
    expect(shouldSaveNote('AAA', 'AAA')).toBe(false);
    expect(shouldSaveNote('', '')).toBe(false);
  });

  it('não salva só espaços quando não existe anotação', () => {
    expect(shouldSaveNote('   ', '')).toBe(false);
  });
});
