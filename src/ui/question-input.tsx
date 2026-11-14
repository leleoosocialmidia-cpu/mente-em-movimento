import { View } from 'react-native';

import type { PublicQuestion } from '../data/types.ts';
import { useApp } from '../state/app-context.tsx';
import { Field, T, Tap } from './kit.tsx';
import { radius, space } from './theme.ts';

/** Alternativas (radio) ou campo numérico, conforme o tipo da questão. */
export function QuestionInput({
  question, value, onChange, onSubmit, disabled, error,
}: { question: PublicQuestion; value: string; onChange(v: string): void; onSubmit?(): void; disabled?: boolean; error?: string }) {
  const { colors } = useApp();
  if (question.options?.length) {
    return (
      <View role="radiogroup" accessibilityLabel="Alternativas" style={{ gap: space.sm }}>
        {question.options.map((o) => {
          const selected = value === o.id;
          return (
            <Tap
              key={o.id}
              role="radio"
              pressScale={0.98}
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => onChange(o.id)}
              style={{
                flexDirection: 'row', gap: space.md, alignItems: 'center', padding: space.md, borderRadius: radius.md,
                borderWidth: 1.5, borderColor: selected ? colors.math : colors.border, backgroundColor: selected ? colors.mathSoft : colors.surface,
              }}>
              <T v="heading" color={selected ? colors.math : colors.muted}>{o.id.toUpperCase()}</T>
              <T style={{ flex: 1 }}>{o.text}</T>
            </Tap>
          );
        })}
      </View>
    );
  }
  return (
    <Field
      label="Sua resposta"
      hint="Basta o número, sem R$ nem unidade: 12, 1,5 ou 3/4."
      error={error}
      value={value}
      onChangeText={onChange}
      editable={!disabled}
      // Só o iOS tem este teclado (dígitos com vírgula, barra e sinal); Android e web seguem no teclado de texto porque o numérico não tem "/".
      keyboardType="numbers-and-punctuation"
      autoCorrect={false}
      autoCapitalize="none"
      maxLength={60}
      returnKeyType="done"
      onSubmitEditing={onSubmit}
    />
  );
}
