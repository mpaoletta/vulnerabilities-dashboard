// Portfolio real sin ningún repositorio todavía (tenant recién creado, o su primer review en
// curso): el fixture es la respuesta real de `GET …/dataset` de un tenant vacío.
import { screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { Dataset } from '../data/types'
import raw from '../test/empty-tenant-dataset.json'
import { renderTenantApp, resetTenantApp } from '../test/renderTenantApp'

afterEach(resetTenantApp)

describe('portfolio real vacío', () => {
  it('muestra el portfolio sin repositorios en lugar de romperse', async () => {
    await renderTenantApp('#/dashboard', structuredClone(raw) as unknown as Dataset)
    expect(screen.getByText('0 de 0 repositorios')).toBeInTheDocument()
    expect(document.querySelector('[data-empty="portfolio"]')).toHaveTextContent('todavía no tiene repositorios')
    // sin repos no hay guía que recorrer
    expect(screen.getByRole('button', { name: 'Ver guía' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Modo demo' })).toBeDisabled()
  })

  it('un portfolio con repos no muestra el aviso', async () => {
    await renderTenantApp('#/dashboard')
    expect(document.querySelector('[data-empty="portfolio"]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Ver guía' })).toBeEnabled()
  })
})
