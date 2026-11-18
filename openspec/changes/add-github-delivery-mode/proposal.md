## Why

Un repositorio en modo de entrega GitHub (su ciclo review → fixes → PR lo dispara un push en GitHub Actions) no lo
toma ningún worker: un review o una remediación lanzados desde el dashboard quedarían en cola para siempre, y la
API ahora los rechaza con 409. El dashboard tiene que mostrar esos repos igual, pero en sólo lectura.

## What Changes

- Contrato: `FleetRepository.deliveryMode` (opcional; `'github'` = gestionado desde GitHub).
- Vista Proyecto de un repo en modo GitHub: sin `ReviewControls`, `RunAllButton` ni `PhaseCards`; la grilla se lee
  pero no arma una selección; aviso visible de que se gestiona desde GitHub. `PullRequestsPanel` sigue visible.
- Portfolio: etiqueta «GitHub» en la fila de esos repos.
- `jobRunner.blockReason` devuelve el motivo para esos repos (defensa además del ocultamiento).
- La edición `review` y los repos que no están en modo GitHub no cambian.

## Capabilities

### New Capabilities
- `github-managed-repositories`: sólo lectura por repositorio, en runtime, para los repos en modo de entrega GitHub.

### Modified Capabilities

## Impact

- `src/data/types.ts`, `src/domain/delivery.ts` (nuevo), `src/views/project/ProjectView.tsx`,
  `src/views/project/SelectionGrid.tsx`, `src/components/TriCheckbox.tsx`, `src/views/portfolio/PortfolioView.tsx`,
  `src/app/jobRunner.ts`, estilos de ambas vistas.
- Tests: `ProjectView.test.tsx`, `PortfolioView.test.tsx`, `src/app/deliveryMode.contract.test.tsx`;
  fixtures `src/test/tenant-dataset.json` (`demo-api` en modo GitHub) y `src/test/delivery-mode-dataset.json`
  (respuesta real de la API, regenerada por `sbom-security-orchestrator/scripts/e2e-delivery-mode.sh`).
- Depende del change `add-github-delivery-mode` de vulnerabilities-api.
