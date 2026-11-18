## 1. Contrato

- [x] 1.1 `src/data/types.ts`: `FleetRepository.deliveryMode`; `src/domain/delivery.ts`: `isGithubManaged` y el mensaje
- [x] 1.2 `src/test/tenant-dataset.json`: `demo-api` en modo GitHub

## 2. Vistas

- [x] 2.1 `ProjectView`: sin `ReviewControls`, `RunAllButton` ni `PhaseCards`; aviso; `PullRequestsPanel` visible
- [x] 2.2 `SelectionGrid` `locked` y `TriCheckbox` `disabled`: grilla de lectura
- [x] 2.3 `PortfolioView`: etiqueta «GitHub»
- [x] 2.4 `jobRunner.blockReason`: motivo para repos en modo GitHub

## 3. Tests

- [x] 3.1 `ProjectView.test.tsx` y `PortfolioView.test.tsx`: repo en modo GitHub y repo normal en el mismo dataset
- [x] 3.2 `src/app/deliveryMode.contract.test.tsx` sobre `src/test/delivery-mode-dataset.json` (respuesta real de la API)
- [x] 3.3 `npm test`, `npm run lint`, `npm run build`, `npm run build:review`, `npm run check:review-bundle`
