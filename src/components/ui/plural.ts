/** «аромат» в нужной форме: 1 аромат, 3 аромата, 12 ароматов (без "use client" — нужен и серверным страницам) */
export const plural = (n: number) => {
  const d = n % 10;
  const h = n % 100;
  if (d === 1 && h !== 11) return "аромат";
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return "аромата";
  return "ароматов";
};
