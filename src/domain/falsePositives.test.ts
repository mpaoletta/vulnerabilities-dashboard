import { describe, expect, it } from 'vitest'
import type { FalsePositiveDeclaration } from '../data/types'
import { tenantDataset } from '../test/tenantDataset'
import { applyDeclarations, fpTooltip, identityKey, NO_LOCAL } from './falsePositives'
import { estimate } from './estimate'
import { itemsFor, pendingFpCounts } from './items'
import { jobSelection } from './jobSelection'
import { defaultSelection, setSel, withoutFp } from './selection'

const detail = () => tenantDataset().repositories['demo-api']
const row = () => tenantDataset().fleet.repositories.find((r) => r.slug === 'demo-api')!
const model = () => tenantDataset().meta.estimationModel

const decl = (id: number, patch: Partial<FalsePositiveDeclaration>): FalsePositiveDeclaration => ({
  id,
  kind: 'sast',
  identity: {},
  label: '',
  finding: {},
  details: 'sólo se usa en el build',
  declaredBy: 'ana',
  declaredAt: '2026-12-08T10:00:00Z',
  status: 'pending',
  ...patch,
})

const sastDecl = (id: number, line: number, file = 'src/main/java/App.java', rule = 'java:S2076') =>
  decl(id, { kind: 'sast', identity: { rule, file, line } })

describe('identityKey', () => {
  it('es la de la API: minúsculas, rutas normalizadas y sin el projectKey de Sonar', () => {
    expect(identityKey('sast', { rule: 'java:S2076', file: 'demo:./src/A.java', line: 42 })).toBe(
      identityKey('sast', { rule: 'JAVA:s2076', file: 'src/a.java', line: 42 }),
    )
    expect(identityKey('dependency', { id: 'CVE-1', package: 'Lodash', ecosystem: 'NPM' })).toBe('dependency|cve-1|lodash|npm')
  })
})

describe('applyDeclarations', () => {
  it('sin declaraciones de la sesión devuelve el mismo detalle', () => {
    const d = detail()
    expect(applyDeclarations(d, NO_LOCAL)).toBe(d)
  })

  it('una declaración nueva marca el hallazgo como pendiente con su detalle y autor', () => {
    const d = applyDeclarations(detail(), { added: [sastDecl(7, 42)], cancelled: [] })
    const it = itemsFor(d)
    const marked = it.code.find((c) => c.line === 42)!
    expect(marked.fp).toBe('pending')
    expect(marked.fpInfo).toMatchObject({ state: 'pending', declaration: 7, details: 'sólo se usa en el build', by: 'ana', channel: 'dashboard' })
    expect(it.code.find((c) => c.line === 77)!.fp).toBe(false)
    expect(fpTooltip(marked.fpInfo!)).toContain('por ana')
  })

  it('deshacer vuelve al estado anterior', () => {
    const d = applyDeclarations(detail(), { added: [sastDecl(7, 42)], cancelled: [7] })
    expect(itemsFor(d).code.every((c) => !c.fp)).toBe(true)
    expect(d.falsePositives?.pending).toEqual([])
  })

  it('un CVE de la librería: la unidad sigue mientras queden otros', () => {
    const base = detail()
    const u = base.dependencies.plan.levels[0].updates![0]
    u.fixedVulnerabilityIds = ['CVE-A', 'CVE-B']
    u.fixesCount = 2
    const d = applyDeclarations(base, {
      added: [decl(3, { kind: 'dependency', identity: { id: 'CVE-A', package: u.package, ecosystem: u.ecosystem } })],
      cancelled: [],
    })
    const dep = itemsFor(d).deps.find((x) => x.package === u.package)!
    expect(dep.fp).toBe(false)
    expect(Object.keys(dep.fpByVuln)).toEqual(['CVE-A'])
    expect(pendingFpCounts(d).dependencies).toBe(1)
    // con todos sus CVE marcados, la librería entera es falso positivo
    const all = applyDeclarations(d, {
      added: [decl(4, { kind: 'dependency', identity: { id: 'CVE-B', package: u.package, ecosystem: u.ecosystem } })],
      cancelled: [],
    })
    expect(itemsFor(all).deps.find((x) => x.package === u.package)!.fp).toBe('pending')
  })
})

describe('un secreto suprimido por otro canal', () => {
  it('muestra «falso positivo» con el canal de la entrada del asset', () => {
    const d = detail()
    const f = d.secrets.files![0]
    f.findings![0].falsePositive = 'recorded'
    d.falsePositives = {
      entries: [
        {
          kind: 'secrets',
          identity: `${f.findings![0].type} ${f.file}:${f.findings![0].line}`,
          reason: 'es un fixture',
          classifiedBy: 'beto',
          source: 'reviewer',
          channel: 'ledger',
        },
      ],
      pending: [],
    }
    const k = itemsFor(d).secrets[0]
    expect(k.fp).toBe('recorded')
    expect(k.fpInfo).toMatchObject({ state: 'recorded', channel: 'ledger', by: 'beto', details: 'es un fixture' })
  })
})

describe('efecto en la remediación', () => {
  it('el único hallazgo marcado de un par no viaja en la selección del job', () => {
    const d = applyDeclarations(detail(), { added: [sastDecl(1, 10, 'src/main/java/Http.java', 'java:S5332')], cancelled: [] })
    const it = itemsFor(d)
    // aunque la selección vieja lo tuviera, un falso positivo no cuenta
    const sel = setSel(defaultSelection(it), it.code.map((c) => c.id), true)
    const s = jobSelection(it, sel, d)
    expect(s.fixcode).toEqual({ mode: 'subset', files: [{ file: 'src/main/java/App.java', severity: 'HIGH' }] })
  })

  it('con uno de dos marcados, el par sigue en la selección', () => {
    const d = applyDeclarations(detail(), { added: [sastDecl(1, 42)], cancelled: [] })
    const it = itemsFor(d)
    const s = jobSelection(it, defaultSelection(it), d)
    expect(s.fixcode && 'files' in s.fixcode ? s.fixcode.files : []).toContainEqual({ file: 'src/main/java/App.java', severity: 'HIGH' })
  })

  it('withoutFp deselecciona y la selección por defecto no los incluye', () => {
    const d = applyDeclarations(detail(), { added: [sastDecl(1, 42)], cancelled: [] })
    const it = itemsFor(d)
    const id = it.code.find((c) => c.line === 42)!.id
    expect(defaultSelection(it)[id]).toBeUndefined()
    expect(withoutFp({ [id]: true }, it)[id]).toBe(false)
  })

  it('estimate no cuenta como corregido un falso positivo de un par que sigue', () => {
    const d0 = detail()
    const it0 = itemsFor(d0)
    const before = estimate(row(), it0, model(), defaultSelection(it0))
    const d = applyDeclarations(d0, { added: [sastDecl(1, 42)], cancelled: [] })
    const it = itemsFor(d)
    const after = estimate(row(), it, model(), defaultSelection(it))
    expect(after.codeUnits).toBe(before.codeUnits)
    expect(after.ph[2].fixes).toBe(before.ph[2].fixes - 1)
    expect(after.codeSel).toHaveLength(before.codeSel.length - 1)
  })
})
