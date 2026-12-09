// Modelo del dataset de la demo (`data/demo-data.json` del handoff).
// Cuando exista `vulnerabilities-api`, este archivo es el contrato a acordar.

export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'
export type SeverityCounts = Partial<Record<Severity, number>>

export type ProjectType = 'A' | 'B' | 'N/A'
export type SizeClass = 'S' | 'M' | 'L'
export type Stage = 'remediated' | 'review-done' | 'in-progress'

export type PhaseKey = 'review' | 'fixdeps' | 'fixcode' | 'fixsecrets'
export type FixPhaseKey = Exclude<PhaseKey, 'review'>
export type PhaseStatus = 'done' | 'running' | 'pending' | 'not-applicable'

export interface EstimationModel {
  phaseOverheadSeconds: number
  fixdeps: {
    bumpSeconds: number
    bumpCompileFactor: number
    bumpUsd: number
    codeChangeSeconds: number
    codeChangeCompileFactor: number
    codeChangeUsd: number
  }
  fixcode: { secondsPerFile: number; compileFactor: number; usdPerFile: number }
  fixsecrets: {
    triageSecondsPerType: number
    triageUsdPerType: number
    secondsPerFile: number
    compileFactor: number
    usdPerFile: number
  }
  reviewUsd: number
}

export interface Meta {
  generatedAt: string
  purpose?: string
  rules?: Record<string, string>
  demoOnly?: string[]
  estimationModel: EstimationModel
  caps?: Record<string, unknown>
  reconciliation?: Array<Record<string, unknown>>
  anonymized?: boolean
  anonymizationNote?: string
  /** `database` con los datos reales de un portfolio; ausente en la demo. */
  source?: 'database'
  tenant?: string
  /** Campos proyectados (estimaciones), a diferencia de los medidos. */
  estimated?: string[]
}

export interface PhaseEstimate {
  units: number
  seconds: number
  usd: number
}

export interface Estimate {
  fixdeps: PhaseEstimate
  fixcode: PhaseEstimate
  fixsecrets: PhaseEstimate
  total: { seconds: number; usd: number }
}

export interface UnitDetail {
  depsSimple: number
  depsCodeChange: number
  sastFiles: number
  secretTypes: number
  secretFiles: number
}

export interface DemoPhase {
  phase: PhaseKey
  status: PhaseStatus
}

export interface DemoState {
  stage: Stage
  phases: DemoPhase[]
}

export interface FleetRepository {
  slug: string
  type: ProjectType
  stack: string
  language: string
  buildSystem: string
  framework: string
  linesOfCode: number
  size: SizeClass
  complexity: number
  cognitiveComplexity: number
  duplicatedLinesDensity: number
  vulnerabilities: {
    dependencies: number
    code: number
    secrets: number
    secretsActive: number
  }
  severityCounts: { dependencies?: SeverityCounts; code?: SeverityCounts }
  potential: number
  compiles: boolean
  compileTimeSeconds: number
  testCases: number
  testBaselineFailing: number
  reviewSeconds: number
  units: { fixdeps: number; fixcode: number; fixsecrets: number }
  unitDetail: UnitDetail
  estimate: Estimate
  /** Con `meta.source = 'database'` es el estado real (stage y estado por fase), no de demo. */
  demoState: DemoState
  hasDetail: boolean
  /** Tiempo y costo medidos de la última ejecución terminal de cada fase de fix. */
  actual?: Partial<Record<FixPhaseKey, { seconds: number; usd?: number | null } | null>>
  /** Resultado de la última ejecución terminal de cada fase de fix, según sus propios veredictos. */
  lastRun?: Partial<Record<FixPhaseKey, PhaseLastRun | null>>
  /**
   * Modo de entrega del último review. `'github'` / `'gitlab'`: el repo se gestiona desde el CI
   * de esa forja y el dashboard lo muestra en sólo lectura (`domain/delivery.ts`). Ausente en los repos de CLI/worker.
   */
  deliveryMode?: string | null
}

export interface PhaseLastRun {
  status: string
  completedAt?: string | null
  exitCode?: number | null
  stoppedReason?: string | null
  fixed: number
  notFixed: number
}

export interface Fleet {
  repositoryCount: number
  totals: {
    dependencies: number
    code: number
    secrets: number
    secretsActive: number
    potential: number
    linesOfCode: number
    reviewSeconds: number
  }
  distributions: {
    byType: Record<string, number>
    bySize: Record<string, number>
    byLanguage: Record<string, number>
    byStage: Record<string, number>
  }
  repositories: FleetRepository[]
}

