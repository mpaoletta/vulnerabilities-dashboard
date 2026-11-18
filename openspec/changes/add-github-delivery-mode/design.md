## Context

El dashboard ya tiene un sólo lectura **global y de build** (`READONLY`, edición `review`). Hace falta lo mismo
**por repositorio y en runtime**, según `deliveryMode` de la fila del dataset.

## Goals / Non-Goals

**Goals:** ocultar toda acción de ejecución sobre un repo en modo GitHub y avisarlo, sin tocar los demás repos ni
la edición `review`.

**Non-Goals:** mostrar el estado del ciclo de GitHub (issues, PR de fixes); cambiar los gates de PR.

## Decisions

- **Un predicado único**, `isGithubManaged(row)` (`domain/delivery.ts`): sólo `'github'` es sólo lectura; cualquier
  otro valor o la ausencia del campo es un repo operable.
- **`READONLY || managed`** en `ProjectView`: `READONLY` sigue siendo una constante inlineada, así el bundle
  `review` sigue podando la UI de ejecución (lo verifica `check:review-bundle`).
- **Grilla bloqueada, no oculta** (`SelectionGrid locked`): checkboxes deshabilitados y sin acciones masivas; los
  hallazgos y la estimación del plan completo siguen a la vista. En la edición `review` la grilla sigue editable.
- **`PullRequestsPanel` visible**: es lectura y aprobación de gates, no remediación, y es justamente donde aparece
  el PR de fixes del ciclo.
- **Portfolio**: alcanza una etiqueta; la tabla no tiene acciones por fila, y «Sin review» la filtra la API.
- **Fixture real**: el test de contrato consume la respuesta de la API generada por la prueba entre componentes,
  no un JSON escrito a mano.

## Risks / Trade-offs

- [El dataset en memoria queda viejo si el repo cambia de modo] → la API responde 409 y el próximo reload lo corrige.
