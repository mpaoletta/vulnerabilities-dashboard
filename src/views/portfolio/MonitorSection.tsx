import { Card } from '../../components/Card'
import { SectionLabel } from '../../components/SectionLabel'
import type { MonitorStatus } from '../../data/types'
import { n } from '../../domain/format'
import { agoLabel, plural } from '../../domain/monitor'
import { whenLabel } from '../../domain/timeline'
import layout from '../shared/layout.module.css'
import styles from './PortfolioView.module.css'

/**
 * Estado del monitoreo continuo de CVEs (add-portfolio-cve-monitoring): última pasada completa,
 * alertas abiertas y urgentes, aviso de atraso y repositorios sin inventario. Sin ninguna pasada
 * completa, el monitoreo no está activo y no se muestran conteos de alertas.
 */
export function MonitorSection({ status }: { status: MonitorStatus }) {
  const full = status.lastFullScan
  const pending = status.repositoriesWithoutInventory
  const facts = full
    ? [
        { k: 'Última pasada completa', v: agoLabel(full.completedAt), title: whenLabel(full.completedAt), key: 'last-full' },
        { k: 'Alertas abiertas', v: n(status.openAlerts), key: 'open' },
        { k: 'Urgentes', v: n(status.urgentAlerts), key: 'urgent', hot: status.urgentAlerts > 0 },
      ]
    : []
  return (
    <Card as="section" pad="md" data-monitor={full ? (status.stale ? 'stale' : 'ok') : 'inactive'} className={styles.monitor}>
      <div className={layout.head}>
        <SectionLabel>Monitoreo continuo de CVEs</SectionLabel>
        <span className={layout.note}>
          {full
            ? plural(status.components, 'componente vigilado', 'componentes vigilados') + ' · urgente: crítica o con explotación activa'
            : 'vigila las dependencias de los reviews vigentes'}
        </span>
      </div>
      {full && status.stale && (
        <div role="note" data-monitor-stale className={styles.monitorStale}>
          El monitor está atrasado: la última pasada completa terminó el {whenLabel(full.completedAt)} (
          {agoLabel(full.completedAt)}). Puede haber vulnerabilidades nuevas que todavía no figuran como alertas.
        </div>
      )}
      {full ? (
        <div className={styles.monitorFacts}>
          {facts.map((f) => (
            <div key={f.key} data-monitor-fact={f.key} className={styles.monitorFact} title={f.title}>
              <span className={styles.monitorK}>{f.k}</span>
              <span className={`${styles.monitorV} ${f.hot ? styles.monitorHot : ''}`}>{f.v}</span>
            </div>
          ))}
        </div>
      ) : (
        <p role="note" data-monitor-inactive className={styles.monitorText}>
          El monitoreo continuo no está activo en este portfolio: todavía no se registró ninguna pasada del monitor.
        </p>
      )}
      {pending > 0 && (
        <p data-monitor-pending className={styles.monitorText}>
          {pending === 1
            ? '1 repositorio todavía no publicó su inventario'
            : n(pending) + ' repositorios todavía no publicaron su inventario'}
          : el monitor empieza a vigilarlos cuando se vuelve a ejecutar su review.
        </p>
      )}
    </Card>
  )
}
