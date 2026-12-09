// Falsos positivos en el detalle del repo (add-manual-false-positives): identidad del hallazgo
// (la misma que usan la API y el matcher del orchestrator), estado e información para el tooltip,
// y la superposición optimista de lo que se declaró o canceló en esta sesión. Funciones puras.
import type {
  FalsePositiveDeclaration,
  FalsePositiveEntry,
  FalsePositiveIdentity,
  FalsePositiveKind,
  FalsePositiveState,
  PendingFalsePositive,
  RepositoryDetail,
} from '../data/types'

export type FpState = false | FalsePositiveState

/** Lo que se muestra de un falso positivo: detalle, quién, canal y la declaración a deshacer. */
export interface FpInfo {
  state: FalsePositiveState
  /** Declaración pendiente (sólo `pending`): la que cancela «Deshacer». */
  declaration?: number
  details?: string
  by?: string
  channel?: string
  at?: string
}

const norm = (v: unknown) =>
  String(v ?? '')
    .trim()
    .toLowerCase()

/** Ruta comparable: minúsculas, `/`, sin `./` inicial y sin el `projectKey:` de SonarQube. */
export function normPath(v: unknown): string {
  let p = norm(v).replace(/\\/g, '/')
  const colon = p.indexOf(':')
  if (colon > 0 && !p.slice(0, colon).includes('/')) p = p.slice(colon + 1)
  while (p.startsWith('./')) p = p.slice(2)
  return p
}

const lineOf = (v: unknown) => (v === undefined || v === null || v === '' || Number.isNaN(Number(v)) ? '' : String(Math.trunc(Number(v))))

/** La clave con la que la API compara una declaración con un hallazgo. */
export function identityKey(kind: FalsePositiveKind, id: FalsePositiveIdentity): string {
  const parts =
    kind === 'dependency'
      ? [norm(id.id), norm(id.package), norm(id.ecosystem)]
      : [norm(kind === 'sast' ? id.rule : id.type), normPath(id.file), lineOf(id.line)]
  return [kind, ...parts].join('|')
}

/** Identidad legible, como la escriben el orchestrator (`report.json`) y la API (`label`). */
export function identityLabel(kind: FalsePositiveKind, id: FalsePositiveIdentity): string {
  if (kind === 'dependency') return `${id.id ?? '?'} ${id.package ?? '?'} (${id.ecosystem || 'any'})`
  const name = kind === 'sast' ? id.rule : id.type
  const suffix = id.line !== undefined && id.line !== null ? ':' + id.line : ''
  return `${name || '?'} ${id.file ?? '?'}${suffix}`
}

const ENTRY_KIND: Record<FalsePositiveKind, string> = { dependency: 'dependencies', sast: 'sast', secret: 'secrets' }

/** Las entradas vigentes de un tipo (`falsePositives.entries` del último review). */
export function entriesOf(d: RepositoryDetail | undefined, kind: FalsePositiveKind): FalsePositiveEntry[] {
  return (d?.falsePositives?.entries ?? []).filter((e) => e.kind === ENTRY_KIND[kind])
}

function fromPending(p: PendingFalsePositive): FpInfo {
  return { state: 'pending', declaration: p.id, details: p.details, by: p.declaredBy, channel: 'dashboard', at: p.declaredAt }
}

function fromEntry(e: FalsePositiveEntry | undefined): FpInfo {
  return e
    ? { state: 'recorded', details: e.reason, by: e.classifiedBy, channel: e.channel || (e.source === 'auto' ? 'auto' : 'manual'), at: e.classifiedAt }
    : { state: 'recorded' }
}

/** Busca la información de un hallazgo con estado de falso positivo. */
export function fpInfoFor(
  d: RepositoryDetail | undefined,
  kind: FalsePositiveKind,
  identity: FalsePositiveIdentity,
  state: FalsePositiveState,
  declaration?: number,
): FpInfo {
  if (state === 'pending') {
    const key = identityKey(kind, identity)
    const p = (d?.falsePositives?.pending ?? []).find(
      (x) => (declaration !== undefined && x.id === declaration) || (x.kind === kind && identityKey(kind, x.identity) === key),
    )
    return p ? fromPending(p) : { state: 'pending', declaration, channel: 'dashboard' }
  }
  const label = identityLabel(kind, identity)
  return fromEntry(entriesOf(d, kind).find((e) => sameLabel(e.identity, label)))
}

const sameLabel = (a: string, b: string) => normPath(a) === normPath(b) || norm(a) === norm(b)

/** `true` (demo) y `'recorded'` son registrados; `'pending'` es pendiente. */
export function fpState(v: boolean | FalsePositiveState | undefined): FpState {
  return v === 'pending' ? 'pending' : v ? 'recorded' : false
}