export interface BlockingPackage {
  packageName?: string
  package?: string
  name?: string
  ecosystem?: string
  installedVersion?: string
  currentVersion?: string
  type?: string
  architectural?: boolean
  updateToVersion?: string
  updateToPackage?: string
  reason?: string
  strategy?: string
  source?: string
  catalogRef?: string
  vulnerabilityIds?: string[]
}

export interface DependencyUpdate {
  package: string
  ecosystem?: string
  dependencyType?: 'direct' | 'transitive' | string
  currentVersion?: string | null
  targetVersion?: string | null
  targetPackage?: string | null
  targetSource?: string
  requiresCodeChange?: boolean
  catalogRef?: string | null
  severity?: Severity
  severityCounts?: SeverityCounts
  fixedVulnerabilityIds?: string[]
  fixesCount?: number
  fixedVulnerabilityIdsTruncated?: boolean
  /** Estado de falso positivo por id de vulnerabilidad (sólo los que tienen uno). */
  falsePositives?: Record<string, FalsePositiveState>
}

export interface PlanLevel {
  level: number
  key?: string
  title: string
  applied?: boolean
  vulnerabilitiesFixed: number
  vulnerabilitiesRemaining?: number
  dependenciesUpdated?: number
  severityCounts?: SeverityCounts
  updates?: DependencyUpdate[]
}

export interface ResidualPackage {
  package: string
  ecosystem?: string
  installedVersion?: string
  dependencyType?: string
  severity?: Severity
  severityCounts?: SeverityCounts
  vulnerabilityIds?: string[]
  count: number
  vulnerabilityIdsTruncated?: boolean
  falsePositives?: Record<string, FalsePositiveState>
}

export interface SastFinding {
  id?: string
  rule: string
  severity: Severity
  line: number
  kind?: string
  message: string
  inferred?: boolean
  falsePositive?: boolean | FalsePositiveState
  /** La declaración pendiente (para «Deshacer» y el tooltip). */
  falsePositiveDeclaration?: number
}

export interface SastFile {
  file: string
  total: number
  severityCounts?: SeverityCounts
  findings?: SastFinding[]
  truncated?: boolean
  inferred?: boolean
}

export interface SecretFinding {
  type: string
  line: number
  verified?: boolean
  /** `true` en la demo; con la API, `'recorded'` (suprimido por el review) o `'pending'` (declarado). */
  falsePositive?: boolean | FalsePositiveState
  falsePositiveDeclaration?: number
  inferred?: boolean
}

export interface SecretFile {
  file: string
  total: number
  active?: number
  findings?: SecretFinding[]
  truncated?: boolean
  inferred?: boolean
}

export interface RepositoryDetail {
  slug: string
  classification: {
    type: ProjectType
    /** Tipo original del orchestrator (A | B | AB | C) cuando `type` se mapeó. */
    sourceType?: string
    rationale?: string
    blocking?: Array<BlockingPackage | string>
  }
  stack?: { language?: string; buildSystem?: string; framework?: string }
  runtime?: Record<string, string>
  sbom?: { componentCount: number; byEcosystem?: Record<string, number> }
  codeMetrics?: Record<string, number>
  compile?: { status?: string; seconds?: number; requiredEnvVars?: string[] }
  tests?: { hasTests?: boolean; testFiles?: number; testCases?: number | null; frameworks?: string[] }
  testBaseline?: { status?: string | null; compile?: boolean | null; command?: string | null }
  timing?: { phases?: Array<Record<string, unknown>>; totalSeconds?: number }
  dependencies: {
    total: number
    severityCounts?: SeverityCounts
    byType?: Record<string, number>
    plan: {
      levels: PlanLevel[]
      residualByPackage?: ResidualPackage[]
      residualTotal?: number
      potentialAfterLevel3?: number
    }
  }
  sast: {
    total: number
    qualityGate?: string | null
    severityCounts?: SeverityCounts
    byRule?: Record<string, number>
    files?: SastFile[]
    truncated?: boolean
  }
  secrets: {
    total: number
    active: number
    byType?: Record<string, number>
    filesTotal?: number
    activeFiles?: number
    files?: SecretFile[]
    truncated?: boolean
  }
  units?: { fixdeps: number; fixcode: number; fixsecrets: number }
  unitDetail?: UnitDetail
  estimate?: Estimate
  /** Falsos positivos vigentes: los que aplicó el último review y las declaraciones pendientes. */
  falsePositives?: FalsePositives
}

// --- Falsos positivos (add-manual-false-positives) ---

/** `pending`: declarado y todavía sin review que lo registre; `recorded`: el review lo suprime. */
export type FalsePositiveState = 'pending' | 'recorded'
export type FalsePositiveKind = 'dependency' | 'sast' | 'secret'
export type FalsePositiveChannel = 'ledger' | 'dashboard' | 'issue' | string

