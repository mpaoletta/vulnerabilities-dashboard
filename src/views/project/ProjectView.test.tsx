import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { whenLabel } from '../../domain/timeline'
import { FORGE, OPERABLE, monitorAlerts, monitorDataset, monitorStatus } from '../../test/monitorFixtures'
import { renderApp } from '../../test/renderApp'
import { renderTenantApp, resetTenantApp, type MonitorMock } from '../../test/renderTenantApp'
import { tenantDataset } from '../../test/tenantDataset'
import { itemsFor } from '../../domain/items'
import { demoDataset } from '../../test/dataset'
import App from '../../app/App'
import type { PrGate } from '../../data/types'
import { DEMO_CVE_ID, REREVIEW_TICKS, REREVIEW_TICK_MS, demoMonitorFor, inventoryFor } from '../../data/demoMonitor'

const SLUG = 'vega-web'

afterEach(() => {
  vi.useRealTimers()
  location.hash = ''
})

const group = (tour: string) => document.querySelector(`[data-tour="${tour}"]`) as HTMLElement
const groupBox = (tour: string) => within(group(tour)).getAllByRole('checkbox')[0]
const card = (phase: string) => document.querySelector(`[data-phase="${phase}"]`) as HTMLElement
const cardButton = (phase: string) => within(card(phase)).getByRole('button')
const estimatePanel = () => document.querySelector('[data-tour="estimacion"]') as HTMLElement

