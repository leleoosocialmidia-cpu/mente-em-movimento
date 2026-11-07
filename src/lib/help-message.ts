/** Texto para pedir ajuda a alguém. Não recebe perfil: nenhum dado pessoal entra na mensagem. */
export function buildHelpMessage({ statement, yourAnswer, correctAnswer }: { statement: string; yourAnswer: string; correctAnswer: string }): string {
  return `Preciso de ajuda com este exercício de matemática:\n\n${statement}\n\nMinha resposta: ${yourAnswer}\nResposta correta: ${correctAnswer}\n\nPode me explicar?`;
}
