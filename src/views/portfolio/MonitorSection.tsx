import { Card } from '../../components/Card'
import { SectionLabel } from '../../components/SectionLabel'
import type { DemoMonitor } from '../../data/demoMonitor'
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
export function MonitorSection({ status, demo }: { status: MonitorStatus; demo?: DemoMonitor }) {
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
    <Card
      as="section"
      pad="md"
      data-monitor={full ? (status.stale ? 'stale' : 'ok') : 'inactive'}
      data-tour="monitor"
      className={styles.monitor}
    >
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
      {demo && <DemoControls demo={demo} status={status} />}
    </Card>
  )
}

/**
 * Controles de la demo (add-demo-monitor-simulation): disparan los eventos del monitor simulado.
 * Van aparte y rotulados «Demo» para que no se confundan con funciones del producto.
 */
function DemoControls({ demo, status }: { demo: DemoMonitor; status: MonitorStatus }) {
  const stage = demo.get().stage
  const fast = status.lastFastScan
  const next =
    stage === 'base'
      ? { label: 'Simular CVE nuevo', run: () => demo.setStage('new-cve') }
      : stage === 'new-cve'
        ? { label: 'Marcar como explotado (KEV)', run: () => demo.setStage('kev') }
        : null
  return (
    <div data-demo-controls={stage} className={styles.demoControls}>
      <span className={styles.demoTag}>Demo</span>
      {fast && (
        <span className={layout.note} title={whenLabel(fast.completedAt)}>
          última pasada rápida (osv + CISA KEV): {agoLabel(fast.completedAt)}
        </span>
      )}
      <span className={styles.demoActions}>
        <button type="button" className={styles.packagesBtn} disabled={!next} onClick={next?.run}>
          {next?.label ?? 'Marcar como explotado (KEV)'}
        </button>
        <button type="button" className={styles.demoReset} disabled={stage === 'base'} onClick={demo.reset}>
          Restablecer
        </button>
      </span>
    </div>
  )
}
