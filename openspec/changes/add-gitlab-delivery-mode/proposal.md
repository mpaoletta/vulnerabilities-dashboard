## Why

Un repositorio en modo de entrega GitLab (su ciclo review → fixes → merge request lo dispara un push en GitLab CI)
no lo toma ningún worker, y la API ahora rechaza sus jobs con 409. El dashboard sólo reconocía `github`: un repo
con `deliveryMode: "gitlab"` se mostraba con los botones de review y remediación activos.

## What Changes

- `src/domain/delivery.ts`: `managedForge(deliveryMode)` reemplaza a `isGithubManaged`; devuelve la forja
  (`github` o `gitlab`) con su nombre, su CI, cómo llama a su pedido de integración y el motivo de sólo lectura.
- Vista Proyecto de un repo en modo GitLab: la misma sólo lectura que en modo GitHub, con el aviso y los textos de
  GitLab («merge request», «GitLab CI»); `data-managed="gitlab"`.
- Portfolio: etiqueta «GitLab» en la fila de esos repos.
- `jobRunner.blockReason` devuelve el motivo también para esos repos.
- Los repos en modo GitHub, los que no tienen modo y la edición `review` no cambian.

## Capabilities

### New Capabilities

### Modified Capabilities
- `github-managed-repositories` (del change `add-github-delivery-mode`, sin archivar): la sólo lectura por
  repositorio vale también para `deliveryMode: "gitlab"`.

## Impact

- `src/domain/delivery.ts`, `src/data/types.ts`, `src/views/project/ProjectView.tsx`,
  `src/views/project/SelectionGrid.tsx` (`lockedBy` en lugar de `locked`), `src/views/portfolio/PortfolioView.tsx`,
  `src/app/jobRunner.ts`.
- Tests: `src/domain/delivery.test.ts` (nuevo), `ProjectView.test.tsx`, `PortfolioView.test.tsx`,
  `src/app/deliveryMode.contract.test.tsx`; fixture `src/test/delivery-mode-dataset.json` regenerado por
  `sbom-security-orchestrator/scripts/e2e-delivery-mode.sh` con un repo por forja.
- Depende del change `add-gitlab-delivery-mode` de vulnerabilities-api.
