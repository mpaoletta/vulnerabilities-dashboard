## ADDED Requirements

### Requirement: Repositorio en modo GitHub de sólo lectura en Proyecto
Para un repositorio cuya fila del dataset trae `deliveryMode: "github"`, la vista `#/repo/:slug` SHALL mostrar los
mismos datos que para cualquier repositorio, pero sin el control «Re-ejecutar review», sin el botón «Ejecutar las 3
fases en secuencia» y sin las tarjetas de fases. La grilla MUST mostrar los hallazgos con sus checkboxes
deshabilitados y sin acciones masivas. La vista MUST mostrar un aviso de que el repositorio se gestiona desde
GitHub. El panel de Pull Requests MUST seguir visible. No MUST enviarse ninguna creación de job.

#### Scenario: Repo en modo GitHub
- **WHEN** se abre un repo con `deliveryMode: "github"` en un portfolio real con key `operate`
- **THEN** no hay ningún botón «Ejecutar…» ni «Re-ejecutar review», no está «Fases de remediación» y se ve el aviso «el repositorio se gestiona desde GitHub»

#### Scenario: Grilla bloqueada
- **WHEN** se hace click en un checkbox de la grilla de ese repo
- **THEN** la selección y la estimación no cambian

#### Scenario: Pull Requests
- **WHEN** ese repo tiene gates de PR
- **THEN** el panel de Pull Requests se muestra

#### Scenario: Otro repo del mismo portfolio
- **WHEN** se abre un repo sin `deliveryMode` del mismo dataset
- **THEN** conserva «Re-ejecutar review», «Ejecutar las 3 fases en secuencia», las fases y la grilla editable, y no muestra el aviso

### Requirement: Marca de modo GitHub en el Portfolio
La tabla del Portfolio SHALL mostrar la etiqueta «GitHub» junto al slug de cada repositorio con
`deliveryMode: "github"`, y sólo en ellos. La fila MUST seguir abriendo el repositorio y no MUST ofrecer acciones.

#### Scenario: Dos repos, uno en modo GitHub
- **WHEN** el dataset tiene un repo con `deliveryMode: "github"` y otro sin el campo
- **THEN** sólo la fila del primero tiene la etiqueta «GitHub»

#### Scenario: Demo
- **WHEN** se muestra el dataset de demo
- **THEN** ninguna fila tiene la etiqueta

### Requirement: La edición review no cambia
La edición `review` (build sólo lectura) SHALL comportarse igual que antes para todos los repositorios, y su bundle
no MUST incluir la UI de ejecución.

#### Scenario: Bundle review
- **WHEN** se corre `npm run build:review` y `npm run check:review-bundle`
- **THEN** la verificación pasa
