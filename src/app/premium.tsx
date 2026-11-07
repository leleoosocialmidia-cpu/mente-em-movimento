import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { PREMIUM_CHECKOUT_URL, PREMIUM_PRICE } from '@/config.ts';
import { useApp } from '@/state/app-context.tsx';
import { Icon, type IconName } from '@/ui/icon.tsx';
import { Button, Card, Notice, Screen, T } from '@/ui/kit.tsx';
import { Appear, Pop } from '@/ui/motion.tsx';
import { goHome } from '@/ui/nav.ts';
import { READING_WIDTH, radius, space } from '@/ui/theme.ts';

const REASONS = {
  limit: {
    title: 'Você já fez seus 3 exercícios de hoje',
    text: 'Que bom ver você com vontade de continuar! No plano gratuito são 3 exercícios por dia. Com o Premium, você pratica quanto quiser, em todos os níveis, no mesmo dia.',
  },
  past: {
    title: 'Você usou seus 3 exercícios de dias anteriores de hoje',
    text: 'No plano gratuito, são até 3 exercícios de dias anteriores por dia. O saldo renova amanhã e não acumula. Com o Premium, não há limite.',
  },
  favorites: {
    title: 'Favoritos são exclusivos do Premium',
    text: 'Guarde as reflexões que mais tocaram você e marque suas melhores anotações para reencontrá-las quando quiser.',
  },
} as const;

const BENEFITS: [IconName, string, string][] = [
  ['function', 'Exercícios ilimitados', 'Quantos conjuntos quiser por dia, nos 7 níveis, sem esperar o dia seguinte.'],
  ['star', 'Reflexões favoritas', 'Uma coleção pessoal das ideias que você quer revisitar.'],
  ['bookmark', 'Anotações favoritas', 'Destaque e filtre suas melhores anotações.'],
  ['trending_up', 'Evolução mais rápida', 'Mais prática diária significa domínio mais rápido de cada tópico.'],
];

export default function Premium() {
  const { reason } = useLocalSearchParams<{ reason?: 'limit' | 'past' | 'favorites' }>();
  const { colors, profile } = useApp();
  const [soon, setSoon] = useState(false);
  const r = REASONS[reason === 'favorites' || reason === 'past' ? reason : 'limit'];
  const back = () => (router.canGoBack() ? router.back() : goHome());

  if (profile?.plan === 'premium') {
    return (
      <Screen width={READING_WIDTH}>
        <Card><T v="title">Você já é Premium</T><T>Aproveite tudo sem limites.</T><Button title="Voltar" onPress={back} /></Card>
      </Screen>
    );
  }

  return (
    <Screen width={READING_WIDTH}>
      <View style={{ alignItems: 'center', gap: space.md, marginTop: space.lg }}>
        <Pop>
          <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.mathSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="workspace_premium" size={40} color={colors.math} />
          </View>
        </Pop>
        <Appear><T v="label" color={colors.math} style={{ textAlign: 'center' }}>Mente em Movimento Premium</T></Appear>
        <Appear order={1}><T v="display" style={{ textAlign: 'center' }}>{r.title}</T></Appear>
        <Appear order={2}><T style={{ textAlign: 'center' }} color={colors.muted}>{r.text}</T></Appear>
      </View>

      <Appear order={3}>
        <Card style={{ gap: space.md }}>
          {BENEFITS.map(([icon, title, text]) => (
            <View key={title} style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
              <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.mathSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={icon} size={20} color={colors.math} />
              </View>
              <View style={{ flex: 1 }}>
                <T v="heading" style={{ fontSize: 16 }}>{title}</T>
                <T v="small">{text}</T>
              </View>
            </View>
          ))}
        </Card>
      </Appear>

      <Appear order={4} style={{ gap: space.md, alignItems: 'center' }}>
        {PREMIUM_PRICE ? <T v="title" style={{ textAlign: 'center' }}>{PREMIUM_PRICE}</T> : null}
        <Button
          title="Quero ser Premium"
          icon="workspace_premium"
          style={{ alignSelf: 'stretch' }}
          onPress={() => (PREMIUM_CHECKOUT_URL ? Linking.openURL(PREMIUM_CHECKOUT_URL) : setSoon(true))}
        />
        {soon ? (
          <Notice>A contratação on-line ainda não está disponível nesta versão. Fale com o administrador do app para ativar o Premium na sua conta.</Notice>
        ) : null}
        <Button title="Agora não" kind="ghost" onPress={back} style={{ alignSelf: 'center' }} />
        <T v="small" style={{ textAlign: 'center' }}>Seu histórico e suas anotações continuam seus em qualquer plano.</T>
      </Appear>
    </Screen>
  );
}
