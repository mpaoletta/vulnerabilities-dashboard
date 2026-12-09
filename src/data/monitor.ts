// Fuente del monitoreo continuo de CVEs (add-portfolio-cve-monitoring): estado del monitor,
// alertas abiertas de un repositorio y búsqueda de paquetes en el inventario. Con un portfolio
// conectado es la API (scope `read`); en la demo es el monitor simulado en memoria
// (add-demo-monitor-simulation, `demoMonitor.ts`). Las vistas sólo conocen `MonitorSource`.
import { useMemo } from 'react'
import type { Connection } from './connection'
import { useConnection } from './connection'
import { useDataset } from './context'
import { demoMonitorFor, searchInventory, type DemoMonitor } from './demoMonitor'
import { ApiError, tenantRequest } from './source'
import type { Dataset, InventoryComponent, MonitorAlert, MonitorStatus } from './types'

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

/** De dónde salen los datos del monitor: la API o el monitor simulado de la demo. */
export interface MonitorSource {
  /** Identidad estable de la fuente, para las dependencias de los efectos. */
  key: string
  status: () => Promise<MonitorStatus>
  alerts: (slug: string) => Promise<MonitorAlert[]>
  search: (q: string) => Promise<InventoryComponent[]>
  /** Avisa cuando los datos cambian sin recargar el dataset (sólo la simulada avisa). */
  subscribe: (listener: () => void) => () => void
  /** Sólo en la demo: etapas, eventos y re-review simulado. */
  demo?: DemoMonitor
}

const noop = () => () => {}

export function apiMonitorSource(c: Connection): MonitorSource {
  return {
    key: `api:${c.tenant}:${c.key}`,
    status: () => getMonitorStatus(c),
    alerts: (slug) => getAlerts(c, slug),
    search: (q) => searchComponents(c, q),
    subscribe: noop,
  }
}

export function demoMonitorSource(D: Dataset): MonitorSource {
  const m = demoMonitorFor(D)
  return {
    key: 'demo',
    status: async () => m.snapshot().status,
    alerts: async (slug) => m.snapshot().alerts.get(slug) ?? [],
    search: async (q) => searchInventory(m.inventory, m.snapshot(), q, COMPONENTS_LIMIT),
    subscribe: m.subscribe,
    demo: m,
  }
}

/** La fuente que corresponde: la API con un portfolio conectado, el monitor simulado en la demo. */
export function monitorSourceFor(D: Dataset, connection: Connection | null): MonitorSource {
  return D.meta.source === 'database' && connection ? apiMonitorSource(connection) : demoMonitorSource(D)
}

export function useMonitorSource(): MonitorSource {
  const D = useDataset()
  const connection = useConnection()
  const real = D.meta.source === 'database' && connection ? connection : null
  return useMemo(() => monitorSourceFor(D, real), [D, real])
}
