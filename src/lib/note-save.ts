export function shouldSaveNote(text: string, lastSaved: string) {
  return text !== lastSaved && !!(text.trim() || lastSaved.trim());
}
