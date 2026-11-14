import { describe, expect, it } from 'vitest';

import { checkAnswer, parseNumeric } from '../answers.ts';
import { pickDailyReflection, pickDailySet } from '../daily.ts';
import { moreVariants, variantById } from '../generators.ts';
import { addDays, localDateIn, localMinutesIn, zonedTime } from '../dates.ts';
import { validateReflectionForPublish } from '../integrity.ts';
import { DEFAULT_PREFS, buildLocalSchedule, dueNotifications, planNotifications } from '../notifications.ts';
import { diagnosticLevel, recommend, topicMastery } from '../progression.ts';
import { computeStreak } from '../streaks.ts';
import type { AttemptRecord, Reflection } from '../types.ts';
import { QUESTIONS, TOPICS } from '../../content/math.ts';
import { REFLECTIONS } from '../../content/reflections.ts';

describe('correção de respostas', () => {
  it.each([
    ['1,5', 1.5], ['1.5', 1.5], ['-3', -3], ['3/4', 0.75], ['1 1/2', 1.5], ['25%', 25],
    ['1.000', 1000], ['1.000,5', 1000.5], ['0.250', 0.25], [' 42 ', 42],
  ])('interpreta %s', (raw, n) => expect(parseNumeric(raw)).toBeCloseTo(n));

  it.each([
    ['R$ 896', 896], ['r$896', 896], ['896 reais', 896], ['1 real', 1], ['R$ 1.250,50', 1250.5], ['25 %', 25],
    ['.5', 0.5], [',5', 0.5], ['-.5', -0.5], ['R$ 2,5 reais', 2.5],
  ])('interpreta %s (prefixo/sufixo e decimal sem zero)', (raw, n) => expect(parseNumeric(raw)).toBeCloseTo(n));

  it.each(['', 'abc', '1/0', '2x', '1,2,3', 'R$', 'reais', 'R$ abc', '.', '5.'])('rejeita %s', (raw) => expect(parseNumeric(raw)).toBeNull());

  it('"2.000" com resposta 2 continua errado (ambíguo, lido como milhar)', () => {
    expect(checkAnswer({ kind: 'numeric', value: 2 }, '2.000')).toBe(false);
  });

  it('decimal com ponto também vale com R$', () => {
    expect(checkAnswer({ kind: 'numeric', value: 2.125 }, 'R$ 2.125')).toBe(true);
  });

  it('compara com tolerância e por alternativa', () => {
    expect(checkAnswer({ kind: 'numeric', value: 5 / 6, tolerance: 0.001 }, '5/6')).toBe(true);
    expect(checkAnswer({ kind: 'numeric', value: 5 / 6, tolerance: 0.001 }, '0,833')).toBe(true);
    expect(checkAnswer({ kind: 'numeric', value: 5 / 6, tolerance: 0.001 }, '0,8')).toBe(false);
    expect(checkAnswer({ kind: 'numeric', value: 7 }, '7,0000001')).toBe(true);
    expect(checkAnswer({ kind: 'choice', correctOptionId: 'b' }, 'b')).toBe(true);
    expect(checkAnswer({ kind: 'choice', correctOptionId: 'b' }, 'a')).toBe(false);
  });

  it('ponto com 3 casas vale como decimal quando a resposta esperada tem decimais', () => {
    expect(checkAnswer({ kind: 'numeric', value: 2.125 }, '2.125')).toBe(true);
    expect(checkAnswer({ kind: 'numeric', value: -2.125 }, '-2.125')).toBe(true);
    expect(checkAnswer({ kind: 'numeric', value: 2125 }, '2.125')).toBe(true); // milhar continua valendo
    expect(checkAnswer({ kind: 'numeric', value: 2.125 }, '2.12')).toBe(false);
    expect(checkAnswer({ kind: 'numeric', value: 1234.567 }, '1.234.567')).toBe(false);
  });
});

