import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoDataset } from '../test/dataset'
import { monitorAlerts, monitorStatus } from '../test/monitorFixtures'
import {
  DEMO_CVE_ID,
  REREVIEW_TICKS,
  REREVIEW_TICK_MS,
  REVEAL_TOTAL_MS,
  baseState,
  buildInventory,
  compareVersions,
  createDemoMonitor,
  nextPatch,
  searchInventory,
  snapshot,
  stateFor,
} from './demoMonitor'
import type { Dataset } from './types'

const D = demoDataset()
const inv = buildInventory(D)
const NOW = Date.parse('2026-12-09T15:00:00Z')

const at = (stage: Parameters<typeof stateFor>[2], slug?: string) => {
  let s = baseState(NOW)
  for (const st of ['new-cve', 'kev', 'reviewed'] as const) {
    if (stage === 'base') break
    s = stateFor(inv, s, st, { now: NOW + 60_000, reviewedSlug: slug })
    if (st === stage) break
  }
  return snapshot(inv, s)
}

afterEach(() => {
  vi.useRealTimers()
})

describe('inventario derivado del dataset', () => {
  it('es determinista', () => {
    const again = buildInventory(structuredClone(D) as Dataset)
    expect(again.components.map((c) => c.purl)).toEqual(inv.components.map((c) => c.purl))
    expect(again.protagonist).toEqual(inv.protagonist)
    expect(again.background.map((b) => [b.slug, b.component.purl])).toEqual(inv.background.map((b) => [b.slug, b.component.purl]))
  })

  it('un componente por (paquete, versión), con menos componentes distintos que pares repo-componente', () => {
    const pairs = inv.components.reduce((a, c) => a + c.repositories.size, 0)
    expect(new Set(inv.components.map((c) => c.purl)).size).toBe(inv.components.length)
    expect(inv.components.length).toBeLessThan(pairs)
  })

  it('direct sale de dependencyType y se omiten updates sin currentVersion', () => {
    const data = structuredClone(D) as Dataset
    const slug = data.fleet.repositories[0].slug
    data.repositories[slug].dependencies.plan.levels = [
      {
        level: 1,
        title: 'n1',
        vulnerabilitiesFixed: 0,
        updates: [
          { package: 'zz-direct', ecosystem: 'npm', currentVersion: '1.0.0', dependencyType: 'direct' },
          { package: 'zz-trans', ecosystem: 'npm', currentVersion: '1.0.0', dependencyType: 'transitive' },
          { package: 'zz-none', ecosystem: 'npm', currentVersion: '1.0.0' },
          { package: 'zz-noversion', ecosystem: 'npm', currentVersion: null, dependencyType: 'direct' },
          { package: '@scope/zz', ecosystem: 'npm', currentVersion: '2.0.0', dependencyType: 'direct' },
        ],
      },
    ]
    const own = buildInventory(data).components.filter((c) => c.repositories.has(slug))
    const direct = Object.fromEntries(own.map((c) => [c.name, c.repositories.get(slug)]))
    expect(direct).toEqual({ 'zz-direct': true, 'zz-trans': false, 'zz-none': null, '@scope/zz': true })
    expect(own.find((c) => c.name === '@scope/zz')!.purl).toBe('pkg:npm/%40scope/zz@2.0.0')
  })
})

describe('paquete protagonista', () => {
  it('follow-redirects: el de más repositorios, desempatado por nombre frente a lodash', () => {
    expect(inv.protagonist.name).toBe('follow-redirects')
    expect(inv.protagonist.slugs).toHaveLength(21)
  })

  it('la versión con fix es mayor que todas las versiones en uso', () => {
    inv.protagonist.components.forEach((c) => expect(compareVersions(inv.protagonist.fixedVersion, c.version)).toBeGreaterThan(0))
    expect(nextPatch('1.15.11')).toBe('1.15.12')
    expect(compareVersions('1.15.11', '1.15.9')).toBeGreaterThan(0)
  })

  it('el repo de la guía usa el paquete y tiene una alerta de fondo', () => {
    expect(inv.protagonist.slugs).toContain(inv.showcase)
    expect(inv.background.map((b) => b.slug)).toContain(inv.showcase)
  })
})

