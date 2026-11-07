import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { z } from 'zod';

import { checkAnswer, parseNumeric } from '@/domain/answers.ts';
import { adminListQuestions, adminSaveQuestion } from '@/data/admin.ts';
import type { MathQuestion } from '@/domain/types.ts';
import { useApp } from '@/state/app-context.tsx';
import { Button, Card, Chip, Field, Loading, Notice, Screen, T, friendlyError, useAsync } from '@/ui/kit.tsx';
import { READING_WIDTH, space } from '@/ui/theme.ts';

const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);

const schema = z.object({
  id: z.string().regex(/^[a-z0-9.-]+$/, 'ID: use letras minúsculas, números, ponto e hífen'),
  topicId: z.string().min(1, 'Escolha um tópico'),
  difficulty: z.number().int().min(1).max(5),
  statement: z.string().min(5, 'Enunciado muito curto').max(2000),
  hints: z.array(z.string()).min(1, 'Inclua ao menos uma dica (que oriente sem revelar a solução)'),
  explanation: z.array(z.string()).min(1, 'Inclua a explicação passo a passo'),
});

export default function AdminQuestion() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useAsync(async () => (id ? (await adminListQuestions()).find((q) => q.id === id) : undefined), [id]);
  if (existing.loading) return <Loading />;
  return <QuestionForm id={id} q={existing.data} />;
}

function QuestionForm({ id, q }: { id?: string; q?: MathQuestion }) {
  const { repo } = useApp();
  const content = useAsync(() => repo!.getContent(), [repo]);
  const [f, setF] = useState(() =>
    q
      ? {
          id: q.id, topicId: q.topicId, difficulty: q.difficulty as number, statement: q.statement,
          options: (q.options ?? []).map((o) => `${o.id}) ${o.text}`).join('\n'),
          answer: q.answer?.kind === 'choice' ? q.answer.correctOptionId : String(q.answer?.value ?? ''),
          tolerance: q.answer?.kind === 'numeric' && q.answer.tolerance ? String(q.answer.tolerance) : '',
          hints: q.hints.join('\n'), explanation: q.explanation.join('\n'), alternativeMethod: q.alternativeMethod ?? '',
        }
      : { id: '', topicId: '', difficulty: 2, statement: '', options: '', answer: '', tolerance: '', hints: '', explanation: '', alternativeMethod: '' },
  );
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string }>();

  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  async function save() {
    const options = lines(f.options).map((l) => {
      const m = /^([a-z])\)\s*(.+)$/.exec(l);
      return m ? { id: m[1], text: m[2] } : null;
    });
    if (options.some((o) => o === null)) return setMsg({ tone: 'danger', text: 'Alternativas: uma por linha no formato "a) texto".' });
    const opts = options as { id: string; text: string }[];
    let answer;
    if (opts.length) {
      if (!opts.some((o) => o.id === f.answer.trim())) return setMsg({ tone: 'danger', text: 'A resposta deve ser a letra de uma das alternativas.' });
      answer = { kind: 'choice' as const, correctOptionId: f.answer.trim() };
    } else {
      const v = parseNumeric(f.answer);
      if (v === null) return setMsg({ tone: 'danger', text: 'Resposta numérica inválida.' });
      const tol = f.tolerance ? parseNumeric(f.tolerance) : undefined;
      answer = { kind: 'numeric' as const, value: v, ...(tol ? { tolerance: tol } : {}) };
      if (!checkAnswer(answer, f.answer)) return setMsg({ tone: 'danger', text: 'A correção automática não aceita a própria resposta; revise o formato.' });
    }
    const q = { id: f.id.trim(), topicId: f.topicId, difficulty: Number(f.difficulty) as 1, statement: f.statement.trim(), options: opts.length ? opts : undefined,
      answer, hints: lines(f.hints), explanation: lines(f.explanation), alternativeMethod: f.alternativeMethod.trim() || undefined, source: 'manual' as const };
    const parsed = schema.safeParse(q);
    if (!parsed.success) return setMsg({ tone: 'danger', text: parsed.error.issues[0].message });
    try {
      await adminSaveQuestion(q);
      setMsg({ tone: 'success', text: 'Salva como nova versão, em revisão. Aprove na lista para publicar.' });
      setTimeout(() => (router.canGoBack() ? router.back() : router.replace('/admin')), 900);
    } catch (e) {
      setMsg({ tone: 'danger', text: friendlyError((e as Error).message) });
    }
  }

  return (
    <Screen width={READING_WIDTH}>
      <Card>
        <Field label="ID" value={f.id} onChangeText={set('id')} editable={!id} autoCapitalize="none" hint="Ex.: b-frac-3. Não muda depois de criado." />
        <T v="heading">Tópico</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
          {(content.data?.topics ?? []).map((t) => <Chip key={t.id} label={t.name} selected={f.topicId === t.id} onPress={() => set('topicId')(t.id)} />)}
        </View>
        <T v="heading">Dificuldade</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
          {[1, 2, 3, 4, 5].map((d) => <Chip key={d} label={String(d)} selected={f.difficulty === d} onPress={() => setF((x) => ({ ...x, difficulty: d }))} />)}
        </View>
        <Field label="Enunciado" value={f.statement} onChangeText={set('statement')} multiline />
        <Field label="Alternativas (opcional)" hint='Uma por linha: "a) texto". Vazio = resposta numérica.' value={f.options} onChangeText={set('options')} multiline />
        <Field label="Resposta correta" hint="Número (aceita 1,5 ou 3/4) ou a letra da alternativa." value={f.answer} onChangeText={set('answer')} />
        <Field label="Tolerância (opcional)" hint="Para respostas aproximadas, ex.: 0,001" value={f.tolerance} onChangeText={set('tolerance')} keyboardType="decimal-pad" />
        <Field label="Dicas (uma por linha)" value={f.hints} onChangeText={set('hints')} multiline />
        <Field label="Explicação passo a passo (um passo por linha)" value={f.explanation} onChangeText={set('explanation')} multiline />
        <Field label="Outra forma de resolver (opcional)" value={f.alternativeMethod} onChangeText={set('alternativeMethod')} multiline />
        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
        <Button title="Salvar para revisão" onPress={save} />
      </Card>
    </Screen>
  );
}
