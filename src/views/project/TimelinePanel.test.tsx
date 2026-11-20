import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Connection } from '../../data/connection'
import type { RepositoryTimeline, TimelinePoint, TimelineStatus } from '../../data/types'
import real from '../../test/timeline.json'
import { EMPTY_MSG, SINGLE_MSG, TimelinePanel } from './TimelinePanel'

const CONN: Connection = { tenant: 'acme', key: 'vk_ab12_secret' }

const point = (
  i: number,
  phase: string,
  [dependencies, code, secretsActive]: [number, number, number],
  compile: TimelineStatus = 'passed',
  patch: Partial<TimelinePoint> = {},
): TimelinePoint => ({
  runKey: `${phase}-${i}`,
  phase,
  status: 'succeeded',
  at: `2026-10-0${i + 1}T10:00:00Z`,
  commitSha: 'abcdef1234567',
  branch: 'main',
  vulnerabilities: { dependencies, code, secrets: secretsActive, secretsActive },
  compile,
  tests: null,
  ...patch,
})

/** Review, un fixdeps que rompe la compilación y un fixcode que la arregla. */
const STORY = [
  point(0, 'review', [40, 10, 2]),
  point(1, 'fixdeps', [5, 10, 2], 'failed'),
  point(2, 'fixcode', [5, 0, 2]),
]

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

function mockApi(reply: (url: string) => Response | Promise<Response>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => reply(String(input)))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
const serve = (points: TimelinePoint[]) => mockApi(() => json({ slug: 'web', points }))

async function renderPanel(props: { slug?: string; version?: string } = {}) {
  const utils = render(<TimelinePanel slug={props.slug ?? 'web'} connection={CONN} version={props.version} />)
  await act(async () => {})
  return utils
}

const rows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1)
const events = () => [...document.querySelectorAll('[data-event]')].map((e) => e.getAttribute('data-event'))

afterEach(() => vi.unstubAllGlobals())

