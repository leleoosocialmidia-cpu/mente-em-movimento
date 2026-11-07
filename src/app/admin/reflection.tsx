import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { adminSaveReflection } from '@/data/admin.ts';
import { validateReflectionForPublish } from '@/domain/integrity.ts';
import type { QuoteKind, Reflection, SourceRef } from '@/domain/types.ts';
import { getSupabase } from '@/lib/supabase.ts';
import { Button, Card, Chip, Field, Loading, Notice, Screen, T, friendlyError, useAsync } from '@/ui/kit.tsx';
import { READING_WIDTH, space } from '@/ui/theme.ts';

// Fontes: uma por linha, "Obra | ano | localização | https://url | AAAA-MM-DD (data de consulta)".
const parseSources = (s: string): SourceRef[] =>
  s.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const [workTitle, year, locator, url, accessedAt] = l.split('|').map((x) => x.trim() || undefined);
    return { workTitle: workTitle ?? '', year, locator, url, accessedAt };
  });
const showSources = (xs: SourceRef[]) => xs.map((s) => [s.workTitle, s.year, s.locator, s.url, s.accessedAt].map((x) => x ?? '').join(' | ').replace(/( \| )+$/, '')).join('\n');
const lines = (s: string) => s.split('\n').map((l) => l.trim()).filter(Boolean);
const AREAS: Reflection['area'][] = ['filosofia', 'psicologia', 'sociologia', 'ética', 'outras'];

export default function AdminReflection() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = useAsync(async () => {
    if (!id) return null;
    const { data, error } = await getSupabase().rpc('get_content');
    if (error) throw error;
    return (data.reflections as Reflection[]).find((r) => r.id === id) ?? null; // só publicadas; rascunhos editam-se do zero
  }, [id]);
  if (existing.loading) return <Loading />;
  return <ReflectionForm id={id} r={existing.data ?? undefined} />;
}

