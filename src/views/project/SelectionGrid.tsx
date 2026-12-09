import { useContext, useState } from 'react'
import { PhaseRunnerContext } from '../../app/phaseRunner'
import { useStore } from '../../app/store'
import { Pill } from '../../components/Pill'
import { TriCheckbox, type TriState } from '../../components/TriCheckbox'
import type { FleetRepository, RepositoryDetail } from '../../data/types'
import type { LiveEstimate } from '../../domain/estimate'
import { entriesOf, fpInfoFor, fpStateLabel, fpTooltip, type FpInfo, type FpState } from '../../domain/falsePositives'
import { n, sevBg, sevFg, sevLabel } from '../../domain/format'
import type { DepItem, Items } from '../../domain/items'
import { bulkActions, poolFor, setSel, type Selection, type Tab } from '../../domain/selection'
import { FalsePositiveDialog, type FpTarget } from './FalsePositiveDialog'
import styles from './SelectionGrid.module.css'
import { READ_ONLY_KEY_MSG, type FpActions } from './useFalsePositives'

interface Props {
  slug: string
  row: FleetRepository
  detail: RepositoryDetail
  items: Items
  sel: Selection
  est: LiveEstimate
  /** Repo gestionado desde una forja (su nombre): la grilla se lee pero no se arma una selección para ejecutar. */
  lockedBy?: string
  /** Marcar / deshacer falsos positivos; ausente en la demo y en la edición review. */
  fpActions?: FpActions
}

interface GridRow {
  key: string
  name: string
  nameFull: string
  target: string
  targetFull: string
  sev: string
  sevBg: string
  sevFg: string
  kind: string
  scope: string
  info: string
  infoFull: string
  flag: string
  flagColor: string
  checked: boolean
  disabled: boolean
  fp?: FpState
  fpInfo?: FpInfo
  /** Qué marca la acción «Marcar como falso positivo» (ausente = no se ofrece). */
  fpTarget?: FpTarget
  /** Dependencias: CVE de la librería con estado de falso positivo. */
  fpVulns?: Array<[string, FpInfo]>
  aria: string
  id?: string
}

interface Group {
  gkey: string
  title: string
  meta: string
  rows: GridRow[]
  ids: string[]
  /** El grupo Residual y los de «no listados» no se seleccionan. */
  selectable: boolean
  truncNote?: string
  /** Grupo informativo sin header colapsable. */
  static?: boolean
}

const TABS: Array<[Tab, string]> = [
  ['deps', 'Dependencias'],
  ['code', 'Código (SAST)'],
  ['secrets', 'Secretos'],
]

const depTarget = (
  title: string,
  pkg: string,
  eco: string | undefined,
  ids: string[] | undefined,
  fps: Record<string, FpInfo>,
  itemId?: string,
): FpTarget | undefined => {
  const vulnerabilities = (ids || []).filter((v) => !fps[v])
  return vulnerabilities.length
    ? { kind: 'dependency', title, identity: { package: pkg, ecosystem: eco }, vulnerabilities, itemId }
    : undefined
}