describe('data local e fuso horário', () => {
  const instant = new Date('2026-03-10T02:30:00Z');
  it('o mesmo instante é dias diferentes em fusos diferentes', () => {
    expect(localDateIn('America/Sao_Paulo', instant)).toBe('2026-03-09'); // 23:30 do dia 9
    expect(localDateIn('Asia/Tokyo', instant)).toBe('2026-03-10');
    expect(localMinutesIn('America/Sao_Paulo', instant)).toBe(23 * 60 + 30);
  });
  it('vira o dia à meia-noite local', () => {
    expect(localDateIn('America/Sao_Paulo', new Date('2026-03-10T02:59:00Z'))).toBe('2026-03-09');
    expect(localDateIn('America/Sao_Paulo', new Date('2026-03-10T03:00:00Z'))).toBe('2026-03-10');
  });
  it('respeita horário de verão (Nova York, 08/03/2026)', () => {
    expect(localMinutesIn('America/New_York', new Date('2026-03-08T06:30:00Z'))).toBe(60 + 30); // EST
    expect(localMinutesIn('America/New_York', new Date('2026-03-08T07:30:00Z'))).toBe(3 * 60 + 30); // EDT
  });
  it('soma dias atravessando meses', () => expect(addDays('2026-02-28', 1)).toBe('2026-03-01'));
  it('converte horário local do perfil em instante absoluto', () => {
    expect(zonedTime('2026-03-09', 8 * 60, 'America/Sao_Paulo').toISOString()).toBe('2026-03-09T11:00:00.000Z');
    expect(zonedTime('2026-03-09', 8 * 60, 'America/New_York').toISOString()).toBe('2026-03-09T12:00:00.000Z'); // já em EDT
    expect(zonedTime('2026-03-09', 8 * 60, 'Asia/Tokyo').toISOString()).toBe('2026-03-08T23:00:00.000Z');
  });
});

const att = (p: Partial<AttemptRecord>): AttemptRecord => ({
  questionId: 'q', topicId: 'fundamentos.contagem', difficulty: 2, correct: true, hintsUsed: 0,
  localDate: '2026-01-01', isPractice: false, ...p,
});

describe('progressão', () => {
  it('domínio pondera recência e dicas', () => {
    const recentWrong = topicMastery([att({ localDate: '2026-01-01' }), att({ localDate: '2026-01-02', correct: false })], 'fundamentos.contagem');
    const recentRight = topicMastery([att({ localDate: '2026-01-02' }), att({ localDate: '2026-01-01', correct: false })], 'fundamentos.contagem');
    expect(recentRight.score).toBeGreaterThan(recentWrong.score);
    const withHints = topicMastery([att({ hintsUsed: 1 })], 'fundamentos.contagem');
    const noHints = topicMastery([att({})], 'fundamentos.contagem');
    expect(withHints.score).toBeLessThan(noHints.score);
  });

  it('começa pelo primeiro tópico não dominado do nível', () => {
    expect(recommend(TOPICS, 1, [], '2026-01-10')).toMatchObject({ topicId: 'fundamentos.contagem', reason: 'practice' });
  });

  it('recomenda revisão espaçada de tópico fraco e avanço quando tudo está dominado', () => {
    const weak = [att({ correct: false, localDate: '2026-01-01' }), att({ correct: false, localDate: '2026-01-02' })];
    expect(recommend(TOPICS, 1, weak, '2026-01-03')?.reason).toBe('practice'); // cedo demais para revisar
    expect(recommend(TOPICS, 1, weak, '2026-01-06')).toMatchObject({ reason: 'review', topicId: 'fundamentos.contagem' });

    const mastered = TOPICS.filter((t) => t.levelId === 1).flatMap((t) =>
      [1, 2, 3].map((d) => att({ topicId: t.id, difficulty: 3, localDate: `2026-01-0${d}` })),
    );
    expect(recommend(TOPICS, 1, mastered, '2026-01-10')).toMatchObject({ reason: 'advance', suggestLevel: 2 });
  });

  it('diagnóstico recomenda o primeiro nível com lacuna', () => {
    expect(diagnosticLevel([{ levelId: 1, correct: true }, { levelId: 2, correct: true }, { levelId: 3, correct: false }])).toBe(3);
    expect(diagnosticLevel([{ levelId: 1, correct: true }, { levelId: 2, correct: true }])).toBe(2);
    expect(diagnosticLevel([])).toBe(1);
  });
});

