import { describe, expect, it } from 'vitest'
import { demoDataset } from '../test/dataset'
import { n } from '../domain/format'
import { inventoryFor } from '../data/demoMonitor'
import { buildTourSteps, demoScore, pickDemoRepos } from './steps'

const D = demoDataset()

describe('pickDemoRepos', () => {
  it('el principal es el de mayor puntaje', () => {
    const { main } = pickDemoRepos(D)
    const best = Math.max(...D.fleet.repositories.map((r) => demoScore(D, r)))
    expect(demoScore(D, main)).toBe(best)
  })
  it('puntaje: +4 B, +3 residual, +2 código, +2 secretos, +3 swap, +2 bloqueante', () => {
    const { main } = pickDemoRepos(D)
    const d = D.repositories[main.slug]
    const swap = d.dependencies.plan.levels.some((l) => (l.updates || []).some((u) => u.targetPackage))
    const expected =
      (main.type === 'B' ? 4 : 0) +
      (main.potential > 0 ? 3 : 0) +
      (main.vulnerabilities.code > 0 ? 2 : 0) +
      (main.vulnerabilities.secretsActive > 0 ? 2 : 0) +
      (swap ? 3 : 0) +
      ((d.classification.blocking || []).length ? 2 : 0)
    expect(demoScore(D, main)).toBe(expected)
  })
  it('topSecret y remediated', () => {
    const { topSecret, remediated } = pickDemoRepos(D)
    const max = Math.max(...D.fleet.repositories.map((r) => r.vulnerabilities.secretsActive))
    expect(topSecret.vulnerabilities.secretsActive).toBe(max)
    expect(remediated.demoState.stage).toBe('remediated')
  })
})

describe('buildTourSteps', () => {
  const steps = buildTourSteps(D)
  it('30 pasos visibles + cierre', () => {
    expect(steps).toHaveLength(31)
    expect(steps.filter((s) => !s.closing)).toHaveLength(30)
    expect(steps.at(-1)!.closing).toBe(true)
    steps.forEach((s, i) => expect(s.idx).toBe(i))
  })
  it('actos 0–5 en orden; el cierre va al final', () => {
    const acts = steps.filter((s) => !s.closing).map((s) => s.act)
    expect([...acts].sort()).toEqual(acts)
    expect(new Set(acts)).toEqual(new Set([0, 1, 2, 3, 4, 5]))
  })
  it('textos derivados del dataset', () => {
    const F = D.fleet
    const totalV = F.totals.dependencies + F.totals.code + F.totals.secretsActive
    expect(steps[1].title).toBe(F.repositoryCount + ' repositorios, ' + n(totalV) + ' hallazgos')
    const { main, topSecret, remediated } = pickDemoRepos(D)
    expect(steps[9].target).toBe('[data-tour="row-' + topSecret.slug + '"]')
    expect(steps[10].title).toBe(main.slug + ', tipo ' + main.type)
    expect(steps[20].target).toBe('[data-tour="flows-' + remediated.slug + '"]')
    expect(steps[7].body).toContain(n(F.totals.potential))
  })
  it('los pasos del proyecto operan la UI', () => {
    const res = steps.find((s) => s.title === 'Lo que no tiene arreglo')!
    expect(res).toMatchObject({ tab: 'deps', expand: ['res'], target: '[data-tour="grupo-res"]' })
    expect(steps.find((s) => s.selectCritical)!.target).toBe('[data-tour="bulk"]')
  })
  it('los pasos con foco tienen target y los de placa no', () => {
    steps.forEach((s) => expect(!!s.target).toBe(!s.plate))
  })
})

describe('acto 5 · el monitoreo (add-demo-monitor-simulation)', () => {
  const steps = buildTourSteps(D, false)
  const act5 = steps.filter((s) => s.act === 5)
  const inv = inventoryFor(D)

  it('9 pasos, después del acto 4 y antes del cierre', () => {
    expect(act5).toHaveLength(9)
    const first = steps.indexOf(act5[0])
    expect(steps[first - 1].act).toBe(4)
    expect(steps[first + 9].closing).toBe(true)
  })
  it('cada paso declara su etapa, en orden lineal', () => {
    expect(act5.map((s) => s.monitor)).toEqual(['base', 'base', 'base', 'new-cve', 'new-cve', 'new-cve', 'kev', 'kev', 'reviewed'])
  })
  it('textos con el paquete protagonista y los repos afectados', () => {
    expect(inv.protagonist.name).toBe('follow-redirects')
    const cve = act5.find((s) => s.target === '[data-tour="col-alerts"]')!
    expect(cve.title).toContain('follow-redirects')
    expect(cve.body).toContain(inv.protagonist.slugs.length + ' de ' + D.fleet.repositoryCount)
    expect(act5.find((s) => s.packageSearch)!.packageSearch).toBe('follow-redirects')
  })
  it('opera el repo de la guía, que usa el paquete', () => {
    const repoSteps = act5.filter((s) => s.route?.startsWith('#/repo/'))
    expect(repoSteps).toHaveLength(3)
    repoSteps.forEach((s) => expect(s.route).toBe('#/repo/' + inv.showcase))
    expect(inv.protagonist.slugs).toContain(inv.showcase)
    expect(act5.filter((s) => s.rereview)).toHaveLength(1)
  })
  it('no menciona webhook ni Slack', () => {
    act5.forEach((s) => expect((s.title + s.body).toLowerCase()).not.toMatch(/webhook|slack/))
  })
  it('con un portfolio conectado no hay acto 5', () => {
    const tenant: typeof D = { ...D, meta: { ...D.meta, source: 'database' as const } }
    expect(buildTourSteps(tenant, false).some((s) => s.act === 5)).toBe(false)
  })
})

describe('buildTourSteps en la edición review', () => {
  const full = buildTourSteps(D, false)
  const review = buildTourSteps(D, true)
  it('omite los 3 pasos de ejecución y conserva el resto en orden', () => {
    expect(review).toHaveLength(full.length - 3)
    expect(review.filter((s) => !s.closing)).toHaveLength(27)
    expect(review.map((s) => s.title)).toEqual(full.filter((s) => !s.execution).map((s) => s.title))
    expect(review.map((s) => s.idx)).toEqual(review.map((_, i) => i))
    expect(review.at(-1)!.closing).toBe(true)
  })
  it('ningún paso apunta a fases, flujos de QA ni Remediados', () => {
    expect(review.some((s) => s.target === '[data-tour="fases"]')).toBe(false)
    expect(review.some((s) => (s.target || '').startsWith('[data-tour="flows-'))).toBe(false)
    expect(review.some((s) => s.route === '#/remediados')).toBe(false)
  })
  it('la edición full no cambia', () => {
    expect(full).toHaveLength(31)
    expect(full.filter((s) => s.execution)).toHaveLength(3)
  })
})
