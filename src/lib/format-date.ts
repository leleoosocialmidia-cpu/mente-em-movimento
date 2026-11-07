export function formatSavedAt(iso: string, timeZone?: string) {
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(new Date(iso));
}
