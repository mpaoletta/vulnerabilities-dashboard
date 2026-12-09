// Cliente de las declaraciones de falso positivo del tenant conectado (add-manual-false-positives):
// crear (key `operate`), listar y cancelar una pendiente. La API sólo guarda la declaración; el
// orchestrator la registra en el asset del repositorio en el próximo review o fix.
import type { Connection } from './connection'
import { ApiError, tenantRequest } from './source'
import type { FalsePositiveDeclaration, FalsePositiveDeclarationCreate } from './types'

const fpPath = (slug: string) => `repositories/${encodeURIComponent(slug)}/false-positives`

/** 201 = nueva; 200 = ya había una vigente para ese hallazgo (se devuelve esa). */
export async function declareFalsePositive(
  c: Connection,
  slug: string,
  body: FalsePositiveDeclarationCreate,
): Promise<FalsePositiveDeclaration> {
  const out = await tenantRequest<FalsePositiveDeclaration>(c, fpPath(slug), { method: 'POST', body })
  if (!out) throw new ApiError(204, 'La API no devolvió la declaración')
  return out
}

export async function listFalsePositives(
  c: Connection,
  slug: string,
  status?: FalsePositiveDeclaration['status'],
): Promise<FalsePositiveDeclaration[]> {
  const q = status ? `?status=${encodeURIComponent(status)}` : ''
  return (await tenantRequest<FalsePositiveDeclaration[]>(c, fpPath(slug) + q)) ?? []
}

/** Cancela una declaración pendiente (409 si ya se registró o se canceló). */
export async function cancelFalsePositive(c: Connection, slug: string, id: number): Promise<FalsePositiveDeclaration> {
  const out = await tenantRequest<FalsePositiveDeclaration>(c, `${fpPath(slug)}/${id}`, { method: 'DELETE' })
  if (!out) throw new ApiError(204, 'La API no devolvió la cancelación')
  return out
}

/** Nombre del canal en lenguaje del operador. */
export const CHANNEL_LABEL: Record<string, string> = { ledger: 'ledger', dashboard: 'dashboard', issue: 'issue' }

/** Clave de `localStorage` con el último nombre usado para declarar. */
export const DECLARER_KEY = 'rb-fp-declarer'
