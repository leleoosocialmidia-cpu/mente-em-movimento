import { Link } from 'expo-router';
import { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { APP_NAME, DEMO_ENABLED } from '@/config.ts';
import { isSupabaseConfigured } from '@/lib/supabase.ts';
import { useApp } from '@/state/app-context.tsx';
import { Icon, type IconName } from '@/ui/icon.tsx';
import { Button, Card, Notice, Screen, T, TextLink } from '@/ui/kit.tsx';
import { Appear } from '@/ui/motion.tsx';
import { radius, space } from '@/ui/theme.ts';

const FEATURES: [IconName, string, string][] = [
  ['function', 'Matemática no seu ritmo', 'Três exercícios por dia, do nível 1 ao 7, com dicas, calculadora e resolução passo a passo.'],
  ['psychology', 'Uma ideia para pensar', 'Filosofia, psicologia e sociologia com autoria e fontes conferidas.'],
  ['today', 'Sem pressa e sem culpa', 'Sem cronômetro. Perdeu um dia? Faça depois — o histórico continua seu.'],
];

export default function Welcome() {
  const { startDemo, colors } = useApp();
  const [busy, setBusy] = useState(false);
  const wide = useWindowDimensions().width >= 900;

  return (
    <Screen>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? space.xxl : space.xl, marginTop: wide ? space.xxl : space.md, alignItems: wide ? 'center' : 'stretch' }}>
        <Appear style={{ flex: wide ? 1.2 : undefined, gap: space.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: colors.math, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="psychology" size={22} color={colors.onAccent} />
            </View>
            <T v="heading">{APP_NAME}</T>
          </View>
          <T v="display" style={{ fontSize: wide ? 44 : 32, lineHeight: wide ? 52 : 40 }}>Alguns minutos por dia para pensar melhor.</T>
          <View style={{ gap: space.md }}>
            {FEATURES.map(([icon, title, text], n) => (
              <Appear key={title} order={n + 2} style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
                <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.mathSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name={icon} size={20} color={colors.math} />
                </View>
                <View style={{ flex: 1 }}>
                  <T v="heading" style={{ fontSize: 16 }}>{title}</T>
                  <T v="small">{text}</T>
                </View>
              </Appear>
            ))}
          </View>
        </Appear>

        <Appear order={5} style={{ flex: wide ? 1 : undefined }}>
        <Card style={{ gap: space.md }}>
          <T v="title" style={{ fontSize: 22 }}>Comece agora</T>
          {isSupabaseConfigured ? (
            <>
              <Link href="/signup" asChild><Button title="Criar conta" style={{ alignSelf: 'stretch' }} /></Link>
              <Link href="/login" asChild><Button title="Já tenho conta" kind="secondary" style={{ alignSelf: 'stretch' }} /></Link>
            </>
          ) : (
            <Notice>Servidor não configurado nesta instalação: apenas o modo demonstração está disponível.</Notice>
          )}
          {DEMO_ENABLED ? (
            <>
              <Button
                title="Experimentar sem conta"
                kind={isSupabaseConfigured ? 'ghost' : 'primary'}
                busy={busy}
                style={{ alignSelf: 'center' }}
                onPress={async () => {
                  setBusy(true);
                  // Se o pacote da demonstração não baixar, o botão volta para tentar de novo.
                  await startDemo().catch(() => setBusy(false));
                }}
              />
              <T v="small" style={{ textAlign: 'center' }}>
                Na demonstração, o progresso fica só neste dispositivo e não passa para uma conta.
              </T>
            </>
          ) : null}
          <Link href="/privacy" asChild>
            <TextLink style={{ alignSelf: 'center' }}>Como tratamos seus dados</TextLink>
          </Link>
        </Card>
        </Appear>
      </View>
    </Screen>
  );
}
