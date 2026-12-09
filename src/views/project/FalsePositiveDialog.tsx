// Diálogo «Marcar como falso positivo» (add-manual-false-positives): nombre de quien declara
// (precompletado con el último usado en este navegador) y detalle, los dos obligatorios. En una
// librería con varios CVE, además, cuál de ellos. Mismo patrón que el motivo de la aprobación de un
// gate (`PullRequestsPanel`): sin los campos completos no hay request.
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { persist, safeStorage } from '../../app/store'
import { DECLARER_KEY } from '../../data/falsePositives'
import type { FalsePositiveIdentity, FalsePositiveKind } from '../../data/types'
import styles from '../../app/ConnectionDialog.module.css'

/** Qué se marca: el hallazgo, o la librería y los CVE entre los que se elige uno. */
export interface FpTarget {
  kind: FalsePositiveKind
  /** Texto del hallazgo para el título del diálogo. */
  title: string
  identity: FalsePositiveIdentity
  /** Dependencias: CVE marcables de la librería (se completa `identity.id` con el elegido). */
  vulnerabilities?: string[]
  /** Id de la fila de la grilla (para deseleccionarla). */
  itemId?: string
}

interface Props {
  target: FpTarget
  onClose: () => void
  /** Envía la declaración; si falla, el diálogo queda abierto con el mensaje. */
  onSubmit: (body: { kind: FalsePositiveKind; identity: FalsePositiveIdentity; details: string; declaredBy: string }) => Promise<void>
}

function rememberedDeclarer(): string {
  try {
    return safeStorage()?.getItem(DECLARER_KEY) ?? ''
  } catch {
    return ''
  }
}

export function FalsePositiveDialog({ target, onClose, onSubmit }: Props) {
  const vulns = target.vulnerabilities
  const [vuln, setVuln] = useState(vulns && vulns.length === 1 ? vulns[0] : '')
  const [name, setName] = useState(rememberedDeclarer)
  const [details, setDetails] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const first = useRef<HTMLTextAreaElement>(null)
  const titleId = useId()

  useEffect(() => {
    first.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const ready = !!name.trim() && !!details.trim() && (!vulns || !!vuln)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setError('')
    try {
      const declaredBy = name.trim()
      await onSubmit({
        kind: target.kind,
        identity: vulns ? { ...target.identity, id: vuln } : target.identity,
        details: details.trim(),
        declaredBy,
      })
      persist(DECLARER_KEY, declaredBy)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setBusy(false)
    }
  }

  return (
    <div className={styles.backdrop} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={titleId} onSubmit={submit}>
        <h2 id={titleId} className={styles.title}>
          Marcar como falso positivo
        </h2>
        <p className={styles.note}>
          <b>{target.title}</b>. Deja de seleccionarse para la remediación ahora, y el próximo review o fix lo registra en{' '}
          <code>security-exceptions/false-positives.json</code> del repositorio. Hasta entonces se puede deshacer.
        </p>
        {vulns && vulns.length > 1 && (
          <label className={styles.field}>
            <span>Vulnerabilidad</span>
            <select value={vuln} onChange={(e) => setVuln(e.target.value)} required>
              <option value="">Elegí una…</option>
              {vulns.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={styles.field}>
          <span>Detalle (obligatorio)</span>
          <textarea
            ref={first}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            rows={3}
            maxLength={4000}
            placeholder="Por qué no es una vulnerabilidad"
            required
          />
        </label>
        <label className={styles.field}>
          <span>Tu nombre</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} autoComplete="off" required />
        </label>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className={styles.primary} disabled={!ready || busy}>
            {busy ? 'Enviando…' : 'Confirmar'}
          </button>
        </div>
      </form>
    </div>
  )
}
