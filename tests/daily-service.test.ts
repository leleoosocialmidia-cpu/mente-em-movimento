import { describe, expect, it } from 'vitest';

import { LocalRepository, type KeyValueStore } from '../src/data/local-repository.ts';
import type { Repository } from '../src/data/types.ts';
import { exerciseTimezone } from '../src/data/supabase-repository.ts';
import { DailyService, NetworkError, PremiumRequiredError } from '../src/services/daily-service.ts';
import { computeStats, daySummary } from '../src/services/stats.ts';
import { QUESTIONS, TOPICS } from '../src/content/math.ts';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
}

function setup(iso = '2026-03-10T12:00:00Z') {
  const store = memoryStore();
  const clock = { now: new Date(iso) };
  const repo = new LocalRepository(store, () => clock.now, 'America/Sao_Paulo');
  const service = new DailyService(repo, () => clock.now);
  return { store, clock, repo, service };
}

const answerFor = (questionId: string, right: boolean) => {
  const q = QUESTIONS.find((x) => x.id === questionId)!;
  if (q.answer.kind === 'choice') return right ? q.answer.correctOptionId : 'zzz';
  return right ? String(q.answer.value) : String(q.answer.value + 1);
};
/** Simula o servidor concedendo Premium (no modo demonstração o plano só muda pelo armazenamento). */
async function setPremium(repo: LocalRepository, store: ReturnType<typeof memoryStore>) {
  await repo.updateProfile({}); // persiste o estado inicial
  const [key, raw] = [...store.data.entries()][0];
  const s = JSON.parse(raw);
  s.profile.plan = 'premium';
  store.data.set(key, JSON.stringify(s));
}

const levelOf = (questionId: string) => TOPICS.find((t) => t.id === QUESTIONS.find((q) => q.id === questionId)!.topicId)!.levelId;

describe('conjunto diário (3 exercícios por nível)', () => {
  it('3 questões distintas do nível escolhido; recarregar ou reabrir devolve o mesmo conjunto', async () => {
    const { store, clock, service } = setup();
    const a = await service.ensureSet('2026-03-10', 4);
    expect(a.items).toHaveLength(3);
    expect(new Set(a.items.map((x) => x.question.id)).size).toBe(3);
    expect(a.items.every((x) => levelOf(x.question.id) === 4)).toBe(true);
    expect(a.items.map((x) => x.challenge.position)).toEqual([1, 2, 3]);
    const reopened = await new DailyService(new LocalRepository(store, () => clock.now, 'America/Sao_Paulo'), () => clock.now).ensureSet('2026-03-10', 4);
    expect(reopened.items.map((x) => x.challenge.id)).toEqual(a.items.map((x) => x.challenge.id));
  });

  it('Premium: um conjunto por nível no mesmo dia, e todos os 7 níveis têm questões suficientes', async () => {
    const { store, repo, service } = setup();
    await setPremium(repo, store);
    for (let level = 1; level <= 7; level++) expect((await service.ensureSet('2026-03-10', level)).items).toHaveLength(3);
    expect(await repo.listDailyChallenges()).toHaveLength(21);
  });

  it('plano gratuito: só 3 exercícios por dia (um nível); reabrir o mesmo nível e outros dias continua liberado', async () => {
    const { repo, service } = setup();
    await service.ensureSet('2026-03-10', 2);
    await expect(service.ensureSet('2026-03-10', 5)).rejects.toBeInstanceOf(PremiumRequiredError);
    await expect(repo.claimDailySet('2026-03-10', 5, ['g-per-1', 'g-area-1', 'g-vol-1'])).rejects.toBeInstanceOf(PremiumRequiredError); // validação no "servidor"
    expect((await service.ensureSet('2026-03-10', 2)).items).toHaveLength(3);
    expect((await service.ensureSet('2026-03-09', 5)).items).toHaveLength(3);
    expect(await repo.listDailyChallenges()).toHaveLength(6);
  });

  it('não repete exercício em 60 dias seguidos no mesmo nível: o banco se amplia sozinho', async () => {
    const { clock, repo, service } = setup('2026-01-01T12:00:00Z');
    const seen = new Set<string>();
    for (let d = 0; d < 60; d++) {
      const date = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10);
      clock.now = new Date(`${date}T12:00:00Z`);
      for (const { question } of (await service.ensureSet(date, 7)).items) {
        expect(seen.has(question.id), `${question.id} repetida em ${date}`).toBe(false);
        seen.add(question.id);
      }
    }
    expect(seen.size).toBe(180);
    const extra = (await repo.getContent()).questions.filter((q) => /^gen\..+\.\d{4,}$/.test(q.id));
    expect(extra.length).toBeGreaterThan(0); // variações criadas sob demanda
  });

  it('chamadas simultâneas não duplicam o conjunto', async () => {
    const { repo, service } = setup();
    await Promise.all([service.ensureSet('2026-03-10', 2), service.ensureSet('2026-03-10', 2), service.today(), service.today()]);
    expect(await repo.listDailyChallenges()).toHaveLength(3);
    expect(await repo.listDailyReflections()).toHaveLength(1);
  });

  it('permite dias anteriores, mas não datas futuras', async () => {
    const { service } = setup();
    expect((await service.ensureSet('2026-03-01', 1)).items).toHaveLength(3);
    await expect(service.ensureSet('2026-03-11', 1)).rejects.toThrow();
  });

  it('o dia muda à meia-noite do fuso do perfil e a reflexão fica estável no dia', async () => {
    const { clock, service } = setup('2026-03-10T02:59:00Z'); // 23:59 em São Paulo (dia 9)
    const d9 = await service.today();
    expect(d9.date).toBe('2026-03-09');
    expect((await service.today()).dailyReflection?.id).toBe(d9.dailyReflection?.id);
    clock.now = new Date('2026-03-10T03:00:00Z');
    const d10 = await service.today();
    expect(d10.date).toBe('2026-03-10');
    expect(d10.reflection?.id).not.toBe(d9.reflection?.id);
  });
});

