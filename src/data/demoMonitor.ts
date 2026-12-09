// Monitor simulado de la demo (add-demo-monitor-simulation): el monitoreo continuo de CVEs
// (add-portfolio-cve-monitoring) en memoria, sin red. El inventario sale del plan de dependencias
// del dataset de demo, y el estado es una función pura de (inventario, etapa, revelado, momento).
// Todos los ids de vulnerabilidad son ficticios: prefijo `DEMO-`, sin alias ni enlace al aviso.
import type { Dataset, InventoryComponent, MonitorAlert, MonitorScan, MonitorStatus, RepositoryAlerts } from './types'

/** Etapas lineales de la simulación. `reviewed` cierra el CVE en un repo (`reviewedSlug`). */
export type DemoStage = 'base' | 'new-cve' | 'kev' | 'reviewed'
export const DEMO_STAGES: DemoStage[] = ['base', 'new-cve', 'kev', 'reviewed']

/** Id del CVE ficticio que dispara el evento. */
export const DEMO_CVE_ID = 'DEMO-2026-0001'
/** Lapso total en que se encienden las alertas del CVE en la tabla. */
export const REVEAL_TOTAL_MS = 2000
export const REVEAL_MIN_STEP_MS = 40
/** Re-ejecución simulada del review: ticks como el runner de fases. */
export const REREVIEW_TICKS = 6
export const REREVIEW_TICK_MS = 420

const HOUR = 3_600_000
const DAY = 24 * HOUR
const SEV_RANK: Record<string, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 }

export interface DemoComponent {
  purl: string
  ecosystem: string
  name: string
  version: string
  /** slug → directa (`true`), transitiva (`false`) o sin dato (`null`). */
  repositories: Map<string, boolean | null>
}

export interface DemoInventory {
  components: DemoComponent[]
  /** Repos con al menos un componente, en el orden del dataset. */
  slugs: string[]
  /** Repos del portfolio, para informar a todos en el estado del monitor. */
  allSlugs: string[]
  /** Cuándo terminó el review cuyo inventario se vigila (el del dataset). */
  inventoryAt: string
  protagonist: { name: string; fixedVersion: string; components: DemoComponent[]; slugs: string[] }
  /**
   * Repo que muestra la guía en el acto del monitoreo: el afectado con más componentes. Siempre
   * tiene una alerta de fondo, así que su panel sigue a la vista después de cerrar el CVE.
   */
  showcase: string | null
  background: Array<{ component: DemoComponent; slug: string; severity: string; daysAgo: number; seq: number; title: string }>
}

export interface DemoState {
  stage: DemoStage
  /** Repo cuyo review se re-ejecutó (etapa `reviewed`). */
  reviewedSlug: string | null
  /** Cuántos repos afectados ya muestran la alerta del CVE (animación de `new-cve`). */
  revealed: number
  /** Momento de referencia: arranque del estado base. */
  baseAt: number
  /** Momento de la pasada rápida que detectó el CVE. */
  detectedAt: number | null
  /** Momento en que el CVE entró al catálogo KEV. */
  kevAt: number | null
}

export interface DemoSnapshot {
  status: MonitorStatus
  /** Alertas abiertas por slug, urgentes primero y después por severidad. */
  alerts: Map<string, MonitorAlert[]>
}

// --- inventario ---------------------------------------------------------------------------

/** `pkg:<ecosistema>/<nombre>@<versión>`, con `@scope` codificado como en la API. */
export function demoPurl(ecosystem: string, name: string, version: string): string {
  return `pkg:${ecosystem}/${name.replace(/^@/, '%40')}@${version}`
}

/** Compara versiones por segmentos numéricos (`1.15.11` > `1.15.9`). */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.+-]/)
  const pb = b.split(/[.+-]/)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? '0'
    const y = pb[i] ?? '0'
    const nx = Number(x)
    const ny = Number(y)
    const d = Number.isNaN(nx) || Number.isNaN(ny) ? x.localeCompare(y) : nx - ny
    if (d !== 0) return d
  }
  return 0
}

