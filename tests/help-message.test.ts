import { describe, expect, it } from 'vitest';

import { buildHelpMessage } from '../src/lib/help-message.ts';

describe('mensagem de pedir ajuda', () => {
  const message = buildHelpMessage({ statement: 'Quanto é 2 + 2?', yourAnswer: '5', correctAnswer: '4' });

  it('segue o texto exato', () => {
    expect(message).toBe('Preciso de ajuda com este exercício de matemática:\n\nQuanto é 2 + 2?\n\nMinha resposta: 5\nResposta correta: 4\n\nPode me explicar?');
  });

  it('contém o enunciado e as duas respostas', () => {
    for (const part of ['Quanto é 2 + 2?', 'Minha resposta: 5', 'Resposta correta: 4']) expect(message).toContain(part);
  });
});
