import { useRef, useState, type FormEvent } from 'react'
import { routeHash } from '../../app/route'
import { Card } from '../../components/Card'
import { Pill } from '../../components/Pill'
import { SectionLabel } from '../../components/SectionLabel'
import type { Connection } from '../../data/connection'
import { COMPONENTS_LIMIT, searchComponents } from '../../data/monitor'
import type { InventoryComponent } from '../../data/types'
import { MIN_PACKAGE_QUERY, directLabel, plural } from '../../domain/monitor'
import layout from '../shared/layout.module.css'
import styles from './PortfolioView.module.css'

type Result = { query: string; items: InventoryComponent[] | null; error: string | null }

/**
 * «¿Qué repositorios usan este paquete?» (add-portfolio-cve-monitoring): busca en el inventario
 * de dependencias del portfolio conectado. Cada versión lista sus repositorios, con enlace a su vista.
 */
export function PackageSearch({ connection }: { connection: Connection }) {
  const [q, setQ] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  // Una respuesta que llega después de una búsqueda más nueva no la pisa.
  const latest = useRef(0)
  const term = q.trim()
  const ready = term.length >= MIN_PACKAGE_QUERY

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ready) return
    const id = ++latest.current
    setResult({ query: term, items: null, error: null })
    searchComponents(connection, term).then(
      (items) => id === latest.current && setResult({ query: term, items, error: null }),
      (err: unknown) =>
        id === latest.current && setResult({ query: term, items: null, error: err instanceof Error ? err.message : String(err) }),
    )
  }

  const items = result?.items
  return (
    <Card as="section" pad="md" data-packages className={styles.packages}>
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
