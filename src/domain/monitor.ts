// Lógica pura del monitoreo continuo de CVEs (add-portfolio-cve-monitoring).
import type { MonitorAlert, MonitorStatus, RepositoryAlerts } from '../data/types'

/** La búsqueda de paquetes se ejecuta a partir de esta cantidad de caracteres. */
export const MIN_PACKAGE_QUERY = 2

const MINUTE = 60_000

/** Tiempo transcurrido desde `iso`: «recién», «hace 12 min», «hace 3 h», «hace 4 días». */
export function agoLabel(iso: string, now: number = Date.now()): string {
  const then = new Date(iso).getTime()
  if (Number.isNaN(then)) return iso
  const minutes = Math.floor(Math.max(0, now - then) / MINUTE)
  if (minutes < 1) return 'recién'
  if (minutes < 60) return `hace ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return `hace ${hours} h`
  return `hace ${Math.floor(hours / 24)} días`
}

/** «1 alerta», «3 alertas». */
export function plural(count: number, one: string, many: string): string {
  return count.toLocaleString('es-AR') + ' ' + (count === 1 ? one : many)
}

/** El monitoreo está activo cuando el tenant ya recibió una pasada completa. */
export function monitorActive(status: MonitorStatus | null): status is MonitorStatus {
  return !!status && status.lastFullScan !== null
}

/** Alertas por slug, o `null` si no hay estado o el monitoreo no está activo (sin columna). */
export function alertsBySlug(status: MonitorStatus | null): Map<string, RepositoryAlerts> | null {
  return monitorActive(status) ? new Map(status.repositories.map((r) => [r.slug, r])) : null
}

/** Clave de orden de la columna de alertas: por cantidad abierta y, a igualdad, por urgentes. */
export function alertsSortKey(alerts: RepositoryAlerts | undefined): number {
  return alerts ? alerts.openAlerts * 1e6 + alerts.urgentAlerts : 0
}

/** Las urgentes primero, sin alterar el orden de la API dentro de cada grupo. */
export function urgentFirst(alerts: MonitorAlert[]): MonitorAlert[] {
  return [...alerts].sort((a, b) => Number(b.urgent) - Number(a.urgent))
}

/** Sólo enlaces `http(s)`: las URLs de avisos e issues vienen de fuentes externas. */
export function safeHref(url: string | null | undefined): string | undefined {
  return url && /^https?:\/\//i.test(url) ? url : undefined
}

/** «directa» / «transitiva»; vacío si el inventario no lo dice. */
export function directLabel(direct: boolean | null | undefined): string {
  return direct === true ? 'directa' : direct === false ? 'transitiva' : ''
}