describe('troca de fuso', () => {
  it('por 24 h após a troca, o dia dos exercícios segue o fuso anterior', () => {
    const row = { timezone: 'Pacific/Kiritimati', previous_timezone: 'Etc/GMT+12', timezone_changed_at: '2026-03-10T00:00:00Z' };
    expect(exerciseTimezone(row, Date.parse('2026-03-10T23:59:00Z'))).toBe('Etc/GMT+12');
    expect(exerciseTimezone(row, Date.parse('2026-03-11T00:00:00Z'))).toBe('Pacific/Kiritimati');
    expect(exerciseTimezone({ timezone: 'America/Sao_Paulo', previous_timezone: null, timezone_changed_at: null })).toBe('America/Sao_Paulo');
  });

  it('o serviço usa o mesmo dia do servidor, não o do novo fuso', async () => {
    const clock = { now: new Date('2026-03-10T05:00:00Z') }; // 10/3 em São Paulo; 9/3 em Etc/GMT+12
    const repo = new LocalRepository(memoryStore(), () => clock.now, 'America/Sao_Paulo');
    const real = repo.getProfile.bind(repo);
    repo.getProfile = async () => ({ ...(await real()), exerciseTimezone: 'Etc/GMT+12' });
    const service = new DailyService(repo, () => clock.now);
    expect((await service.today()).date).toBe('2026-03-09');
    await expect(service.ensureSet('2026-03-10', 1)).rejects.toThrow('ainda não chegou');
  });
});

describe('enunciados liberados pelo servidor', () => {
  it('busca o enunciado de conjunto novo, mas não o de exercício bloqueado; ao liberar, ele aparece', async () => {
    const clock = { now: new Date('2026-03-10T12:00:00Z') };
    const repo = new LocalRepository(memoryStore(), () => clock.now, 'America/Sao_Paulo');
    // Como o servidor: entrega só o que está liberado na chamada, e o repositório guarda em cache.
    const real = repo.getContent.bind(repo);
    let cache: Awaited<ReturnType<typeof real>> | undefined;
    repo.getContent = async (fresh = false) => {
      if (fresh || !cache) {
        const c = await real();
        const quota = await repo.getPastQuota();
        const open = (await repo.listDailyChallenges()).filter((d) => d.localDate === '2026-03-10' || quota.unlocked.includes(d.id));
        cache = { ...c, questions: c.questions.map((q) => (open.some((d) => d.questionId === q.id) ? q : { ...q, statement: '', hints: [] })) };
      }
      return cache;
    };
    const service = new DailyService(repo, () => clock.now);

    const today = await service.ensureSet('2026-03-10', 1);
    expect(today.items.every((x) => x.question.statement)).toBe(true);

    const past = await service.ensureSet('2026-03-09', 1);
    expect(past.items.every((x) => x.locked && x.question.statement === '')).toBe(true);

    await service.unlockPast(past.items[0].challenge.id);
    const after = await service.ensureSet('2026-03-09', 1);
    expect(after.items[0].locked).toBe(false);
    expect(after.items[0].question.statement).not.toBe('');
    expect(after.items[1].question.statement).toBe('');
  });
});

