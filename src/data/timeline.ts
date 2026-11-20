// Cliente del timeline de un repositorio del tenant conectado (add-vulnerability-timeline):
// un punto por ejecución de review o de corrección, de más viejo a más nuevo.
import type { Connection } from './connection'
import { tenantRequest } from './source'
import type { RepositoryTimeline, TimelinePoint } from './types'

export async function getTimeline(c: Connection, slug: string): Promise<TimelinePoint[]> {
  const out = await tenantRequest<RepositoryTimeline>(c, `repositories/${encodeURIComponent(slug)}/timeline`)
  return Array.isArray(out?.points) ? out.points : []
}
