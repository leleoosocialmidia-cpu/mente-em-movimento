// Fila de 72 reflexões em revisão humana. Só o seed e os testes importam este arquivo: nada do app
// o usa, para que a fila não entre no pacote web nem na demonstração antes de aprovada no painel admin.
import type { Reflection } from '../../domain/types.ts';
import { LOTE_A } from './lote-a.ts';
import { LOTE_B } from './lote-b.ts';
import { LOTE_C } from './lote-c.ts';

export const REFLECTIONS_QUEUE: Reflection[] = [...LOTE_A, ...LOTE_B, ...LOTE_C].map(({ verify: _verify, ...r }) => ({ ...r, status: 'review' }));
