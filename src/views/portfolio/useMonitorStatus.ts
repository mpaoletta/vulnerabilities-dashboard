import { useEffect, useState } from 'react'
import type { Connection } from '../../data/connection'
import { getMonitorStatus } from '../../data/monitor'
import type { MonitorStatus } from '../../data/types'

/**
 * Estado del monitor del portfolio conectado (add-portfolio-cve-monitoring). `null` en la demo,
 * mientras carga y si el endpoint falla: el portfolio se muestra igual, sin alertas.
 * `version` cambia cuando se recarga el dataset y vuelve a pedirlo.
 */
export function useMonitorStatus(connection: Connection | null, version?: string): MonitorStatus | null {
  const [status, setStatus] = useState<MonitorStatus | null>(null)

  useEffect(() => {
    if (!connection) return
    let stale = false
    getMonitorStatus(connection).then(
      (next) => !stale && setStatus(next),
      () => !stale && setStatus(null),
    )
    return () => {
      stale = true
    }
  }, [connection, version])

  return connection ? status : null
}