describe('seleção diária', () => {
  const base = { questions: QUESTIONS, topics: TOPICS, attempts: [] as AttemptRecord[], level: 2, userId: 'u1', date: '2026-05-01' };
  const ids = (qs: { id: string }[]) => qs.map((q) => q.id);
  const levelTopics = TOPICS.filter((t) => t.levelId === 2).map((t) => t.id);

  it('3 questões do nível, determinísticas para o mesmo usuário e dia, de tópicos diferentes', () => {
    const s = pickDailySet(base);
    expect(s).toHaveLength(3);
    expect(ids(pickDailySet(base))).toEqual(ids(s));
    expect(s.every((q) => levelTopics.includes(q.topicId))).toBe(true);
    expect(new Set(s.map((q) => q.topicId)).size).toBe(3);
    expect(ids(pickDailySet({ ...base, date: '2026-05-02' }))).not.toEqual(ids(s));
  });

  it('nunca repete questão já vista (respondida ou atribuída) enquanto houver inéditas', () => {
    const first = pickDailySet(base);
    expect(first.fresh).toBe(true);
    const attempts = first.map((q) => att({ questionId: q.id, topicId: q.topicId, localDate: '2025-01-01' })); // há mais de um ano
    expect(ids(pickDailySet({ ...base, attempts })).some((id) => ids(first).includes(id))).toBe(false);
    const seen = first.map((q) => ({ questionId: q.id, localDate: '2026-04-30' }));
    expect(ids(pickDailySet({ ...base, seen })).some((id) => ids(first).includes(id))).toBe(false);
  });

  it('sem inéditas suficientes, completa com as vistas há mais tempo e avisa (fresh = false)', () => {
    const lvl2 = QUESTIONS.filter((q) => levelTopics.includes(q.topicId));
    const seen = lvl2.map((q, i) => ({ questionId: q.id, localDate: addDays('2026-01-01', i) }));
    const s = pickDailySet({ ...base, seen });
    expect(s.fresh).toBe(false);
    expect(ids(s)).toContain(lvl2[0].id); // a mais antiga
  });

  it('novas variações: verificadas, sem enunciado repetido e sem reutilizar ids', () => {
    const existingIds = new Set(QUESTIONS.map((q) => q.id));
    const more = moreVariants({ topicIds: levelTopics, existingIds, existingStatements: new Set(QUESTIONS.map((q) => q.statement)) });
    expect(more.length).toBeGreaterThan(10);
    expect(more.every((q) => q.status === 'approved' && levelTopics.includes(q.topicId) && !existingIds.has(q.id))).toBe(true);
    expect(new Set(more.map((q) => q.statement)).size).toBe(more.length);
    expect(variantById(more[0].id)).toEqual(more[0]);
  });

  it('prioriza tópicos com menor domínio', () => {
    const strong = QUESTIONS.filter((q) => q.topicId === 'basica.decimais' || q.topicId === 'basica.porcentagem')
      .map((q) => att({ questionId: `x-${q.id}`, topicId: q.topicId, difficulty: 3 }));
    expect(pickDailySet({ ...base, attempts: strong })[0].topicId).toBe('basica.fracoes');
  });

  it('nunca escolhe questão não aprovada', () => {
    const questions = QUESTIONS.map((q) => (q.topicId === 'basica.fracoes' ? { ...q, status: 'review' as const } : q));
    expect(pickDailySet({ ...base, questions }).some((q) => q.topicId === 'basica.fracoes')).toBe(false);
  });

  it('reflexão: prioriza inéditas e, esgotadas, repete a mais antiga', () => {
    const p = { reflections: REFLECTIONS, seen: [] as { reflectionId: string; localDate: string }[], userId: 'u1', date: '2026-05-01' };
    const r1 = pickDailyReflection(p)!;
    expect(pickDailyReflection(p)!.id).toBe(r1.id);
    const seenAll = REFLECTIONS.map((r, i) => ({ reflectionId: r.id, localDate: addDays('2026-01-01', i) }));
    expect(pickDailyReflection({ ...p, seen: seenAll })!.id).toBe(REFLECTIONS[0].id);
    expect(pickDailyReflection({ ...p, reflections: REFLECTIONS.map((r) => ({ ...r, status: 'review' as const })) })).toBeNull();
  });
});

describe('sequência de dias', () => {
  it('não pune o dia de hoje ainda em aberto e mantém o recorde', () => {
    const s = computeStreak(['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-08', '2026-01-09'], '2026-01-10');
    expect(s).toEqual({ current: 2, longest: 3, totalActiveDays: 5 });
    expect(computeStreak(['2026-01-08'], '2026-01-10').current).toBe(0);
  });
});

