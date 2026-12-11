export type ResultsSellerSelection = string[] | null;

const normalize = (code: string) => code.trim().replace(/^0+(?=\d)/, '');

/** Null keeps the existing all-sellers behavior; explicit selections are a union. */
export function toggleResultsSeller(selection: ResultsSellerSelection, code: string): ResultsSellerSelection {
  const normalized = normalize(code);
  if (selection === null) return [normalized];
  const next = selection.includes(normalized)
    ? selection.filter(value => value !== normalized)
    : [...selection, normalized];
  return next.length ? next.sort() : null;
}

export function resultsSellerCodes(mode: 'admin' | 'televendas' | 'vendedor', selection: ResultsSellerSelection, allowedCodes: string[]): string[] {
  if (mode === 'vendedor') return allowedCodes;
  if (selection === null) return mode === 'admin' ? [] : allowedCodes;
  const allowed = new Set(allowedCodes.map(normalize));
  return Array.from(new Set(selection.map(normalize)))
    .filter(code => mode === 'admin' || allowed.has(code)).sort();
}