export function SelectionGrid({ slug, row, detail: d, items: it, sel, est, lockedBy, fpActions }: Props) {
  const [dialog, setDialog] = useState<FpTarget | null>(null)
  const locked = lockedBy !== undefined
  const { state, dispatch } = useStore()
  // Sólo con un portfolio real (runner de jobs); en la edición review no hay provider.
  const realRun = !!useContext(PhaseRunnerContext)?.real
  const tab = state.tab
  const update = (fn: (s: Selection) => Selection) => dispatch({ type: 'sel/update', slug, items: it, fn })

  const pool = poolFor(it, tab)
  const selCount = pool.filter((x) => sel[x.id]).length

  const depRow = (u: DepItem): GridRow => {
    const target = u.targetPackage || u.targetVersion || 'cambio de fuente'
    return {
      key: u.id,
      id: u.id,
      name: u.package,
      nameFull: u.package + ' (' + (u.ecosystem || '') + ')',
      target: (u.currentVersion || '—') + ' → ' + target,
      targetFull: (u.currentVersion || '—') + ' → ' + target,
      sev: sevLabel(u.severity),
      sevBg: sevBg(u.severity),
      sevFg: sevFg(u.severity),
      kind: u.dependencyType === 'direct' ? 'directa' : 'transitiva',
      scope: u.applied === false ? 'nivel 4' : 'nivel ' + u.level,
      info: (u.fixesCount || 0) + ' CVEs' + (u.fixedVulnerabilityIdsTruncated ? ' (lista recortada)' : ''),
      infoFull: (u.fixedVulnerabilityIds || []).join(', ') + (u.fixedVulnerabilityIdsTruncated ? ' … de ' + u.fixesCount : ''),
      flag: u.applied === false ? 'requiere migración' : u.requiresCodeChange ? 'cambio de código' : 'bump simple',
      flagColor: u.applied === false ? 'var(--amber)' : u.requiresCodeChange ? 'var(--red)' : 'var(--fg3)',
      checked: !!sel[u.id],
      disabled: false,
      fp: u.fp,
      fpTarget: depTarget(u.package + ' (' + (u.ecosystem || '') + ')', u.package, u.ecosystem, u.fixedVulnerabilityIds, u.fpByVuln, u.id),
      fpVulns: Object.entries(u.fpByVuln),
      aria: 'Seleccionar ' + u.package,
    }
  }

  // Falsos positivos que el review ya suprime: no llegan a la grilla, se listan aparte.
  const recordedGroup = (kind: 'dependency' | 'sast'): Group[] => {
    const entries = entriesOf(d, kind)
    if (!entries.length) return []
    return [
      {
        gkey: 'fp',
        title: 'Falsos positivos registrados',
        meta: 'suprimidos por el último review',
        ids: [],
        selectable: false,
        rows: entries.map((e, i) => {
          const info: FpInfo = { state: 'recorded', details: e.reason, by: e.classifiedBy, channel: e.channel || (e.source === 'auto' ? 'auto' : 'manual'), at: e.classifiedAt }
          return {
            key: 'fp:' + i,
            name: e.identity,
            nameFull: e.identity,
            target: e.reason || '',
            targetFull: e.reason || '',
            sev: 'falso pos.',
            sevBg: 'var(--line)',
            sevFg: 'var(--fg)',
            kind: '',
            scope: info.channel || '',
            info: e.classifiedBy ? 'por ' + e.classifiedBy : '',
            infoFull: fpTooltip(info),
            flag: '',
            flagColor: 'var(--fg3)',
            checked: false,
            disabled: true,
            fp: 'recorded',
            fpInfo: info,
            aria: e.identity + ' falso positivo',
          }
        }),
      },
    ]
  }

  let groups: Group[]
  if (tab === 'deps') {
    const plan = d.dependencies.plan
    groups = plan.levels.map((l) => {
      const list = (l.applied === false ? it.l4 : it.deps).filter((x) => x.level === l.level)
      return {
        gkey: 'n' + l.level,
        title: l.title,
        meta: (l.vulnerabilitiesFixed || 0) + ' vulns · quedan ' + (l.vulnerabilitiesRemaining || 0),
        rows: list.map(depRow),
        ids: list.map((x) => x.id),
        selectable: true,
      }
    })
    groups.push({
      gkey: 'res',
      title: 'Residual — sin fix disponible',
      meta: n(plan.residualTotal || 0) + ' vulns · no seleccionable',
      ids: [],
      selectable: false,
      rows: (plan.residualByPackage || []).map((p, i) => {
        const fps: Record<string, FpInfo> = {}
        for (const [vuln, st] of Object.entries(p.falsePositives ?? {}))
          fps[vuln] = fpInfoFor(d, 'dependency', { id: vuln, package: p.package, ecosystem: p.ecosystem }, st)
        return {
        key: 'res:' + i,
        name: p.package,
        nameFull: p.package + ' (' + p.ecosystem + ')',
        target: (p.installedVersion || '—') + ' → sin fix disponible',
        targetFull: 'no hay versión con fix publicada',
        sev: sevLabel(p.severity),
        sevBg: sevBg(p.severity),
        sevFg: sevFg(p.severity),
        kind: p.dependencyType === 'direct' ? 'directa' : 'transitiva',
        scope: 'residual',
        info: p.count + ' vulns' + (p.vulnerabilityIdsTruncated ? ' (lista recortada)' : ''),
        infoFull: (p.vulnerabilityIds || []).join(', ') + (p.vulnerabilityIdsTruncated ? ' … de ' + p.count : ''),
        flag: 'sin fix',
        flagColor: 'var(--bordo)',
        checked: false,
        disabled: true,
        fpTarget: depTarget(p.package + ' (' + (p.ecosystem || '') + ')', p.package, p.ecosystem, p.vulnerabilityIds, fps),
        fpVulns: Object.entries(fps),
        aria: p.package + ' sin fix disponible',
        }
      }),
    })
    groups.push(...recordedGroup('dependency'))
  } else if (tab === 'code') {
    groups = (d.sast.files || []).map((f, fi) => {
      const list = it.code.filter((x) => x.fi === fi)
      return {
        gkey: 'f:' + fi,
        title: f.file.split('/').pop()!,
        meta: f.file,
        ids: list.map((x) => x.id),
        selectable: true,
        truncNote:
          f.total > (f.findings || []).length ? 'se muestran ' + (f.findings || []).length + ' de ' + f.total + ' hallazgos de este archivo' : '',
        rows: list.map((x) => ({
          key: x.id,
          id: x.id,
          name: 'línea ' + x.line,
          nameFull: x.file + ':' + x.line,
          target: x.rule,
          targetFull: x.rule,
          sev: sevLabel(x.sev),
          sevBg: sevBg(x.sev),
          sevFg: sevFg(x.sev),
          kind: 'SAST',
          scope: 'archivo',
          info: x.message,
          infoFull: x.message,
          flag: '',
          flagColor: 'var(--fg3)',
          checked: !!sel[x.id],
          disabled: false,
          fp: x.fp,
          fpInfo: x.fpInfo,
          fpTarget: { kind: 'sast', title: x.rule + ' en ' + x.file + ':' + x.line, identity: { rule: x.rule, file: x.file, line: x.line }, itemId: x.id },
          aria: 'Seleccionar hallazgo ' + x.file + ' línea ' + x.line,
        })),
      }
    })
    groups.push(...recordedGroup('sast'))
    if (est.codeHidden > 0)
      groups.push({
        gkey: 'hidden',
        title: 'Unidades no listadas',
        meta: 'incluidas en la estimación',
        rows: [],
        ids: [],
        selectable: false,
        static: true,
        truncNote:
          n(est.codeHidden) +
          ' de ' +
          n(row.unitDetail.sastFiles) +
          ' unidades (archivo × severidad) no aparecen en el detalle, pero cuentan en la estimación (total real: ' +
          n(d.sast.total) +
          ' hallazgos).',
      })
  } else {
    groups = (d.secrets.files || []).map((f, fi) => {
      const list = it.secrets.filter((x) => x.fi === fi)
      return {
        gkey: 'k:' + fi,
        title: f.file.split('/').pop()!,
        meta: f.file,
        ids: list.map((x) => x.id),
        selectable: true,
        truncNote:
          f.total > (f.findings || []).length
            ? 'se muestran ' + (f.findings || []).length + ' de ' + n(f.total) + ' secretos de este archivo'
            : '',
        rows: list.map((x) => ({
          key: x.id,
          id: x.id,
          name: 'línea ' + x.line,
          nameFull: x.file + ':' + x.line,
          target: x.tipo,
          targetFull: x.tipo,
          sev: x.fp ? 'falso pos.' : 'activo',
          sevBg: x.fp ? 'var(--line)' : 'var(--amber)',
          sevFg: 'var(--fg)',
          kind: '',
          scope: x.verified ? 'verificado' : 'no verificado',
          info: x.file,
          infoFull: x.file,
          flag: '',
          flagColor: 'var(--fg3)',
          checked: !!sel[x.id],
          disabled: false,
          fp: x.fp,
          fpInfo: x.fpInfo,
          fpTarget: { kind: 'secret', title: x.tipo + ' en ' + x.file + ':' + x.line, identity: { type: x.tipo, file: x.file, line: x.line }, itemId: x.id },
          aria: 'Seleccionar secreto en ' + x.file,
        })),
      }
    })
    if (est.secHiddenFiles > 0)
      groups.push({
        gkey: 'hidden',
        title: 'Archivos no listados',
        meta: 'incluidos en la estimación',
        rows: [],
        ids: [],
        selectable: false,
        static: true,
        truncNote:
          n(est.secHiddenFiles) +
          ' de ' +
          n(row.unitDetail.secretFiles) +
          ' archivos con secretos activos no aparecen en el detalle, pero cuentan en la estimación (total real: ' +
          n(d.secrets.active) +
          ' secretos activos).',
      })
  }

  return (
    <div className={styles.grid}>
      <div className={styles.tabs} role="tablist">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            className={styles.tab}
            data-active={tab === k || undefined}
            onClick={() => dispatch({ type: 'tab/set', tab: k })}
          >
            {label}
          </button>
        ))}
      </div>
      <div data-tour="bulk" className={styles.bulk}>
        {!locked &&
          bulkActions(it, tab, d).map((b) => (
            <button key={b.label} type="button" className={styles.bulkBtn} onClick={() => update(b.apply)}>
              {b.label}
            </button>
          ))}
        <span className={styles.selLabel}>
          {locked ? pool.length + ' en el plan · selección gestionada desde ' + lockedBy : selCount + ' de ' + pool.length + ' seleccionadas'}
        </span>
        {fpActions?.disabledReason === READ_ONLY_KEY_MSG && (
          <span className={styles.unitNote}>marcar como falso positivo: {READ_ONLY_KEY_MSG}</span>
        )}
        {fpActions?.error && (
          <span className={styles.unitNote} role="alert">
            {fpActions.error}
          </span>
        )}
        {!locked && realRun && tab === 'code' && (
          <span className={styles.unitNote}>se corrige por archivo y severidad: elegir un hallazgo incluye los demás del mismo par</span>
        )}
      </div>
      <div data-tour="grid" className={styles.body}>
        {groups.map((g) => {
          const openKey = slug + '|' + g.gkey
          const on = g.ids.filter((i) => sel[i]).length
          const selectableRows = g.selectable ? g.rows.length : 0
          const isOpen = g.static
            ? true
            : state.open[openKey] !== undefined
              ? state.open[openKey]
              : selectableRows > 0 && selectableRows <= 40
          const tri: TriState = g.ids.length && on === g.ids.length ? 'all' : on ? 'some' : 'none'
          const count = g.static ? '' : g.rows.length + (g.ids.length ? ' · ' + on + ' sel.' : '')
          return (
            <div key={g.gkey} data-tour={'grupo-' + g.gkey.replace(/[^a-zA-Z0-9]+/g, '-')} className={styles.group}>
              <div className={styles.groupHead}>
                <TriCheckbox
                  state={tri}
                  empty={!g.ids.length}
                  label={'Seleccionar grupo ' + g.title}
                  disabled={locked}
                  onToggle={() => update((s) => setSel(s, g.ids, !(g.ids.length && on === g.ids.length)))}
                />
                <button
                  type="button"
                  className={styles.groupToggle}
                  aria-expanded={isOpen}
                  onClick={() => !g.static && dispatch({ type: 'open/set', key: openKey, value: !isOpen })}
                >
                  <span className={styles.chev}>{isOpen ? '▼' : '▶'}</span>
                  <span className={styles.groupTitle}>{g.title}</span>
                </button>
                <span className={styles.groupMeta}>{g.meta}</span>
                <span className={styles.groupCount}>{count}</span>
              </div>
              {isOpen && (
                <div>
                  {g.rows.map((r) => (
                    <div key={r.key} className={styles.rowWrap} data-fp={r.fp || undefined}>
                    <div className={styles.row} style={{ opacity: r.disabled && !r.fp ? 0.55 : 1 }}>
                      <input
                        type="checkbox"
                        checked={r.checked}
                        disabled={r.disabled || locked || !!r.fp}
                        aria-label={r.aria}
                        onChange={() => r.id && update((s) => setSel(s, [r.id!], !s[r.id!]))}
                      />
                      <span
                        className={styles.name}
                        title={r.nameFull}
                        style={{ textDecoration: r.fp ? 'line-through' : 'none', color: r.fp ? 'var(--fg3)' : undefined }}
                      >
                        {r.name}
                      </span>
                      <span className={styles.target} title={r.targetFull}>
                        {r.target}
                      </span>
                      <Pill bg={r.sevBg} fg={r.sevFg} className={styles.sev}>
                        {r.sev}
                      </Pill>
                      <span className={styles.kind}>{r.kind}</span>
                      <span className={styles.scope}>{r.scope}</span>
                      <span className={styles.info} title={r.infoFull}>
                        {r.info}
                      </span>
                      <span className={styles.flag} style={{ color: r.flagColor }}>
                        {r.flag}
                      </span>
                      <span className={styles.fpCell}>
                        {r.fp ? (
                          <FpBadge info={r.fpInfo ?? { state: r.fp }} actions={fpActions} itemId={r.id} />
                        ) : (
                          fpActions &&
                          r.fpTarget && (
                            <button
                              type="button"
                              className={styles.fpBtn}
                              aria-label="Marcar como falso positivo"
                              title={fpActions.disabledReason ?? 'Marcar como falso positivo'}
                              disabled={!!fpActions.disabledReason}
                              onClick={() => setDialog(r.fpTarget!)}
                            >
                              falso positivo…
                            </button>
                          )
                        )}
                      </span>
                    </div>
                    {!!r.fpVulns?.length && !r.fp && (
                      <div className={styles.fpVulns}>
                        {r.fpVulns.map(([vuln, info]) => (
                          <span key={vuln} className={styles.fpVuln}>
                            <code>{vuln}</code>
                            <FpBadge info={info} actions={fpActions} />
                          </span>
                        ))}
                      </div>
                    )}
                    {!!r.fpVulns?.length && r.fp && (
                      <div className={styles.fpVulns}>
                        {r.fpVulns.map(([vuln, info]) => (
                          <span key={vuln} className={styles.fpVuln}>
                            <code>{vuln}</code>
                            {info.state === 'pending' && info.declaration !== undefined && fpActions && (
                              <UndoButton actions={fpActions} declaration={info.declaration} itemId={r.id} label={'Deshacer ' + vuln} />
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                    </div>
                  ))}
                  {g.truncNote && <div className={styles.trunc}>{g.truncNote}</div>}
                </div>
              )}
            </div>
          )
        })}
      </div>
      {dialog && fpActions && (
        <FalsePositiveDialog target={dialog} onClose={() => setDialog(null)} onSubmit={(body) => fpActions.declare(body)} />
      )}
    </div>
  )
}

function UndoButton({ actions, declaration, itemId, label }: { actions: FpActions; declaration: number; itemId?: string; label?: string }) {
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      className={styles.fpBtn}
      aria-label={label ?? 'Deshacer'}
      disabled={busy || !!actions.disabledReason}
      title={actions.disabledReason ?? undefined}
      onClick={() => {
        setBusy(true)
        void actions.undo(declaration, itemId).finally(() => setBusy(false))
      }}
    >
      Deshacer
    </button>
  )
}

/** Estado «falso positivo · pendiente» o «falso positivo», con detalle, quién y canal en el tooltip. */
function FpBadge({ info, actions, itemId }: { info: FpInfo; actions?: FpActions; itemId?: string }) {
  return (
    <span className={styles.fpBadge}>
      <span className={styles.fpState} data-state={info.state} title={fpTooltip(info)}>
        {fpStateLabel(info.state)}
        {info.channel ? ' · ' + info.channel : ''}
      </span>
      {info.state === 'pending' && info.declaration !== undefined && actions && (
        <UndoButton actions={actions} declaration={info.declaration} itemId={itemId} />
      )}
    </span>
  )
}
