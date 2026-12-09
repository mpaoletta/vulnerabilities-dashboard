// «Re-ejecutar review» del panel de alertas en la demo (add-demo-monitor-simulation): simula el
// review en memoria y, al terminar, el monitor simulado cierra el CVE del repo con motivo `in-review`.
// No pide confirmación: en la demo no hay selección ni correcciones en cola que se pierdan.
import { useEffect, useReducer } from 'react'
import type { DemoMonitor } from '../../data/demoMonitor'
import styles from '../../components/ReviewControls.module.css'

export function DemoRereview({ demo, slug }: { demo: DemoMonitor; slug: string }) {
  const [, refresh] = useReducer((x: number) => x + 1, 0)
  useEffect(() => demo.subscribe(refresh), [demo])
  const pct = demo.rereviewProgress(slug)
  const running = pct !== null
  return (
    <div className={styles.controls} data-review={slug} data-demo-rereview>
      <button type="button" className={styles.btn} disabled={running} onClick={() => void demo.rereview(slug)}>
        {running ? 'Ejecutando review… ' + pct + '%' : 'Re-ejecutar review'}
      </button>
    </div>
  )
}
