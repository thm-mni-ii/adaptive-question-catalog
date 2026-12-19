/** Lesbarer Text zu einem fehlgeschlagenen API-Aufruf; die v2-API antwortet mit `{ error }`. */
export function apiErrorMessage(error: any): string {
  const data = error?.response?.data
  if (typeof data?.error === 'string') return data.error
  if (typeof data === 'string' && data) return data
  return error?.message ?? 'Unbekannter Fehler'
}