/** Una entrada del asset que aplicó el último review (`report.json → falsePositives`). */
export interface FalsePositiveEntry {
  /** `dependencies` | `sast` | `secrets`, como en el asset. */
  kind: string
  /** Identidad legible: `CVE pkg (eco)`, `regla archivo:línea` o `tipo archivo:línea`. */
  identity: string
  reason?: string
  classifiedBy?: string
  classifiedAt?: string
  /** `auto` (veredicto de un flujo) o `reviewer` (una persona). */
  source?: string
  channel?: FalsePositiveChannel
  expiresAt?: string
  matched?: number
}

/** Identidad del hallazgo. Dependencia: `id`, `package`, `ecosystem`. SAST: `rule`, `file`, `line`. Secreto: `type`, `file`, `line`. */
export interface FalsePositiveIdentity {
  id?: string
  package?: string
  ecosystem?: string
  rule?: string
  type?: string
  file?: string
  line?: number
}

export interface PendingFalsePositive {
  id: number
  kind: FalsePositiveKind
  identity: FalsePositiveIdentity
  label: string
  details: string
  declaredBy: string
  declaredAt: string
}

export interface FalsePositives {
  entries: FalsePositiveEntry[]
  pending: PendingFalsePositive[]
}

export interface FalsePositiveDeclarationCreate {
  kind: FalsePositiveKind
  identity: FalsePositiveIdentity
  details: string
  declaredBy: string
}

export interface FalsePositiveDeclaration {
  id: number
  kind: FalsePositiveKind
  identity: FalsePositiveIdentity
  label: string
  finding: Record<string, unknown>
  details: string
  declaredBy: string
  apiKeyName?: string | null
  declaredAt: string
  status: 'pending' | 'recorded' | 'cancelled'
  recordedAt?: string | null
  recordedRunKey?: string | null
  cancelledAt?: string | null
}

export interface Dataset {
  meta: Meta
  fleet: Fleet
  repositories: Record<string, RepositoryDetail>
}

// --- Jobs de remediación (`/api/v1/tenants/{t}/…/jobs`, change add-dashboard-remediation-trigger) ---

export type KeyScope = 'read' | 'operate' | 'write'

export interface KeyInfo {
  name: string
  prefix: string
  scope: KeyScope
  /** Puede aprobar un gate de PR bloqueado (add-github-pr-gate). */
  approveGates?: boolean
}

// --- Gates de PR (add-github-pr-gate) ---

export type GateResult = 'pass' | 'fail' | 'error'
export type PrGateState = 'pass' | 'blocked' | 'approved' | 'error'

export interface GateRun {
  runKey: string
  pr: number | null
  headSha: string | null
  branch: string | null
  baseRef: string | null
  result: GateResult
  policyPassed: boolean | null
  fingerprint: string | null
  /** Claves bloqueantes: `dep:<eco>:<paquete>:<vuln>`, `secret:<detector>:<archivo>`, `sonar:quality-gate`. */
  blocking: string[]
  exitCode: number | null
  startedAt: string
}

export interface GateOverride {
  id: string
  pr: number
  fingerprint: string
  findings: string[]
  source: 'environment' | 'comment' | 'dashboard'
  approvedBy: string
  reason: string
  createdAt: string
  revokedAt?: string | null
  revokedBy?: string | null
}

export interface PrGate {
  pr: number
  prUrl?: string | null
  branch: string | null
  state: PrGateState
  latest: GateRun
  override?: GateOverride | null
}

export interface OverrideCreated {
  override: GateOverride
  /** Si la API ya puso `sbom/gate = success` en GitHub. */
  statusPublished: boolean
}

export interface WorkerInfo {
  workerId: string
  hostname: string
  version?: string | null
  lastSeenAt: string
  online: boolean
  repositories: string[]
}

export type JobPhaseSelection =
  | { mode: 'all' }
  | { mode: 'subset'; packages: Array<{ ecosystem?: string; package: string }> }
  | { mode: 'subset'; files: Array<{ file: string; severity?: Severity }> }

export type JobSelection = Partial<Record<FixPhaseKey, JobPhaseSelection>>

export interface JobCreate {
  phases: FixPhaseKey[]
  selection: JobSelection
}

export type JobStatus = 'queued' | 'claimed' | 'running' | 'succeeded' | 'partial' | 'failed' | 'cancelled'

export interface JobProgress {
  total: number
  doing: number
  done: number
  skipped: number
}

