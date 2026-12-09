// Alertas abiertas del monitor para el repo (add-portfolio-cve-monitoring): vulnerabilidades que
// aparecieron en sus dependencias después del review. Sólo lectura; con un portfolio conectado
// las pide a la API y en la demo al monitor simulado. Sin alertas abiertas el panel no se muestra.
import { useEffect, useState, type ReactNode } from 'react'
import { Card } from '../../components/Card'
import { Pill } from '../../components/Pill'
import { SectionLabel } from '../../components/SectionLabel'
import type { MonitorSource } from '../../data/monitor'
import { ApiError } from '../../data/source'
import type { MonitorAlert } from '../../data/types'
import type { ManagedForge } from '../../domain/delivery'
import { sevBg, sevFg, sevLabel } from '../../domain/format'
import { directLabel, plural, safeHref, urgentFirst } from '../../domain/monitor'
import { whenLabel } from '../../domain/timeline'
import layout from '../shared/layout.module.css'
import styles from './AlertsPanel.module.css'

type State = { alerts: MonitorAlert[]; inventoryAt: string | null; error: string | null }

interface Props {
  slug: string
  source: MonitorSource
  /** Cambia cuando se recarga el dataset (p. ej. al terminar un review): vuelve a pedir las alertas. */
  version?: string
  /** La forja que gestiona el repo: ahí el review lo dispara un push, no este panel. */
  forge?: ManagedForge | null
  /** Control «Re-ejecutar review» de la vista; sólo se pasa en un repo operable. */
  action?: ReactNode
}

export function AlertsPanel({ slug, source, version, forge, action }: Props) {
  const [state, setState] = useState<State | null>(null)

  useEffect(() => {
    let stale = false
    const load = () =>
      Promise.all([
        source.alerts(slug),
        // La fecha del inventario sale del estado del monitor; si falla, las alertas se muestran igual.
        source.status().then(
          (s) => s.repositories.find((r) => r.slug === slug)?.inventoryAt ?? null,
          () => null,
        ),
      ]).then(
        ([alerts, inventoryAt]) => !stale && setState({ alerts: urgentFirst(alerts), inventoryAt, error: null }),
        (e: unknown) => {
          if (stale) return
          // Una API sin monitor (404) es lo mismo que no tener alertas.
          const missing = e instanceof ApiError && e.status === 404
          setState({ alerts: [], inventoryAt: null, error: missing ? null : e instanceof Error ? e.message : String(e) })
        },
      )
    load()
    // La fuente simulada avisa cada cambio de etapa.
    const off = source.subscribe(load)
    // Una respuesta que llega después de cambiar de repo o de recargar no pisa a la nueva.
    return () => {
      stale = true
      off()
    }
  }, [source, slug, version])

  if (!state) return null
  if (state.error)
    return (
      <p role="note" data-alerts-error className={styles.error}>
        No se pudieron cargar las alertas del monitor: {state.error}
      </p>
    )
  const { alerts, inventoryAt } = state
  if (alerts.length === 0) return null

  const urgent = alerts.filter((a) => a.urgent).length
  return (
    <Card as="section" pad="lg" data-alerts-panel={slug} data-tour="alerts" className={styles.panel}>
      <div className={layout.head}>
        <SectionLabel>Alertas del monitor</SectionLabel>
        <span className={layout.note}>
          {plural(alerts.length, 'abierta', 'abiertas')}
          {urgent > 0 && ' · ' + plural(urgent, 'urgente', 'urgentes')}
          {inventoryAt && <> · inventario del {whenLabel(inventoryAt)}</>}
        </span>
      </div>

      <div className={styles.scroll}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Vulnerabilidad</th>
              <th scope="col">Paquete</th>
              <th scope="col">Severidad</th>
              <th scope="col">Versión con fix</th>
              <th scope="col">Abierta</th>
              <th scope="col">Issue</th>
            </tr>
          </thead>
          <tbody>
            {alerts.map((a) => {
              const advisory = safeHref(a.url)
              const issue = safeHref(a.issue?.url)
              const direct = directLabel(a.direct)
              return (
                <tr key={a.id} data-alert={a.vulnerabilityId} data-urgent={a.urgent || undefined} className={a.urgent ? styles.urgent : undefined}>
                  <td>
                    {advisory ? (
                      <a href={advisory} target="_blank" rel="noreferrer" className={styles.id}>
                        {a.vulnerabilityId}
                      </a>
                    ) : (
                      <span className={styles.id}>{a.vulnerabilityId}</span>
                    )}
                    {a.title && <span className={styles.title}>{a.title}</span>}
                  </td>
                  <td>
                    <span className={styles.pkg}>{a.package}</span> <code className={styles.version}>{a.version}</code>
                    {direct && <span className={styles.direct}>{direct}</span>}
                  </td>
                  <td>
                    <span className={styles.sev}>
                      <Pill bg={sevBg(a.severity)} fg={sevFg(a.severity)}>
                        {sevLabel(a.severity)}
                      </Pill>
                      {a.knownExploited && (
                        <span className={styles.exploited} title="Figura en un catálogo de vulnerabilidades explotadas activamente">
                          explotación activa
                        </span>
                      )}
                    </span>
                  </td>
                  <td>{a.fixedVersion ? <code className={styles.version}>{a.fixedVersion}</code> : <span className={styles.muted}>sin fix</span>}</td>
                  <td className={styles.when}>{whenLabel(a.openedAt)}</td>
                  <td>
                    {issue ? (
                      <a href={issue} target="_blank" rel="noreferrer">
                        {a.issue?.number != null ? '#' + a.issue.number : 'issue'}
                        {a.issue?.state === 'closed' ? ' (cerrado)' : ''}
                      </a>
                    ) : (
                      <span className={styles.muted}>—</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className={styles.foot}>
        <p role="note" className={styles.note}>
          Estas alertas todavía no forman parte del review: el monitor las encontró después
          {inventoryAt ? ' (sobre el inventario de dependencias del ' + whenLabel(inventoryAt) + ')' : ''}. Entran al plan de
          corrección cuando se vuelve a ejecutar el review
          {forge ? ', que en este repositorio dispara el próximo push a la rama configurada, en ' + forge.ci : ''}.
        </p>
        {action}
      </div>
    </Card>
  )
}
