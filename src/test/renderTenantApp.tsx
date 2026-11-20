// App conectada a un portfolio real (`meta.source = database`) con la API mockeada: key
// `operate`, un worker en línea que cubre todos los repos del dataset y ningún job ni gate
// (y un timeline vacío, salvo que se pase uno).
import { act, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import App from '../app/App'
import { resetConnectionForTests, setConnection } from '../data/connection'
import type { Dataset, PrGate, TimelinePoint } from '../data/types'
import { tenantDataset } from './tenantDataset'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

export async function renderTenantApp(
  hash: string,
  data: Dataset = tenantDataset(),
  gates: PrGate[] = [],
  timeline: TimelinePoint[] = [],
) {
  const slugs = data.fleet.repositories.map((r) => r.slug)
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    const method = init?.method ?? 'GET'
    if (url.endsWith('/key')) return json({ name: 'dash', prefix: 'ab12', scope: 'operate' })
    if (url.endsWith('/workers'))
      return json([{ workerId: 'w1', hostname: 'mac', lastSeenAt: '', online: true, repositories: slugs }])
    if (url.endsWith('/gates') && method === 'GET') return json(gates)
    if (url.endsWith('/timeline')) return json({ slug: url.split('/').at(-2), points: timeline })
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
