// Port de `itemsFor()` del prototipo: aplana el detalle del repo en ítems seleccionables
// con ids estables (`d:` dependencias, `s:` hallazgos SAST, `k:` secretos).
import type { DependencyUpdate, RepositoryDetail, Severity } from '../data/types'
import { fpInfoFor, fpState, type FpInfo, type FpState } from './falsePositives'

export interface DepItem extends DependencyUpdate {
  id: string
  level: number
  applied: boolean
  /**
   * La librería entera es falso positivo: todos sus CVE listados lo son (y la lista no está
   * recortada). Con algunos, la unidad sigue y sólo esos CVE quedan afuera.
   */
  fp: FpState
  /** Estado e información por CVE (sólo los que tienen declaración o registro). */
  fpByVuln: Record<string, FpInfo>
}

export interface CodeItem {
  id: string
  fi: number
  file: string
  sev: Severity
  rule: string
  line: number
  message: string
  fp: FpState
  fpInfo?: FpInfo
}

export interface SecretItem {
  id: string
  fi: number
  file: string
  tipo: string
  line: number
  verified: boolean
  fp: FpState
  fpInfo?: FpInfo
}

export interface Items {
  deps: DepItem[]
  l4: DepItem[]
  code: CodeItem[]
  secrets: SecretItem[]
  /** Total real por par `archivo|severidad`. */
  codeReal: Record<string, number>
  /** Secretos activos reales por índice de archivo. */
  secretReal: Record<number, number>
}

export const EMPTY_ITEMS: Items = { deps: [], l4: [], code: [], secrets: [], codeReal: {}, secretReal: {} }

const cache = new WeakMap<RepositoryDetail, Items>()

export function itemsFor(d: RepositoryDetail | undefined): Items {
  if (!d) return EMPTY_ITEMS
  const hit = cache.get(d)
  if (hit) return hit

  const deps: DepItem[] = []
  const l4: DepItem[] = []
  for (const l of d.dependencies.plan.levels || []) {
    ;(l.updates || []).forEach((u, i) => {
      const fpByVuln: Record<string, FpInfo> = {}
      for (const [vuln, st] of Object.entries(u.falsePositives ?? {}))
        fpByVuln[vuln] = fpInfoFor(d, 'dependency', { id: vuln, package: u.package, ecosystem: u.ecosystem }, st)
      const ids = u.fixedVulnerabilityIds ?? []
      const all = ids.length > 0 && !u.fixedVulnerabilityIdsTruncated && ids.every((v) => fpByVuln[v])
      const fp: FpState = !all ? false : ids.every((v) => fpByVuln[v].state === 'recorded') ? 'recorded' : 'pending'
      const it: DepItem = { id: 'd:' + l.level + ':' + u.package + ':' + i, level: l.level, applied: l.applied !== false, ...u, fp, fpByVuln }
      ;(l.applied === false ? l4 : deps).push(it)
    })
  }

  const code: CodeItem[] = []
  const codeReal: Record<string, number> = {}
  ;(d.sast.files || []).forEach((f, fi) => {
    for (const sv of Object.keys(f.severityCounts || {}) as Severity[]) codeReal[fi + '|' + sv] = f.severityCounts![sv]!
    ;(f.findings || []).forEach((x, i) => {
      const fp = fpState(x.falsePositive)
      code.push({
        id: 's:' + fi + ':' + i,
        fi,
        file: f.file,
        sev: x.severity,
        rule: x.rule,
        line: x.line,
        message: x.message,
        fp,
        fpInfo: fp ? fpInfoFor(d, 'sast', { rule: x.rule, file: f.file, line: x.line }, fp, x.falsePositiveDeclaration) : undefined,
      })
    })
  })

  const secrets: SecretItem[] = []
  const secretReal: Record<number, number> = {}
  ;(d.secrets.files || []).forEach((f, fi) => {
    secretReal[fi] = f.active !== undefined ? f.active : f.total
    ;(f.findings || []).forEach((x, i) => {
      const fp = fpState(x.falsePositive)
      secrets.push({
        id: 'k:' + fi + ':' + i,
        fi,
        file: f.file,
        tipo: x.type,
        line: x.line,
        verified: !!x.verified,
        fp,
        fpInfo: fp ? fpInfoFor(d, 'secret', { type: x.type, file: f.file, line: x.line }, fp, x.falsePositiveDeclaration) : undefined,
      })
    })
  })

  const items: Items = { deps, l4, code, secrets, codeReal, secretReal }
  cache.set(d, items)
  return items
}

/** Ids de los ítems que son falsos positivos (pendientes o registrados): no se seleccionan. */
export function fpIds(it: Items): string[] {
  return [...it.deps, ...it.l4, ...it.code, ...it.secrets].filter((x) => x.fp).map((x) => x.id)
}

/** CVE de la librería marcados como falso positivo. */
export function depFpCount(d: DepItem): number {
  return (d.fixedVulnerabilityIds ?? []).filter((v) => d.fpByVuln[v]).length
}

/**
 * Hallazgos con una declaración pendiente: el último review todavía los contó (los registrados ya
 * no llegan a los totales), así que la vista los descuenta.
 */
export function pendingFpCounts(d: RepositoryDetail | undefined): { dependencies: number; code: number; secrets: number } {
  if (!d) return { dependencies: 0, code: 0, secrets: 0 }
  const pend = (m: Record<string, string> | undefined) => Object.values(m ?? {}).filter((s) => s === 'pending').length
  let dependencies = 0
  for (const l of d.dependencies.plan.levels || []) for (const u of l.updates || []) dependencies += pend(u.falsePositives)
  for (const r of d.dependencies.plan.residualByPackage || []) dependencies += pend(r.falsePositives)
  let code = 0
  for (const f of d.sast.files || []) code += (f.findings || []).filter((x) => x.falsePositive === 'pending').length
  let secrets = 0
  for (const f of d.secrets.files || []) secrets += (f.findings || []).filter((x) => x.falsePositive === 'pending').length
  return { dependencies, code, secrets }
}
