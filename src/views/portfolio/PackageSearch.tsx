import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { routeHash } from '../../app/route'
import { Card } from '../../components/Card'
import { Pill } from '../../components/Pill'
import { SectionLabel } from '../../components/SectionLabel'
import { COMPONENTS_LIMIT, type MonitorSource } from '../../data/monitor'
import type { InventoryComponent } from '../../data/types'
import { MIN_PACKAGE_QUERY, directLabel, plural } from '../../domain/monitor'
import layout from '../shared/layout.module.css'
import styles from './PortfolioView.module.css'

type Result = { query: string; items: InventoryComponent[] | null; error: string | null }

/**
 * «¿Qué repositorios usan este paquete?» (add-portfolio-cve-monitoring): busca en el inventario
 * de dependencias del portfolio (la API o, en la demo, el monitor simulado). Cada versión lista sus
 * repositorios, con enlace a su vista. En la demo, la guía puede cargar y ejecutar una búsqueda.
 */
export function PackageSearch({ source }: { source: MonitorSource }) {
  const [q, setQ] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  // Una respuesta que llega después de una búsqueda más nueva no la pisa.
  const latest = useRef(0)
  const term = q.trim()
  const ready = term.length >= MIN_PACKAGE_QUERY

  // Última búsqueda enviada, para refrescarla cuando cambian los datos.
  const lastQuery = useRef<string | null>(null)
  const run = useCallback(
    (query: string, quiet = false) => {
      const id = ++latest.current
      lastQuery.current = query
      if (!quiet) setResult({ query, items: null, error: null })
      source.search(query).then(
        (items) => id === latest.current && setResult({ query, items, error: null }),
        (err: unknown) =>
          id === latest.current && setResult({ query, items: null, error: err instanceof Error ? err.message : String(err) }),
      )
    },
    [source],
  )

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ready) return
    run(term)
  }

  // Demo: la guía pide una búsqueda, y cada cambio de etapa refresca la última sin «Buscando…».
  const demo = source.demo
  const lastSeq = useRef(0)
  useEffect(() => {
    if (!demo) return
    const sync = () => {
      const req = demo.searchRequest()
      if (req && req.seq !== lastSeq.current) {
        lastSeq.current = req.seq
        setQ(req.q)
        run(req.q)
      } else if (lastQuery.current) run(lastQuery.current, true)
    }
    sync()
    return demo.subscribe(sync)
  }, [demo, run])

  const items = result?.items
  return (
    <Card as="section" pad="md" data-packages data-tour="package-search" className={styles.packages}>
      <div className={layout.head}>
        <SectionLabel>Búsqueda de paquetes</SectionLabel>
        <span className={layout.note}>qué repositorios del portfolio usan una dependencia, y en qué versión</span>
      </div>
      <form role="search" className={styles.packagesForm} onSubmit={submit}>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar paquete… (p. ej. log4j-core)"
          aria-label="Buscar paquete"
          className={styles.search}
        />
        <button type="submit" className={styles.packagesBtn} disabled={!ready}>
          Buscar
        </button>
        {!ready && term.length > 0 && <span className={layout.note}>escribí al menos {MIN_PACKAGE_QUERY} caracteres</span>}
      </form>

      {result?.error ? (
        <p role="note" data-packages-error className={styles.monitorText}>
          No se pudo buscar «{result.query}»: {result.error}
        </p>
      ) : result && !items ? (
        <p className={styles.monitorText} aria-busy="true">
          Buscando «{result.query}»…
        </p>
      ) : result && items && items.length === 0 ? (
        <p role="status" data-packages-empty className={styles.monitorText}>
          Ningún repositorio del portfolio usa «{result.query}».
        </p>
      ) : items ? (
        <>
          <ul className={styles.packagesList} aria-label={'Resultados de «' + result!.query + '»'}>
            {items.map((c) => (
              <li key={c.purl} data-component={c.purl} className={styles.packagesItem}>
                <span className={styles.packagesName}>
                  {c.name} <code className={styles.packagesVersion}>{c.version}</code>
                </span>
                <span className={layout.note}>{c.ecosystem}</span>
                <Pill bg={c.vulnerabilities ? 'var(--bordo)' : 'var(--line)'} fg={c.vulnerabilities ? '#FFFFFF' : 'var(--fg)'}>
                  {c.vulnerabilities
                    ? plural(c.vulnerabilities, 'vulnerabilidad vigente', 'vulnerabilidades vigentes')
                    : 'sin vulnerabilidades vigentes'}
                </Pill>
                <span className={styles.packagesRepos}>
                  {c.repositories.map((r) => (
                    <span key={r.slug} className={styles.packagesRepo}>
                      <a href={routeHash({ name: 'repo', slug: r.slug })}>{r.slug}</a>
                      {directLabel(r.direct) && <span className={layout.note}>{directLabel(r.direct)}</span>}
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
          {items.length >= COMPONENTS_LIMIT && (
            <span className={layout.note}>Se muestran las primeras {COMPONENTS_LIMIT} versiones: afiná la búsqueda para ver el resto.</span>
          )}
        </>
      ) : null}
    </Card>
  )
}
