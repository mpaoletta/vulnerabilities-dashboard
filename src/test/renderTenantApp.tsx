// App conectada a un portfolio real (`meta.source = database`) con la API mockeada: key
// `operate`, un worker en línea que cubre todos los repos del dataset y ningún job ni gate
// (y un timeline vacío, salvo que se pase uno). El monitor de CVEs no existe (404) salvo que se
// pase `monitor`.
import { act, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import App from '../app/App'
import { resetConnectionForTests, setConnection } from '../data/connection'
import type { Dataset, InventoryComponent, MonitorAlert, MonitorStatus, PrGate, TimelinePoint } from '../data/types'
import { tenantDataset } from './tenantDataset'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** Respuestas del monitoreo continuo (add-portfolio-cve-monitoring). */
export interface MonitorMock {
  /** `GET …/monitor/status`; `'error'` responde 500. Sin esto, 404: una API sin monitor. */
  status?: MonitorStatus | 'error'
  /**
   * Alertas del tenant; `GET …/monitor/alerts?repository=` devuelve las de ese repo. `'error'`
   * responde 500. Sin esto, 404.
   */
  alerts?: MonitorAlert[] | 'error'
  /** Inventario; `GET …/inventory/components?q=` devuelve los que contienen `q` en el nombre. */
  components?: InventoryComponent[]
}

export async function renderTenantApp(
  hash: string,
  data: Dataset = tenantDataset(),
  gates: PrGate[] = [],
  timeline: TimelinePoint[] = [],
  monitor: MonitorMock = {},
  /** Respuestas extra que van antes de las de arriba (`undefined` = seguir con las de siempre). */
  extra?: (url: string, method: string, init?: RequestInit) => Response | Promise<Response> | undefined,
) {
  const slugs = data.fleet.repositories.map((r) => r.slug)
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    const own = extra?.(url, method, init)
    if (own) return own
    if (url.endsWith('/key')) return json({ name: 'dash', prefix: 'ab12', scope: 'operate' })
    if (url.endsWith('/workers'))
      return json([{ workerId: 'w1', hostname: 'mac', lastSeenAt: '', online: true, repositories: slugs }])
    if (url.endsWith('/gates') && method === 'GET') return json(gates)
    if (url.endsWith('/timeline')) return json({ slug: url.split('/').at(-2), points: timeline })
    const { pathname, searchParams } = new URL(url, 'http://api.test')
    if (pathname.endsWith('/monitor/status')) {
      if (monitor.status === 'error') return json({ detail: 'monitor caído' }, 500)
      return monitor.status ? json(monitor.status) : json({ detail: 'Not Found' }, 404)
    }
    if (pathname.endsWith('/monitor/alerts')) {
      if (monitor.alerts === 'error') return json({ detail: 'monitor caído' }, 500)
      if (!monitor.alerts) return json({ detail: 'Not Found' }, 404)
      return json(monitor.alerts.filter((a) => a.repository === searchParams.get('repository')))
    }
    if (pathname.endsWith('/inventory/components')) {
      const q = (searchParams.get('q') ?? '').toLowerCase()
      return json((monitor.components ?? []).filter((c) => c.name.toLowerCase().includes(q)))
    }
    if (method === 'GET') return json([])
    return json({ detail: 'no mockeado: ' + method + ' ' + url }, 500)
  })
  vi.stubGlobal('fetch', fetchMock)
  setConnection({ tenant: 'acme', key: 'vk_ab12_secret' })
  location.hash = hash
  const utils = render(<App load={() => Promise.resolve(data)} />)
  await screen.findByText('remediación automatizada de vulnerabilidades')
  // deja resolver key, workers, jobs activos y gates
  await act(async () => {})
  return { ...utils, data, fetchMock }
}

/** Para el `afterEach` de los tests que usan `renderTenantApp`. */
export function resetTenantApp() {
  vi.unstubAllGlobals()
  setConnection(null)
  resetConnectionForTests()
  location.hash = ''
}
