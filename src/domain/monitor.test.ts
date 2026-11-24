import { describe, expect, it } from 'vitest'
import type { MonitorAlert, MonitorStatus } from '../data/types'
import { monitorAlerts, monitorStatus, monitorStatusEmpty } from '../test/monitorFixtures'
import { agoLabel, alertsBySlug, alertsSortKey, directLabel, monitorActive, plural, safeHref, urgentFirst } from './monitor'

describe('agoLabel', () => {
  const at = '2026-11-24T12:00:00Z'
  const after = (ms: number) => new Date(at).getTime() + ms
  const MIN = 60_000
  const HOUR = 60 * MIN

  it('minutos, horas y días', () => {
    expect(agoLabel(at, after(20_000))).toBe('recién')
    expect(agoLabel(at, after(12 * MIN))).toBe('hace 12 min')
    expect(agoLabel(at, after(59 * MIN + 59_000))).toBe('hace 59 min')
    expect(agoLabel(at, after(3 * HOUR + 2 * MIN))).toBe('hace 3 h')
    expect(agoLabel(at, after(47 * HOUR))).toBe('hace 47 h')
    expect(agoLabel(at, after(4 * 24 * HOUR + HOUR))).toBe('hace 4 días')
  })

  it('una fecha futura (reloj desfasado) o inválida no rompe', () => {
    expect(agoLabel(at, after(-5 * MIN))).toBe('recién')
    expect(agoLabel('no-es-fecha', after(0))).toBe('no-es-fecha')
  })
})

describe('estado del monitor', () => {
  it('activo sólo con una pasada completa', () => {
    expect(monitorActive(monitorStatus())).toBe(true)
    expect(monitorActive(monitorStatusEmpty())).toBe(false)
    expect(monitorActive(null)).toBe(false)
  })

  it('alertas por slug, o null sin estado o sin monitoreo activo', () => {
    expect(alertsBySlug(null)).toBeNull()
    expect(alertsBySlug(monitorStatusEmpty())).toBeNull()
    const map = alertsBySlug(monitorStatus())!
    expect(map.get('payments-api')).toMatchObject({ openAlerts: 2, urgentAlerts: 1, maxSeverity: 'CRITICAL' })
    expect(map.get('catalog-api')).toMatchObject({ openAlerts: 0, maxSeverity: null })
    expect(map.get('no-existe')).toBeUndefined()
  })

  it('orden: por alertas abiertas y, a igualdad, por urgentes', () => {
    const repo = (openAlerts: number, urgentAlerts: number): MonitorStatus['repositories'][number] => ({
      slug: 'x',
      openAlerts,
      urgentAlerts,
      maxSeverity: 'HIGH',
      inventoryAt: null,
    })
    expect(alertsSortKey(undefined)).toBe(0)
    expect(alertsSortKey(repo(3, 0))).toBeGreaterThan(alertsSortKey(repo(2, 2)))
    expect(alertsSortKey(repo(2, 1))).toBeGreaterThan(alertsSortKey(repo(2, 0)))
  })
})

describe('alertas', () => {
  it('urgentFirst deja primero las urgentes y conserva el orden del resto', () => {
    const alerts = monitorAlerts()
    const shuffled: MonitorAlert[] = [alerts[3], alerts[1], alerts[0], alerts[2]]
    const out = urgentFirst(shuffled)
    expect(out.map((a) => a.id)).toEqual([alerts[0].id, alerts[3].id, alerts[1].id, alerts[2].id])
    expect(shuffled[0]).toBe(alerts[3]) // no muta la entrada
  })

  it('safeHref sólo deja pasar http(s)', () => {
    expect(safeHref('https://avd.aquasec.com/nvd/cve-2021-44228')).toBe('https://avd.aquasec.com/nvd/cve-2021-44228')
    expect(safeHref('http://gitlab.example/issues/1')).toBe('http://gitlab.example/issues/1')
    expect(safeHref('javascript:alert(1)')).toBeUndefined()
    expect(safeHref(null)).toBeUndefined()
    expect(safeHref('')).toBeUndefined()
  })

  it('etiquetas', () => {
    expect([directLabel(true), directLabel(false), directLabel(null)]).toEqual(['directa', 'transitiva', ''])
    expect(plural(1, 'alerta', 'alertas')).toBe('1 alerta')
    expect(plural(3, 'alerta', 'alertas')).toBe('3 alertas')
  })
})
