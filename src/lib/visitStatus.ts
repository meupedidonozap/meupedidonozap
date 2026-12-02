/** Cliente continua "não atendido" enquanto o check-in está aberto (sem checkout). */
export function isUnattendedCustomer(
  customerId: string,
  visitedInPeriod: Set<string>,
  openVisitIds: { has(id: string): boolean },
): boolean {
  return !visitedInPeriod.has(customerId) || openVisitIds.has(customerId);
}

/**
 * Check-in que o vendedor precisa encerrar antes de abrir outro: o mais antigo
 * ainda sem checkout. Sem check-in aberto, o novo check-in segue normalmente.
 */
export function openVisitToFinish<T extends { checked_in_at: string; checked_out_at: string | null }>(visits: T[]): T | null {
  return visits.filter(v => !v.checked_out_at)
    .sort((a, b) => a.checked_in_at.localeCompare(b.checked_in_at))[0] ?? null;
}