/** El patch siguiente a la versión: `1.15.11` → `1.15.12`. */
export function nextPatch(version: string): string {
  const parts = version.split('.')
  const last = parts.length - 1
  const n = parseInt(parts[last], 10)
  parts[last] = String(Number.isNaN(n) ? 1 : n + 1)
  return parts.join('.')
}

const BG_SEVERITIES = ['HIGH', 'MEDIUM', 'MEDIUM', 'HIGH']
const BG_DAYS = [3, 5, 8, 12]
const BG_TITLES = [
  'Consumo excesivo de memoria al procesar entradas malformadas en ',
  'Contaminación de prototipo en ',
  'Expresión regular con costo exponencial (ReDoS) en ',
  'Validación insuficiente de rutas en ',
]

export function buildInventory(D: Dataset): DemoInventory {
  const byPurl = new Map<string, DemoComponent>()
  const perRepo = new Map<string, number>()
  const slugs: string[] = []
  for (const row of D.fleet.repositories) {
    const detail = D.repositories[row.slug]
    if (!detail) continue
    let count = 0
    for (const level of detail.dependencies?.plan?.levels || []) {
      for (const u of level.updates || []) {
        if (!u.package || !u.currentVersion) continue
        const ecosystem = (u.ecosystem || 'generic').toLowerCase()
        const purl = demoPurl(ecosystem, u.package, u.currentVersion)
        let c = byPurl.get(purl)
        if (!c) {
          c = { purl, ecosystem, name: u.package, version: u.currentVersion, repositories: new Map() }
          byPurl.set(purl, c)
        }
        if (!c.repositories.has(row.slug)) count++
        const direct = u.dependencyType === 'direct' ? true : u.dependencyType === 'transitive' ? false : null
        // Si el plan lista el paquete 2 veces, una directa gana.
        if (c.repositories.get(row.slug) !== true) c.repositories.set(row.slug, direct)
      }
    }
    if (count > 0) {
      slugs.push(row.slug)
      perRepo.set(row.slug, count)
    }
  }
  const components = [...byPurl.values()].sort((a, b) => a.purl.localeCompare(b.purl))

  // Protagonista: el paquete con más repositorios; desempate alfabético.
  const reposByName = new Map<string, Set<string>>()
  for (const c of components) {
    const s = reposByName.get(c.name) ?? new Set()
    c.repositories.forEach((_, slug) => s.add(slug))
    reposByName.set(c.name, s)
  }
  const [name] = [...reposByName.entries()].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))[0] ?? ['']
  const pComponents = components.filter((c) => c.name === name)
  const maxVersion = pComponents.map((c) => c.version).sort(compareVersions).at(-1) ?? '0.0.0'
  const pSlugs = slugs.filter((s) => reposByName.get(name)?.has(s))

  // Alertas de fondo: el primer componente de cada uno de los 4 repos con más componentes,
  // sin repetir paquete y sin el protagonista. El repo de la guía va primero.
  const bySize = (a: string, b: string) => (perRepo.get(b) ?? 0) - (perRepo.get(a) ?? 0) || a.localeCompare(b)
  const showcase = [...pSlugs].sort(bySize)[0] ?? null
  const top = [...slugs].sort((a, b) => Number(b === showcase) - Number(a === showcase) || bySize(a, b))
  const used = new Set<string>([name])
  const background: DemoInventory['background'] = []
  for (const slug of top) {
    if (background.length === BG_SEVERITIES.length) break
    const c = components.find((x) => x.repositories.has(slug) && !used.has(x.name))
    if (!c) continue
    used.add(c.name)
    const i = background.length
    background.push({ component: c, slug, severity: BG_SEVERITIES[i], daysAgo: BG_DAYS[i], seq: 101 + i, title: BG_TITLES[i] + c.name })
  }

  return {
    components,
    slugs,
    allSlugs: D.fleet.repositories.map((r) => r.slug),
    inventoryAt: D.meta.generatedAt,
    protagonist: { name, fixedVersion: nextPatch(maxVersion), components: pComponents, slugs: pSlugs },
    showcase,
    background,
  }
}

const inventories = new WeakMap<Dataset, DemoInventory>()

