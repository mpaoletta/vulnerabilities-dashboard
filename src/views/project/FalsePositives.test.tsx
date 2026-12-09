// «Marcar como falso positivo» en la grilla del proyecto (add-manual-false-positives).
import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DECLARER_KEY } from '../../data/falsePositives'
import type { FalsePositiveDeclaration } from '../../data/types'
import { demoDataset } from '../../test/dataset'
import { renderApp } from '../../test/renderApp'
import { renderTenantApp, resetTenantApp } from '../../test/renderTenantApp'
import { tenantDataset } from '../../test/tenantDataset'
import { READ_ONLY_KEY_MSG } from './useFalsePositives'

const SLUG = 'demo-api'
const FP_URL = `/api/v1/tenants/acme/repositories/${SLUG}/false-positives`

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const created = (body: { kind: string; identity: Record<string, unknown>; details: string; declaredBy: string }): FalsePositiveDeclaration => ({
  id: 41,
  kind: body.kind as FalsePositiveDeclaration['kind'],
  identity: body.identity,
  label: '',
  finding: {},
  details: body.details,
  declaredBy: body.declaredBy,
  declaredAt: '2026-12-08T10:00:00Z',
  status: 'pending',
})

interface Api {
  scope?: 'read' | 'operate'
  /** Respuesta del POST (por defecto 201 con la declaración). */
  post?: (body: Record<string, unknown>) => Response
}

async function open(api: Api = {}) {
  const extra = (url: string, method: string, init?: RequestInit) => {
    if (url.endsWith('/key') && api.scope) return json({ name: 'dash', prefix: 'ab12', scope: api.scope })
    if (url === FP_URL && method === 'POST') {
      const body = JSON.parse(String(init?.body))
      return api.post ? api.post(body) : json(created(body), 201)
    }
    if (url.startsWith(FP_URL + '/') && method === 'DELETE') return json({ ...created({ kind: 'sast', identity: {}, details: 'x', declaredBy: 'ana' }), status: 'cancelled' })
    return undefined
  }
  const out = await renderTenantApp('#/repo/' + SLUG, tenantDataset(), [], [], {}, extra)
  fireEvent.click(screen.getByRole('tab', { name: 'Código (SAST)' }))
  return out
}

/** La fila del hallazgo SAST de `App.java` en la línea 42. */
const row42 = () => screen.getByRole('checkbox', { name: 'Seleccionar hallazgo src/main/java/App.java línea 42' }).closest('[class*="rowWrap"]') as HTMLElement

const fpCalls = (f: ReturnType<typeof vi.fn>, method: string) =>
  f.mock.calls.filter(([u, init]) => String(u).startsWith(FP_URL) && ((init as RequestInit | undefined)?.method ?? 'GET') === method)

async function openDialog() {
  fireEvent.click(within(row42()).getByRole('button', { name: 'Marcar como falso positivo' }))
  return screen.getByRole('dialog', { name: 'Marcar como falso positivo' })
}

afterEach(resetTenantApp)

