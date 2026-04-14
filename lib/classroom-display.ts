/** Full class label, e.g. "Class 5" + "D" → "Class 5D". */
export function formatClassLabel(grade: string, sectionLetter: string): string {
  const g = grade.trim();
  const letter = sectionLetter
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, 1);
  if (!g && !letter) return "";
  if (!letter) return g;
  if (!g) return letter;
  return `${g}${letter}`;
}
