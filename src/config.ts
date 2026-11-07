// Nome configurável do produto (EXPO_PUBLIC_APP_NAME); "Mente em Movimento" é provisório.
export const APP_NAME = process.env.EXPO_PUBLIC_APP_NAME || 'Mente em Movimento';

// Demonstração só em build com EXPO_PUBLIC_DEMO=1. Sem ela, o conteúdo e os gabaritos não entram no pacote.
export const DEMO_ENABLED = process.env.EXPO_PUBLIC_DEMO === '1';

// Assinatura: sem estes valores a tela Premium explica que a contratação ainda não está disponível
// (nada de preço inventado nem botão de compra falso).
export const PREMIUM_PRICE = process.env.EXPO_PUBLIC_PREMIUM_PRICE; // ex.: "R$ 9,90/mês"
export const PREMIUM_CHECKOUT_URL = process.env.EXPO_PUBLIC_PREMIUM_CHECKOUT_URL; // ex.: link de pagamento do Stripe/Mercado Pago