/** Inventario memorizado por dataset. */
export function inventoryFor(D: Dataset): DemoInventory {
  let inv = inventories.get(D)
  if (!inv) {
    inv = buildInventory(D)
    inventories.set(D, inv)
  }
  return inv
}

// --- estado -------------------------------------------------------------------------------

export function baseState(now: number = Date.now()): DemoState {
  return { stage: 'base', reviewedSlug: null, revealed: 0, baseAt: now, detectedAt: null, kevAt: null }
}

const iso = (ms: number) => new Date(ms).toISOString()

/** La pasada completa de referencia: hoy a las 03:00 (o ayer, si todavía no son las 03:00). */
function lastFullAt(now: number): number {
  const d = new Date(now)
  d.setHours(3, 0, 0, 0)
  if (d.getTime() > now) d.setDate(d.getDate() - 1)
  return d.getTime()
}

function scan(kind: 'full' | 'fast', end: number, seconds: number, components: number, findings: number, opened: number): MonitorScan {
  const engines =
    kind === 'full'
      ? [
          { name: 'trivy', version: 'demo', components },
          { name: 'osv', version: 'demo', components },
        ]
      : [{ name: 'osv', version: 'demo', components }]
  return {
    id: `demo-${kind}-${end}`,
    kind,
    startedAt: iso(end - seconds * 1000),
    completedAt: iso(end),
    engines,
    findings,
    alertsOpened: opened,
    alertsClosed: 0,
  }
}

function alert(
  c: DemoComponent,
  slug: string,
  v: { id: string; severity: string; knownExploited: boolean; fixedVersion: string; title: string; sources: string[]; openedAt: number },
): MonitorAlert {
  return {
    id: `demo:${v.id}:${slug}:${c.purl}`,
    repository: slug,
    purl: c.purl,
    package: c.name,
    version: c.version,
    direct: c.repositories.get(slug) ?? null,
    vulnerabilityId: v.id,
    aliases: [],
    severity: v.severity,
    knownExploited: v.knownExploited,
    urgent: v.severity === 'CRITICAL' || v.knownExploited,
    fixedVersion: v.fixedVersion,
    title: v.title,
    url: null,
    sources: v.sources,
    status: 'open',
    closeReason: null,
    openedAt: iso(v.openedAt),
    closedAt: null,
    issue: null,
  }
}

const bySeverity = (a: MonitorAlert, b: MonitorAlert) =>
  Number(b.urgent) - Number(a.urgent) || (SEV_RANK[b.severity] ?? 0) - (SEV_RANK[a.severity] ?? 0) || a.purl.localeCompare(b.purl)

/** Estado del monitor y alertas abiertas para una etapa: función pura. */
export function snapshot(inv: DemoInventory, s: DemoState): DemoSnapshot {
  const alerts = new Map<string, MonitorAlert[]>()
  const push = (a: MonitorAlert) => alerts.set(a.repository, [...(alerts.get(a.repository) ?? []), a])

  for (const b of inv.background) {
    push(
      alert(b.component, b.slug, {
        id: `DEMO-2026-0${b.seq}`,
        severity: b.severity,
        knownExploited: false,
        fixedVersion: nextPatch(b.component.version),
        title: b.title,
        sources: ['osv', 'trivy'],
        openedAt: s.baseAt - b.daysAgo * DAY,
      }),
    )
  }

  const detected = s.stage !== 'base'
  const exploited = s.stage === 'kev' || s.stage === 'reviewed'
  const shown = new Set(inv.protagonist.slugs.slice(0, detected ? s.revealed : 0))
  let cveFindings = 0
  if (detected) {
    for (const c of inv.protagonist.components) {
      for (const slug of c.repositories.keys()) {
        cveFindings++
        if (!shown.has(slug)) continue
        if (s.stage === 'reviewed' && slug === s.reviewedSlug) continue
        push(
          alert(c, slug, {
            id: DEMO_CVE_ID,
            severity: 'HIGH',
            knownExploited: exploited,
            fixedVersion: inv.protagonist.fixedVersion,
            title: 'Exposición de encabezados de autorización al seguir redirecciones en ' + inv.protagonist.name,
            sources: ['osv'],
            openedAt: s.detectedAt ?? s.baseAt,
          }),
        )
      }
    }
  }
  alerts.forEach((list, slug) => alerts.set(slug, list.sort(bySeverity)))

  const all = [...alerts.values()].flat()
  const fullAt = lastFullAt(s.baseAt)
  const fastAt = detected ? (s.detectedAt ?? s.baseAt) : Math.max(fullAt, s.baseAt - 20 * 60_000)
  const components = inv.components.length
  const bgFindings = inv.background.length
  const repositories: RepositoryAlerts[] = inv.allSlugs.map((slug) => {
    const list = alerts.get(slug) ?? []
    return {
      slug,
      openAlerts: list.length,
      urgentAlerts: list.filter((a) => a.urgent).length,
      maxSeverity: list.length ? list.map((a) => a.severity).sort((a, b) => (SEV_RANK[b] ?? 0) - (SEV_RANK[a] ?? 0))[0] : null,
      inventoryAt: inv.inventoryAt,
    }
  })

  return {
    status: {
      lastFullScan: scan('full', fullAt, 38, components, bgFindings, bgFindings),
      lastFastScan: scan('fast', fastAt, 10, components, bgFindings + (detected ? cveFindings : 0), detected ? inv.protagonist.slugs.length : 0),
      stale: false,
      intervalSeconds: 86400,
      components,
      repositoriesWithoutInventory: 0,
      openAlerts: all.length,
      urgentAlerts: all.filter((a) => a.urgent).length,
      repositories,
    },
    alerts,
  }
}

