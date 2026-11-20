## ADDED Requirements

### Requirement: Repositorio en modo GitLab de sólo lectura en Proyecto
Para un repositorio cuya fila del dataset trae `deliveryMode: "gitlab"`, la vista `#/repo/:slug` SHALL comportarse
igual que para uno en modo `github`: los mismos datos, sin «Re-ejecutar review», sin «Ejecutar las 3 fases en
secuencia» y sin las tarjetas de fases, con la grilla de lectura. El aviso MUST decir que el repositorio se gestiona
desde GitLab y nombrar el merge request y GitLab CI. No MUST enviarse ninguna creación de job.

#### Scenario: Repo en modo GitLab
- **WHEN** se abre un repo con `deliveryMode: "gitlab"` en un portfolio real con key `operate`
- **THEN** no hay ningún botón «Ejecutar…» ni «Re-ejecutar review», no está «Fases de remediación» y se ve el aviso «el repositorio se gestiona desde GitLab»

#### Scenario: Grilla bloqueada
- **WHEN** se mira la grilla de ese repo
- **THEN** sus checkboxes están deshabilitados y dice «selección gestionada desde GitLab»

#### Scenario: Otro repo del mismo portfolio
- **WHEN** se abre un repo sin `deliveryMode` del mismo dataset
- **THEN** conserva todos sus controles y no muestra el aviso

#### Scenario: Modo desconocido
- **WHEN** la fila trae un `deliveryMode` que no es `github` ni `gitlab`
- **THEN** el repo es operable, como uno sin el campo

### Requirement: Marca de modo GitLab en el Portfolio
La tabla del Portfolio SHALL mostrar la etiqueta «GitLab» junto al slug de cada repositorio con
`deliveryMode: "gitlab"`, y sólo en ellos; los de modo `github` conservan la etiqueta «GitHub».

#### Scenario: Un repo por forja y uno sin modo
- **WHEN** el dataset tiene un repo con `deliveryMode: "github"`, otro con `"gitlab"` y otro sin el campo
- **THEN** el primero tiene la etiqueta «GitHub», el segundo «GitLab» y el tercero ninguna
