import { describe, expect, it } from 'vitest';

import { LocalRepository, type KeyValueStore } from '../src/data/local-repository.ts';
import { isLocalDate } from '../src/domain/dates.ts';
import { pastAccess, pastQuotaDay, unlockedToday } from '../src/domain/past-exercises.ts';
import { DailyService, PremiumRequiredError } from '../src/services/daily-service.ts';
import { QUESTIONS } from '../src/content/math.ts';

function setup(iso = '2026-03-10T12:00:00Z', patch: { plan?: string; isAdmin?: boolean } = {}) {
  const data = new Map<string, string>();
  const store: KeyValueStore = {
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
  };
  const clock = { now: new Date(iso) };
  const repo = new LocalRepository(store, () => clock.now, 'America/Sao_Paulo');
  const service = new DailyService(repo, () => clock.now);
  const seed = async () => {
    await repo.updateProfile({});
    const [key, raw] = [...data.entries()][0];
    const s = JSON.parse(raw);
    Object.assign(s.profile, patch);
    data.set(key, JSON.stringify(s));
  };
  return { clock, repo, service, seed };
}

const answer = (id: string) => {
  const q = QUESTIONS.find((x) => x.id === id)!;
  return q.answer.kind === 'choice' ? q.answer.correctOptionId : String(q.answer.value);
};
const submit = (service: DailyService, item: { challenge: { id: string }; question: { id: string } }, key: string) =>
  service.submit({ idempotencyKey: key, questionId: item.question.id, answer: answer(item.question.id), hintsUsed: 0, kind: 'daily', dailyId: item.challenge.id });

describe('regra pura de dias anteriores', () => {
  const challenge = { id: 'c', localDate: '2026-03-01', status: 'assigned' };
  const three = ['a', 'b', 'd'].map((challengeId) => ({ usedOn: '2026-03-10', challengeId }));

  it('gasta até 3; depois esgota; repetir não gasta; Premium, hoje e concluído ficam livres', () => {
    const base = { unlimited: false, today: '2026-03-10', challenge };
    expect(pastAccess({ ...base, unlocks: three.slice(0, 2) })).toBe('spend');
    expect(pastAccess({ ...base, unlocks: three })).toBe('exhausted');
    expect(pastAccess({ ...base, unlocks: [{ usedOn: '2026-03-10', challengeId: 'c' }] })).toBe('unlocked');
    expect(pastAccess({ ...base, unlimited: true, unlocks: three })).toBe('open');
    expect(pastAccess({ ...base, challenge: { ...challenge, localDate: '2026-03-10' }, unlocks: three })).toBe('open');
    expect(pastAccess({ ...base, challenge: { ...challenge, status: 'completed' }, unlocks: three })).toBe('open');
  });

  it('renova no dia seguinte, não acumula, e voltar o fuso não devolve saldo', () => {
    expect(unlockedToday('2026-03-11', three)).toEqual([]);
    expect(pastAccess({ unlimited: false, today: '2026-03-11', challenge: { ...challenge, id: 'a' }, unlocks: three })).toBe('spend');
    expect(pastQuotaDay('2026-03-09', three)).toBe('2026-03-10');
    expect(unlockedToday('2026-03-09', three)).toHaveLength(3);
  });

  it('valida a data', () => {
    expect(isLocalDate('2026-03-10')).toBe(true);
    for (const bad of ['lixo', '2026-02-30', '2026-3-1', '', undefined, ['2026-03-10']]) expect(isLocalDate(bad)).toBe(false);
  });
});

