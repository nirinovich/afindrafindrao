/** Copie un texte dans le presse-papiers. Retourne false si l'API échoue. */
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