describe('TimelinePanel', () => {
  it('pide el timeline del repo y dibuja tres áreas, una columna por ejecución', async () => {
    const fetchMock = serve(STORY)
    await renderPanel()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String(fetchMock.mock.calls[0][0])).toMatch(/\/v1\/tenants\/acme\/repositories\/web\/timeline$/)
    expect(screen.getByText('Evolución de vulnerabilidades')).toBeInTheDocument()
    expect(screen.getByText('de 52 a 7 · 3 ejecuciones')).toBeInTheDocument()
    expect([...document.querySelectorAll('path[data-series]')].map((p) => p.getAttribute('data-series'))).toEqual([
      'dependencies',
      'code',
      'secrets',
    ])
    expect(rows()).toHaveLength(3)
    expect(within(rows()[1]).getAllByRole('cell').map((c) => c.textContent)).toEqual(
      expect.arrayContaining(['Fix dependencias', '5', '10', '2', '17', 'falla', 'Se rompe la compilación']),
    )
  })

  it('marca roja donde se rompe y verde donde se corrige, con leyenda', async () => {
    serve(STORY)
    await renderPanel()
    expect(events()).toEqual(['broken', 'fixed'])
    expect(screen.getByText('deja de compilar o de andar')).toBeInTheDocument()
    expect(screen.getByText('corregida')).toBeInTheDocument()
    for (const label of ['Dependencias', 'Código', 'Secretos']) expect(screen.getAllByText(label).length).toBeGreaterThan(0)
  })

  it('sin roturas no hay marcas pero la leyenda sigue', async () => {
    serve([point(0, 'review', [3, 1, 0]), point(1, 'fixdeps', [0, 1, 0])])
    await renderPanel()
    expect(events()).toEqual([])
    expect(screen.getByText('corregida')).toBeInTheDocument()
  })

  it('el área de secretos usa los activos', async () => {
    serve([
      point(0, 'review', [0, 0, 2], 'passed', { vulnerabilities: { dependencies: 0, code: 0, secrets: 6, secretsActive: 2 } }),
      point(1, 'fixsecrets', [0, 0, 0]),
    ])
    await renderPanel()
    expect(screen.getByText('de 2 a 0 · 2 ejecuciones')).toBeInTheDocument()
  })

  it('detalle de un punto con foco: fase, conteos, variación y estado', async () => {
    serve(STORY)
    await renderPanel()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    fireEvent.focus(screen.getByRole('button', { name: /^Fix dependencias/ }))
    const detail = within(screen.getByRole('status'))
    expect(detail.getByText('Fix dependencias')).toBeInTheDocument()
    expect(detail.getByText(/abcdef1/)).toBeInTheDocument()
    // 40 → 5 dependencias; el total baja lo mismo (52 → 17).
    expect(detail.getAllByText('−35')).toHaveLength(2)
    expect(detail.getByText('Se rompe la compilación')).toBeInTheDocument()
    expect(detail.getByText('falla')).toBeInTheDocument()
    fireEvent.blur(screen.getByRole('button', { name: /^Fix dependencias/ }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    fireEvent.mouseEnter(screen.getByRole('button', { name: /^Fix código/ }))
    expect(within(screen.getByRole('status')).getByText('Vuelve a compilar')).toBeInTheDocument()
  })

  it('todo en cero se dibuja sin errores', async () => {
    serve([point(0, 'review', [0, 0, 0]), point(1, 'review', [0, 0, 0])])
    await renderPanel()
    expect(document.querySelector('path[data-series="dependencies"]')?.getAttribute('d')).not.toMatch(/NaN/)
    expect(screen.getByText('de 0 a 0 · 2 ejecuciones')).toBeInTheDocument()
  })

  it('sin ejecuciones: mensaje y ningún gráfico', async () => {
    serve([])
    await renderPanel()
    expect(screen.getByText(EMPTY_MSG)).toBeInTheDocument()
    expect(document.querySelector('svg')).toBeNull()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('una sola ejecución: sus conteos y el aviso', async () => {
    serve([point(0, 'review', [40, 10, 2])])
    await renderPanel()
    expect(screen.getByText(SINGLE_MSG)).toBeInTheDocument()
    expect(document.querySelector('svg')).toBeNull()
    expect(rows()).toHaveLength(1)
    // en la leyenda y en la tabla
    expect(screen.getAllByText('40')).toHaveLength(2)
  })

  it('error de la API: se muestra dentro del panel', async () => {
    mockApi(() => json({ detail: 'Not Found' }, 404))
    await renderPanel()
    expect(document.querySelector('[data-timeline-error]')).toHaveTextContent('No se pudo cargar la evolución: La API respondió 404: Not Found')
    expect(screen.getByText('Evolución de vulnerabilidades')).toBeInTheDocument()
  })

  it('vuelve a pedir la serie cuando se recarga el dataset', async () => {
    let points = STORY.slice(0, 2)
    const fetchMock = mockApi(() => json({ slug: 'web', points }))
    const { rerender } = await renderPanel({ version: 'v1' })
    expect(rows()).toHaveLength(2)
    points = STORY
    rerender(<TimelinePanel slug="web" connection={CONN} version="v2" />)
    await act(async () => {})
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(rows()).toHaveLength(3)
  })

  it('ignora la respuesta tardía del repo anterior', async () => {
    let releaseFirst: (r: Response) => void = () => {}
    mockApi((url) =>
      url.includes('/repositories/viejo/')
        ? new Promise<Response>((resolve) => (releaseFirst = resolve))
        : json({ slug: 'nuevo', points: STORY }),
    )
    const { rerender } = await renderPanel({ slug: 'viejo' })
    rerender(<TimelinePanel slug="nuevo" connection={CONN} />)
    await act(async () => {})
    expect(rows()).toHaveLength(3)
    await act(async () => releaseFirst(json({ slug: 'viejo', points: [] })))
    expect(rows()).toHaveLength(3)
    expect(screen.queryByText(EMPTY_MSG)).not.toBeInTheDocument()
  })

  it('contrato: respuesta real de la API', async () => {
    const timeline = real as RepositoryTimeline
    serve(timeline.points)
    await renderPanel()
    expect(rows()).toHaveLength(timeline.points.length)
    // El primer review no compilaba y el siguiente sí; el fixdeps final baja las dependencias
    // pero deja fallando tests que pasaban.
    expect(events()).toEqual(['broken', 'fixed', 'broken'])
    expect(within(rows()[4]).getByText('Empiezan a fallar los tests')).toBeInTheDocument()
    expect(screen.getByText('de 139 a 103 · 5 ejecuciones')).toBeInTheDocument()
  })
})