describe('plano gratuito em dias anteriores (mesmas garantias do banco)', () => {
  it('abrir não gasta; responder sem liberar é recusado no repositório', async () => {
    const { repo, service } = setup();
    const set = await service.ensureSet('2026-03-01', 1);
    expect(set.quota).toEqual({ unlocked: [] });
    expect(set.items.every((x) => x.locked)).toBe(true);
    await expect(submit(service, set.items[0], 'k')).rejects.toMatchObject({ reason: 'past' });
    expect(await repo.listAttempts()).toHaveLength(0);
  });

  it('limite de 3 no mesmo dia, sem gastar ao repetir', async () => {
    const { repo, service } = setup();
    const a = await service.ensureSet('2026-03-01', 1);
    for (const x of a.items) await service.unlockPast(x.challenge.id);
    await service.unlockPast(a.items[0].challenge.id);
    expect((await repo.getPastQuota()).unlocked).toHaveLength(3);
    expect((await service.ensureSet('2026-03-01', 1)).items.every((x) => !x.locked)).toBe(true);
    await expect(service.ensureSet('2026-03-02', 1)).rejects.toMatchObject({ reason: 'past' });
  });

  it('limite de 3 dias diferentes: um exercício de cada dia esgota o saldo e o 4º dia é recusado', async () => {
    const { repo, service } = setup();
    const sets = [];
    for (const d of ['2026-03-01', '2026-03-02', '2026-03-03']) sets.push(await service.ensureSet(d, 1));
    for (const s of sets) await service.unlockPast(s.items[0].challenge.id);
    await expect(service.ensureSet('2026-03-04', 1)).rejects.toBeInstanceOf(PremiumRequiredError);
    await expect(repo.claimDailySet('2026-03-04', 1, ['f-cont-1', 'f-comp-1', 'f-op-1'])).rejects.toMatchObject({ reason: 'past' });
    await expect(service.unlockPast(sets[0].items[1].challenge.id)).rejects.toMatchObject({ reason: 'past' });
  });

  it('requisições simultâneas não passam de 3', async () => {
    const { repo, service } = setup();
    const a = await service.ensureSet('2026-03-01', 1);
    const b = await service.ensureSet('2026-03-02', 1);
    const ids = [...a.items, ...b.items].map((x) => x.challenge.id);
    const results = await Promise.allSettled(ids.map((id) => service.unlockPast(id)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
    expect((await repo.getPastQuota()).unlocked).toHaveLength(3);
  });

  it('renova na virada do dia no fuso do perfil, e liberado ontem precisa de saldo hoje', async () => {
    const { clock, repo, service } = setup('2026-03-10T02:59:00Z'); // 23:59 do dia 9 em São Paulo
    const a = await service.ensureSet('2026-03-01', 1);
    for (const x of a.items) await service.unlockPast(x.challenge.id);
    await expect(service.ensureSet('2026-03-02', 1)).rejects.toMatchObject({ reason: 'past' });
    clock.now = new Date('2026-03-10T03:00:00Z'); // 00:00 do dia 10
    expect((await repo.getPastQuota()).unlocked).toEqual([]);
    await expect(submit(service, a.items[0], 'ontem')).rejects.toMatchObject({ reason: 'past' });
    expect((await service.ensureSet('2026-03-02', 1)).quota).toEqual({ unlocked: [] });
  });

  it('trocar o fuso para trás não renova o saldo', async () => {
    const { repo, service } = setup('2026-03-10T12:00:00Z');
    await repo.updateProfile({ timezone: 'Pacific/Kiritimati' }); // +14: já é dia 11
    const a = await service.ensureSet('2026-03-01', 1);
    for (const x of a.items) await service.unlockPast(x.challenge.id);
    await repo.updateProfile({ timezone: 'America/Sao_Paulo' }); // volta para o dia 10
    expect((await repo.getPastQuota()).unlocked).toHaveLength(3);
    await expect(service.ensureSet('2026-03-02', 1)).rejects.toMatchObject({ reason: 'past' });
  });

  it('concluído continua visível sem gastar saldo, mesmo no dia seguinte', async () => {
    const { clock, repo, service } = setup();
    const a = await service.ensureSet('2026-03-01', 1);
    for (const [i, x] of a.items.entries()) {
      await service.unlockPast(x.challenge.id);
      await submit(service, x, `k${i}`);
    }
    clock.now = new Date('2026-03-11T12:00:00Z');
    const again = await service.ensureSet('2026-03-01', 1);
    expect(again.quota).toBeNull();
    expect(again.items.some((x) => x.locked)).toBe(false);
    expect(await repo.getSetReview('2026-03-01', 1)).toHaveLength(3);
    expect((await repo.getPastQuota()).unlocked).toEqual([]);
  });

  it('o conjunto de hoje não usa saldo; futuro e data inválida são recusados com erro claro', async () => {
    const { repo, service } = setup();
    const today = await service.ensureSet('2026-03-10', 1);
    expect(today.quota).toBeNull();
    await submit(service, today.items[0], 'hoje');
    await expect(service.ensureSet('2026-03-11', 1)).rejects.toThrow(/ainda não chegou/);
    await expect(repo.claimDailySet('2026-03-11', 1, ['f-cont-1', 'f-comp-1', 'f-op-1'])).rejects.toThrow(/Data futura/);
    await expect(service.ensureSet('lixo', 1)).rejects.toThrow(/Data inválida/);
    await expect(service.ensureSet('2026-02-30', 1)).rejects.toThrow(/Data inválida/);
  });

  for (const [name, patch] of [['Premium', { plan: 'premium' }], ['Admin', { isAdmin: true }]] as const) {
    it(`${name} não tem limite de dias anteriores`, async () => {
      const { repo, service, seed } = setup('2026-03-10T12:00:00Z', patch);
      await seed();
      for (let d = 1; d <= 5; d++) {
        const set = await service.ensureSet(`2026-03-0${d}`, 1);
        expect(set.quota).toBeNull();
        expect(set.items.some((x) => x.locked)).toBe(false);
        await submit(service, set.items[0], `d${d}`);
      }
      expect(await repo.listAttempts()).toHaveLength(5);
    });
  }
});
