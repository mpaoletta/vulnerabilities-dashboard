## ADDED Requirements

### Requirement: Panel de alertas en la demo
Con la fuente demo, la vista de un repositorio SHALL mostrar el panel de alertas cuando el monitor simulado tiene
alertas abiertas para ese repositorio, con los mismos contenidos que con un portfolio conectado. El panel MUST
ofrecer «Re-ejecutar review», que ejecuta la re-ejecución simulada. Sin alertas abiertas, el panel no se muestra.

#### Scenario: Repositorio afectado
- **GIVEN** la fuente demo en la etapa `new-cve`
- **WHEN** se abre un repositorio que tiene el paquete protagonista
- **THEN** el panel de alertas lista la alerta `DEMO-2026-0001` y ofrece «Re-ejecutar review»

#### Scenario: Repositorio sin alertas
- **GIVEN** la fuente demo en el estado base
- **WHEN** se abre un repositorio sin alertas de fondo
- **THEN** el panel de alertas no se muestra

#### Scenario: El panel sigue al monitor
- **GIVEN** la vista de un repositorio afectado en la etapa `new-cve`
- **WHEN** el monitor simulado pasa a la etapa `kev`
- **THEN** la alerta se muestra como urgente sin recargar la vista

### Requirement: Marcador de la guía del panel de alertas
La vista SHALL exponer el `data-tour` `alerts` en el panel de alertas.

#### Scenario: Target del panel
- **WHEN** se renderiza el panel de alertas
- **THEN** tiene `data-tour="alerts"`