// --- Superposición optimista ---

/** Lo que el usuario declaró o canceló en esta sesión, sobre el detalle que trajo el dataset. */
export interface LocalDeclarations {
  added: FalsePositiveDeclaration[]
  cancelled: number[]
}

export const NO_LOCAL: LocalDeclarations = { added: [], cancelled: [] }

const toPending = (x: FalsePositiveDeclaration): PendingFalsePositive => ({
  id: x.id,
  kind: x.kind,
  identity: x.identity,
  label: x.label,
  details: x.details,
  declaredBy: x.declaredBy,
  declaredAt: x.declaredAt,
})

/** El detalle con las declaraciones de la sesión aplicadas (copia; el original no cambia). */
export function applyDeclarations(d: RepositoryDetail, local: LocalDeclarations): RepositoryDetail {
  if (!local.added.length && !local.cancelled.length) return d
  const out = structuredClone(d)
  const cancelled = new Set(local.cancelled)
  const pendingList = (out.falsePositives?.pending ?? []).filter((p) => !cancelled.has(p.id))
  const cancelledDeps = (d.falsePositives?.pending ?? []).filter((p) => cancelled.has(p.id) && p.kind === 'dependency')
  const added = local.added.filter((x) => x.status === 'pending' && !cancelled.has(x.id))
  for (const x of added) if (!pendingList.some((p) => p.id === x.id)) pendingList.push(toPending(x))
  const addedKeys = new Map(added.map((x) => [identityKey(x.kind, x.identity), x]))
  const cancelledDepKeys = new Set(cancelledDeps.map((p) => identityKey('dependency', p.identity)))
  for (const x of local.added) if (cancelled.has(x.id) && x.kind === 'dependency') cancelledDepKeys.add(identityKey('dependency', x.identity))

  const deps = (pkg: string, eco: string | undefined, ids: string[] | undefined, fps: Record<string, FalsePositiveState> | undefined) => {
    const next = { ...(fps ?? {}) }
    for (const vuln of ids ?? []) {
      const key = identityKey('dependency', { id: vuln, package: pkg, ecosystem: eco })
      if (cancelledDepKeys.has(key) && next[vuln] === 'pending') delete next[vuln]
      if (addedKeys.has(key) && !next[vuln]) next[vuln] = 'pending'
    }
    return Object.keys(next).length ? next : undefined
  }
  for (const l of out.dependencies.plan.levels) for (const u of l.updates ?? []) u.falsePositives = deps(u.package, u.ecosystem, u.fixedVulnerabilityIds, u.falsePositives)
  for (const r of out.dependencies.plan.residualByPackage ?? []) r.falsePositives = deps(r.package, r.ecosystem, r.vulnerabilityIds, r.falsePositives)

  for (const f of out.sast.files ?? [])
    for (const x of f.findings ?? []) {
      if (x.falsePositive === 'pending' && x.falsePositiveDeclaration !== undefined && cancelled.has(x.falsePositiveDeclaration)) {
        delete x.falsePositive
        delete x.falsePositiveDeclaration
      }
      const hit = addedKeys.get(identityKey('sast', { rule: x.rule, file: f.file, line: x.line }))
      if (hit && !x.falsePositive) {
        x.falsePositive = 'pending'
        x.falsePositiveDeclaration = hit.id
      }
    }
  for (const f of out.secrets.files ?? [])
    for (const x of f.findings ?? []) {
      if (x.falsePositive === 'pending' && x.falsePositiveDeclaration !== undefined && cancelled.has(x.falsePositiveDeclaration)) {
        delete x.falsePositive
        delete x.falsePositiveDeclaration
      }
      const hit = addedKeys.get(identityKey('secret', { type: x.type, file: f.file, line: x.line }))
      if (hit && !x.falsePositive) {
        x.falsePositive = 'pending'
        x.falsePositiveDeclaration = hit.id
      }
    }
  out.falsePositives = { entries: out.falsePositives?.entries ?? [], pending: pendingList }
  return out
}

/** Etiqueta del estado en la grilla. */
export function fpStateLabel(s: FalsePositiveState): string {
  return s === 'pending' ? 'falso positivo · pendiente' : 'falso positivo'
}

/** Tooltip con el detalle, quién y el canal. */
export function fpTooltip(info: FpInfo): string {
  const parts = [fpStateLabel(info.state)]
  if (info.details) parts.push(info.details)
  const who = [info.by && 'por ' + info.by, info.channel && 'canal ' + info.channel].filter(Boolean).join(' · ')
  if (who) parts.push(who)
  return parts.join('\n')
}
