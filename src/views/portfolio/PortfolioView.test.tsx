import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MonitorStatus } from '../../data/types'
import { whenLabel } from '../../domain/timeline'
import {
  FORGE,
  OPERABLE,
  inventoryComponents,
  monitorAlerts,
  monitorDataset,
  monitorStatus,
  monitorStatusEmpty,
} from '../../test/monitorFixtures'
import { renderApp } from '../../test/renderApp'
import { renderTenantApp, resetTenantApp, type MonitorMock } from '../../test/renderTenantApp'
import { tenantDataset } from '../../test/tenantDataset'
import { DEMO_CVE_ID, demoMonitorFor, inventoryFor } from '../../data/demoMonitor'
import { demoDataset } from '../../test/dataset'

const bodyRows = () => within(screen.getByRole('table')).getAllByRole('row').slice(1)
const slugs = () => bodyRows().map((r) => within(r).getAllByRole('cell')[0].textContent)

afterEach(() => {
  location.hash = ''
})

describe('Portfolio', () => {
  it('muestra los 70 repos, ordenados por LOC descendente', async () => {
    const { data } = await renderApp()
    expect(screen.getByText('70 de 70 repositorios')).toBeInTheDocument()
    const bySize = [...data.fleet.repositories].sort((a, b) => b.linesOfCode - a.linesOfCode).map((r) => r.slug)
    expect(slugs()).toEqual(bySize)
    expect(screen.getByText('portfolio · 70 repositorios · nombres anonimizados')).toBeInTheDocument()
  })

  it('filtro combinado: tipo A + búsqueda «core»', async () => {
    const { data } = await renderApp()
    const user = userEvent.setup()
    await user.selectOptions(screen.getByLabelText('Filtrar por tipo'), 'A')
    await user.type(screen.getByPlaceholderText('Buscar repositorio…'), 'core')
    const expected = data.fleet.repositories.filter((r) => r.type === 'A' && r.slug.includes('core'))
    expect(expected.length).toBeGreaterThan(0)
    expect(slugs().sort()).toEqual(expected.map((r) => r.slug).sort())
    expect(screen.getByText(expected.length + ' de 70 repositorios')).toBeInTheDocument()
  })

  it('orden por Deps: desc con ↓ y luego asc con ↑', async () => {
    const { data } = await renderApp()
    const user = userEvent.setup()
    const header = () => screen.getByRole('columnheader', { name: /^Deps/ })
    await user.click(header())
    expect(header()).toHaveTextContent('Deps ↓')
    const deps = (slug: string) => data.fleet.repositories.find((r) => r.slug === slug)!.vulnerabilities.dependencies
    const desc = slugs().map((s) => deps(s!))
    expect(desc).toEqual([...desc].sort((a, b) => b - a))
    await user.click(header())
    expect(header()).toHaveTextContent('Deps ↑')
    const asc = slugs().map((s) => deps(s!))
    expect(asc).toEqual([...asc].sort((a, b) => a - b))
  })

  it('orden por columna de texto arranca ascendente', async () => {
    await renderApp()
    const user = userEvent.setup()
    await user.click(screen.getByRole('columnheader', { name: /^Repositorio/ }))
    const s = slugs() as string[]
    expect(s).toEqual([...s].sort((a, b) => a.localeCompare(b)))
  })

  it('Enter en una fila abre el repo y scrollea arriba', async () => {
    await renderApp()
    const row = bodyRows()[0]
    const slug = within(row).getAllByRole('cell')[0].textContent!
    row.focus()
    window.scrollTo = (() => {}) as typeof window.scrollTo
    const user = userEvent.setup()
    await user.keyboard('{Enter}')
    await act(async () => {
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(location.hash).toBe('#/repo/' + slug)
    expect(await screen.findByRole('heading', { level: 1, name: slug })).toBeInTheDocument()
  })

  it('cada fila tiene data-tour="row-{slug}" y tabindex 0', async () => {
    await renderApp()
    for (const r of bodyRows()) {
      const slug = within(r).getAllByRole('cell')[0].textContent
      expect(r).toHaveAttribute('data-tour', 'row-' + slug)
      expect(r).toHaveAttribute('tabindex', '0')
    }
  })
})

describe('Portfolio con un repo en modo GitHub', () => {
  afterEach(resetTenantApp)

  const row = (slug: string) => document.querySelector(`[data-tour="row-${slug}"]`) as HTMLElement

  it('marca sólo ese repo y no ofrece acciones sobre él', async () => {
    await renderTenantApp('#/dashboard')
    expect(within(row('demo-api')).getByText('GitHub')).toHaveAttribute('title', 'Sólo lectura: el repositorio se gestiona desde GitHub')
    expect(within(row('legacy-web')).queryByText('GitHub')).toBeNull()
    expect(document.querySelectorAll('[data-managed="github"]')).toHaveLength(1)
    for (const slug of ['demo-api', 'legacy-web']) expect(within(row(slug)).queryByRole('button')).toBeNull()
    expect(document.querySelector('[data-review="demo-api"]')).toBeNull()
  })

  it('la fila sigue abriendo el repo, en sólo lectura', async () => {
    await renderTenantApp('#/dashboard')
    window.scrollTo = (() => {}) as typeof window.scrollTo
    const user = userEvent.setup()
    await user.click(row('demo-api'))
    await act(async () => {
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(await screen.findByRole('heading', { level: 1, name: 'demo-api' })).toBeInTheDocument()
    expect(document.querySelector('main [data-managed="github"]')).toHaveTextContent('Sólo lectura')
  })

  it('la demo no marca ningún repo', async () => {
    await renderApp()
    expect(document.querySelector('[data-managed="github"]')).toBeNull()
  })
})

describe('Portfolio con un repo en modo GitLab', () => {
  afterEach(resetTenantApp)

  it('marca sólo ese repo, con la etiqueta GitLab', async () => {
    const data = tenantDataset()
    data.fleet.repositories.find((r) => r.slug === 'demo-api')!.deliveryMode = 'gitlab'
    await renderTenantApp('#/dashboard', data)
    const row = (slug: string) => document.querySelector(`[data-tour="row-${slug}"]`) as HTMLElement
    expect(within(row('demo-api')).getByText('GitLab')).toHaveAttribute('title', 'Sólo lectura: el repositorio se gestiona desde GitLab')
    expect(within(row('legacy-web')).queryByText('GitLab')).toBeNull()
    expect(document.querySelectorAll('[data-managed]')).toHaveLength(1)
    expect(within(row('demo-api')).queryByRole('button')).toBeNull()
    expect(document.querySelector('[data-review="demo-api"]')).toBeNull()
  })
})

// Monitoreo continuo de CVEs (add-portfolio-cve-monitoring). Los fixtures son respuestas reales de
// la API: `payments-api` tiene 2 alertas (1 urgente) y `complaints-api` 2, ninguna urgente.
describe('Monitoreo continuo en el Portfolio', () => {
  afterEach(() => {
    vi.useRealTimers()
    resetTenantApp()
  })

  /** 3 h después de la última pasada completa del fixture (`2026-11-24T12:49:51Z`). */
  const NOW = new Date('2026-11-24T15:52:00Z')
  const FULL_AT = monitorStatus().lastFullScan!.completedAt

  async function renderMonitor(monitor: MonitorMock = { status: monitorStatus() }) {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(NOW)
    return renderTenantApp('#/dashboard', monitorDataset(), [], [], monitor)
  }
  const section = () => document.querySelector('[data-monitor]') as HTMLElement | null
  const fact = (key: string) => document.querySelector(`[data-monitor-fact="${key}"]`) as HTMLElement
  const cell = (slug: string) => document.querySelector(`[data-alerts="${slug}"]`) as HTMLElement
  const row = (slug: string) => document.querySelector(`[data-tour="row-${slug}"]`) as HTMLElement
  /** Slugs de las filas, en orden (la primera celda también lleva la etiqueta de la forja). */
  const order = () => bodyRows().map((r) => r.getAttribute('data-tour')!.replace('row-', ''))
  const alertsHeader = () => screen.queryByRole('columnheader', { name: /^Alertas/ })
  const monitorCalls = (fetchMock: { mock: { calls: unknown[][] } }) =>
    fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => /\/(monitor|inventory)\//.test(url))
  /** `complaints-api` sin alertas: sólo `payments-api` las tiene. */
  const onlyOperable = (patch: Partial<MonitorStatus> = {}) =>
    monitorStatus({
      ...patch,
      repositories: monitorStatus().repositories.map((r) =>
        r.slug === FORGE ? { ...r, openAlerts: 0, urgentAlerts: 0, maxSeverity: null } : r,
      ),
    })

  it('monitor al día: última pasada relativa, alertas abiertas y urgentes, sin aviso de atraso', async () => {
    const { fetchMock } = await renderMonitor()
    expect(section()).toHaveAttribute('data-monitor', 'ok')
    expect(fact('last-full')).toHaveTextContent('hace 3 h')
    expect(fact('last-full')).toHaveAttribute('title', whenLabel(FULL_AT))
    expect(fact('open')).toHaveTextContent(/^Alertas abiertas4$/)
    expect(fact('urgent')).toHaveTextContent(/^Urgentes1$/)
    expect(document.querySelector('[data-monitor-stale]')).toBeNull()
    expect(document.querySelector('[data-monitor-inactive]')).toBeNull()
    expect(monitorCalls(fetchMock)).toEqual([expect.stringMatching(/\/v1\/tenants\/acme\/monitor\/status$/)])
  })

  it('muestra los conteos que trae el estado (7 alertas, 2 urgentes)', async () => {
    await renderMonitor({ status: monitorStatus({ openAlerts: 7, urgentAlerts: 2 }) })
    expect(fact('open')).toHaveTextContent(/^Alertas abiertas7$/)
    expect(fact('urgent')).toHaveTextContent(/^Urgentes2$/)
  })

  it('monitor atrasado: aviso visible con la fecha de la última pasada completa', async () => {
    await renderMonitor({ status: monitorStatus({ stale: true }) })
    expect(section()).toHaveAttribute('data-monitor', 'stale')
    const warning = document.querySelector('[data-monitor-stale]')
    expect(warning).toHaveTextContent('El monitor está atrasado')
    // `textContent` y no `toHaveTextContent`: la fecha local lleva espacios duros.
    expect(warning?.textContent).toContain(whenLabel(FULL_AT))
    // los conteos siguen a la vista
    expect(fact('open')).toHaveTextContent('4')
  })

  it('monitoreo sin activar: lo indica y no muestra conteos ni la columna de alertas', async () => {
    await renderMonitor({ status: monitorStatusEmpty() })
    expect(section()).toHaveAttribute('data-monitor', 'inactive')
    expect(document.querySelector('[data-monitor-inactive]')).toHaveTextContent('El monitoreo continuo no está activo')
    expect(document.querySelector('[data-monitor-fact]')).toBeNull()
    expect(section()).not.toHaveTextContent(/\d/)
    expect(alertsHeader()).toBeNull()
    expect(screen.queryByLabelText('Con alertas')).toBeNull()
    expect(screen.getByText('2 de 2 repositorios')).toBeInTheDocument()
  })

  it('repositorios sin inventario: dice cuántos son', async () => {
    await renderMonitor()
    expect(document.querySelector('[data-monitor-pending]')).toHaveTextContent('1 repositorio todavía no publicó su inventario')
    cleanup()
    await renderMonitor({ status: monitorStatus({ repositoriesWithoutInventory: 4 }) })
    expect(document.querySelector('[data-monitor-pending]')).toHaveTextContent(
      '4 repositorios todavía no publicaron su inventario',
    )
    cleanup()
    await renderMonitor({ status: monitorStatus({ repositoriesWithoutInventory: 0 }) })
    expect(document.querySelector('[data-monitor-pending]')).toBeNull()
  })

  it('columna de alertas: cantidad, severidad máxima y destaque de urgencia', async () => {
    await renderMonitor()
    expect(alertsHeader()).toBeInTheDocument()
    expect(cell(OPERABLE)).toHaveTextContent(/^2Critical1 urgente$/)
    expect(row(OPERABLE)).toHaveAttribute('data-urgent', 'true')
    expect(cell(FORGE)).toHaveTextContent(/^2High$/)
    expect(row(FORGE)).not.toHaveAttribute('data-urgent')
  })

  it('un repositorio con 3 alertas, 1 urgente, muestra 3 y el destaque; uno sin alertas, la celda vacía', async () => {
    const status = onlyOperable()
    status.repositories.find((r) => r.slug === OPERABLE)!.openAlerts = 3
    await renderMonitor({ status })
    expect(cell(OPERABLE)).toHaveTextContent(/^3Critical1 urgente$/)
    expect(row(OPERABLE)).toHaveAttribute('data-urgent', 'true')
    expect(cell(FORGE)).toBeEmptyDOMElement()
    expect(row(FORGE)).not.toHaveAttribute('data-urgent')
  })

  it('un repositorio que el estado no trae muestra la celda vacía', async () => {
    await renderMonitor({ status: monitorStatus({ repositories: monitorStatus().repositories.filter((r) => r.slug !== FORGE) }) })
    expect(cell(FORGE)).toBeEmptyDOMElement()
    expect(cell(OPERABLE)).toHaveTextContent('2')
  })

  it('orden por Alertas: primero los que más tienen, y al revés con el segundo click', async () => {
    await renderMonitor({ status: onlyOperable() })
    const user = userEvent.setup()
    await user.click(alertsHeader()!)
    expect(alertsHeader()).toHaveTextContent('Alertas ↓')
    expect(alertsHeader()).toHaveAttribute('aria-sort', 'descending')
    expect(order()).toEqual([OPERABLE, FORGE])
    await user.click(alertsHeader()!)
    expect(alertsHeader()).toHaveTextContent('Alertas ↑')
    expect(order()).toEqual([FORGE, OPERABLE])
  })

  it('a igual cantidad de alertas, primero el que tiene urgentes', async () => {
    await renderMonitor()
    await userEvent.setup().click(alertsHeader()!)
    expect(order()).toEqual([OPERABLE, FORGE])
  })

  it('filtro «Con alertas»: sólo los repositorios con al menos 1 alerta abierta', async () => {
    await renderMonitor({ status: onlyOperable() })
    const user = userEvent.setup()
    expect(order()).toHaveLength(2)
    await user.click(screen.getByLabelText('Con alertas'))
    expect(order()).toEqual([OPERABLE])
    expect(screen.getByText('1 de 2 repositorios')).toBeInTheDocument()
    await user.click(screen.getByLabelText('Con alertas'))
    expect(order()).toHaveLength(2)
  })

  it.each([
    ['responde con error', { status: 'error' } as MonitorMock],
    ['no existe en la API', {} as MonitorMock],
  ])('si el estado del monitor %s, el portfolio se muestra completo sin alertas ni estado', async (_case, monitor) => {
    const { fetchMock } = await renderMonitor(monitor)
    expect(monitorCalls(fetchMock)).toHaveLength(1)
    expect(section()).toBeNull()
    expect(alertsHeader()).toBeNull()
    expect(document.querySelector('[data-alerts]')).toBeNull()
    expect(screen.queryByLabelText('Con alertas')).toBeNull()
    expect(document.querySelector('[data-tour="kpis"]')).not.toBeNull()
    expect(order().sort()).toEqual([FORGE, OPERABLE])
    expect(screen.getByText('2 de 2 repositorios')).toBeInTheDocument()
    expect(within(row(FORGE)).getByText('GitLab')).toBeInTheDocument()
  })

  describe('búsqueda de paquetes', () => {
    const MONITOR: MonitorMock = { status: monitorStatus(), alerts: monitorAlerts(), components: inventoryComponents() }
    const item = (purl: string) => document.querySelector(`[data-component="${purl}"]`) as HTMLElement
    const inventoryCalls = (fetchMock: { mock: { calls: unknown[][] } }) =>
      monitorCalls(fetchMock).filter((url) => url.includes('/inventory/'))

    async function search(text: string) {
      const utils = await renderMonitor(MONITOR)
      const user = userEvent.setup()
      await user.type(screen.getByLabelText('Buscar paquete'), text + '{Enter}')
      await act(async () => {})
      return { ...utils, user }
    }

    it('paquete en uso: cada versión con sus repositorios, si es directa y sus vulnerabilidades', async () => {
      const { fetchMock } = await search('lodash')
      expect(inventoryCalls(fetchMock)).toEqual([expect.stringMatching(/\/v1\/tenants\/acme\/inventory\/components\?q=lodash&limit=100$/)])
      expect(document.querySelectorAll('[data-component]')).toHaveLength(1)
      const lodash = item('pkg:npm/lodash@4.17.21')
      expect(lodash).toHaveTextContent('lodash 4.17.21')
      expect(lodash).toHaveTextContent('1 vulnerabilidad vigente')
      const links = within(lodash).getAllByRole('link')
      expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
        [FORGE, '#/repo/' + FORGE],
        [OPERABLE, '#/repo/' + OPERABLE],
      ])
      expect(links[0].parentElement).toHaveTextContent(FORGE + 'transitiva')
      expect(links[1].parentElement).toHaveTextContent(OPERABLE + 'directa')
    })

    it('busca `log4j-core` por parte del nombre y el repositorio enlaza a su vista', async () => {
      const { user } = await search('log4j-core')
      const log4j = item('pkg:maven/org.apache.logging.log4j/log4j-core@2.14.1')
      expect(log4j).toHaveTextContent('org.apache.logging.log4j:log4j-core 2.14.1')
      expect(log4j).toHaveTextContent('1 vulnerabilidad vigente')
      window.scrollTo = (() => {}) as typeof window.scrollTo
      await user.click(within(log4j).getByRole('link', { name: OPERABLE }))
      await act(async () => {
        window.dispatchEvent(new HashChangeEvent('hashchange'))
      })
      expect(await screen.findByRole('heading', { level: 1, name: OPERABLE })).toBeInTheDocument()
    })

    it('paquete sin uso: indica que ningún repositorio del portfolio lo usa', async () => {
      await search('left-pad')
      expect(document.querySelector('[data-packages-empty]')).toHaveTextContent('Ningún repositorio del portfolio usa «left-pad».')
      expect(document.querySelector('[data-component]')).toBeNull()
    })

    it('no busca con menos de 2 caracteres', async () => {
      const { fetchMock, user } = await search('l')
      expect(inventoryCalls(fetchMock)).toEqual([])
      expect(screen.getByRole('button', { name: 'Buscar' })).toBeDisabled()
      expect(screen.getByText('escribí al menos 2 caracteres')).toBeInTheDocument()
      await user.type(screen.getByLabelText('Buscar paquete'), 'o')
      await user.click(screen.getByRole('button', { name: 'Buscar' }))
      expect(inventoryCalls(fetchMock)).toEqual([expect.stringContaining('?q=lo&')])
    })

    it('un portfolio conectado sin monitor igual ofrece la búsqueda', async () => {
      await renderMonitor({ components: inventoryComponents() })
      expect(section()).toBeNull()
      expect(screen.getByLabelText('Buscar paquete')).toBeInTheDocument()
    })
  })
})

describe('Monitoreo simulado en el Portfolio de la demo (add-demo-monitor-simulation)', () => {
  const D = demoDataset()
  const inv = inventoryFor(D)
  afterEach(() => {
    vi.useRealTimers()
    act(() => demoMonitorFor(D).reset())
    vi.unstubAllGlobals()
  })
  const cell = (slug: string) => document.querySelector(`[data-alerts="${slug}"]`) as HTMLElement
  const count = (slug: string) => Number(cell(slug).querySelector('b')?.textContent ?? 0)
  const controls = () => document.querySelector('[data-demo-controls]') as HTMLElement | null

  it('estado base: sección del monitor, columna con las alertas de fondo y sin pedidos de red', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await renderApp()
    await act(async () => {})
    expect(document.querySelector('[data-monitor="ok"]')).toBeInTheDocument()
    expect(document.querySelector('[data-tour="monitor"]')).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: /^Alertas/ })).toBeInTheDocument()
    expect(document.querySelector('[data-tour="col-alerts"]')).toBeInTheDocument()
    expect(document.querySelector('[data-tour="package-search"]')).toBeInTheDocument()
    expect(screen.getByLabelText('Con alertas')).toBeInTheDocument()
    for (const b of inv.background) expect(count(b.slug)).toBe(1)
    expect(document.querySelector('[data-monitor-fact="urgent"]')).toHaveTextContent(/^Urgentes0$/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('«Simular CVE nuevo» enciende las alertas de a una; después «Marcar como explotado (KEV)»', async () => {
    await renderApp()
    await act(async () => {})
    vi.useFakeTimers()
    const other = inv.protagonist.slugs.find((s) => !inv.background.some((b) => b.slug === s))!
    expect(count(other)).toBe(0)
    fireEvent.click(within(controls()!).getByRole('button', { name: 'Simular CVE nuevo' }))
    await act(async () => {
      vi.advanceTimersByTime(3000)
    })
    for (const slug of inv.protagonist.slugs) expect(count(slug)).toBeGreaterThanOrEqual(1)
    expect(count(other)).toBe(1)
    fireEvent.click(within(controls()!).getByRole('button', { name: 'Marcar como explotado (KEV)' }))
    await act(async () => {})
    expect(document.querySelector('[data-monitor-fact="urgent"]')).toHaveTextContent(/^Urgentes21$/)
    expect(within(controls()!).getByRole('button', { name: 'Marcar como explotado (KEV)' })).toBeDisabled()
    fireEvent.click(within(controls()!).getByRole('button', { name: 'Restablecer' }))
    await act(async () => {})
    expect(count(other)).toBe(0)
  })

  it('búsqueda de follow-redirects sobre el inventario simulado', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await renderApp()
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Buscar paquete'), 'follow-redirects{Enter}')
    await act(async () => {})
    const items = document.querySelectorAll('[data-component^="pkg:npm/follow-redirects@"]')
    expect(items).toHaveLength(inv.protagonist.components.length)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('la búsqueda refleja el CVE cuando cambia la etapa', async () => {
    await renderApp()
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Buscar paquete'), 'follow-redirects{Enter}')
    await act(async () => {})
    expect(screen.queryAllByText('1 vulnerabilidad vigente')).toHaveLength(0)
    await act(async () => demoMonitorFor(D).setStage('kev'))
    await act(async () => {})
    expect(screen.getAllByText('1 vulnerabilidad vigente')).toHaveLength(inv.protagonist.components.length)
    expect(DEMO_CVE_ID).toMatch(/^DEMO-/)
  })

  it('con un portfolio conectado no hay controles de la demo', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    await renderTenantApp('#/dashboard', monitorDataset(), [], [], { status: monitorStatus() })
    expect(document.querySelector('[data-monitor]')).toBeInTheDocument()
    expect(controls()).toBeNull()
    expect(screen.queryByRole('button', { name: 'Simular CVE nuevo' })).toBeNull()
    resetTenantApp()
  })
})
