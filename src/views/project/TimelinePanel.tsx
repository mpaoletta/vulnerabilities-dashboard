// Evolución de las vulnerabilidades del repo (add-vulnerability-timeline): áreas apiladas por
// tipo, una columna por ejecución, y líneas verticales donde el repo se rompe (roja) y donde se
// corrige (verde). Sólo lectura y sólo con un portfolio conectado: la demo no tiene historia.
import { useEffect, useMemo, useState } from 'react'
import { Card } from '../../components/Card'
import { SectionLabel } from '../../components/SectionLabel'
import type { Connection } from '../../data/connection'
import { getTimeline } from '../../data/timeline'
import type { TimelinePoint } from '../../data/types'
import { n } from '../../domain/format'
import {
  SERIES,
  STATUS_LABEL,
  axisLabels,
  delta,
  eventLabel,
  eventsOf,
  layoutOf,
  phaseLabel,
  seriesOf,
  whenLabel,
  xFraction,
  type TimelineEvent,
} from '../../domain/timeline'
import layout from '../shared/layout.module.css'
import styles from './TimelinePanel.module.css'

export const EMPTY_MSG = 'Todavía no hay ejecuciones con reporte para este repositorio.'
export const SINGLE_MSG = 'La evolución se ve a partir de la segunda ejecución.'

const W = 1000
const H = 220
/** Por encima de esta cantidad los puntos individuales sólo agregan ruido. */
const MAX_DOTS = 60

const EVENT_COLOR = { broken: 'var(--red)', fixed: 'var(--teal)' }
const EVENT_GLYPH = { broken: '✕', fixed: '✓' }
const pct = (fraction: number) => fraction * 100 + '%'
const status = (kind: 'compile' | 'tests', value: TimelinePoint['compile']) => STATUS_LABEL[kind][value ?? 'none']

type State = { points: TimelinePoint[] | null; error: string | null }

interface Props {
  slug: string
  connection: Connection
  /** Cambia cuando se recarga el dataset (p. ej. al terminar un job): vuelve a pedir la serie. */
  version?: string
}

