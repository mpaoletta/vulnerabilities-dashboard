import type { FleetRepository } from '../data/types'

/** Motivo por el que no se ofrecen acciones sobre un repo en modo de entrega GitHub. */
export const GITHUB_MANAGED_MSG = 'el repositorio se gestiona desde GitHub'

/**
 * Repo en modo de entrega GitHub: su ciclo review → fixes → PR lo dispara un push en GitHub
 * Actions. El dashboard lo muestra igual, pero en sólo lectura: sin review ni remediación.
 * Cualquier otro valor (o la ausencia del campo) es un repo operable, como siempre.
 */
export function isGithubManaged(row: Pick<FleetRepository, 'deliveryMode'> | undefined): boolean {
  return row?.deliveryMode === 'github'
}
