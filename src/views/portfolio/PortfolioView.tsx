import { useMemo } from 'react'
import { useStore } from '../../app/store'
import { navigate } from '../../app/route'
import { Card } from '../../components/Card'
import { Kpi } from '../../components/Kpi'
import { MicroBar } from '../../components/MicroBar'
import { PhaseRing } from '../../components/PhaseRing'
import { Pill } from '../../components/Pill'
import { SectionLabel } from '../../components/SectionLabel'
import { StackedBar } from '../../components/StackedBar'
import { useDataset } from '../../data/context'
import { useMonitorSource } from '../../data/monitor'
import type { FleetRepository, RepositoryAlerts } from '../../data/types'
import { managedForge, type ManagedForge } from '../../domain/delivery'
import { n, sevBg, sevFg, sevLabel, t, typeBg, typeFg, usd } from '../../domain/format'
import { alertsBySlug, alertsSortKey, plural } from '../../domain/monitor'
import { progress } from '../../domain/phases'
import { MonitorSection } from './MonitorSection'
import { PackageSearch } from './PackageSearch'
import { UnreviewedSection } from './UnreviewedSection'
import { useMonitorStatus } from './useMonitorStatus'
import layout from '../shared/layout.module.css'
import styles from './PortfolioView.module.css'

type Align = 'left' | 'right' | 'center'
type Col = [key: string, label: string, align: Align]
const COLS: Col[] = [
  ['slug', 'Repositorio', 'left'],
  ['type', 'Tipo', 'left'],
  ['stack', 'Stack', 'left'],
  ['linesOfCode', 'LOC', 'right'],
  ['dv', 'Deps', 'right'],
  ['cv', 'Código', 'right'],
  ['sv', 'Secretos', 'right'],
  ['potential', 'Residual', 'right'],
  ['eta', 'Est. fix', 'right'],
  ['prog', 'Progreso', 'center'],
]
/** Alertas abiertas del monitor: sólo con el monitoreo activo (en la demo, el simulado). */
const ALERTS_COL: Col = ['alerts', 'Alertas', 'left']
const ALERTS_AFTER = 'potential'

const TYPE_COLORS = { A: 'var(--teal)', B: 'var(--red)', 'N/A': 'var(--gray)' }
const SIZE_COLORS = { L: 'var(--bordo)', M: 'var(--amber)', S: 'var(--fg2)' }
const STAGE_COLORS = { remediated: 'var(--teal)', 'review-done': 'var(--line)', 'in-progress': 'var(--red)' }

const fixSeconds = (r: FleetRepository) => r.estimate.total.seconds - (r.reviewSeconds || 0)

function sortKey(r: FleetRepository, k: string, alerts: Map<string, RepositoryAlerts> | null): string | number {
  switch (k) {
    case 'alerts':
      return alertsSortKey(alerts?.get(r.slug))
    case 'dv':
      return r.vulnerabilities.dependencies
    case 'cv':
      return r.vulnerabilities.code
    case 'sv':
      return r.vulnerabilities.secretsActive
    case 'eta':
      return fixSeconds(r)
    case 'prog':
      return progress(r.demoState.phases)
    default:
      return (r as unknown as Record<string, string | number>)[k]
  }
}

function colors(keys: string[], palette: string[], fixed?: Record<string, string>) {
  return keys.map((k, i) => fixed?.[k] || palette[i % palette.length])
}

/** Etiqueta de un repo gestionado desde GitHub o GitLab (sólo lectura). */
function ManagedTag({ forge }: { forge: ManagedForge | null }) {
  if (!forge) return null
  return (
    <span className={styles.managedTag} data-managed={forge.mode} title={'Sólo lectura: ' + forge.reason}>
      {forge.label}
    </span>
  )
}