describe('notificações', () => {
  const pending = { mathDone: false, reflectionDone: false };
  it('padrão: um aviso conjunto e dois lembretes', () => {
    const plan = planNotifications(DEFAULT_PREFS, pending, '2026-05-04', false);
    expect(plan.map((n) => n.slot)).toEqual(['both_available', 'reminder_1', 'reminder_2']);
  });
  it('horários distantes geram avisos separados', () => {
    const plan = planNotifications({ ...DEFAULT_PREFS, reflectionAt: '12:00', reminderTimes: ['20:00'] }, pending, '2026-05-04', false);
    expect(plan.map((n) => n.slot)).toEqual(['math_available', 'reflection_available', 'reminder_1']);
  });
  it('nada para atividade concluída; lembrete só do que falta', () => {
    const plan = planNotifications(DEFAULT_PREFS, { mathDone: true, reflectionDone: false }, '2026-05-04', false);
    expect(plan.find((n) => n.slot === 'reminder_1')?.body).toMatch(/reflexão/);
    expect(plan.some((n) => n.slot === 'math_available' || n.slot === 'both_available')).toBe(false);
    expect(planNotifications(DEFAULT_PREFS, { mathDone: true, reflectionDone: true }, '2026-05-04', false)).toEqual([]);
  });
  it('respeita categorias, silêncio, fim de semana e desativação', () => {
    expect(planNotifications({ ...DEFAULT_PREFS, enabled: false }, pending, '2026-05-04', false)).toEqual([]);
    expect(planNotifications({ ...DEFAULT_PREFS, snoozedUntil: '2026-05-04' }, pending, '2026-05-04', false)).toEqual([]);
    expect(planNotifications({ ...DEFAULT_PREFS, snoozedUntil: '2026-05-03' }, pending, '2026-05-04', false)).not.toEqual([]);
    expect(planNotifications({ ...DEFAULT_PREFS, weekends: false }, pending, '2026-05-02', true)).toEqual([]);
    const onlyRefl = planNotifications({ ...DEFAULT_PREFS, mathEnabled: false }, { mathDone: false, reflectionDone: true }, '2026-05-04', false);
    expect(onlyRefl).toEqual([]);
  });
  it('agenda local: pula horários passados, respeita concluídos hoje e fins de semana', () => {
    // segunda-feira 04/05/2026, 10h em São Paulo
    const now = new Date('2026-05-04T13:00:00Z');
    const s = buildLocalSchedule({ ...DEFAULT_PREFS, weekends: false }, '2026-05-04', { mathDone: true, reflectionDone: false }, 'America/Sao_Paulo', now, 7);
    const today = s.filter((n) => n.date === '2026-05-04');
    expect(today.map((n) => n.slot)).toEqual(['reminder_1', 'reminder_2']); // aviso das 8h já passou
    expect(today[0].body).toMatch(/reflexão/);
    expect(today[0].at.toISOString()).toBe('2026-05-04T16:00:00.000Z');
    expect(s.some((n) => n.date === '2026-05-09' || n.date === '2026-05-10')).toBe(false); // sáb/dom
    expect(s.filter((n) => n.date === '2026-05-05')).toHaveLength(3);
  });
  it('não reenvia o que já foi enviado nem envia avisos vencidos há muito tempo', () => {
    const plan = planNotifications(DEFAULT_PREFS, pending, '2026-05-04', false);
    expect(dueNotifications(plan, 8 * 60 + 5, new Set()).map((n) => n.slot)).toEqual(['both_available']);
    expect(dueNotifications(plan, 8 * 60 + 20, new Set(['both_available']))).toEqual([]);
    expect(dueNotifications(plan, 12 * 60, new Set())).toEqual([]); // aviso das 8h já expirou
    // tarefa atrasada: os dois lembretes venceram → envia só o mais recente
    expect(dueNotifications(plan, 19 * 60 + 40, new Set(['both_available'])).map((n) => n.slot)).toEqual(['reminder_2']);
  });
});

describe('integridade das reflexões', () => {
  const ok = REFLECTIONS[0];
  it('todo o conteúdo inicial passa na validação', () => {
    for (const r of REFLECTIONS) expect(validateReflectionForPublish(r), r.id).toEqual([]);
  });
  it('bloqueia citação sem localização, aspas soltas, autoria indevida e URL sem data', () => {
    const bad = (p: Partial<Reflection>) => validateReflectionForPublish({ ...ok, ...p });
    expect(bad({ sources: [{ workTitle: 'X' }] })).toContain('citação literal exige fonte com obra e localização da passagem');
    expect(bad({ author: undefined }).length).toBeGreaterThan(0);
    expect(bad({ body: 'Como disse alguém, "viva".' }).length).toBeGreaterThan(0);
    expect(bad({ quoteKind: 'original', quote: undefined, inspiredBy: 'Estoicismo' })).toContain(
      'elaboração original não pode ser atribuída a um autor',
    );
    expect(bad({ sources: [{ workTitle: 'X', locator: '1', url: 'https://exemplo.org' }] })).toContain(
      'fonte 1: fonte on-line exige data de consulta',
    );
  });
});
