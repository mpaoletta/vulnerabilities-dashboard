import { describe, expect, it } from 'vitest'
import { managedForge } from './delivery'

describe('managedForge', () => {
  it('reconoce los modos de entrega GitHub y GitLab', () => {
    expect(managedForge('github')).toMatchObject({ label: 'GitHub', request: 'pull request' })
    expect(managedForge('gitlab')).toMatchObject({ label: 'GitLab', request: 'merge request' })
    expect(managedForge('gitlab')?.reason).toBe('el repositorio se gestiona desde GitLab')
  })

  it('cualquier otro valor es un repo operable', () => {
    for (const deliveryMode of [undefined, null, '', 'bitbucket', 'toString', 'constructor'])
      expect(managedForge(deliveryMode)).toBeNull()
  })
})
