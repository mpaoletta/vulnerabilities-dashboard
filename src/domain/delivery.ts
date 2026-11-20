/** Una forja que gestiona el ciclo de un repositorio (modo de entrega del orchestrator). */
export interface ManagedForge {
  /** Valor de `deliveryMode` en el dataset. */
  mode: string
  /** Nombre visible de la forja. */
  label: string
  /** Dónde corre el ciclo. */
  ci: string
  /** Cómo llama la forja a su pedido de integración. */
  request: string
  /** Motivo por el que no se ofrecen acciones sobre el repo. */
  reason: string
}

const forge = (mode: string, label: string, ci: string, request: string): ManagedForge => ({
  mode,
  label,
  ci,
  request,
  reason: 'el repositorio se gestiona desde ' + label,
})

const FORGES: Record<string, ManagedForge> = {
  github: forge('github', 'GitHub', 'GitHub Actions', 'pull request'),
  gitlab: forge('gitlab', 'GitLab', 'GitLab CI', 'merge request'),
}

/**
 * La forja que gestiona el repo según su `deliveryMode`, o `null`. Un repo en modo de entrega GitHub o GitLab corre su
 * ciclo review → fixes → pull/merge request con cada push, en el CI de la forja. El dashboard
 * lo muestra igual, pero en sólo lectura: sin review ni remediación. Cualquier otro valor (o
 * la ausencia del campo) es un repo operable, como siempre.
 */
export function managedForge(mode: string | null | undefined): ManagedForge | null {
  return mode && Object.hasOwn(FORGES, mode) ? FORGES[mode] : null
}