describe('respostas', () => {
  it('não revela gabarito ao responder; resolução só depois dos 3', async () => {
    const { repo, service } = setup();
    const set = await service.ensureSet('2026-03-10', 1);
    const [a, b, c] = set.items;
    const r1 = await service.submit({ idempotencyKey: 'k1', questionId: a.question.id, answer: answerFor(a.question.id, false), hintsUsed: 0, kind: 'daily', dailyId: a.challenge.id });
    expect(r1).toEqual({ attemptId: r1.attemptId, correct: false, countedForDaily: true });
    expect(await repo.getSetReview('2026-03-10', 1)).toBeNull();
    await service.submit({ idempotencyKey: 'k2', questionId: b.question.id, answer: answerFor(b.question.id, true), hintsUsed: 0, kind: 'daily', dailyId: b.challenge.id });
    expect(await repo.getSetReview('2026-03-10', 1)).toBeNull();
    await service.submit({ idempotencyKey: 'k3', questionId: c.question.id, answer: answerFor(c.question.id, true), hintsUsed: 1, kind: 'daily', dailyId: c.challenge.id });
    const review = (await repo.getSetReview('2026-03-10', 1))!;
    expect(review.map((r) => [r.position, r.correct])).toEqual([[1, false], [2, true], [3, true]]);
    expect(review[0].explanation.length).toBeGreaterThan(0);
    expect(review[0].correctAnswer).toBeTruthy();
    expect(daySummary(await repo.listDailyChallenges(), '2026-03-10').get(1)).toEqual({ done: 3, correct: 2 });
  });

  it('mesma chave de idempotência não duplica; nova resposta após concluir é prática e não altera o registro', async () => {
    const { repo, service } = setup();
    const [a] = (await service.ensureSet('2026-03-10', 3)).items;
    const input = { idempotencyKey: 'abc', questionId: a.question.id, answer: answerFor(a.question.id, false), hintsUsed: 1, kind: 'daily' as const, dailyId: a.challenge.id };
    const r1 = await service.submit(input);
    expect((await service.submit(input)).attemptId).toBe(r1.attemptId);
    const again = await service.submit({ ...input, idempotencyKey: 'def', answer: answerFor(a.question.id, true) });
    expect(again).toMatchObject({ correct: true, countedForDaily: false });
    const c = (await repo.listDailyChallenges()).find((x) => x.id === a.challenge.id)!;
    expect(c).toMatchObject({ status: 'completed', correct: false });
    expect((await repo.listAttempts()).map((x) => x.isPractice)).toEqual([false, true]);
  });

  it('rejeita resposta para questão diferente da atribuída', async () => {
    const { service } = setup();
    const [a] = (await service.ensureSet('2026-03-10', 1)).items;
    const other = QUESTIONS.find((q) => q.id !== a.question.id)!;
    await expect(service.submit({ idempotencyKey: 'x', questionId: other.id, answer: '1', hintsUsed: 0, kind: 'daily', dailyId: a.challenge.id })).rejects.toThrow();
  });

  it('falha de rede após gravar: a repetição devolve o mesmo resultado sem duplicar', async () => {
    const { repo } = setup();
    let failNext = true;
    const flaky: Repository = Object.create(repo);
    flaky.submitAttempt = async (input) => {
      const r = await repo.submitAttempt(input); // o servidor gravou...
      if (failNext) {
        failNext = false;
        throw new NetworkError('conexão perdida'); // ...mas a resposta se perdeu
      }
      return r;
    };
    const service = new DailyService(flaky, () => new Date('2026-03-10T12:00:00Z'));
    const [a] = (await service.ensureSet('2026-03-10', 1)).items;
    const result = await service.submit({ idempotencyKey: 'net', questionId: a.question.id, answer: answerFor(a.question.id, true), hintsUsed: 0, kind: 'daily', dailyId: a.challenge.id });
    expect(result.correct).toBe(true);
    expect(await repo.listAttempts()).toHaveLength(1);
  });
});

