import { describe, expect, it } from 'vitest'
import type { TimelinePoint, TimelineStatus } from '../data/types'
import { axisLabels, delta, eventsOf, layoutOf, phaseLabel, seriesOf, xFraction } from './timeline'

const point = (patch: Partial<TimelinePoint> & { v?: [number, number, number] } = {}): TimelinePoint => {
  const [dependencies, code, secretsActive] = patch.v ?? [0, 0, 0]
  return {
    runKey: 'review-x',
    phase: 'review',
    status: 'succeeded',
    at: '2026-10-01T10:00:00Z',
    vulnerabilities: { dependencies, code, secrets: secretsActive, secretsActive },
    compile: null,
    tests: null,
    ...patch,
  }
}
const builds = (...compile: TimelineStatus[]) => compile.map((c) => point({ compile: c }))
const tests = (...values: TimelineStatus[]) => values.map((t) => point({ compile: 'passed', tests: t }))
const marks = (points: TimelinePoint[]) => eventsOf(points).map((e) => `${e.index}:${e.kind}:${e.cause}`)

describe('seriesOf', () => {
  it('apila dependencias, código y secretos activos', () => {
    const s = seriesOf([point({ v: [40, 10, 2] }), point({ v: [5, 10, 2] }), point({ v: [5, 0, 2] })])
    expect(s.map((p) => p.total)).toEqual([52, 17, 7])
  })

  it('los secretos falsos positivos no cuentan', () => {
    const p = point()
    p.vulnerabilities = { dependencies: 0, code: 0, secrets: 6, secretsActive: 2 }
    expect(seriesOf([p])[0]).toMatchObject({ secrets: 2, total: 2 })
  })

  it('tolera conteos faltantes o inválidos', () => {
    const p = point()
    p.vulnerabilities = { dependencies: -3, code: Number.NaN } as unknown as TimelinePoint['vulnerabilities']
    expect(seriesOf([p])[0].total).toBe(0)
  })
})

describe('eventsOf', () => {
  it('rotura y corrección, sin repetir la roja', () => {
    expect(marks(builds('passed', 'failed', 'failed', 'passed'))).toEqual(['1:broken:compile', '3:fixed:compile'])
  })

  it('roto desde el primer punto', () => {
    expect(marks(builds('failed', 'failed'))).toEqual(['0:broken:compile'])
  })

  it('sin dato conserva el estado anterior', () => {
    expect(marks(builds('failed', null, 'passed'))).toEqual(['0:broken:compile', '2:fixed:compile'])
    expect(marks(builds(null, null))).toEqual([])
  })

  it('dos roturas', () => {
    expect(marks(builds('failed', 'passed', 'failed', 'passed')).map((m) => m.split(':')[1])).toEqual([
      'broken',
      'fixed',
      'broken',
      'fixed',
    ])
  })

  it('regresión de tests', () => {
    expect(marks(tests('passed', 'failed', 'passed'))).toEqual(['1:broken:tests', '2:fixed:tests'])
  })

  it('tests que ya fallaban no son una rotura', () => {
    expect(marks(tests('failed', 'failed', 'failed'))).toEqual([])
  })

  it('nunca se rompió', () => {
    expect(marks(tests('passed', 'passed'))).toEqual([])
  })

  it('con compilación y tests rotos sigue roto hasta que se arreglan los dos', () => {
    const points = [
      point({ compile: 'passed', tests: 'passed' }),
      point({ compile: 'passed', tests: 'failed' }),
      point({ compile: 'failed', tests: 'failed' }),
      point({ compile: 'passed', tests: 'failed' }),
      point({ compile: 'passed', tests: 'passed' }),
    ]
    expect(marks(points)).toEqual(['1:broken:tests', '4:fixed:compile'])
  })
})

describe('layoutOf', () => {
  it('un path por serie y la altura total es la suma', () => {
    const l = layoutOf(seriesOf([point({ v: [40, 10, 2] }), point({ v: [5, 0, 2] })]), 1000, 200)
    expect(l.max).toBe(52)
    expect(l.areas).toHaveLength(3)
    expect(l.xs).toEqual([30, 970])
    expect(l.y(52)).toBe(0)
    expect(l.y(0)).toBe(200)
    // La capa de arriba (secretos) llega al tope en el primer punto.
    expect(l.areas[2].startsWith('M30,0L')).toBe(true)
  })

  it('un solo punto: sin áreas ni NaN', () => {
    const l = layoutOf(seriesOf([point({ v: [3, 2, 1] })]), 1000, 200)
    expect(l.xs).toEqual([500])
    expect(l.areas).toEqual(['', '', ''])
  })

  it('todo en cero: sin NaN, sobre el eje', () => {
    const l = layoutOf(seriesOf([point(), point()]), 1000, 200)
    expect(l.max).toBe(1)
    expect(l.areas.join('')).not.toMatch(/NaN|Infinity/)
    expect(l.areas[0]).toBe('M30,200L970,200L970,200L30,200Z')
  })

  it('sin puntos', () => {
    expect(layoutOf([], 1000, 200)).toMatchObject({ xs: [], max: 1 })
  })
})

describe('formato', () => {
  it('fases', () => {
    expect(phaseLabel('fixdeps')).toBe('Fix dependencias')
    expect(phaseLabel('otra')).toBe('otra')
  })

  it('variación con signo', () => {
    expect(delta(5, 40)).toBe('−35')
    expect(delta(7, 5)).toBe('+2')
    expect(delta(5, 5)).toBe('=')
    expect(delta(5, undefined)).toBe('')
  })

  it('columnas a distancias iguales', () => {
    expect(xFraction(0, 1)).toBe(0.5)
    expect(xFraction(0, 3)).toBeCloseTo(0.03)
    expect(xFraction(1, 3)).toBeCloseTo(0.5)
    expect(xFraction(2, 3)).toBeCloseTo(0.97)
  })

  it('el eje repite la fecha sólo cuando cambia el día y no las amontona', () => {
    const at = (day: number) => point({ at: `2026-10-${String(day).padStart(2, '0')}T15:00:00Z` })
    const labels = axisLabels([at(1), at(1), at(2), at(2), at(5)])
    expect(labels.map((l) => l !== null)).toEqual([true, false, true, false, true])
    const many = Array.from({ length: 40 }, (_, i) => at(1 + (i % 28)))
    expect(axisLabels(many).filter(Boolean).length).toBeLessThanOrEqual(8)
  })
})
