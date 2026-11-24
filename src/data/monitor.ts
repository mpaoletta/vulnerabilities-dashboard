// Cliente del monitoreo continuo de CVEs del tenant conectado (add-portfolio-cve-monitoring):
// estado del monitor, alertas abiertas de un repositorio y búsqueda de paquetes en el inventario.
// Son lecturas (scope `read`) y sólo existen con un portfolio conectado: la demo no las pide.
import type { Connection } from './connection'
import { ApiError, tenantRequest } from './source'
import type { InventoryComponent, MonitorAlert, MonitorStatus } from './types'

/** Tope de versiones que se piden en una búsqueda de paquetes. */
export const COMPONENTS_LIMIT = 100

export async function getMonitorStatus(c: Connection): Promise<MonitorStatus> {
  const out = await tenantRequest<MonitorStatus>(c, 'monitor/status')
  if (!out || !Array.isArray(out.repositories)) throw new ApiError(204, 'La API no devolvió el estado del monitor')
  return out
}

/** Alertas abiertas del repo, como las ordena la API: primero las urgentes, después por severidad. */
export async function getAlerts(c: Connection, slug: string): Promise<MonitorAlert[]> {
  const out = await tenantRequest<MonitorAlert[]>(c, `monitor/alerts?repository=${encodeURIComponent(slug)}`)
  return Array.isArray(out) ? out : []
}

/** Versiones en uso cuyo nombre contiene `q`, con los repositorios que las tienen. */
export async function searchComponents(c: Connection, q: string): Promise<InventoryComponent[]> {
  const out = await tenantRequest<InventoryComponent[]>(
    c,
    `inventory/components?q=${encodeURIComponent(q)}&limit=${COMPONENTS_LIMIT}`,
  )
  return Array.isArray(out) ? out : []
}
