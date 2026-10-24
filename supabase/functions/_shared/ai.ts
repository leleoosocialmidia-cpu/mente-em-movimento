// Camada de abstração do fornecedor de IA. Trocar de fornecedor = nova implementação de DraftProvider
// + AI_PROVIDER no ambiente; nada no app ou no banco muda. Credenciais existem só aqui (servidor).
import Anthropic from 'npm:@anthropic-ai/sdk';
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk/helpers/zod';
import type { z } from 'npm:zod@4';

export interface DraftResult<T> {
  data: T;
  provider: string;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
}

export interface DraftProvider {
  readonly name: string;
  generate<T>(p: { system: string; prompt: string; schema: z.ZodType<T> }): Promise<DraftResult<T>>;
  /** Pesquisa na web e devolve notas com as URLs consultadas (para embasar rascunhos auditáveis). */
  research(question: string): Promise<{ notes: string; urls: string[]; inputTokens?: number; outputTokens?: number }>;
}

class AnthropicProvider implements DraftProvider {
  readonly name = 'anthropic';
  private client: Anthropic;
  constructor(apiKey: string, private model: string) {
    this.client = new Anthropic({ apiKey, timeout: 120_000, maxRetries: 2 });
  }
  async generate<T>({ system, prompt, schema }: { system: string; prompt: string; schema: z.ZodType<T> }) {
    const res = await this.client.messages.parse({
      model: this.model,
      max_tokens: 16000,
      system,
      messages: [{ role: 'user', content: prompt }],
      output_config: { format: zodOutputFormat(schema) },
    });
    if (res.stop_reason === 'refusal') throw new Error('o modelo recusou o pedido');
    if (!res.parsed_output) throw new Error(`resposta fora do formato (${res.stop_reason})`);
    return {
      data: res.parsed_output as T,
      provider: this.name,
      model: this.model,
      inputTokens: res.usage.input_tokens,
      outputTokens: res.usage.output_tokens,
    };
  }

  // Etapa separada da geração estruturada: busca na web com a ferramenta do servidor e
  // retoma turnos pausados (pause_turn) até no máximo 3 vezes.
  async research(question: string) {
    const messages: Anthropic.MessageParam[] = [{ role: 'user', content: question }];
    let inputTokens = 0, outputTokens = 0;
    let res: Anthropic.Message | undefined;
    for (let i = 0; i < 4; i++) {
      res = await this.client.messages.create({
        model: this.model,
        max_tokens: 16000,
        system: 'Pesquise em fontes confiáveis (universidades, editoras, enciclopédias, materiais didáticos oficiais). Resuma em português do Brasil as ideias e fórmulas encontradas, citando a URL de cada fonte usada. Não copie exercícios protegidos por direitos autorais: descreva o tipo de problema e a fórmula.',
        tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: 5 }],
        messages,
      });
      inputTokens += res.usage.input_tokens;
      outputTokens += res.usage.output_tokens;
      if (res.stop_reason !== 'pause_turn') break;
      messages.push({ role: 'assistant', content: res.content });
    }
    if (!res || res.stop_reason === 'refusal') throw new Error('pesquisa recusada pelo modelo');
    const notes = res.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('\n');
    const urls = [...new Set(notes.match(/https:\/\/[^\s)\]]+/g) ?? [])];
    return { notes, urls, inputTokens, outputTokens };
  }
}

/** null = IA desativada (AI_PROVIDER=none ou sem chave): o app segue só com conteúdo aprovado. */
export function getProvider(env: (k: string) => string | undefined): DraftProvider | null {
  const provider = env('AI_PROVIDER') ?? 'none';
  const key = env('AI_API_KEY');
  if (provider === 'anthropic' && key) return new AnthropicProvider(key, env('AI_MODEL') || 'claude-opus-5-5');
  return null;
}
