// Estado de las declaraciones de falso positivo del repo abierto (add-manual-false-positives):
// lo que se declaró o deshizo en esta sesión se superpone al detalle (estado optimista) hasta que
// el dataset se recarga, y la acción se habilita según el scope de la key.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useStore } from '../../app/store'
import type { Connection } from '../../data/connection'
import { cancelFalsePositive, declareFalsePositive } from '../../data/falsePositives'
import { getKeyInfo } from '../../data/jobs'
import type { FalsePositiveDeclarationCreate, KeyInfo, RepositoryDetail } from '../../data/types'
import { applyDeclarations, NO_LOCAL, type LocalDeclarations } from '../../domain/falsePositives'
import { itemsFor } from '../../domain/items'
import { setSel } from '../../domain/selection'

export const READ_ONLY_KEY_MSG = 'la key es de sólo lectura'

export interface FpActions {
  /** Por qué no se puede marcar (`null` = se puede). */
  disabledReason: string | null
  declare: (body: FalsePositiveDeclarationCreate) => Promise<void>
  /** Cancela una declaración pendiente; `itemId` vuelve a seleccionarse. */
  undo: (declaration: number, itemId?: string) => Promise<void>
  /** Error del último «Deshacer». */
  error: string | null
}

/**
 * `connection = null` (demo, edición review): sin acciones, el detalle tal cual.
 * Devuelve el detalle con las declaraciones de la sesión aplicadas.
 */
export function useFalsePositives(
  slug: string,
  d: RepositoryDetail,
  connection: Connection | null,
): { detail: RepositoryDetail; actions: FpActions | undefined } {
  const { dispatch } = useStore()
  // Atado al detalle: un dataset nuevo trae el estado real y descarta lo optimista.
  const [local, setLocal] = useState<{ base: RepositoryDetail; v: LocalDeclarations }>({ base: d, v: NO_LOCAL })
  const v = local.base === d ? local.v : NO_LOCAL
  const detail = useMemo(() => applyDeclarations(d, v), [d, v])
  // `undefined` = cargando; `null` = no se pudo leer (la API decide con un 403).
  const [key, setKey] = useState<KeyInfo | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!connection) return
    let alive = true
    getKeyInfo(connection).then(
      (k) => alive && setKey(k),
      () => alive && setKey(null),
    )
    return () => {
      alive = false
    }
  }, [connection])

  const commit = useCallback(
    (next: LocalDeclarations, reselect?: string) => {
      setLocal({ base: d, v: next })
      const items = itemsFor(applyDeclarations(d, next))
      // El reducer deja afuera los falsos positivos; al deshacer, el ítem vuelve a la selección.
      dispatch({ type: 'sel/update', slug, items, fn: (s) => (reselect ? setSel(s, [reselect], true) : s) })
    },
    [d, dispatch, slug],
  )

  const declare = useCallback(
    async (body: FalsePositiveDeclarationCreate) => {
      if (!connection) return
      const out = await declareFalsePositive(connection, slug, body)
      setError(null)
      commit({ added: [...v.added.filter((x) => x.id !== out.id), out], cancelled: v.cancelled })
    },
    [commit, connection, slug, v],
  )

  const undo = useCallback(
    async (declaration: number, itemId?: string) => {
      if (!connection) return
      try {
        await cancelFalsePositive(connection, slug, declaration)
        setError(null)
        commit({ added: v.added, cancelled: [...v.cancelled, declaration] }, itemId)
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      }
    },
    [commit, connection, slug, v],
  )

  const actions = useMemo<FpActions | undefined>(
    () =>
      connection
        ? { disabledReason: key?.scope === 'read' ? READ_ONLY_KEY_MSG : key === undefined ? 'verificando la key…' : null, declare, undo, error }
        : undefined,
    [connection, declare, error, key, undo],
  )
  return { detail, actions }
}
