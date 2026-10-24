import { router } from 'expo-router';

/** Volta à tela inicial fechando as telas abertas por cima (sem empilhar uma nova). */
export function goHome() {
  if (router.canDismiss()) router.dismissAll();
  router.navigate('/');
}
