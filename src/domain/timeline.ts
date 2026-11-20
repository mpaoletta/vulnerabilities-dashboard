// Timeline de vulnerabilidades de un repo (add-vulnerability-timeline): apilado por tipo, marcas
// de rotura / corrección y geometría del gráfico. Lógica pura: el panel sólo dibuja.
import type { TimelinePoint } from '../data/types'

export type SeriesKey = 'dependencies' | 'code' | 'secrets'

/** Las áreas, de abajo hacia arriba. Rojo y teal quedan reservados para las marcas. */
export const SERIES: ReadonlyArray<{ key: SeriesKey; label: string; color: string }> = [
  { key: 'dependencies', label: 'Dependencias', color: 'var(--fg2)' },
  { key: 'code', label: 'Código', color: 'var(--amber)' },
  { key: 'secrets', label: 'Secretos', color: 'var(--gray)' },
]

export interface SeriesPoint {
  dependencies: number
  code: number
  /** Secretos activos: los falsos positivos no son vulnerabilidades a remediar. */
  secrets: number
  total: number
}

const count = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)

export function seriesOf(points: TimelinePoint[]): SeriesPoint[] {
  return points.map((p) => {
    const dependencies = count(p.vulnerabilities?.dependencies)
    const code = count(p.vulnerabilities?.code)
    const secrets = count(p.vulnerabilities?.secretsActive)
    return { dependencies, code, secrets, total: dependencies + code + secrets }
  })
}

export interface TimelineEvent {
  /** Índice del punto donde cambia el estado. */
  index: number
  kind: 'broken' | 'fixed'
  /** Qué estaba roto: la compilación (manda) o sólo los tests. */
  cause: 'compile' | 'tests'
}

/**
 * Dónde el repo pasa a estar roto y dónde deja de estarlo.
 * - Compilación: `failed` la rompe, `passed` la arregla, `null` conserva el estado.
 * - Tests: sólo cuentan como regresión (`passed → failed`); un baseline que ya fallaba no es una
 *   rotura de la remediación. Vuelven con `passed`.
 * Mientras sigue roto no se repite la marca.
 */
export function eventsOf(points: TimelinePoint[]): TimelineEvent[] {
  const events: TimelineEvent[] = []
  let compileBroken = false
  let testsBroken = false
  let testsPassedBefore = false
  let cause: TimelineEvent['cause'] = 'compile'
  points.forEach((p, index) => {
    const wasBroken = compileBroken || testsBroken
    if (p.compile === 'failed') compileBroken = true
    else if (p.compile === 'passed') compileBroken = false
    if (p.tests === 'passed') {
      testsBroken = false
      testsPassedBefore = true
    } else if (p.tests === 'failed' && testsPassedBefore) testsBroken = true
    const broken = compileBroken || testsBroken
    if (broken && !wasBroken) {
      cause = compileBroken ? 'compile' : 'tests'
      events.push({ index, kind: 'broken', cause })
    } else if (!broken && wasBroken) events.push({ index, kind: 'fixed', cause })
    else if (broken && compileBroken) cause = 'compile'
  })
  return events
}

export interface TimelineLayout {
  /** x de cada punto. */
  xs: number[]
  /** Un `d` de `<path>` por serie, en el orden de `SERIES`. */
  areas: string[]
  /** Tope del eje Y (≥ 1). */
  max: number
  y: (value: number) => number
}

/** Margen horizontal del gráfico, como fracción del ancho, para que las marcas de los extremos entren. */
export const X_PAD = 0.03

/** Eje X ordinal: una columna por ejecución, a distancias iguales (un solo punto va al centro). */
export function xFraction(index: number, length: number): number {
  return length <= 1 ? 0.5 : X_PAD + (index * (1 - 2 * X_PAD)) / (length - 1)
}

const r2 = (v: number) => Math.round(v * 100) / 100

export function layoutOf(series: SeriesPoint[], width: number, height: number): TimelineLayout {
  const max = Math.max(1, ...series.map((s) => s.total))
  const y = (value: number) => r2(height - (value / max) * height)
  const xs = series.map((_, i) => r2(xFraction(i, series.length) * width))
  let base = series.map(() => 0)
  const areas = SERIES.map(({ key }) => {
    const top = series.map((s, i) => base[i] + s[key])
    // Un solo punto no tiene ancho: no hay área que dibujar.
    const d =
      series.length < 2
        ? ''
        : 'M' +
          top.map((v, i) => `${xs[i]},${y(v)}`).join('L') +
          'L' +
          base
            .map((v, i) => `${xs[i]},${y(v)}`)
            .reverse()
            .join('L') +
          'Z'
    base = top
    return d
  })
  return { xs, areas, max, y }
}

const PHASE_LABEL: Record<string, string> = {
  review: 'Review',
  fixdeps: 'Fix dependencias',
  fixcode: 'Fix código',
  fixsecrets: 'Fix secretos',
}
export function phaseLabel(phase: string): string {
  return PHASE_LABEL[phase] || phase
}

/** Variación contra el punto anterior: «−35», «+2», «=». */
export function delta(now: number, before: number | undefined): string {
  if (before === undefined) return ''
  const d = now - before
  return d === 0 ? '=' : (d > 0 ? '+' : '−') + Math.abs(d).toLocaleString('es-AR')
}

const date = (iso: string) => new Date(iso)
const valid = (d: Date) => !Number.isNaN(d.getTime())

/** «19/11» */
export function dayLabel(iso: string): string {
  const d = date(iso)
  return valid(d) ? d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' }) : iso
}

/** «19/11/26, 20:35» */
export function whenLabel(iso: string): string {
  const d = date(iso)
  return valid(d) ? d.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }) : iso
}

/**
 * Qué columnas llevan fecha en el eje: donde cambia el día, sin amontonarlas (a lo sumo
 * `maxLabels`, separadas por la misma cantidad de columnas).
 */
export function axisLabels(points: TimelinePoint[], maxLabels = 8): Array<string | null> {
  const gap = Math.max(1, Math.ceil(points.length / maxLabels))
  let last = -Infinity
  let lastDay = ''
  return points.map((p, i) => {
    const day = dayLabel(p.at)
    if (day === lastDay || i - last < gap) return null
    last = i
    lastDay = day
    return day
  })
}

export const STATUS_LABEL = {
  compile: { passed: 'compila', failed: 'falla', none: 'sin dato' },
  tests: { passed: 'pasan', failed: 'fallan', none: 'sin dato' },
} as const

export function eventLabel(e: TimelineEvent): string {
  if (e.kind === 'broken') return e.cause === 'compile' ? 'Se rompe la compilación' : 'Empiezan a fallar los tests'
  return e.cause === 'compile' ? 'Vuelve a compilar' : 'Los tests vuelven a pasar'
}