describe('Proyecto', () => {
  it('selección por defecto: niveles 1–3 sí, nivel 4 no', async () => {
    await renderApp('#/repo/' + SLUG)
    const it = itemsFor(demoDataset().repositories[SLUG])
    expect(screen.getByText(`${it.deps.length} de ${it.deps.length + it.l4.length} seleccionadas`)).toBeInTheDocument()
    expect(screen.getByLabelText('Seleccionar @babel/core')).not.toBeChecked()
    expect(screen.getByLabelText('Seleccionar lodash')).toBeChecked()
  })

  it('checkbox de grupo tri-estado y recálculo de la estimación', async () => {
    await renderApp('#/repo/' + SLUG)
    const before = within(estimatePanel()).getByText(/de \d+ librerías/).textContent
    expect(groupBox('grupo-n2')).toHaveTextContent('✓')
    fireEvent.click(screen.getByLabelText('Seleccionar lodash'))
    fireEvent.click(screen.getByLabelText('Seleccionar qs'))
    expect(groupBox('grupo-n2')).toHaveTextContent('–')
    expect(groupBox('grupo-n2')).toHaveAttribute('aria-checked', 'mixed')
    const after = within(estimatePanel()).getByText(/de \d+ librerías/).textContent
    expect(after).not.toBe(before)
    expect(after).toMatch(/^5 de 7 librerías/)
    fireEvent.click(groupBox('grupo-n2'))
    expect(groupBox('grupo-n2')).toHaveTextContent('✓')
    expect(screen.getByLabelText('Seleccionar lodash')).toBeChecked()
  })

  it('Solo Critical + High deja sólo esas severidades', async () => {
    await renderApp('#/repo/' + SLUG)
    fireEvent.click(screen.getByRole('button', { name: 'Solo Critical + High' }))
    expect(screen.getByLabelText('Seleccionar lodash')).toBeChecked() // High
    expect(screen.getByLabelText('Seleccionar jspdf')).toBeChecked() // Critical
    expect(screen.getByLabelText('Seleccionar qs')).not.toBeChecked() // Medium
  })

  it('la selección se conserva al volver al repo', async () => {
    await renderApp('#/repo/' + SLUG)
    fireEvent.click(screen.getByLabelText('Seleccionar lodash'))
    await act(async () => {
      location.hash = '#/dashboard'
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    await act(async () => {
      location.hash = '#/repo/' + SLUG
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    expect(screen.getByLabelText('Seleccionar lodash')).not.toBeChecked()
  })

  it('bloqueo, secuencia, snapshot y sin timers colgados', async () => {
    const { unmount } = await renderApp('#/repo/' + SLUG)
    vi.useFakeTimers()
    expect(cardButton('fixcode')).toBeDisabled()
    expect(cardButton('fixcode')).toHaveTextContent('Requiere fixdeps')
    expect(card('fixcode')).toHaveTextContent('en espera de fixdeps')

    fireEvent.click(screen.getByRole('button', { name: 'Ejecutar las 3 fases en secuencia' }))
    expect(card('fixdeps')).toHaveTextContent('en curso')
    const time = () => within(card('fixdeps')).getByText('Tiempo').nextSibling!.textContent
    const frozen = time()
    // cambiar la selección no altera el snapshot de la fase en curso
    fireEvent.click(screen.getByLabelText('Seleccionar lodash'))
    expect(time()).toBe(frozen)

    await act(async () => {
      vi.advanceTimersByTime(420 * 5)
    })
    expect(cardButton('fixdeps')).toHaveTextContent('Ejecutando… 50%')
    expect(cardButton('fixcode')).toBeDisabled()
    await act(async () => {
      vi.advanceTimersByTime(420 * 5)
    })
    expect(cardButton('fixdeps')).toHaveTextContent('Ejecutada')
    expect(card('fixdeps')).toHaveTextContent('commiteado · gate verde')
    expect(card('fixcode')).toHaveTextContent('pendiente')
    await act(async () => {
      vi.advanceTimersByTime(500)
    })
    expect(card('fixcode')).toHaveTextContent('en curso')
    expect(card('fixsecrets')).toHaveTextContent('en espera de fixcode')

    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('la cadena completa termina con las 3 fases hechas', async () => {
    await renderApp('#/repo/' + SLUG)
    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Ejecutar las 3 fases en secuencia' }))
    for (let i = 0; i < 3; i++) {
      await act(async () => {
        vi.advanceTimersByTime(4200)
      })
      await act(async () => {
        vi.advanceTimersByTime(500)
      })
    }
    for (const p of ['fixdeps', 'fixcode', 'fixsecrets']) expect(cardButton(p)).toHaveTextContent('Ejecutada')
    expect(screen.getByText('PR abierto · pendiente de QA')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remediación completa' })).toBeInTheDocument()
  })

  it('slug inexistente muestra el Portfolio', async () => {
    await renderApp('#/repo/no-existe')
    expect(screen.getByText('70 de 70 repositorios')).toBeInTheDocument()
  })

  it('la tarjeta muestra lo que corrigió la última corrida aunque la fase vuelva a pendiente', async () => {
    location.hash = '#/repo/' + SLUG
    const data = demoDataset()
    const row = data.fleet.repositories.find((r) => r.slug === SLUG)!
    row.lastRun = { fixcode: { status: 'partial', exitCode: 1, fixed: 15, notFixed: 2 } }
    render(<App load={() => Promise.resolve(data)} />)
    await screen.findByText('remediación automatizada de vulnerabilidades')
    expect(cardButton('fixcode')).not.toHaveTextContent('Ejecutada')
    expect(card('fixcode')).toHaveTextContent(
      'última corrida: 15 corregidas · 2 sin corregir · parcial · policy gate no pasa',
    )
    expect(card('fixdeps')).not.toHaveTextContent('última corrida')
  })
})

// Modo de entrega GitHub (add-github-delivery-mode): en el dataset del tenant, `demo-api` está
// en modo GitHub y `legacy-web` no.
describe('Proyecto de un repo en modo GitHub', () => {
  afterEach(resetTenantApp)

  const controls = () => ({
    review: screen.queryByRole('button', { name: 'Re-ejecutar review' }),
    runAll: screen.queryByRole('button', { name: 'Ejecutar las 3 fases en secuencia' }),
    phases: screen.queryByText('Fases de remediación'),
    notice: document.querySelector('[data-managed="github"]'),
  })

  it('es de sólo lectura: sin review, sin ejecución y con el aviso', async () => {
    const { fetchMock } = await renderTenantApp('#/repo/demo-api')
    expect(screen.getByRole('heading', { level: 1, name: 'demo-api' })).toBeInTheDocument()
    const c = controls()
    expect(c.review).toBeNull()
    expect(c.runAll).toBeNull()
    expect(c.phases).toBeNull()
    expect(screen.queryByRole('button', { name: /^Ejecutar/ })).toBeNull()
    expect(within(estimatePanel()).queryByRole('button')).toBeNull()
    expect(c.notice).toHaveTextContent('el repositorio se gestiona desde GitHub')
    // los datos se muestran igual
    expect(document.querySelector('[data-tour="hero"]')).not.toBeNull()
    expect(document.querySelector('[data-tour="grid"]')).not.toBeNull()
    expect(fetchMock.mock.calls.filter(([, i]) => (i as RequestInit | undefined)?.method === 'POST')).toHaveLength(0)
  })

  it('la grilla se lee pero no arma una selección', async () => {
    await renderTenantApp('#/repo/demo-api')
    const before = estimatePanel().textContent
    expect(within(group('bulk')).queryByRole('button')).toBeNull()
    expect(group('bulk')).toHaveTextContent('selección gestionada desde GitHub')
    const boxes = within(group('grid')).getAllByRole('checkbox')
    expect(boxes.length).toBeGreaterThan(0)
    for (const box of boxes) expect(box).toBeDisabled()
    fireEvent.click(boxes[0])
    expect(estimatePanel().textContent).toBe(before)
  })

  it('conserva el panel de Pull Requests', async () => {
    const gate: PrGate = {
      pr: 7,
      prUrl: 'https://github.com/acme/demo-api/pull/7',
      branch: 'sbom/fix-1',
      state: 'pass',
      latest: {
        runKey: 'gate-pr7-x',
        pr: 7,
        headSha: 'abcdef1234567',
        branch: 'sbom/fix-1',
        baseRef: 'main',
        result: 'pass',
        policyPassed: true,
        fingerprint: 'f'.repeat(64),
        blocking: [],
        exitCode: 0,
        startedAt: '2026-10-02T10:00:00Z',
      },
    }
    await renderTenantApp('#/repo/demo-api', undefined, [gate])
    expect(screen.getByTestId('pull-requests')).toHaveTextContent('Pull Requests')
  })

  it('el otro repo del mismo dataset conserva todos sus controles', async () => {
    await renderTenantApp('#/repo/legacy-web')
    const c = controls()
    expect(c.review).toBeEnabled()
    expect(c.runAll).toBeInTheDocument()
    expect(c.phases).toBeInTheDocument()
    expect(c.notice).toBeNull()
    expect(within(group('bulk')).getAllByRole('button').length).toBeGreaterThan(0)
    expect(within(group('grid')).getAllByRole('checkbox').some((b) => !(b as HTMLButtonElement).disabled)).toBe(true)
  })
})

// Modo de entrega GitLab (add-gitlab-delivery-mode): la misma sólo lectura, con los textos de GitLab.
describe('Proyecto de un repo en modo GitLab', () => {
  afterEach(resetTenantApp)

  const gitlabDataset = () => {
    const data = tenantDataset()
    data.fleet.repositories.find((r) => r.slug === 'demo-api')!.deliveryMode = 'gitlab'
    return data
  }

  it('es de sólo lectura: sin review, sin ejecución y con el aviso de GitLab', async () => {
    const { fetchMock } = await renderTenantApp('#/repo/demo-api', gitlabDataset())
    expect(screen.queryByRole('button', { name: 'Re-ejecutar review' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Ejecutar/ })).toBeNull()
    expect(screen.queryByText('Fases de remediación')).toBeNull()
    expect(within(estimatePanel()).queryByRole('button')).toBeNull()
    const notice = document.querySelector('[data-managed="gitlab"]')
    expect(notice).toHaveTextContent('el repositorio se gestiona desde GitLab')
    expect(notice).toHaveTextContent('merge request')
    expect(notice).toHaveTextContent('GitLab CI')
    expect(document.querySelector('[data-managed="github"]')).toBeNull()
    expect(group('bulk')).toHaveTextContent('selección gestionada desde GitLab')
    for (const box of within(group('grid')).getAllByRole('checkbox')) expect(box).toBeDisabled()
    expect(document.querySelector('[data-tour="hero"]')).not.toBeNull()
    expect(fetchMock.mock.calls.filter(([, i]) => (i as RequestInit | undefined)?.method === 'POST')).toHaveLength(0)
  })

  it('el otro repo del mismo dataset conserva sus controles', async () => {
    await renderTenantApp('#/repo/legacy-web', gitlabDataset())
    expect(screen.getByRole('button', { name: 'Re-ejecutar review' })).toBeEnabled()
    expect(screen.getByText('Fases de remediación')).toBeInTheDocument()
    expect(document.querySelector('[data-managed]')).toBeNull()
  })
})

describe('Evolución de vulnerabilidades en Proyecto', () => {
  afterEach(resetTenantApp)

  const timelineCalls = (fetchMock: { mock: { calls: unknown[][] } }) =>
    fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/timeline'))

  it('con un portfolio conectado se pide y se muestra, también en un repo en modo GitHub', async () => {
    const { fetchMock } = await renderTenantApp('#/repo/demo-api')
    expect(screen.getByText('Evolución de vulnerabilidades')).toBeInTheDocument()
    expect(document.querySelector('[data-managed="github"]')).not.toBeNull()
    expect(timelineCalls(fetchMock)).toHaveLength(1)
    expect(String(timelineCalls(fetchMock)[0][0])).toContain('/repositories/demo-api/timeline')
  })

  it('en un repo operable convive con la grilla y las fases', async () => {
    await renderTenantApp('#/repo/legacy-web')
    expect(screen.getByText('Evolución de vulnerabilidades')).toBeInTheDocument()
    expect(screen.getByText('Selección de vulnerabilidades a reparar')).toBeInTheDocument()
  })

  it('en la demo no está ni se pide', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await renderApp('#/repo/' + SLUG)
    expect(screen.queryByText('Evolución de vulnerabilidades')).not.toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

// Alertas del monitor (add-portfolio-cve-monitoring). Los fixtures son respuestas reales de la API:
// `payments-api` (operable) tiene Log4Shell, urgente, y una HIGH; `complaints-api` (modo GitLab),
// una HIGH y una MEDIUM, las dos con issue abierto.
describe('Alertas del monitor en Proyecto', () => {
  afterEach(resetTenantApp)

  const MONITOR: MonitorMock = { status: monitorStatus(), alerts: monitorAlerts() }
  const INVENTORY_AT = monitorStatus().repositories.find((r) => r.slug === OPERABLE)!.inventoryAt!
  const renderRepo = (slug: string, monitor: MonitorMock = MONITOR) =>
    renderTenantApp('#/repo/' + slug, monitorDataset(), [], [], monitor)
  const panel = () => document.querySelector('[data-alerts-panel]') as HTMLElement | null
  const alertRows = () => [...panel()!.querySelectorAll<HTMLElement>('[data-alert]')]
  const alertRow = (id: string) => panel()!.querySelector(`[data-alert="${id}"]`) as HTMLElement
  const calls = (fetchMock: { mock: { calls: unknown[][] } }, part: string) =>
    fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.includes(part))

  it('lista las alertas abiertas del repo, con las urgentes primero', async () => {
    // La API ya las ordena; al revés se ve que el panel igual deja primero la urgente.
    const { fetchMock } = await renderRepo(OPERABLE, { ...MONITOR, alerts: monitorAlerts().reverse() })
    expect(panel()).toHaveAttribute('data-alerts-panel', OPERABLE)
    expect(within(panel()!).getByText('Alertas del monitor')).toBeInTheDocument()
    expect(alertRows().map((r) => r.getAttribute('data-alert'))).toEqual(['CVE-2021-44228', 'CVE-2026-4800'])
    expect(alertRows()[0]).toHaveAttribute('data-urgent', 'true')
    expect(alertRows()[1]).not.toHaveAttribute('data-urgent')
    expect(panel()).toHaveTextContent('2 abiertas · 1 urgente')
    expect(calls(fetchMock, '/monitor/alerts')).toEqual([
      expect.stringMatching(/\/v1\/tenants\/acme\/monitor\/alerts\?repository=payments-api$/),
    ])
  })

  it('cada alerta muestra aviso, paquete y versión, si es directa, severidad, explotación, fix y apertura', async () => {
    await renderRepo(OPERABLE)
    const [log4shell, lodash] = monitorAlerts().filter((a) => a.repository === OPERABLE)
    const urgent = alertRow('CVE-2021-44228')
    const advisory = within(urgent).getByRole('link', { name: 'CVE-2021-44228' })
    expect(advisory).toHaveAttribute('href', 'https://avd.aquasec.com/nvd/cve-2021-44228')
    expect(advisory).toHaveAttribute('target', '_blank')
    expect(urgent).toHaveTextContent('log4j-core: Remote code execution (Log4Shell)')
    expect(urgent).toHaveTextContent('org.apache.logging.log4j:log4j-core 2.14.1')
    expect(urgent).toHaveTextContent('transitiva')
    expect(urgent).toHaveTextContent('Critical')
    expect(urgent).toHaveTextContent('explotación activa')
    expect(urgent).toHaveTextContent('2.15.0')
    expect(urgent.textContent).toContain(whenLabel(log4shell.openedAt))
    // sin issue: no hay otro enlace que el del aviso
    expect(within(urgent).getAllByRole('link')).toHaveLength(1)

    const other = alertRow('CVE-2026-4800')
    expect(other).toHaveTextContent('lodash 4.17.21')
    expect(other).toHaveTextContent('directa')
    expect(other).toHaveTextContent('High')
    expect(other).not.toHaveTextContent('explotación activa')
    expect(other).toHaveTextContent('4.18.0')
    expect(other.textContent).toContain(whenLabel(lodash.openedAt))
  })

  it('muestra la fecha del inventario y aclara que las alertas todavía no forman parte del review', async () => {
    await renderRepo(OPERABLE)
    expect(panel()!.textContent).toContain('inventario del ' + whenLabel(INVENTORY_AT))
    const note = within(panel()!).getByRole('note')
    expect(note).toHaveTextContent('Estas alertas todavía no forman parte del review')
    expect(note).toHaveTextContent('Entran al plan de corrección cuando se vuelve a ejecutar el review.')
  })

  it('repositorio operable: el panel ofrece «Re-ejecutar review»', async () => {
    await renderRepo(OPERABLE)
    const button = within(panel()!).getByRole('button', { name: 'Re-ejecutar review' })
    expect(button).toBeEnabled()
    expect(panel()!.querySelector(`[data-review="${OPERABLE}"]`)).not.toBeNull()
  })

  it('el control del panel encola el review, con la misma confirmación', async () => {
    const { fetchMock } = await renderRepo(OPERABLE)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Re-ejecutar review' }))
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls.filter(([, i]) => (i as RequestInit | undefined)?.method === 'POST')).toHaveLength(0)
    confirm.mockReturnValue(true)
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Re-ejecutar review' }))
    await act(async () => {})
    const posts = fetchMock.mock.calls.filter(([, i]) => (i as RequestInit | undefined)?.method === 'POST')
    expect(posts).toHaveLength(1)
    expect(String(posts[0][0])).toMatch(/\/repositories\/payments-api\/jobs$/)
    expect((posts[0][1] as RequestInit).body).toBe(JSON.stringify({ phases: ['review'] }))
    confirm.mockRestore()
  })

  it('repositorio en modo de forja: enlace al issue de cada alerta y ningún control de ejecución', async () => {
    const { fetchMock } = await renderRepo(FORGE)
    expect(document.querySelector('main [data-managed="gitlab"]')).not.toBeNull()
    expect(alertRows().map((r) => r.getAttribute('data-alert'))).toEqual(['CVE-2026-4800', 'CVE-2024-29041'])
    const issue = within(alertRow('CVE-2026-4800')).getByRole('link', { name: '#41' })
    expect(issue).toHaveAttribute('href', 'https://gitlab.example/acme/complaints-api/-/issues/41')
    expect(within(alertRow('CVE-2024-29041')).getByRole('link', { name: '#42' })).toHaveAttribute(
      'href',
      'https://gitlab.example/acme/complaints-api/-/issues/42',
    )
    expect(within(panel()!).queryByRole('button')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Re-ejecutar review' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Ejecutar/ })).toBeNull()
    expect(within(panel()!).getByRole('note')).toHaveTextContent(
      'cuando se vuelve a ejecutar el review, que en este repositorio dispara el próximo push a la rama configurada, en GitLab CI.',
    )
    expect(fetchMock.mock.calls.filter(([, i]) => (i as RequestInit | undefined)?.method === 'POST')).toHaveLength(0)
  })

  it('sin alertas abiertas no hay panel', async () => {
    const { fetchMock } = await renderRepo(OPERABLE, { status: monitorStatus(), alerts: [] })
    expect(calls(fetchMock, '/monitor/alerts')).toHaveLength(1)
    expect(panel()).toBeNull()
    expect(screen.queryByText('Alertas del monitor')).toBeNull()
    expect(document.querySelector('[data-alerts-error]')).toBeNull()
    // el control de review de la vista sigue donde estaba
    expect(screen.getByRole('button', { name: 'Re-ejecutar review' })).toBeEnabled()
  })

  it('con una API sin monitor (404) tampoco hay panel ni error', async () => {
    const { fetchMock } = await renderRepo(OPERABLE, {})
    expect(calls(fetchMock, '/monitor/alerts')).toHaveLength(1)
    expect(panel()).toBeNull()
    expect(document.querySelector('[data-alerts-error]')).toBeNull()
  })

  it('si las alertas no se pueden leer, lo dice sin romper la vista', async () => {
    await renderRepo(OPERABLE, { status: monitorStatus(), alerts: 'error' })
    expect(panel()).toBeNull()
    expect(document.querySelector('[data-alerts-error]')).toHaveTextContent(
      'No se pudieron cargar las alertas del monitor: La API respondió 500: monitor caído',
    )
    expect(document.querySelector('[data-tour="hero"]')).not.toBeNull()
    expect(screen.getByText('Selección de vulnerabilidades a reparar')).toBeInTheDocument()
  })

  it('si el estado del monitor falla, el panel se muestra igual, sin la fecha del inventario', async () => {
    await renderRepo(OPERABLE, { status: 'error', alerts: monitorAlerts() })
    expect(alertRows()).toHaveLength(2)
    expect(panel()).not.toHaveTextContent('inventario del')
    expect(within(panel()!).getByRole('note')).toHaveTextContent('todavía no forman parte del review')
  })

  it('en la demo, un repo sin alertas no tiene panel ni pide nada al monitor', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    await renderApp('#/repo/' + SLUG)
    await act(async () => {})
    expect(panel()).toBeNull()
    expect(screen.queryByText('Alertas del monitor')).toBeNull()
    expect(fetchMock.mock.calls.filter(([url]) => /\/(monitor|inventory)\//.test(String(url)))).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('Alertas del monitor simulado en Proyecto (add-demo-monitor-simulation)', () => {
  const D = demoDataset()
  const inv = inventoryFor(D)
  const SHOWCASE = inv.showcase!
  const monitor = demoMonitorFor(D)
  afterEach(() => {
    vi.useRealTimers()
    act(() => monitor.reset())
  })
  const panel = () => document.querySelector('[data-alerts-panel]') as HTMLElement | null
  const cveRow = () => panel()?.querySelector(`[data-alert="${DEMO_CVE_ID}"]`) as HTMLElement | null

  it('estado base: el repo de la guía muestra su alerta de fondo, sin el CVE', async () => {
    await renderApp('#/repo/' + SHOWCASE)
    await act(async () => {})
    expect(panel()).toHaveAttribute('data-tour', 'alerts')
    expect(cveRow()).toBeNull()
  })

  it('new-cve: lista DEMO-2026-0001 y ofrece «Re-ejecutar review»; kev la vuelve urgente sin recargar', async () => {
    act(() => monitor.setStage('kev'))
    act(() => monitor.setStage('new-cve'))
    await renderApp('#/repo/' + SHOWCASE)
    await act(async () => {})
    expect(cveRow()).toBeInTheDocument()
    expect(cveRow()).not.toHaveAttribute('data-urgent')
    expect(within(panel()!).getByRole('button', { name: 'Re-ejecutar review' })).toBeEnabled()
    await act(async () => monitor.setStage('kev'))
    await act(async () => {})
    expect(cveRow()).toHaveAttribute('data-urgent', 'true')
    expect(within(cveRow()!).getByText('explotación activa')).toBeInTheDocument()
  })

  it('el re-review simulado cierra la alerta del CVE en el repo, sin confirmación', async () => {
    act(() => monitor.setStage('kev'))
    await renderApp('#/repo/' + SHOWCASE)
    await act(async () => {})
    const confirm = vi.spyOn(window, 'confirm')
    vi.useFakeTimers()
    fireEvent.click(within(panel()!).getByRole('button', { name: 'Re-ejecutar review' }))
    await act(async () => {
      vi.advanceTimersByTime(REREVIEW_TICK_MS * 2)
    })
    expect(within(panel()!).getByRole('button', { name: /^Ejecutando review… \d+%$/ })).toBeDisabled()
    await act(async () => {
      vi.advanceTimersByTime(REREVIEW_TICK_MS * REREVIEW_TICKS)
    })
    expect(cveRow()).toBeNull()
    expect(panel()).toBeInTheDocument()
    expect(confirm).not.toHaveBeenCalled()
    expect(monitor.get()).toMatchObject({ stage: 'reviewed', reviewedSlug: SHOWCASE })
    confirm.mockRestore()
  })
})