describe('etapas', () => {
  it('base: pasadas recientes, 3 a 6 alertas de fondo, ninguna urgente ni del protagonista', () => {
    const { status, alerts } = at('base')
    expect(status.stale).toBe(false)
    expect(status.lastFullScan).not.toBeNull()
    expect(status.openAlerts).toBeGreaterThanOrEqual(3)
    expect(status.openAlerts).toBeLessThanOrEqual(6)
    expect(status.urgentAlerts).toBe(0)
    const all = [...alerts.values()].flat()
    expect(new Set(all.map((a) => a.repository)).size).toBe(all.length)
    all.forEach((a) => {
      expect(['HIGH', 'MEDIUM']).toContain(a.severity)
      expect(a.knownExploited).toBe(false)
      expect(a.package).not.toBe(inv.protagonist.name)
      expect(Date.parse(a.openedAt)).toBeLessThan(NOW - 24 * 3_600_000)
    })
  })

  it('new-cve: una alerta por repo afectado y la pasada rápida pasa a ahora', () => {
    const base = at('base').status
    const { status, alerts } = at('new-cve')
    expect(status.openAlerts - base.openAlerts).toBe(21)
    expect(status.urgentAlerts).toBe(0)
    expect(status.lastFastScan!.completedAt).toBe(new Date(NOW + 60_000).toISOString())
    for (const slug of inv.protagonist.slugs) expect(alerts.get(slug)!.some((a) => a.vulnerabilityId === DEMO_CVE_ID)).toBe(true)
  })

  it('kev: las alertas del CVE pasan a urgentes y explotadas', () => {
    const { status, alerts } = at('kev')
    expect(status.urgentAlerts).toBe(21)
    const cve = [...alerts.values()].flat().filter((a) => a.vulnerabilityId === DEMO_CVE_ID)
    cve.forEach((a) => expect(a).toMatchObject({ urgent: true, knownExploited: true }))
  })

  it('volver atrás de kev a new-cve deja de ser urgente', () => {
    const kev = stateFor(inv, stateFor(inv, baseState(NOW), 'new-cve', { now: NOW }), 'kev', { now: NOW })
    const back = snapshot(inv, stateFor(inv, kev, 'new-cve', { now: NOW }))
    expect(back.status.urgentAlerts).toBe(0)
    expect(back.status.openAlerts).toBe(at('new-cve').status.openAlerts)
  })

  it('reviewed: cierra el CVE sólo en el repo indicado', () => {
    const slug = inv.protagonist.slugs[3]
    const kev = at('kev')
    const done = at('reviewed', slug)
    expect(done.status.openAlerts).toBe(kev.status.openAlerts - 1)
    expect((done.alerts.get(slug) ?? []).some((a) => a.vulnerabilityId === DEMO_CVE_ID)).toBe(false)
    const other = inv.protagonist.slugs.find((s) => s !== slug)!
    expect(done.alerts.get(other)!.some((a) => a.vulnerabilityId === DEMO_CVE_ID)).toBe(true)
  })

  it('todas las vulnerabilidades son ficticias: DEMO-, sin alias ni enlace, sin issue', () => {
    const all = [...at('kev').alerts.values()].flat()
    all.forEach((a) => {
      expect(a.vulnerabilityId).toMatch(/^DEMO-/)
      expect(a.aliases).toEqual([])
      expect(a.url).toBeNull()
      expect(a.issue).toBeNull()
    })
  })

  it('las alertas de un repo salen urgentes primero y después por severidad', () => {
    const list = at('kev').alerts.get(inv.showcase!)!
    expect(list[0].urgent).toBe(true)
    expect(list.length).toBeGreaterThan(1)
  })
})