export interface RemediationJob {
  id: string
  repository: string
  status: JobStatus
  /** Fases de corrección, o `['review']` solo (add-worker-triggered-review). */
  phases: PhaseKey[]
  currentPhase: PhaseKey | null
  selection: JobSelection
  units?: Partial<Record<FixPhaseKey, string[]>>
  progress?: Partial<Record<FixPhaseKey, JobProgress>>
  phaseResults?: Partial<Record<FixPhaseKey, { exitCode: number | null; exitName?: string | null }>>
  runKeys?: string[]
  workerId?: string | null
  hostname?: string | null
  exitCode?: number | null
  exitName?: string | null
  reason?: string | null
  message?: string | null
  eligibleWorkers?: number
  createdAt?: string
  claimedAt?: string | null
  startedAt?: string | null
  completedAt?: string | null
}

// --- Repos sin review (add-worker-triggered-review) ---

/** Un clone que anuncia un worker en línea sin review vigente, o un repo registrado sin review. */
export interface UnreviewedRepository {
  slug: string
  /** Existe en la API (p. ej. un review disparado que falló, o un reset). */
  registered: boolean
  /** Workers en línea que lo tienen clonado. */
  workers: Array<{ workerId: string; hostname?: string | null }>
  activeJob: { id: string; status: JobStatus; phases: PhaseKey[]; hostname?: string | null } | null
}

// --- Timeline del repositorio (`…/repositories/{slug}/timeline`, add-vulnerability-timeline) ---

/** Resultado medido por una ejecución; `null` = no lo evaluó. */
export type TimelineStatus = 'passed' | 'failed' | null

/** Lo que midió una ejecución de review o de corrección que publicó reporte. */
export interface TimelinePoint {
  runKey: string
  phase: PhaseKey | string
  status: string
  /** Cuándo terminó la ejecución (ISO 8601). */
  at: string
  commitSha?: string | null
  branch?: string | null
  vulnerabilities: { dependencies: number; code: number; secrets: number; secretsActive: number }
  compile: TimelineStatus
  tests: TimelineStatus
}

export interface RepositoryTimeline {
  slug: string
  /** De más viejo a más nuevo. */
  points: TimelinePoint[]
}

// --- Monitoreo continuo de CVEs (`…/monitor/*` e `…/inventory/components`, add-portfolio-cve-monitoring) ---

/** Una pasada del monitor sobre el inventario del portfolio. */
export interface MonitorScan {
  id: string
  /** `full` (todos los motores) o `fast` (sólo los rápidos). */
  kind: string
  startedAt: string
  completedAt: string
  engines: Array<{ name: string; version?: string | null; components: number }>
  findings: number
  alertsOpened: number
  alertsClosed: number
}

/** Alertas abiertas de un repositorio con review vigente. */
export interface RepositoryAlerts {
  slug: string
  openAlerts: number
  urgentAlerts: number
  maxSeverity: string | null
  /** Cuándo terminó el review cuyo inventario se vigila; `null` = todavía sin inventario. */
  inventoryAt: string | null
}

export interface MonitorStatus {
  /** `null` = el tenant nunca recibió una pasada completa: el monitoreo no está activo. */
  lastFullScan: MonitorScan | null
  lastFastScan: MonitorScan | null
  /** La última pasada completa tiene más de 2 intervalos del monitor. */
  stale: boolean
  intervalSeconds: number | null
  components: number
  repositoriesWithoutInventory: number
  openAlerts: number
  urgentAlerts: number
  repositories: RepositoryAlerts[]
}

/** Una vulnerabilidad que el monitor encontró en una dependencia del repo después de su review. */
export interface MonitorAlert {
  id: string
  repository: string
  purl: string
  package: string
  version: string
  /** `null` = el inventario no dice si la dependencia es directa. */
  direct: boolean | null
  vulnerabilityId: string
  aliases: string[]
  severity: string
  knownExploited: boolean
  /** Severidad `CRITICAL` o explotación activa conocida. */
  urgent: boolean
  fixedVersion: string | null
  title: string | null
  /** Enlace al aviso. */
  url: string | null
  sources: string[]
  status: string
  closeReason: string | null
  openedAt: string
  closedAt: string | null
  /** Issue de la forja (sólo repos en modo `github` o `gitlab`). */
  issue: { state: string; url: string | null; number: number | null } | null
}

/** Una versión de un paquete en uso en el portfolio, con los repositorios que la tienen. */
export interface InventoryComponent {
  purl: string
  ecosystem: string
  name: string
  version: string
  /** Vulnerabilidades vigentes de esta versión según el monitor. */
  vulnerabilities: number
  repositories: Array<{ slug: string; direct: boolean | null }>
}
