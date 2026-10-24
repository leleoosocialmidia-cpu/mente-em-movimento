import { Screen, T } from '@/ui/kit.tsx';
import { READING_WIDTH } from '@/ui/theme.ts';

const ITEMS: [string, string][] = [
  ['O que coletamos', 'E-mail e senha (gerenciados pelo Supabase Auth), apelido opcional, fuso horário, idioma, nível de matemática, respostas aos desafios, status das reflexões, favoritos, anotações e preferências de notificação. Não coletamos localização, contatos, documentos ou dados sensíveis.'],
  ['Para quê', 'Montar as atividades do seu dia, corrigir respostas, mostrar seu histórico e evolução e enviar os lembretes que você ativou.'],
  ['Anotações', 'São privadas: protegidas por regras de acesso no banco, invisíveis até para administradores, nunca usadas para publicidade e nunca enviadas a serviços de IA.'],
  ['Inteligência artificial', 'A IA é usada apenas por administradores para rascunhar conteúdo, que só é publicado após revisão humana. Seus dados pessoais não são enviados a fornecedores de IA.'],
  ['Retenção', 'Os dados ficam enquanto a conta existir. Registros de envio de notificações são mantidos por até 90 dias. Ao excluir a conta, os dados pessoais são apagados imediatamente; backups do provedor expiram conforme a política dele (até 7 dias no plano gratuito do Supabase).'],
  ['Seus direitos', 'Em Configurações você pode exportar todos os seus dados (JSON) ou excluir a conta. Para outras solicitações (correção, informação sobre compartilhamento), fale com o responsável pela instalação.'],
  ['Modo demonstração', 'Nada é enviado a servidores: tudo fica no armazenamento local do dispositivo ou navegador.'],
];

export default function Privacy() {
  return (
    <Screen width={READING_WIDTH}>
      <T v="title">Privacidade</T>
      {ITEMS.map(([h, p]) => (
        <T key={h}><T style={{ fontWeight: '700' }}>{h}. </T>{p}</T>
      ))}
      <T v="small">Documento-base para adequação à LGPD; revise com o responsável jurídico antes de publicar.</T>
    </Screen>
  );
}
