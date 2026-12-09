## ADDED Requirements

### Requirement: Monitoreo en el Portfolio de la demo
Con la fuente demo, el Portfolio SHALL mostrar la sección del estado del monitor, la columna «Alertas», el filtro
«Con alertas» y la búsqueda de paquetes, con los mismos componentes y reglas que con un portfolio conectado,
alimentados por el monitor simulado. La sección del monitor MUST incluir los controles manuales de la demo
(«Simular CVE nuevo», «Marcar como explotado (KEV)», «Restablecer»).

#### Scenario: Columna de alertas en la demo
- **GIVEN** la fuente demo en el estado base
- **WHEN** se muestra el Portfolio
- **THEN** la tabla tiene la columna «Alertas» con las alertas de fondo

#### Scenario: Búsqueda de paquetes en la demo
- **GIVEN** la fuente demo
- **WHEN** se busca `follow-redirects`
- **THEN** se listan sus versiones en uso con los repositorios que las tienen, sin pedidos de red

#### Scenario: La tabla sigue al monitor
- **GIVEN** la fuente demo en el estado base
- **WHEN** el monitor simulado pasa a la etapa `new-cve`
- **THEN** la columna «Alertas» se actualiza sin recargar el dataset

### Requirement: Marcadores de la guía del monitoreo
El Portfolio SHALL exponer los `data-tour` `monitor` (sección del estado del monitor), `col-alerts` (encabezado de
la columna de alertas) y `package-search` (búsqueda de paquetes).

#### Scenario: Targets del acto 5
- **WHEN** se renderiza el Portfolio con la fuente demo
- **THEN** existen `[data-tour="monitor"]`, `[data-tour="col-alerts"]` y `[data-tour="package-search"]`
