/** ERP identity is absent until the store/integration assigns its customer code. */
export function isProspect(customerCode: string | null | undefined): boolean {
  return !String(customerCode ?? '').trim();
}
