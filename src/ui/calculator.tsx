import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { evaluate, formatResult, type AngleMode } from '../lib/calculator.ts';
import { useApp } from '../state/app-context.tsx';
import { Button, T, Tap } from './kit.tsx';
import { radius, space } from './theme.ts';

type Key = { label: string; a11y: string; insert?: string; action?: 'clear' | 'back' | 'eq' | 'angle' | 'inv' };

// Grade 5 × 8. `insert` é o texto acrescentado à expressão.
const KEYS: Key[] = [
  { label: 'DEG', a11y: 'alternar graus e radianos', action: 'angle' },
  { label: '(', a11y: 'abre parêntese', insert: '(' }, { label: ')', a11y: 'fecha parêntese', insert: ')' },
  { label: 'π', a11y: 'pi', insert: 'π' }, { label: 'e', a11y: 'número de Euler', insert: 'e' },
  { label: 'sin', a11y: 'seno', insert: 'sin(' }, { label: 'cos', a11y: 'cosseno', insert: 'cos(' },
  { label: 'tan', a11y: 'tangente', insert: 'tan(' }, { label: 'log', a11y: 'logaritmo na base 10', insert: 'log(' },
  { label: 'ln', a11y: 'logaritmo natural', insert: 'ln(' },
  { label: 'sin⁻¹', a11y: 'arco seno', insert: 'asin(' }, { label: 'cos⁻¹', a11y: 'arco cosseno', insert: 'acos(' },
  { label: 'tan⁻¹', a11y: 'arco tangente', insert: 'atan(' }, { label: '√', a11y: 'raiz quadrada', insert: '√(' },
  { label: 'x²', a11y: 'ao quadrado', insert: '²' },
  { label: 'xʸ', a11y: 'potência', insert: '^' }, { label: 'eˣ', a11y: 'e elevado a', insert: 'e^(' },
  { label: '10ˣ', a11y: 'dez elevado a', insert: '10^(' }, { label: 'n!', a11y: 'fatorial', insert: '!' },
  { label: '%', a11y: 'por cento', insert: '%' },
  { label: '7', a11y: '7', insert: '7' }, { label: '8', a11y: '8', insert: '8' }, { label: '9', a11y: '9', insert: '9' },
  { label: '÷', a11y: 'dividir', insert: '÷' }, { label: '⌫', a11y: 'apagar último', action: 'back' },
  { label: '4', a11y: '4', insert: '4' }, { label: '5', a11y: '5', insert: '5' }, { label: '6', a11y: '6', insert: '6' },
  { label: '×', a11y: 'multiplicar', insert: '×' }, { label: 'C', a11y: 'limpar', action: 'clear' },
  { label: '1', a11y: '1', insert: '1' }, { label: '2', a11y: '2', insert: '2' }, { label: '3', a11y: '3', insert: '3' },
  { label: '−', a11y: 'subtrair', insert: '−' }, { label: 'Ans', a11y: 'último resultado', insert: 'Ans' },
  { label: '0', a11y: '0', insert: '0' }, { label: ',', a11y: 'vírgula decimal', insert: ',' },
  { label: '1/x', a11y: 'inverso', action: 'inv' }, { label: '+', a11y: 'somar', insert: '+' },
  { label: '=', a11y: 'calcular', action: 'eq' },
];

export function Calculator({ onUse }: { onUse?: (value: string) => void }) {
  const { colors } = useApp();
  const [expr, setExpr] = useState('');
  const [angle, setAngle] = useState<AngleMode>('deg');
  const [ans, setAns] = useState<number | undefined>();
  const [error, setError] = useState<string>();

  const calc = () => {
    try {
      const v = evaluate(expr, { angle, ans });
      setAns(v);
      setExpr(formatResult(v));
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const press = (k: Key) => {
    setError(undefined);
    if (k.action === 'clear') return setExpr('');
    if (k.action === 'back') return setExpr((s) => s.slice(0, -1));
    if (k.action === 'angle') return setAngle((a) => (a === 'deg' ? 'rad' : 'deg'));
    if (k.action === 'inv') return setExpr((s) => (s ? `1÷(${s})` : '1÷('));
    if (k.action === 'eq') return calc();
    setExpr((s) => s + k.insert);
  };

  return (
    <View style={{ gap: space.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, padding: space.md, backgroundColor: colors.surface }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: space.sm }}>
        <T v="label">Calculadora científica</T>
        <T v="small">{angle === 'deg' ? 'Ângulos em graus' : 'Ângulos em radianos'}</T>
      </View>
      <TextInput
        accessibilityLabel="Expressão da calculadora"
        value={expr}
        onChangeText={setExpr}
        onSubmitEditing={calc}
        placeholder="0"
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="numbers-and-punctuation"
        style={{ fontSize: 22, textAlign: 'right', color: colors.text, backgroundColor: colors.surfaceAlt, borderRadius: radius.sm, padding: space.sm, minHeight: 48 }}
      />
      {error ? <T v="small" color={colors.danger} role="alert" style={{ textAlign: 'right' }}>{error}</T> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 4 }}>
        {KEYS.map((k) => {
          const strong = k.action === 'eq';
          const label = k.action === 'angle' ? angle.toUpperCase() : k.label;
          return (
            <Tap
              key={k.a11y}
              role="button"
              accessibilityLabel={k.action === 'angle' ? `modo ${angle === 'deg' ? 'graus' : 'radianos'}, ${k.a11y}` : k.a11y}
              onPress={() => press(k)}
              pressScale={0.94} // toque rápido em sequência: escala curta, sem mola e sem vibração
              outerStyle={{ width: '18%' }}
              style={({ pressed }) => ({
                borderRadius: radius.sm, alignItems: 'center',
                backgroundColor: strong ? colors.math : /^[\d,]$/.test(k.label) ? colors.surfaceAlt : colors.mathSoft,
                opacity: pressed ? 0.7 : 1,
              })}>
              <T v="small" color={strong ? colors.onAccent : colors.text} style={{ fontWeight: '600' }}>{label}</T>
            </Tap>
          );
        })}
      </View>
      {onUse ? (
        <Button title="Usar resultado na resposta" icon="arrow_forward" kind="secondary" disabled={!expr || !!error} style={{ alignSelf: 'stretch' }}
          onPress={() => {
            try {
              onUse(formatResult(evaluate(expr, { angle, ans })));
            } catch (e) {
              setError((e as Error).message);
            }
          }} />
      ) : null}
    </View>
  );
}
