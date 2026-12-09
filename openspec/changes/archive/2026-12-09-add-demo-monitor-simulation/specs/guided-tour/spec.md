## RENAMED Requirements

- FROM: `### Requirement: Guion de 21 pasos generado con los datos`
- TO: `### Requirement: Guion de 30 pasos generado con los datos`

## MODIFIED Requirements

### Requirement: Guion de 30 pasos generado con los datos
La guía SHALL implementar los pasos de `tourSteps()` del prototipo, más el acto «Monitoreo continuo»: actos 0–5,
30 pasos visibles más un paso de cierre que sólo aparece en kiosco (27 visibles en la edición review, que omite los
pasos de ejecución). El acto 5 va después del acto 4 y antes del paso de cierre, y sólo existe con la fuente demo:
con un portfolio conectado el guion no lo incluye. Los títulos y cuerpos MUST calcularse del dataset (totales, cantidad de lenguajes, repo con más
secretos, repo principal elegido con el puntaje de `pickDemoRepos()`, paquete del swap de nivel 3, paquete
bloqueante, builds rotos y peor baseline) y, en el acto 5, del monitor simulado (componentes distintos, paquete
protagonista y cantidad de repositorios afectados).

#### Scenario: Repo principal por puntaje
- **WHEN** se arma el guion
- **THEN** el repo principal es el de mayor puntaje según `pickDemoRepos()`: +4 por tipo B, +3 por residual, +2 por código, +2 por secretos, +3 por swap y +2 por bloqueante

#### Scenario: Acto 5 con datos del monitor
- **WHEN** se arma el guion con la fuente demo
- **THEN** el acto 5 nombra el paquete protagonista y la cantidad de repositorios que lo usan

#### Scenario: Portfolio conectado
- **WHEN** se arma el guion con `meta.source = 'database'`
- **THEN** no hay pasos del acto 5

## ADDED Requirements

### Requirement: Acto «Monitoreo continuo»
El acto 5 SHALL tener 9 pasos, en este orden:
1. Placa: el review es una foto y el portfolio sigue expuesto después. Diagrama review → inventario → SBOM del
   portfolio → motores → alertas.
2. Portfolio, foco en la sección del monitor: cantidad de repositorios, componentes distintos y frecuencia de las
   pasadas. Etapa `base`.
3. Placa «Qué sale del entorno»: el SBOM del portfolio no tiene nombres de repositorios, Trivy compara contra una
   base local, a `api.osv.dev` sólo van purl y versión, y los paquetes internos se excluyen.
4. Portfolio, foco en la columna de alertas: pasada rápida, CVE nuevo en el paquete protagonista. Etapa `new-cve`.
5. Portfolio, foco en la búsqueda de paquetes con el paquete protagonista ya buscado: versiones en uso y
   repositorios afectados.
6. Vista de un repositorio afectado, foco en el panel de alertas. Menciona que en repositorios en modo GitHub o
   GitLab el monitor abre un issue.
7. Mismo foco: el CVE entra al catálogo CISA KEV y la alerta pasa a urgente. Etapa `kev`.
8. Mismo foco: «Re-ejecutar review» simulado cierra la alerta, porque el CVE pasa a ser parte del review. Etapa
   `reviewed`.
9. Placa: el monitor detecta y avisa, no corrige. Ninguna alerta dispara una corrección automática, porque la
   primera versión que corrige un CVE es código recién publicado.

Ningún paso MUST mostrar ni mencionar un webhook o Slack.

#### Scenario: Orden del acto
- **WHEN** se arma el guion
- **THEN** los pasos del acto 5 aparecen después de los del acto 4 y antes del paso de cierre

### Requirement: Los pasos fijan la etapa del monitor simulado
Cada paso del acto 5 SHALL declarar la etapa del monitor simulado que necesita, y la guía MUST fijarla al entrar
al paso, tanto al avanzar como al retroceder. El paso de la búsqueda de paquetes MUST cargar el paquete
protagonista en el buscador y ejecutar la búsqueda. El paso de cierre por review MUST operar el «Re-ejecutar
review» simulado del repositorio del paso 6.

#### Scenario: Retroceder desde la escalada
- **GIVEN** la guía en el paso de la escalada KEV
- **WHEN** se presiona ←
- **THEN** el monitor vuelve a la etapa `new-cve` y la alerta deja de ser urgente

### Requirement: Reset del monitor por vuelta y al salir
El monitor simulado SHALL volver al estado base cuando la guía arranca, cuando el kiosco empieza una vuelta nueva
y cuando se sale de la guía.

#### Scenario: Loop del kiosco
- **GIVEN** el kiosco terminando el paso de cierre con el monitor en la etapa `reviewed`
- **WHEN** vuelve al primer paso
- **THEN** el monitor está en el estado base, con sólo las alertas de fondo
