# guided-tour Specification

## Purpose

Guía interactiva manual y modo demo kiosco.

## Requirements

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

### Requirement: Modo manual (Ver guía)
«Ver guía» SHALL arrancar la guía pausada. Se navega con ← / → y con los controles, y se sale con
Escape o «Salir». En este modo, el paso de cierre MUST omitirse: avanzar desde el último paso
visible cierra la guía.

#### Scenario: Navegación con teclado
- **GIVEN** la guía manual en el paso 3
- **WHEN** se presiona →
- **THEN** la guía pasa al paso 4
- **WHEN** se presiona Escape
- **THEN** la guía se cierra y se restauran los listeners

### Requirement: Modo demo kiosco
«Modo demo» (o el hash `#/tour`) SHALL arrancar la guía en autoplay con loop. Cada paso dura
`step.seconds / 2`. En este modo:
- La tipografía de la guía se agranda (~1,35×): burbuja de 560px, títulos de placa de 64px, cuerpo de 26px.
- El cursor se oculta tras 5 s sin movimiento.
- Un click o tecla fuera del diálogo pausa la guía, que se reanuda sola a los 45 s. Las interacciones
  de los primeros 1,5 s después de arrancar se ignoran.

#### Scenario: Pausa por interacción
- **GIVEN** el kiosco corriendo desde hace más de 1,5 s
- **WHEN** se hace click fuera de la burbuja
- **THEN** la guía se pausa
- **WHEN** pasan 45 s sin interacción
- **THEN** la guía se reanuda sola

#### Scenario: Loop
- **WHEN** el kiosco termina el paso de cierre
- **THEN** vuelve al primer paso

### Requirement: Capas de spotlight, placa, burbuja y barra
La guía SHALL renderizar capas `position: fixed`:
- **Spotlight** (z 900): `box-shadow: 0 0 0 9999px rgba(2,2,2,.72)`, outline rojo de 2px con offset de
  2px, radio 6px y transición de .4s, que se desactiva con `prefers-reduced-motion`. Padding por
  defecto de 8px; su alto se recorta con `clip` y nunca sale del viewport.
- **Placa** (z 940) para los pasos conceptuales: overlay `rgba(2,2,2,.9)`, eyebrow rojo, título,
  red rule de 96×3px, cuerpo y un diagrama opcional de nodos unidos por →.
- **Burbuja** (z 950): `border-top: 3px solid red`, `box-shadow: 0 18px 50px rgba(2,2,2,.45)` y
  `role="dialog"` con `aria-live="polite"`. Muestra eyebrow «Acto n · … · paso x de N», título, cuerpo
  y controles ‹ Anterior · Pausar/Reanudar · Siguiente › (con anillo de progreso del paso) · Salir.
- **Barra de progreso** inferior (z 960): 4px, o 6px en kiosco.

La burbuja MUST ubicarse debajo, arriba, a la derecha o a la izquierda del foco, en ese orden de
preferencia, siguiendo el algoritmo de `tourMeasure()`. Si no entra en ningún lado, se recorta el foco
para no taparlo.

#### Scenario: Sin espacio abajo
- **GIVEN** un target en el borde inferior del viewport
- **THEN** la burbuja se ubica arriba del spotlight sin superponerse

### Requirement: Los pasos operan la UI real
Cada paso SHALL poder navegar a su ruta, cambiar de tab, expandir grupos (`expand`) y aplicar «Solo
Critical + High» (`selectCritical`) sobre el estado real de la app. El spotlight MUST volver a medirse
con resize, scroll y en cada tick de 200 ms. Si el target (`[data-tour="…"]`) no aparece después de 10
intentos cada 150 ms, el paso se saltea.

#### Scenario: Paso del grupo residual
- **WHEN** la guía llega al paso «Lo que no tiene arreglo»
- **THEN** la app está en `#/repo/{principal}`, tab Dependencias, con el grupo Residual expandido y el spotlight sobre él

#### Scenario: Target ausente
- **GIVEN** un paso cuyo target no existe en el DOM
- **WHEN** pasan 10 reintentos
- **THEN** la guía avanza al paso siguiente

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