function ReflectionForm({ id, r }: { id?: string; r?: Reflection }) {
  const [f, setF] = useState(() =>
    r
      ? {
          id: r.id, title: r.title, body: r.body, quoteKind: r.quoteKind, quote: r.quote ?? '', translationNote: r.translationNote ?? '',
          author: r.author ?? '', inspiredBy: r.inspiredBy ?? '', area: r.area, context: r.context, explanation: r.explanation,
          meaning: r.learnMore.meaning, origin: r.learnMore.origin, school: r.learnMore.school, authorPosition: r.learnMore.authorPosition,
          everyday: r.learnMore.everyday.join('\n'), critiques: r.learnMore.critiques.join('\n'),
          furtherReading: showSources(r.learnMore.furtherReading), sources: showSources(r.sources), publishFrom: '',
        }
      : {
          id: '', title: '', body: '', quoteKind: 'literal' as QuoteKind, quote: '', translationNote: '', author: '', inspiredBy: '',
          area: 'filosofia' as Reflection['area'], context: '', explanation: '', meaning: '', origin: '', school: '', authorPosition: '',
          everyday: '', critiques: '', furtherReading: '', sources: '', publishFrom: '',
        },
  );
  const [errors, setErrors] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string }>();
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  async function save() {
    const r = {
      id: f.id.trim(), title: f.title.trim(), body: f.body.trim(), quoteKind: f.quoteKind, area: f.area,
      quote: f.quoteKind === 'literal' ? f.quote.trim() || undefined : undefined,
      translationNote: f.translationNote.trim() || undefined,
      author: f.quoteKind === 'original' ? undefined : f.author.trim() || undefined,
      inspiredBy: f.quoteKind === 'original' ? f.inspiredBy.trim() || undefined : undefined,
      context: f.context.trim(), explanation: f.explanation.trim(),
      learnMore: {
        meaning: f.meaning, origin: f.origin, school: f.school, authorPosition: f.authorPosition,
        everyday: lines(f.everyday), critiques: lines(f.critiques), furtherReading: parseSources(f.furtherReading),
      },
      sources: parseSources(f.sources),
      publishFrom: f.publishFrom.trim() || undefined,
    };
    const errs = [...(/^[a-z0-9-]+$/.test(r.id) ? [] : ['ID inválido (minúsculas, números e hífen)']), ...validateReflectionForPublish({ ...r, status: 'review' })];
    setErrors(errs);
    // Salvar com pendências é permitido (fica em revisão); publicar não: o banco recusa.
    try {
      await adminSaveReflection(r);
      setMsg({ tone: errs.length ? 'danger' : 'success', text: errs.length ? 'Salva em revisão, mas não poderá ser publicada até corrigir as pendências.' : 'Salva em revisão. Confira a autoria e aprove na lista.' });
      if (!errs.length) setTimeout(() => (router.canGoBack() ? router.back() : router.replace('/admin')), 900);
    } catch (e) {
      setMsg({ tone: 'danger', text: friendlyError((e as Error).message) });
    }
  }

  return (
    <Screen width={READING_WIDTH}>
      <Card tone="reflection">
        <Field label="ID" value={f.id} onChangeText={set('id')} editable={!id} autoCapitalize="none" />
        <T v="heading">Tipo de conteúdo</T>
        <View style={{ flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' }}>
          <Chip label="Citação literal" selected={f.quoteKind === 'literal'} onPress={() => set('quoteKind')('literal')} />
          <Chip label="Paráfrase de autor" selected={f.quoteKind === 'paraphrase'} onPress={() => set('quoteKind')('paraphrase')} />
          <Chip label="Elaboração do app" selected={f.quoteKind === 'original'} onPress={() => set('quoteKind')('original')} />
        </View>
        <T v="small">Citação literal exige autor e fonte com localização da passagem. Sem fonte verificável, use paráfrase ou elaboração do app — nunca atribua frases sem fonte.</T>
        <Field label="Título / pergunta" value={f.title} onChangeText={set('title')} />
        <Field label="Texto da reflexão (sem aspas)" value={f.body} onChangeText={set('body')} multiline />
        {f.quoteKind === 'literal' ? <Field label="Citação (sem as aspas)" value={f.quote} onChangeText={set('quote')} multiline /> : null}
        {f.quoteKind !== 'original' ? <Field label="Autor" value={f.author} onChangeText={set('author')} /> : <Field label="Inspirada em (tradição/pensador)" value={f.inspiredBy} onChangeText={set('inspiredBy')} />}
        <Field label="Nota de tradução (opcional)" value={f.translationNote} onChangeText={set('translationNote')} />
        <View style={{ flexDirection: 'row', gap: space.xs, flexWrap: 'wrap' }}>
          {AREAS.map((a) => <Chip key={a} label={a} selected={f.area === a} onPress={() => set('area')(a)} />)}
        </View>
        <Field label="Contexto histórico/intelectual" value={f.context} onChangeText={set('context')} multiline />
        <Field label="Breve explicação" value={f.explanation} onChangeText={set('explanation')} multiline />
        <T v="heading">Saber mais</T>
        <Field label="Significado" value={f.meaning} onChangeText={set('meaning')} multiline />
        <Field label="Como surgiu" value={f.origin} onChangeText={set('origin')} multiline />
        <Field label="Corrente" value={f.school} onChangeText={set('school')} />
        <Field label="Posição do autor" value={f.authorPosition} onChangeText={set('authorPosition')} multiline />
        <Field label="Exemplos no cotidiano (um por linha)" value={f.everyday} onChangeText={set('everyday')} multiline />
        <Field label="Críticas e interpretações (uma por linha)" value={f.critiques} onChangeText={set('critiques')} multiline />
        <Field label="Fontes" hint="Uma por linha: Obra | ano | localização | https://url | data de consulta (AAAA-MM-DD)" value={f.sources} onChangeText={set('sources')} multiline />
        <Field label="Leituras sugeridas" hint="Mesmo formato das fontes." value={f.furtherReading} onChangeText={set('furtherReading')} multiline />
        <Field label="Publicar a partir de (opcional, AAAA-MM-DD)" value={f.publishFrom} onChangeText={set('publishFrom')} keyboardType="numbers-and-punctuation" />
        {errors.length ? <Notice tone="danger">{errors.map((e) => `• ${e}`).join('\n')}</Notice> : null}
        {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
        <Button tone="reflection" title="Salvar para revisão" onPress={save} />
      </Card>
    </Screen>
  );
}