/** Fija una etapa: reemplaza el estado completo (idempotente, hacia adelante o hacia atrás). */
export function stateFor(
  inv: DemoInventory,
  prev: DemoState,
  stage: DemoStage,
  opts: { now?: number; reviewedSlug?: string | null; reveal?: boolean } = {},
): DemoState {
  const now = opts.now ?? Date.now()
  if (stage === 'base') return { ...prev, stage, reviewedSlug: null, revealed: 0, detectedAt: null, kevAt: null }
  const total = inv.protagonist.slugs.length
  // El CVE ya estaba detectado: conserva su fecha y queda revelado entero.
  const wasDetected = prev.stage !== 'base'
  const detectedAt = wasDetected ? (prev.detectedAt ?? now) : now
  const revealed = wasDetected ? total : opts.reveal ? 0 : total
  const exploited = stage === 'kev' || stage === 'reviewed'
  return {
    ...prev,
    stage,
    detectedAt,
    revealed: stage === 'new-cve' ? revealed : total,
    kevAt: exploited ? (prev.kevAt ?? now) : null,
    reviewedSlug: stage === 'reviewed' ? (opts.reviewedSlug ?? prev.reviewedSlug ?? inv.showcase) : null,
  }
}

// --- store en memoria ---------------------------------------------------------------------

export interface DemoMonitor {
  inventory: DemoInventory
  get: () => DemoState
  snapshot: () => DemoSnapshot
  setStage: (stage: DemoStage, opts?: { reviewedSlug?: string | null }) => void
  reset: () => void
  /** Simula el review de `slug` y, al terminar, fija `reviewed` para ese repo. */
  rereview: (slug: string) => Promise<void>
  /** Progreso del re-review simulado en curso (0–100), o `null`. */
  rereviewProgress: (slug: string) => number | null
  /** Búsqueda que la guía pide cargar en la búsqueda de paquetes. */
  searchRequest: () => { q: string; seq: number } | null
  requestSearch: (q: string) => void
  subscribe: (fn: () => void) => () => void
}

function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

