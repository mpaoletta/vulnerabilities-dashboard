// Contrato entre componentes de los modos de entrega GitHub y GitLab: el fixture es la respuesta real de
// `GET /api/v1/tenants/{t}/dataset` de vulnerabilities-api después de que el orchestrator
// publicó tres reviews con su Publisher: uno en modo GitHub, uno en modo GitLab y otro sin modo. Lo regenera
// `sbom-security-orchestrator/scripts/e2e-delivery-mode.sh`; no se edita a mano.
import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Dataset } from '../data/types'
import raw from '../test/delivery-mode-dataset.json'
import { renderTenantApp, resetTenantApp } from '../test/renderTenantApp'

const GITHUB = 'e2e-github-repo'
const GITLAB = 'e2e-gitlab-repo'
const PLAIN = 'e2e-plain-repo'
const dataset = () => structuredClone(raw) as unknown as Dataset

afterEach(resetTenantApp)

const controls = () => ({
  review: screen.queryByRole('button', { name: 'Re-ejecutar review' }),
  runAll: screen.queryByRole('button', { name: 'Ejecutar las 3 fases en secuencia' }),
  phases: screen.queryByText('Fases de remediación'),
  notice: document.querySelector('main [data-managed]'),
})

describe('dataset real de la API con un repo en modo GitHub y otro en modo GitLab', () => {
  it('la API marca sólo a los repos en modo de forja', () => {
    const rows = Object.fromEntries(dataset().fleet.repositories.map((r) => [r.slug, r]))
    expect(dataset().meta.source).toBe('database')
    expect(rows[GITHUB].deliveryMode).toBe('github')
    expect(rows[GITLAB].deliveryMode).toBe('gitlab')
    expect(rows[PLAIN]).not.toHaveProperty('deliveryMode')
  })

  it('el portfolio etiqueta sólo esos repos, cada uno con su forja', async () => {
    await renderTenantApp('#/dashboard', dataset())
    const row = (slug: string) => document.querySelector(`[data-tour="row-${slug}"]`) as HTMLElement
    expect(within(row(GITHUB)).getByText('GitHub')).toBeInTheDocument()
    expect(within(row(GITHUB)).queryByText('GitLab')).toBeNull()
    expect(within(row(GITLAB)).getByText('GitLab')).toBeInTheDocument()
    expect(within(row(GITLAB)).queryByText('GitHub')).toBeNull()
    expect(row(PLAIN).querySelector('[data-managed]')).toBeNull()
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

  it('el repo en modo GitLab no tiene controles de ejecución', async () => {
    await renderTenantApp('#/repo/' + GITLAB, dataset())
    expect(screen.getByRole('heading', { level: 1, name: GITLAB })).toBeInTheDocument()
    const c = controls()
    expect(c.review).toBeNull()
    expect(c.runAll).toBeNull()
    expect(c.phases).toBeNull()
    expect(screen.queryByRole('button', { name: /^Ejecutar/ })).toBeNull()
    expect(c.notice).toHaveAttribute('data-managed', 'gitlab')
    expect(c.notice).toHaveTextContent('el repositorio se gestiona desde GitLab')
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
