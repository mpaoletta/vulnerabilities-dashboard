import { useEffect, useState } from 'react'
import type { MonitorSource } from '../../data/monitor'
import type { MonitorStatus } from '../../data/types'

/**
 * Estado del monitor (add-portfolio-cve-monitoring), de la API o del monitor simulado de la demo.
 * `null` mientras carga y si el endpoint falla: el portfolio se muestra igual, sin alertas.
 * `version` cambia cuando se recarga el dataset y vuelve a pedirlo; la fuente simulada además avisa
 * cada cambio de etapa.
 */
export function useMonitorStatus(source: MonitorSource, version?: string): MonitorStatus | null {
  const [status, setStatus] = useState<MonitorStatus | null>(null)

  useEffect(() => {
    let stale = false
    const load = () =>
      source.status().then(
        (next) => !stale && setStatus(next),
        () => !stale && setStatus(null),
      )
    load()
    const off = source.subscribe(load)
    return () => {
      stale = true
      off()
    }
  }, [source, version])

  return status
}