describe('contrato con la API (fixtures reales del monitor)', () => {
  const keys = (o: object) => Object.keys(o).sort()
  it('MonitorStatus, sus escaneos y RepositoryAlerts', () => {
    const real = monitorStatus()
    const sim = at('new-cve').status
    expect(keys(sim)).toEqual(keys(real))
    expect(keys(sim.lastFullScan!)).toEqual(keys(real.lastFullScan!))
    expect(keys(sim.lastFullScan!.engines[0])).toEqual(keys(real.lastFullScan!.engines[0]))
    expect(keys(sim.repositories[0])).toEqual(keys(real.repositories[0]))
    expect(sim.lastFullScan!.engines.map((e) => e.name).sort()).toEqual(real.lastFullScan!.engines.map((e) => e.name).sort())
  })
  it('MonitorAlert', () => {
    const sim = [...at('kev').alerts.values()].flat()[0]
    expect(keys(sim)).toEqual(keys(monitorAlerts()[0]))
  })
})

describe('búsqueda de paquetes', () => {
  it('versiones de follow-redirects con sus repos y vulnerabilidades vigentes', () => {
    const base = searchInventory(inv, at('base'), 'follow-redirects', 100)
    expect(base.length).toBe(inv.protagonist.components.length)
    expect(base.flatMap((c) => c.repositories.map((r) => r.slug)).sort()).toEqual(
      inv.protagonist.components.flatMap((c) => [...c.repositories.keys()]).sort(),
    )
    base.forEach((c) => expect(c.vulnerabilities).toBe(0))
    searchInventory(inv, at('new-cve'), 'follow', 100)
      .filter((c) => c.name === 'follow-redirects')
      .forEach((c) => expect(c.vulnerabilities).toBe(1))
  })
  it('respeta el límite y no encuentra lo que no existe', () => {
    expect(searchInventory(inv, at('base'), 'a', 5)).toHaveLength(5)
    expect(searchInventory(inv, at('base'), 'no-existe-xyz', 100)).toEqual([])
  })
})

describe('store en memoria', () => {
  it('revela las alertas del CVE de a una y avisa a los suscriptos', () => {
    vi.useFakeTimers()
    const m = createDemoMonitor(D)
    const fn = vi.fn()
    m.subscribe(fn)
    m.setStage('new-cve')
    const before = m.snapshot().status.openAlerts
    expect(before).toBe(at('base').status.openAlerts)
    vi.advanceTimersByTime(REVEAL_TOTAL_MS + 500)
    expect(m.snapshot().status.openAlerts).toBe(before + 21)
    expect(fn.mock.calls.length).toBeGreaterThan(20)
  })

  it('con prefers-reduced-motion se revelan todas juntas', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce') }))
    try {
      const m = createDemoMonitor(D)
      m.setStage('new-cve')
      expect(m.snapshot().status.openAlerts).toBe(at('new-cve').status.openAlerts)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('setStage es idempotente y reset vuelve a la base', () => {
    const m = createDemoMonitor(D)
    m.setStage('kev')
    m.setStage('kev')
    expect(m.snapshot().status.urgentAlerts).toBe(21)
    m.reset()
    expect(m.get().stage).toBe('base')
    expect(m.snapshot().status.openAlerts).toBe(at('base').status.openAlerts)
  })

  it('re-review simulado: progreso y cierre en el repo', async () => {
    vi.useFakeTimers()
    const m = createDemoMonitor(D)
    const slug = inv.showcase!
    m.setStage('kev')
    const done = m.rereview(slug)
    expect(m.rereviewProgress(slug)).toBe(0)
    vi.advanceTimersByTime(REREVIEW_TICK_MS * 2)
    expect(m.rereviewProgress(slug)).toBeGreaterThan(0)
    vi.advanceTimersByTime(REREVIEW_TICK_MS * REREVIEW_TICKS)
    await done
    expect(m.get()).toMatchObject({ stage: 'reviewed', reviewedSlug: slug })
    expect(m.rereviewProgress(slug)).toBeNull()
  })

  it('fijar otra etapa cancela el re-review en curso', async () => {
    vi.useFakeTimers()
    const m = createDemoMonitor(D)
    m.setStage('kev')
    const done = m.rereview(inv.showcase!)
    m.setStage('new-cve')
    await done
    vi.advanceTimersByTime(REREVIEW_TICK_MS * (REREVIEW_TICKS + 2))
    expect(m.get().stage).toBe('new-cve')
  })
})