export function createDemoMonitor(D: Dataset, clock: () => number = Date.now): DemoMonitor {
  const inventory = inventoryFor(D)
  let state = baseState(clock())
  let snap: DemoSnapshot | null = null
  let revealTimer: ReturnType<typeof setInterval> | null = null
  let rereviewTimer: ReturnType<typeof setInterval> | null = null
  let rereviewing: { slug: string; pct: number; done: () => void } | null = null
  let search: { q: string; seq: number } | null = null
  const listeners = new Set<() => void>()

  const emit = () => {
    snap = null
    listeners.forEach((fn) => fn())
  }
  const stopReveal = () => {
    if (revealTimer) clearInterval(revealTimer)
    revealTimer = null
  }
  const stopRereview = () => {
    if (rereviewTimer) clearInterval(rereviewTimer)
    rereviewTimer = null
    const pending = rereviewing
    rereviewing = null
    pending?.done()
  }

  const setStage: DemoMonitor['setStage'] = (stage, opts = {}) => {
    const animate = stage === 'new-cve' && state.stage === 'base' && !prefersReducedMotion()
    const next = stateFor(inventory, state, stage, { now: clock(), reviewedSlug: opts.reviewedSlug, reveal: animate })
    if (stage !== 'new-cve' || !animate) stopReveal()
    // Fijar una etapa a mano (la guía, los controles) cancela un re-review en curso.
    if (rereviewing) stopRereview()
    state = next
    if (animate) {
      stopReveal()
      const total = inventory.protagonist.slugs.length
      const step = Math.max(REVEAL_MIN_STEP_MS, Math.floor(REVEAL_TOTAL_MS / Math.max(1, total)))
      revealTimer = setInterval(() => {
        if (state.stage !== 'new-cve' || state.revealed >= total) return stopReveal()
        state = { ...state, revealed: state.revealed + 1 }
        emit()
      }, step)
    }
    emit()
  }

  const monitor: DemoMonitor = {
    inventory,
    get: () => state,
    snapshot: () => (snap ??= snapshot(inventory, state)),
    setStage,
    reset: () => {
      stopReveal()
      stopRereview()
      search = null
      state = baseState(clock())
      emit()
    },
    rereview: (slug) =>
      new Promise<void>((resolve) => {
        if (rereviewing) stopRereview()
        let tick = 0
        rereviewing = { slug, pct: 0, done: resolve }
        emit()
        rereviewTimer = setInterval(() => {
          tick++
          if (!rereviewing) return
          rereviewing = { ...rereviewing, pct: Math.round((tick / REREVIEW_TICKS) * 100) }
          if (tick >= REREVIEW_TICKS) {
            if (rereviewTimer) clearInterval(rereviewTimer)
            rereviewTimer = null
            rereviewing = null
            setStage('reviewed', { reviewedSlug: slug })
            resolve()
            return
          }
          emit()
        }, REREVIEW_TICK_MS)
      }),
    rereviewProgress: (slug) => (rereviewing?.slug === slug ? rereviewing.pct : null),
    searchRequest: () => search,
    requestSearch: (q) => {
      search = { q, seq: (search?.seq ?? 0) + 1 }
      emit()
    },
    subscribe: (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
  }
  return monitor
}

const monitors = new WeakMap<Dataset, DemoMonitor>()

/** El monitor simulado del dataset de demo: uno por dataset, compartido por las vistas y la guía. */
export function demoMonitorFor(D: Dataset): DemoMonitor {
  let m = monitors.get(D)
  if (!m) {
    m = createDemoMonitor(D)
    monitors.set(D, m)
  }
  return m
}

/** Búsqueda de paquetes sobre el inventario simulado, con la forma de `GET …/inventory/components`. */
export function searchInventory(inv: DemoInventory, snap: DemoSnapshot, q: string, limit: number): InventoryComponent[] {
  const term = q.trim().toLowerCase()
  if (!term) return []
  const vulns = new Map<string, Set<string>>()
  snap.alerts.forEach((list) => list.forEach((a) => vulns.set(a.purl, (vulns.get(a.purl) ?? new Set()).add(a.vulnerabilityId))))
  return inv.components
    .filter((c) => c.name.toLowerCase().includes(term))
    .sort((a, b) => a.name.localeCompare(b.name) || compareVersions(b.version, a.version))
    .slice(0, limit)
    .map((c) => ({
      purl: c.purl,
      ecosystem: c.ecosystem,
      name: c.name,
      version: c.version,
      vulnerabilities: vulns.get(c.purl)?.size ?? 0,
      repositories: [...c.repositories.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([slug, direct]) => ({ slug, direct })),
    }))
}