describe('indisponibilidade de conteúdo', () => {
  it('sem conteúdo aprovado: reflexão vazia e conjunto com erro claro', async () => {
    const { repo } = setup();
    const empty: Repository = Object.create(repo);
    empty.getContent = async () => ({ levels: [], topics: [], questions: [], reflections: [] });
    const service = new DailyService(empty, () => new Date('2026-03-10T12:00:00Z'));
    expect((await service.today()).reflection).toBeNull();
    await expect(service.ensureSet('2026-03-10', 1)).rejects.toThrow(/questões aprovadas/);
  });
});

describe('anotações, favoritos e estatísticas', () => {
  it('anotação vazia não é registrada; concluir reflexão não exige anotação', async () => {
    const { store, repo, service } = setup();
    const t = await service.today();
    await repo.saveNote(t.reflection!.id, '   ');
    expect(await repo.listNotes()).toEqual([]);
    await repo.saveNote(t.reflection!.id, 'Uma ideia.');
    // Favoritar reflexão é Premium: no gratuito vem PremiumRequiredError('favorites'), que abre a tela de assinatura.
    await expect(repo.setFavorite(t.reflection!.id, true)).rejects.toMatchObject({ reason: 'favorites' });
    await setPremium(repo, store);
    await repo.setFavorite(t.reflection!.id, true);
    await repo.setFavorite(t.reflection!.id, true);
    expect(await repo.listFavorites()).toEqual([t.reflection!.id]);
    await repo.markReflection(t.dailyReflection!.id, 'completed');
    await repo.markReflection(t.dailyReflection!.id, 'opened'); // não regride
    expect((await repo.listDailyReflections())[0].status).toBe('completed');
  });

  it('favoritar anotação: recusado no plano gratuito, permitido no Premium; editar o texto mantém a marcação', async () => {
    const { store, repo, service } = setup();
    const t = await service.today();
    await repo.saveNote(t.reflection!.id, 'Primeira ideia.');
    await expect(repo.setNoteFavorite(t.reflection!.id, true)).rejects.toThrow(/Premium/);
    await setPremium(repo, store);
    await repo.setNoteFavorite(t.reflection!.id, true);
    await repo.saveNote(t.reflection!.id, 'Ideia revista.');
    expect(await repo.listNotes()).toMatchObject([{ text: 'Ideia revista.', favorite: true }]);
    await expect(repo.updateProfile({ plan: 'free' } as never)).resolves.toMatchObject({ plan: 'premium' }); // usuário não muda o próprio plano
  });

  it('distingue iniciado, concluído e pendente de dia anterior; abrir não conta como concluído', async () => {
    const { clock, repo, service } = setup('2026-03-10T12:00:00Z');
    const d1 = await service.ensureSet('2026-03-10', 1);
    await repo.markChallengeStarted(d1.items[0].challenge.id); // abriu e não respondeu
    clock.now = new Date('2026-03-11T12:00:00Z');
    const [a] = (await service.ensureSet('2026-03-11', 1)).items;
    await service.submit({ idempotencyKey: 'd2', questionId: a.question.id, answer: answerFor(a.question.id, true), hintsUsed: 0, kind: 'daily', dailyId: a.challenge.id });
    const content = await repo.getContent();
    const s = computeStats({
      today: '2026-03-11', topics: content.topics, attempts: await repo.listAttempts(),
      challenges: await repo.listDailyChallenges(), reflections: await repo.listDailyReflections(), notes: 0, favorites: 0,
    });
    expect(s.math).toMatchObject({ completed: 1, correct: 1, started: 2, abandoned: 1 });
    expect(s.streak.current).toBe(1);
  });

  it('mudar de nível não apaga o histórico', async () => {
    const { repo, service } = setup();
    const [a] = (await service.ensureSet('2026-03-10', 1)).items;
    await service.submit({ idempotencyKey: 'h', questionId: a.question.id, answer: '1', hintsUsed: 0, kind: 'daily', dailyId: a.challenge.id });
    await repo.updateProfile({ mathLevel: 5 });
    expect(await repo.listAttempts()).toHaveLength(1);
    expect(await repo.listDailyChallenges()).toHaveLength(3);
  });
});
