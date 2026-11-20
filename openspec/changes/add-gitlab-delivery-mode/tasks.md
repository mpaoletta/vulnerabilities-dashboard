## 1. Contrato

- [x] 1.1 `src/domain/delivery.ts`: `managedForge` para `github` y `gitlab`; `src/data/types.ts`

## 2. Vistas

- [x] 2.1 `ProjectView`: aviso y textos según la forja; `SelectionGrid` `lockedBy`
- [x] 2.2 `PortfolioView`: etiqueta «GitHub» o «GitLab»
- [x] 2.3 `jobRunner.blockReason`: motivo para repos en modo GitLab

## 3. Tests

- [x] 3.1 `delivery.test.ts`, `ProjectView.test.tsx` y `PortfolioView.test.tsx` con un repo en modo GitLab
- [x] 3.2 `deliveryMode.contract.test.tsx` sobre la respuesta real de la API con un repo por forja
- [x] 3.3 `npm test`, `npm run lint`, `npm run build`, `npm run build:review`, `npm run check:review-bundle`