export function TimelinePanel({ slug, connection, version }: Props) {
  const [{ points, error }, setState] = useState<State>({ points: null, error: null })
  const [active, setActive] = useState<number | null>(null)

  useEffect(() => {
    let stale = false
    getTimeline(connection, slug).then(
      (p) => !stale && setState({ points: p, error: null }),
      (e: unknown) => !stale && setState({ points: null, error: e instanceof Error ? e.message : String(e) }),
    )
    // Una respuesta que llega después de cambiar de repo o de recargar no pisa a la nueva.
    return () => {
      stale = true
    }
  }, [connection, slug, version])

  const view = useMemo(() => {
    if (!points) return null
    const series = seriesOf(points)
    return { series, events: eventsOf(points), chart: layoutOf(series, W, H), labels: axisLabels(points) }
  }, [points])

  const count = points?.length ?? 0
  const summary =
    view && count > 1
      ? `de ${n(view.series[0].total)} a ${n(view.series[count - 1].total)} · ${n(count)} ejecuciones`
      : 'una columna por ejecución'

  return (
    <Card pad="lg" data-timeline={slug} className={styles.panel}>
      <div className={layout.head}>
        <SectionLabel>Evolución de vulnerabilidades</SectionLabel>
        <span className={layout.note}>{summary}</span>
      </div>

      {error ? (
        <p role="note" data-timeline-error className={styles.message}>
          No se pudo cargar la evolución: {error}
        </p>
      ) : !points || !view ? (
        <div className={styles.loading} aria-busy="true">
          Cargando la evolución…
        </div>
      ) : count === 0 ? (
        <p className={styles.message}>{EMPTY_MSG}</p>
      ) : (
        <>
          {count === 1 ? (
            <p className={styles.message}>{SINGLE_MSG}</p>
          ) : (
            <div className={styles.chart}>
              <div className={styles.yAxis} aria-hidden="true">
                <span>{n(view.chart.max)}</span>
                <span>{n(Math.round(view.chart.max / 2))}</span>
                <span>0</span>
              </div>
              <div className={styles.plot} onMouseLeave={() => setActive(null)}>
                <svg
                  className={styles.svg}
                  viewBox={`0 0 ${W} ${H}`}
                  preserveAspectRatio="none"
                  role="img"
                  aria-label={`Vulnerabilidades por tipo a lo largo de ${count} ejecuciones; ${summary}`}
                >
                  {[0, H / 2].map((y) => (
                    <line key={y} x1={0} x2={W} y1={y} y2={y} className={styles.grid} />
                  ))}
                  {SERIES.map((s, i) => (
                    <path key={s.key} d={view.chart.areas[i]} fill={s.color} className={styles.area} data-series={s.key} />
                  ))}
                  <line x1={0} x2={W} y1={H} y2={H} className={styles.baseline} />
                </svg>

                {count <= MAX_DOTS &&
                  view.series.map((s, i) => (
                    <i
                      key={points[i].runKey}
                      className={styles.dot}
                      style={{ left: pct(xFraction(i, count)), top: pct(view.chart.y(s.total) / H) }}
                    />
                  ))}

                {view.events.map((e) => (
                  <span
                    key={e.index + e.kind}
                    data-event={e.kind}
                    className={`${styles.event} ${e.kind === 'broken' ? styles.broken : ''}`}
                    style={{ left: pct(xFraction(e.index, count)), borderLeftColor: EVENT_COLOR[e.kind] }}
                    title={eventLabel(e)}
                  >
                    <b style={{ background: EVENT_COLOR[e.kind] }}>{EVENT_GLYPH[e.kind]}</b>
                  </span>
                ))}

                {active !== null && <i className={styles.crosshair} style={{ left: pct(xFraction(active, count)) }} />}

                {points.map((p, i) => (
                  <button
                    key={p.runKey}
                    type="button"
                    className={styles.hit}
                    style={{ left: pct(xFraction(i, count) - 0.5 / count), width: pct(1 / count) }}
                    aria-label={`${phaseLabel(p.phase)} · ${whenLabel(p.at)} · ${n(view.series[i].total)} vulnerabilidades`}
                    onMouseEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                  />
                ))}

                {active !== null && points[active] && (
                  <Detail
                    point={points[active]}
                    index={active}
                    count={count}
                    series={view.series}
                    event={view.events.find((e) => e.index === active)}
                  />
                )}
              </div>
              <div className={styles.xAxis} aria-hidden="true">
                {view.labels.map((label, i) =>
                  label ? (
                    <span key={i} style={{ left: pct(xFraction(i, count)) }}>
                      {label}
                    </span>
                  ) : null,
                )}
              </div>
            </div>
          )}

          <div className={styles.legend}>
            {SERIES.map((s) => (
              <span key={s.key}>
                <i style={{ background: s.color }} />
                {s.label} <b>{n(view.series[count - 1][s.key])}</b>
              </span>
            ))}
            <span className={styles.legendMarks}>
              <span>
                <em style={{ color: EVENT_COLOR.broken }}>✕</em> deja de compilar o de andar
              </span>
              <span>
                <em style={{ color: EVENT_COLOR.fixed }}>✓</em> corregida
              </span>
            </span>
          </div>

          <table className={styles.srOnly}>
            <caption>Evolución de vulnerabilidades por ejecución</caption>
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Fase</th>
                {SERIES.map((s) => (
                  <th key={s.key} scope="col">
                    {s.label}
                  </th>
                ))}
                <th scope="col">Total</th>
                <th scope="col">Compilación</th>
                <th scope="col">Tests</th>
                <th scope="col">Evento</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p, i) => {
                const event = view.events.find((e) => e.index === i)
                return (
                  <tr key={p.runKey} data-run={p.runKey}>
                    <td>{whenLabel(p.at)}</td>
                    <td>{phaseLabel(p.phase)}</td>
                    {SERIES.map((s) => (
                      <td key={s.key}>{view.series[i][s.key]}</td>
                    ))}
                    <td>{view.series[i].total}</td>
                    <td>{status('compile', p.compile)}</td>
                    <td>{status('tests', p.tests)}</td>
                    <td>{event ? eventLabel(event) : ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      )}
    </Card>
  )
}

function Detail({
  point,
  index,
  count,
  series,
  event,
}: {
  point: TimelinePoint
  index: number
  count: number
  series: ReturnType<typeof seriesOf>
  event?: TimelineEvent
}) {
  const now = series[index]
  const before = series[index - 1]
  const x = xFraction(index, count)
  // El detalle se abre hacia el lado con más lugar para no salirse del panel.
  const side = x > 0.5 ? { right: pct(1 - x), marginRight: 12 } : { left: pct(x), marginLeft: 12 }
  return (
    <div role="status" className={styles.detail} style={side}>
      <b className={styles.detailTitle}>{phaseLabel(point.phase)}</b>
      <span className={styles.detailMeta}>
        {whenLabel(point.at)}
        {point.commitSha ? ' · ' + point.commitSha.slice(0, 7) : ''}
        {point.status === 'succeeded' ? '' : ' · ' + point.status}
      </span>
      {event && (
        <span className={styles.detailEvent} style={{ color: EVENT_COLOR[event.kind] }}>
          {EVENT_GLYPH[event.kind]} <span>{eventLabel(event)}</span>
        </span>
      )}
      <dl className={styles.detailRows}>
        {SERIES.map((s) => (
          <div key={s.key}>
            <dt>
              <i style={{ background: s.color }} />
              {s.label}
            </dt>
            <dd>
              {n(now[s.key])} <small>{delta(now[s.key], before?.[s.key])}</small>
            </dd>
          </div>
        ))}
        <div className={styles.detailTotal}>
          <dt>Total</dt>
          <dd>
            {n(now.total)} <small>{delta(now.total, before?.total)}</small>
          </dd>
        </div>
        {point.vulnerabilities.secrets > now.secrets && (
          <div>
            <dt>Secretos descartados</dt>
            <dd>{n(point.vulnerabilities.secrets - now.secrets)}</dd>
          </div>
        )}
        <div>
          <dt>Compilación</dt>
          <dd>{status('compile', point.compile)}</dd>
        </div>
        <div>
          <dt>Tests</dt>
          <dd>{status('tests', point.tests)}</dd>
        </div>
      </dl>
    </div>
  )
}
