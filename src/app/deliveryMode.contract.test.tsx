// Contrato entre componentes del modo de entrega GitHub: el fixture es la respuesta real de
// `GET /api/v1/tenants/{t}/dataset` de vulnerabilities-api después de que el orchestrator
// publicó dos reviews con su Publisher, uno en modo GitHub y otro no. Lo regenera
// `sbom-security-orchestrator/scripts/e2e-delivery-mode.sh`; no se edita a mano.
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Dataset } from '../data/types'
import raw from '../test/delivery-mode-dataset.json'
import { renderTenantApp, resetTenantApp } from '../test/renderTenantApp'

const GITHUB = 'e2e-github-repo'
const PLAIN = 'e2e-plain-repo'
const dataset = () => structuredClone(raw) as unknown as Dataset

afterEach(resetTenantApp)

const controls = () => ({
  review: screen.queryByRole('button', { name: 'Re-ejecutar review' }),
  runAll: screen.queryByRole('button', { name: 'Ejecutar las 3 fases en secuencia' }),
  phases: screen.queryByText('Fases de remediación'),
  notice: document.querySelector('main [data-managed="github"]'),
})

describe('dataset real de la API con un repo en modo GitHub', () => {
  it('la API marca sólo al repo en modo GitHub', () => {
    const rows = Object.fromEntries(dataset().fleet.repositories.map((r) => [r.slug, r]))
    expect(dataset().meta.source).toBe('database')
    expect(rows[GITHUB].deliveryMode).toBe('github')
    expect(rows[PLAIN]).not.toHaveProperty('deliveryMode')
  })

  it('el portfolio etiqueta sólo ese repo', async () => {
    await renderTenantApp('#/dashboard', dataset())
    const row = (slug: string) => document.querySelector(`[data-tour="row-${slug}"]`) as HTMLElement
    expect(within(row(GITHUB)).getByText('GitHub')).toBeInTheDocument()
    expect(within(row(PLAIN)).queryByText('GitHub')).toBeNull()
  })

  it('el repo en modo GitHub no tiene controles de ejecución', async () => {
    await renderTenantApp('#/repo/' + GITHUB, dataset())
    expect(screen.getByRole('heading', { level: 1, name: GITHUB })).toBeInTheDocument()
    const c = controls()
    expect(c.review).toBeNull()
    expect(c.runAll).toBeNull()
    expect(c.phases).toBeNull()
    expect(screen.queryByRole('button', { name: /^Ejecutar/ })).toBeNull()
    expect(c.notice).toHaveTextContent('el repositorio se gestiona desde GitHub')
  })

  it('el otro repo los conserva', async () => {
    await renderTenantApp('#/repo/' + PLAIN, dataset())
    const c = controls()
    expect(c.review).toBeInTheDocument()
    expect(c.runAll).toBeInTheDocument()
    expect(c.phases).toBeInTheDocument()
    expect(c.notice).toBeNull()
  })
})