export function PortfolioView() {
  const { fleet: F, meta } = useDataset()
  const { state, dispatch } = useStore()
  const P = state.portfolio
  const R = F.repositories
  // Monitoreo continuo (add-portfolio-cve-monitoring): la API con un portfolio conectado; en la
  // demo, el monitor simulado (add-demo-monitor-simulation).
  const monitorSource = useMonitorSource()
  const monitor = useMonitorStatus(monitorSource, meta.generatedAt)
  const alerts = useMemo(() => alertsBySlug(monitor), [monitor])
  const cols = useMemo(() => {
    if (!alerts) return COLS
    const at = COLS.findIndex(([key]) => key === ALERTS_AFTER) + 1
    return [...COLS.slice(0, at), ALERTS_COL, ...COLS.slice(at)]
  }, [alerts])

  const derived = useMemo(() => {
    const fleetEst = R.reduce((a, r) => a + fixSeconds(r), 0)
    const fleetCost = R.reduce((a, r) => a + r.estimate.total.usd, 0)
    const units = R.reduce((a, r) => a + r.units.fixdeps + r.units.fixcode + r.units.fixsecrets, 0)
    const langs = Object.entries(F.distributions.byLanguage).sort((a, b) => b[1] - a[1])
    const topSec = [...R].sort((a, b) => b.vulnerabilities.secretsActive - a.vulnerabilities.secretsActive)[0]
    const cx = R.filter((r) => r.complexity > 0)
      .sort((a, b) => b.complexity - a.complexity)
      .slice(0, 9)
    const mx = (f: (r: FleetRepository) => number) => Math.max(...R.map(f)) || 1
    return {
      fleetEst,
      fleetCost,
      units,
      langs,
      topSec,
      cx,
      mD: mx((r) => r.vulnerabilities.dependencies),
      mC: mx((r) => r.vulnerabilities.code),
      mSlog: Math.log10(mx((r) => r.vulnerabilities.secretsActive) + 1),
    }
  }, [R, F.distributions.byLanguage])

  const kpis = [
    {
      label: 'Repositorios',
      value: F.repositoryCount,
      note: R.filter((r) => r.compiles).length + ' compilan · ' + R.filter((r) => !r.compiles).length + ' con build roto',
    },
    {
      label: 'Vulnerabilidades',
      value: n(F.totals.dependencies + F.totals.code + F.totals.secretsActive),
      note: n(F.totals.dependencies) + ' deps · ' + n(F.totals.code) + ' código · ' + n(F.totals.secretsActive) + ' secretos activos',
    },
    { label: 'Residuales sin fix', value: n(F.totals.potential), note: 'quedan abiertas tras el nivel 3 del plan' },
    { label: 'Review acumulado', value: t(F.totals.reviewSeconds), note: n(F.totals.linesOfCode) + ' LOC analizadas' },
    { label: 'Fix estimado', value: t(derived.fleetEst), note: n(derived.units) + ' unidades · ' + usd(derived.fleetCost) + ' estimado' },
  ]

  const dist = (label: string, tour: string, obj: Record<string, number>, palette: string[], fixed?: Record<string, string>) => {
    const keys = Object.keys(obj)
    const cs = colors(keys, palette, fixed)
    return { label, tour, parts: keys.map((k, i) => ({ k, n: obj[k], color: cs[i] })) }
  }
  const distros = [
    dist('Tipo de proyecto', 'dist-tipo', F.distributions.byType, ['var(--teal)', 'var(--red)', 'var(--gray)'], TYPE_COLORS),
    dist('Tamaño (LOC)', 'dist-size', F.distributions.bySize, ['var(--bordo)', 'var(--amber)', 'var(--fg2)'], SIZE_COLORS),
    dist('Estado de avance', 'dist-stage', F.distributions.byStage, ['var(--teal)', 'var(--line)', 'var(--red)'], STAGE_COLORS),
    dist('Lenguaje', 'dist-lang', Object.fromEntries(derived.langs), [
      'var(--fg2)',
      'var(--teal)',
      'var(--amber)',
      'var(--bordo)',
      'var(--gray)',
      'var(--red)',
    ]),
  ]

  const dTot = F.totals.dependencies
  const dRes = F.totals.potential
  const vulnBars = [
    {
      label: 'Dependencias',
      total: n(dTot),
      detail: n(dTot - dRes) + ' corregibles · ' + n(dRes) + ' residuales',
      okw: ((dTot - dRes) / dTot) * 100 + '%',
      resw: (dRes / dTot) * 100 + '%',
    },
    { label: 'Código (SAST)', total: n(F.totals.code), detail: '100% corregibles', okw: '100%', resw: '0%' },
    {
      label: 'Secretos activos',
      total: n(F.totals.secretsActive),
      detail: 'triage por tipo + reescritura por archivo',
      okw: '100%',
      resw: '0%',
    },
  ]
  const { topSec, cx } = derived
  const lmax = cx.length ? Math.log10(cx[0].complexity) : 1

  const q = P.q.toLowerCase()
  const rows = R.filter(
    (r) =>
      (!q || r.slug.toLowerCase().indexOf(q) >= 0) &&
      (P.fType === 'todos' || r.type === P.fType) &&
      (P.fSize === 'todos' || r.size === P.fSize) &&
      (P.fLang === 'todos' || r.language === P.fLang) &&
      (P.fStage === 'todos' || r.demoState.stage === P.fStage) &&
      (!alerts || !P.fAlerts || (alerts.get(r.slug)?.openAlerts ?? 0) > 0),
  ).sort((a, b) => {
    const x = sortKey(a, P.sortK, alerts)
    const y = sortKey(b, P.sortK, alerts)
    return typeof x === 'string' ? x.localeCompare(y as string) * P.sortD : ((x as number) - (y as number)) * P.sortD
  })

  const opt = (arr: string[], l: string) => [{ v: 'todos', l }, ...arr.map((x) => ({ v: x, l: String(x) }))]
  const filters = [
    { key: 'fType', value: P.fType, options: opt(Object.keys(F.distributions.byType), 'Tipo: todos'), label: 'Filtrar por tipo' },
    { key: 'fSize', value: P.fSize, options: opt(['S', 'M', 'L'], 'Tamaño: todos'), label: 'Filtrar por tamaño' },
    { key: 'fLang', value: P.fLang, options: opt(derived.langs.map((l) => l[0]), 'Lenguaje: todos'), label: 'Filtrar por lenguaje' },
    { key: 'fStage', value: P.fStage, options: opt(Object.keys(F.distributions.byStage), 'Estado: todos'), label: 'Filtrar por estado' },
  ] as const

  const open = (slug: string) => {
    navigate('#/repo/' + slug)
    window.scrollTo(0, 0)
  }

  return (
    <main className={`${layout.main} ${layout.mainWide}`}>
      {F.repositories.length === 0 && (
        <div role="note" data-empty="portfolio" className={styles.empty}>
          Este portfolio todavía no tiene repositorios con un review terminado. Un repositorio aparece acá cuando termina su
          primer review; si hay uno en curso, recargá en unos minutos.
        </div>
      )}
      <section data-tour="kpis" className={styles.kpis}>
        {kpis.map((k) => (
          <Kpi key={k.label} {...k} />
        ))}
      </section>

      {monitor && <MonitorSection status={monitor} demo={monitorSource.demo} />}

      <section className={styles.distros}>
        {distros.map((d) => (
          <Card key={d.label} data-tour={d.tour} className={styles.distro}>
            <SectionLabel>{d.label}</SectionLabel>
            <StackedBar parts={d.parts} />
          </Card>
        ))}
      </section>

      <section className={styles.panels}>
        <Card pad="md" className={styles.panel}>
          <div className={layout.head}>
            <SectionLabel>Vulnerabilidades por tipo</SectionLabel>
            <span className={layout.note}>corregibles · residuales</span>
          </div>
          {vulnBars.map((v) => (
            <div key={v.label} className={styles.vuln}>
              <div className={styles.vulnHead}>
                <span className={styles.vulnLabel}>{v.label}</span>
                <span className={styles.vulnTotal}>{v.total}</span>
                <span className={styles.vulnDetail}>{v.detail}</span>
              </div>
              <div className={styles.vulnBar}>
                <i style={{ background: 'var(--teal)', width: v.okw }} />
                <i style={{ background: 'var(--bordo)', width: v.resw }} />
              </div>
            </div>
          ))}
          {topSec && (
            <span className={styles.foot}>
              {topSec.slug} concentra {n(topSec.vulnerabilities.secretsActive)} de los {n(F.totals.secretsActive)} secretos del
              portfolio — casi con certeza entropía de bundles vendorizados, que es lo que resuelve el triage de fixsecrets.
            </span>
          )}
        </Card>

        <Card pad="md" className={`${styles.panel} ${styles.panelTight}`}>
          <div className={layout.head}>
            <SectionLabel>Complejidad ciclomática · escala log</SectionLabel>
            {cx.length > 0 && (
              <span className={layout.note}>
                outlier: {cx[0].slug} con {n(cx[0].complexity)} · mediana 0
              </span>
            )}
          </div>
          {cx.map((r) => (
            <div key={r.slug} className={styles.cx}>
              <span className={styles.cxName}>{r.slug}</span>
              <div className={`${layout.track} ${styles.cxTrack}`}>
                <i style={{ background: 'var(--red)', width: Math.max(3, (Math.log10(r.complexity) / lmax) * 100) + '%' }} />
              </div>
              <span className={styles.cxVal}>{n(r.complexity)}</span>
            </div>
          ))}
        </Card>
      </section>

      <UnreviewedSection />

      <PackageSearch source={monitorSource} />

      <Card as="section" pad="none" className={styles.tableCard}>
        <div className={styles.toolbar}>
          <input
            value={P.q}
            onChange={(e) => dispatch({ type: 'portfolio/set', patch: { q: e.target.value } })}
            placeholder="Buscar repositorio…"
            aria-label="Buscar repositorio"
            className={styles.search}
          />
          {filters.map((f) => (
            <select
              key={f.key}
              value={f.value}
              aria-label={f.label}
              onChange={(e) => dispatch({ type: 'portfolio/set', patch: { [f.key]: e.target.value } })}
              className={styles.select}
            >
              {f.options.map((o) => (
                <option key={o.v} value={o.v}>
                  {o.l}
                </option>
              ))}
            </select>
          ))}
          {alerts && (
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={P.fAlerts}
                onChange={(e) => dispatch({ type: 'portfolio/set', patch: { fAlerts: e.target.checked } })}
              />
              Con alertas
            </label>
          )}
          <span className={styles.count}>
            {rows.length} de {R.length} repositorios
          </span>
        </div>
        <div data-tour="tabla" className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                {cols.map(([key, label, align]) => (
                  <th
                    key={key}
                    data-tour={'col-' + key}
                    style={{ textAlign: align }}
                    aria-sort={P.sortK === key ? (P.sortD > 0 ? 'ascending' : 'descending') : undefined}
                    onClick={() => dispatch({ type: 'portfolio/sort', key, textual: align === 'left' && key !== ALERTS_COL[0] })}
                  >
                    {label} {P.sortK === key ? (P.sortD > 0 ? '↑' : '↓') : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const ringTitle =
                  r.demoState.stage + ' — ' + r.demoState.phases.map((p) => p.phase + ': ' + p.status).join(' · ')
                const a = alerts?.get(r.slug)
                const urgent = !!a && a.urgentAlerts > 0
                return (
                  <tr
                    key={r.slug}
                    data-tour={'row-' + r.slug}
                    data-urgent={urgent || undefined}
                    className={urgent ? styles.urgentRow : undefined}
                    tabIndex={0}
                    onClick={() => open(r.slug)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') open(r.slug)
                    }}
                  >
                    <td className={styles.slug}>
                      {r.slug}
                      <ManagedTag forge={managedForge(r.deliveryMode)} />
                    </td>
                    <td>
                      <Pill bg={typeBg(r.type)} fg={typeFg(r.type)}>
                        {r.type}
                      </Pill>
                    </td>
                    <td className={styles.stack}>{r.stack}</td>
                    <td className={styles.loc}>
                      {n(r.linesOfCode)} <span className={styles.size}>{r.size}</span>
                    </td>
                    <td>
                      <MicroBar
                        value={n(r.vulnerabilities.dependencies)}
                        width={(r.vulnerabilities.dependencies / derived.mD) * 42 + 2}
                        color="var(--bordo)"
                      />
                    </td>
                    <td>
                      <MicroBar
                        value={n(r.vulnerabilities.code)}
                        width={(r.vulnerabilities.code / derived.mC) * 42 + 2}
                        color="var(--red)"
                      />
                    </td>
                    <td>
                      <MicroBar
                        value={n(r.vulnerabilities.secretsActive)}
                        width={(Math.log10(r.vulnerabilities.secretsActive + 1) / derived.mSlog) * 42 + 2}
                        color="var(--amber)"
                      />
                    </td>
                    <td
                      data-tour={'pot-' + r.slug}
                      className={styles.pot}
                      style={{ color: r.potential ? 'var(--bordo)' : 'var(--fg3)' }}
                    >
                      {r.potential ? n(r.potential) : '—'}
                    </td>
                    {alerts && (
                      <td data-alerts={r.slug} className={styles.alerts}>
                        {a && a.openAlerts > 0 && (
                          <span
                            className={styles.alertsCell}
                            title={plural(a.openAlerts, 'alerta abierta', 'alertas abiertas') + ' del monitor'}
                          >
                            <b className={styles.alertsCount}>{n(a.openAlerts)}</b>
                            <Pill bg={sevBg(a.maxSeverity)} fg={sevFg(a.maxSeverity)}>
                              {sevLabel(a.maxSeverity)}
                            </Pill>
                            {urgent && (
                              <span className={styles.urgentTag}>{plural(a.urgentAlerts, 'urgente', 'urgentes')}</span>
                            )}
                          </span>
                        )}
                      </td>
                    )}
                    <td className={styles.eta}>{t(fixSeconds(r))}</td>
                    <td data-tour={'ring-' + r.slug} className={styles.ringCell}>
                      <PhaseRing phases={r.demoState.phases} label={ringTitle} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className={styles.tableFoot}>
          {meta.source === 'database' ? (
            <>
              Datos reales del portfolio {meta.tenant}: conteos, severidades, unidades, estado de avance y tiempos de review salen
              de las ejecuciones de sbom-security-orchestrator; las proyecciones de tiempo y costo de fix son estimadas.
            </>
          ) : (
            <>
              Nombres de repositorio anonimizados. Conteos, severidades, unidades y tiempos de review son reales; el estado de
              avance y las proyecciones de tiempo y costo son estimados de demo.
            </>
          )}
        </div>
      </Card>
    </main>
  )
}