describe('Marcar como falso positivo', () => {
  it('con detalle vacío «Confirmar» está deshabilitado y no hay request', async () => {
    const { fetchMock } = await open()
    const dialog = await openDialog()
    fireEvent.change(within(dialog).getByLabelText('Tu nombre'), { target: { value: 'ana' } })
    const confirm = within(dialog).getByRole('button', { name: 'Confirmar' }) as HTMLButtonElement
    expect(confirm.disabled).toBe(true)
    fireEvent.submit(dialog)
    await act(async () => {})
    expect(fpCalls(fetchMock, 'POST')).toHaveLength(0)
  })

  it('sin nombre «Confirmar» está deshabilitado', async () => {
    await open()
    const dialog = await openDialog()
    fireEvent.change(within(dialog).getByLabelText('Detalle (obligatorio)'), { target: { value: 'sólo en tests' } })
    fireEvent.change(within(dialog).getByLabelText('Tu nombre'), { target: { value: '   ' } })
    expect((within(dialog).getByRole('button', { name: 'Confirmar' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('envía la identidad, el detalle y el nombre, y el hallazgo queda pendiente y deseleccionado sin recargar', async () => {
    const { fetchMock } = await open()
    const checkbox = within(row42()).getByRole('checkbox') as HTMLInputElement
    expect(checkbox.checked).toBe(true)
    const dialog = await openDialog()
    fireEvent.change(within(dialog).getByLabelText('Detalle (obligatorio)'), { target: { value: 'sólo se usa en el build' } })
    fireEvent.change(within(dialog).getByLabelText('Tu nombre'), { target: { value: 'ana' } })
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar' }))
    })
    const posts = fpCalls(fetchMock, 'POST')
    expect(posts).toHaveLength(1)
    expect(JSON.parse(String((posts[0][1] as RequestInit).body))).toEqual({
      kind: 'sast',
      identity: { rule: 'java:S2076', file: 'src/main/java/App.java', line: 42 },
      details: 'sólo se usa en el build',
      declaredBy: 'ana',
    })
    expect(screen.queryByRole('dialog')).toBeNull()
    const state = within(row42()).getByText(/falso positivo · pendiente/)
    expect(state.getAttribute('title')).toContain('sólo se usa en el build')
    expect(state.getAttribute('title')).toContain('por ana')
    const after = within(row42()).getByRole('checkbox') as HTMLInputElement
    expect(after.checked).toBe(false)
    expect(after.disabled).toBe(true)
    expect(localStorage.getItem(DECLARER_KEY)).toBe('ana')
  })

  it('recuerda el nombre para el próximo hallazgo', async () => {
    localStorage.setItem(DECLARER_KEY, 'ana')
    await open()
    const dialog = await openDialog()
    expect((within(dialog).getByLabelText('Tu nombre') as HTMLInputElement).value).toBe('ana')
  })

  it('con un 422 el diálogo sigue abierto con el error y el hallazgo no cambia', async () => {
    await open({ post: () => json({ detail: 'El último review del repositorio no tiene ese hallazgo' }, 422) })
    const dialog = await openDialog()
    fireEvent.change(within(dialog).getByLabelText('Detalle (obligatorio)'), { target: { value: 'x' } })
    fireEvent.change(within(dialog).getByLabelText('Tu nombre'), { target: { value: 'ana' } })
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar' }))
    })
    expect(within(screen.getByRole('dialog')).getByRole('alert').textContent).toContain('no tiene ese hallazgo')
    expect(within(row42()).queryByText(/falso positivo · pendiente/)).toBeNull()
    expect((within(row42()).getByRole('checkbox') as HTMLInputElement).checked).toBe(true)
  })

  it('«Deshacer» cancela la declaración y el hallazgo vuelve a su estado anterior', async () => {
    const { fetchMock } = await open()
    const dialog = await openDialog()
    fireEvent.change(within(dialog).getByLabelText('Detalle (obligatorio)'), { target: { value: 'x' } })
    fireEvent.change(within(dialog).getByLabelText('Tu nombre'), { target: { value: 'ana' } })
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar' }))
    })
    await act(async () => {
      fireEvent.click(within(row42()).getByRole('button', { name: 'Deshacer' }))
    })
    const deletes = fpCalls(fetchMock, 'DELETE')
    expect(deletes).toHaveLength(1)
    expect(String(deletes[0][0])).toBe(FP_URL + '/41')
    expect(within(row42()).queryByText(/falso positivo · pendiente/)).toBeNull()
    expect((within(row42()).getByRole('checkbox') as HTMLInputElement).checked).toBe(true)
  })

  it('con una key de sólo lectura la acción está deshabilitada con el motivo', async () => {
    await open({ scope: 'read' })
    const button = within(row42()).getByRole('button', { name: 'Marcar como falso positivo' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(button.title).toBe(READ_ONLY_KEY_MSG)
    expect(screen.getByText('marcar como falso positivo: ' + READ_ONLY_KEY_MSG)).toBeTruthy()
  })

  it('en la demo la acción no aparece', async () => {
    const slug = demoDataset().fleet.repositories.find((r) => r.hasDetail && r.vulnerabilities.code > 0)!.slug
    await renderApp('#/repo/' + slug)
    fireEvent.click(screen.getByRole('tab', { name: 'Código (SAST)' }))
    expect(screen.getAllByRole('checkbox').length).toBeGreaterThan(1)
    expect(screen.queryAllByRole('button', { name: 'Marcar como falso positivo' })).toHaveLength(0)
  })
})
