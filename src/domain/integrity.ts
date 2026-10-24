import type { Reflection, SourceRef } from './types.ts';

const QUOTE_MARKS = /["“”«»]/;
export const MAX_LITERAL_QUOTE_CHARS = 400; // trecho breve (direito de citação)

function sourceErrors(s: SourceRef, label: string): string[] {
  const e: string[] = [];
  if (!s.workTitle?.trim()) e.push(`${label}: título da obra é obrigatório`);
  if (s.url && !s.accessedAt) e.push(`${label}: fonte on-line exige data de consulta`);
  if (s.url && !/^https:\/\//.test(s.url)) e.push(`${label}: URL deve usar https`);
  return e;
}

/**
 * Regras para publicar uma reflexão. A mesma regra existe no banco (trigger
 * `reflections_publish_guard`), para que nenhum caminho publique conteúdo sem autoria/fonte.
 */
export function validateReflectionForPublish(r: Reflection): string[] {
  const e: string[] = [];
  for (const [k, v] of Object.entries({ title: r.title, body: r.body, context: r.context, explanation: r.explanation })) {
    if (!v?.trim()) e.push(`campo obrigatório vazio: ${k}`);
  }
  if (QUOTE_MARKS.test(r.title) || QUOTE_MARKS.test(r.body)) {
    e.push('título e texto não podem conter aspas; use o campo "quote" para citação literal');
  }
  switch (r.quoteKind) {
    case 'literal':
      if (!r.quote?.trim()) e.push('citação literal sem texto');
      if ((r.quote?.length ?? 0) > MAX_LITERAL_QUOTE_CHARS) e.push('citação literal longa demais');
      if (!r.author?.trim()) e.push('citação literal exige autor');
      if (!r.sources.some((s) => s.workTitle?.trim() && s.locator?.trim())) {
        e.push('citação literal exige fonte com obra e localização da passagem');
      }
      break;
    case 'paraphrase':
      if (r.quote) e.push('paráfrase não pode ter texto entre aspas');
      if (!r.author?.trim()) e.push('paráfrase exige autor');
      if (!r.sources.length) e.push('paráfrase exige ao menos uma fonte');
      break;
    case 'original':
      if (r.quote || r.author) e.push('elaboração original não pode ser atribuída a um autor');
      if (!r.inspiredBy?.trim()) e.push('elaboração original deve indicar a tradição que a inspira');
      break;
  }
  r.sources.forEach((s, i) => e.push(...sourceErrors(s, `fonte ${i + 1}`)));
  r.learnMore.furtherReading.forEach((s, i) => e.push(...sourceErrors(s, `leitura ${i + 1}`)));
  return e;
}
