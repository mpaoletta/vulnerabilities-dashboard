// Respuestas reales de vulnerabilities-api para el monitoreo continuo (add-portfolio-cve-monitoring),
// generadas con la API levantada: `GET …/monitor/status` (con escaneos y de un tenant sin ninguno),
// `GET …/monitor/alerts` y `GET …/inventory/components`. No se editan a mano.
import type { Dataset, InventoryComponent, MonitorAlert, MonitorStatus } from '../data/types'
import components from './inventory-components.json'
import alerts from './monitor-alerts.json'
import statusEmpty from './monitor-status-empty.json'
import status from './monitor-status.json'
import { tenantDataset } from './tenantDataset'

export const monitorStatus = (patch: Partial<MonitorStatus> = {}): MonitorStatus => ({
  ...(structuredClone(status) as MonitorStatus),
  ...patch,
})
export const monitorStatusEmpty = (): MonitorStatus => structuredClone(statusEmpty) as MonitorStatus
export const monitorAlerts = (): MonitorAlert[] => structuredClone(alerts) as MonitorAlert[]
export const inventoryComponents = (): InventoryComponent[] => structuredClone(components) as InventoryComponent[]

/** Repo operable de los fixtures: 2 alertas, 1 urgente (Log4Shell). */
export const OPERABLE = 'payments-api'
/** Repo en modo GitLab de los fixtures: 2 alertas con issue, ninguna urgente. */
export const FORGE = 'complaints-api'

/**
 * El dataset del tenant con los slugs de los fixtures del monitor: `legacy-web` (operable) pasa
 * a ser `payments-api` y `demo-api` (modo de forja) pasa a ser `complaints-api`, en modo GitLab
 * como sus issues.
 */
export function monitorDataset(): Dataset {
  const data = tenantDataset()
  const rename = (from: string, to: string, deliveryMode?: string) => {
    const row = data.fleet.repositories.find((r) => r.slug === from)!
    row.slug = to
    if (deliveryMode) row.deliveryMode = deliveryMode
    const detail = data.repositories[from]
    delete data.repositories[from]
    data.repositories[to] = { ...detail, slug: to }
  }
  rename('legacy-web', OPERABLE)
  rename('demo-api', FORGE, 'gitlab')
  return data
}
