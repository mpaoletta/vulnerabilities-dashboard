## Context

`add-portfolio-cve-monitoring` (archivado el 2026-11-24 en el repo raíz) sumó al dashboard las vistas del monitor:
`MonitorSection`, la columna y el filtro de alertas del Portfolio, `PackageSearch` y `AlertsPanel`. Hoy todas
dependen de un portfolio conectado:

- `src/data/monitor.ts` sólo habla con la API (`getMonitorStatus`, `getAlerts`, `searchComponents`). Cada función
  recibe una `Connection`.
- `useMonitorStatus(connection)` devuelve `null` sin conexión. `PortfolioView` pasa `real = null` en la demo.
  `ProjectView` monta `AlertsPanel` sólo con `meta.source === 'database' && connection`.
- `PackageSearch` y `AlertsPanel` reciben la `Connection` como prop y piden los datos ellos mismos.

El dataset de demo (`GET /dataset`, 70 repos anonimizados) no trae inventario. Sí trae `plan.levels[].updates[]`
con `package`, `currentVersion` y `dependencyType`. De ahí sale un inventario plausible: `follow-redirects` y
`lodash` aparecen en 21 repositorios, `uuid` en 20 y `qs` en 19.

Precedente: `src/app/phaseRunner.ts` ya elige entre un runner real (portfolio conectado) y uno simulado (demo,
10 ticks de 420 ms). Este change aplica el mismo patrón a la fuente del monitor.

La guía (`src/tour/steps.ts` y `useTourEngine.ts`) define pasos con acciones declarativas (`route`, `tab`,
`expand`, `selectCritical`) que el motor aplica al entrar a cada paso. La edición review (`READONLY`) omite los
pasos marcados `execution`.

## Goals / Non-Goals

**Goals:**

- Mostrar en la demo, sin red ni backend, el ciclo completo del monitoreo: estado del monitor, CVE nuevo, fan-out a
  los repositorios, búsqueda de paquetes, escalada KEV y cierre por review.
- Reutilizar los componentes existentes sin bifurcarlos para la demo.
- Mantener el acceso a datos del monitor detrás de un único módulo (`src/data/monitor.ts`).
- Estado reproducible: el mismo dataset y la misma etapa producen siempre la misma pantalla.

**Non-Goals:**

- No hay webhook, mensaje de Slack ni otra notificación simulada.
- No hay issues de forja simulados: los repositorios de la demo no están en modo GitHub ni GitLab. La guía los
  menciona en el texto.
- La re-ejecución simulada no cambia el dataset: el CVE ficticio no aparece en el plan del repositorio.
- No cambia la API ni el dataset de demo.
- No cambia el comportamiento con un portfolio conectado.

## Decisions

### D1. Una interfaz `MonitorSource`, con implementación real y simulada

`src/data/monitor.ts` expone:

```ts
interface MonitorSource {
  status(): Promise<MonitorStatus>
  alerts(slug: string): Promise<MonitorAlert[]>
  search(q: string): Promise<InventoryComponent[]>
  /** Avisa cuando cambian los datos sin recargar el dataset (sólo la simulada lo usa). */
  subscribe(listener: () => void): () => void
  /** Presente sólo en la demo: etapa, eventos y re-review simulado. */
  demo?: DemoMonitorControls
}
```

- `apiMonitorSource(connection)` envuelve las funciones actuales. Su `subscribe` no avisa nunca.
- `demoMonitorSource(dataset)` vive en `src/data/demoMonitor.ts`.
- Un hook `useMonitorSource()` elige la fuente: la API con `meta.source === 'database'` y conexión, la simulada con
  la fuente demo. `MonitorSection`, `PackageSearch`, `AlertsPanel` y `useMonitorStatus` reciben la fuente en vez de
  la `Connection`.
- **Por qué**: cumple la regla de acceso a datos detrás de un único módulo, y los componentes no saben si están en
  la demo. Es el mismo criterio que `phaseRunner.ts`.
- **Alternativa descartada, interceptar `fetch` en la demo con un mock de la API**: obliga a reproducir URLs y
  códigos HTTP, y no da una forma limpia de avisar cambios de etapa.
- **Alternativa descartada, exponer endpoints de demo en la API**: es una foto estática. No muestra el momento en
  que aparece el CVE, y es justo lo que la demo tiene que mostrar.

### D2. La simulación es una función pura de (dataset, etapa)

`demoMonitor.ts` separa:

- `buildInventory(dataset)` → componentes (`purl`, nombre, versión, ecosistema) y el índice componente →
  repositorios. Es determinista y se memoriza por dataset.
- `snapshot(inventory, stage, now)` → `{ status, alertsBySlug }`. Es una función pura.
- Un store mínimo en memoria con la etapa actual (`base` | `new-cve` | `kev` | `reviewed`), el repositorio
  revisado (para `reviewed`) y los listeners.

Fijar una etapa reemplaza el estado completo. Por eso es idempotente, sirve hacia adelante y hacia atrás (lo
necesita la guía con ←) y el reset es trivial.

- `purl`: `pkg:<ecosistema>/<nombre>@<versión>`. El ecosistema sale de `update.ecosystem`, o del lenguaje del repo
  si falta (TypeScript → `npm`, Java/Kotlin → `maven`, Go → `golang`, Swift → `swift`). El nombre `@scope/x` se
  codifica `%40scope/x`, como en la API.
- `now` se inyecta para los tests. En la app se toma al fijar la etapa, así la pasada rápida dice «hace instantes».

### D3. Datos ficticios con forma real

- Id del CVE protagonista: `DEMO-2026-0001`. Alertas de fondo: `DEMO-2026-01xx`. Ninguna tiene alias ni URL.
  Título genérico («Redirección abierta en …», «Consumo excesivo de memoria en …»).
- Paquete protagonista: el componente con más repositorios. Desempata el nombre en orden alfabético. Con el dataset
  actual es `follow-redirects`. Todas sus versiones en uso quedan afectadas, y `fixedVersion` es el patch siguiente
  a la mayor versión en uso.
- Alertas de fondo: 4, en repositorios y paquetes elegidos en forma determinista. El criterio es el primer
  componente de cada uno de los 4 repositorios con más componentes, sin repetir paquete y sin el protagonista.
  Severidades `HIGH`, `MEDIUM`, `MEDIUM` y `HIGH`, `openedAt` entre 3 y 12 días antes y `sources: ['trivy',
  'osv-scanner']`.
- El estado del monitor: `intervalSeconds = 86400`, la última pasada completa a las 03:00 del día y la pasada rápida
  en la última hora, así que `stale = false`. `repositoriesWithoutInventory` es 0: 26 repos de la demo no tienen
  actualizaciones en su plan, pero eso quiere decir que no tienen dependencias vulnerables, no que les falte el
  inventario. Contarlos mostraría un aviso falso.

### D4. Las alertas se encienden de a una

Al pasar a `new-cve`, el store publica la etapa de inmediato, pero el estado expuesto a la tabla revela las
alertas del CVE en tandas, con un intervalo de 2000 ms / N repositorios (mínimo 40 ms). Lo resuelve un
`revealed: number` interno que la función `snapshot` respeta. Con `prefers-reduced-motion`, `revealed = N` en el
acto.

- **Por qué en la fuente y no en la tabla**: así la tabla, el contador del estado y el filtro «Con alertas» siguen
  el mismo número, sin lógica de demo en `PortfolioView`.

### D5. Re-review simulado dentro de `AlertsPanel`

`DemoMonitorControls.rereview(slug)` devuelve una promesa que dura unos 2,5 s (6 ticks de 420 ms, como el runner de
fases) y al terminar fija `reviewed` para ese slug. En la demo, `AlertsPanel` recibe como `action` un botón que la
usa y muestra «Ejecutando review… N%». No pide la confirmación `REREVIEW_CONFIRM`: en la demo no hay selección ni
correcciones que perder.

- En la edición review (`READONLY`), el botón no se muestra y el paso 8 de la guía lleva `execution: true`, así que
  se omite.

### D6. Pasos de la guía con etapa declarativa

`TourStep` suma:

- `monitor?: Stage`: la etapa que el paso necesita. `useTourEngine` la fija al entrar al paso.
- `packageSearch?: string`: el texto que se carga y se busca en `PackageSearch`. Se pide al monitor simulado
  (`requestSearch`), que `PackageSearch` ya escucha por `subscribe`. No pasa por el store de la app: es un dato
  sólo de la demo y no hace falta sumar una acción al reducer.
- `rereview?: true`: dispara el re-review simulado del repo de la ruta. Si la guía vuelve a este paso con la etapa
  ya en `reviewed`, no hace nada.

`act` pasa a `0 | 1 | 2 | 3 | 4 | 5` y `ACTS` suma `'Acto 5 · el monitoreo'`. El repo del acto 5 es el repo afectado
con más componentes, desempatado por slug, no el repo principal de `pickDemoRepos()`: este puede no tener el
paquete protagonista.

- **Reset**: el motor fija `base` al arrancar la guía, al empezar cada vuelta del kiosco y al salir. Si se sale a
  mitad del acto 5, la demo no queda con alertas urgentes.
- Los pasos 1 a 7 y 9 no llevan `execution`: en la edición review el acto queda con 8 pasos.
- El acto 5 sólo se arma con la fuente demo. Con un portfolio conectado el monitor es real y la guía no lo opera.

### D7. Ubicación de los controles manuales

Los controles van en el pie de `MonitorSection`, en un renglón con estilo secundario y la etiqueta «Demo», para que
no se confundan con funciones del producto. Un solo botón avanza (`Simular CVE nuevo` → `Marcar como explotado
(KEV)` → deshabilitado) y otro restablece.

## Test strategy

- **`demoMonitor.test.ts` (unidad)**:
  - Inventario: determinismo, conteo de componentes distintos, `direct` según `dependencyType`, omisión de updates
    sin `currentVersion`.
  - Protagonista: `follow-redirects` con el dataset de test, y el desempate.
  - Cada etapa: conteos de `openAlerts` y `urgentAlerts`, `lastFastScan`, ida y vuelta (`kev` → `new-cve`),
    `reviewed` sólo cierra el repo indicado.
  - Invariantes de los ids: todos con prefijo `DEMO-`, sin alias y sin URL.
- **Contrato**: las claves de un `MonitorStatus` y de una `MonitorAlert` simulados son iguales a las de
  `src/test/monitor-status.json` y `src/test/monitor-alerts.json`. Si la API suma un campo, el test falla.
- **Vistas (Testing Library)**, en `PortfolioView.test.tsx` y `ProjectView.test.tsx` con la fuente demo:
  - El estado base muestra la columna de alertas, y no hay `fetch` a `monitor/*` ni a `inventory/*`.
  - «Simular CVE nuevo» actualiza la tabla (con timers falsos para la animación).
  - El panel de alertas aparece en un repo afectado. El re-review simulado lo vacía.
  - Con un portfolio conectado no aparecen los controles de la demo. Los tests existentes del monitor real siguen
    pasando sin cambios de comportamiento.
- **Guía (`steps.test.ts`)**: actos 0–5 en orden, 30 pasos visibles en la edición completa, 27 en la edición review
  (los 2 pasos de ejecución que ya se omitían más el paso 8 del acto 5). Cada paso del acto 5 declara su etapa. Un test del motor verifica que retroceder
  restablece la etapa y que el loop del kiosco vuelve a `base`.

## Risks / Trade-offs

- [La simulación diverge del contrato real cuando la API cambie] → Test de contrato contra los fixtures del
  monitor real. Los tipos son los mismos de `src/data/types.ts`.
- [Alguien toma `DEMO-2026-0001` por un CVE real] → El prefijo `DEMO-`, la ausencia de alias y de enlace al aviso.
  La fuente de la app ya dice «Fuente: demo» en el header.
- [El dataset de demo cambia y el protagonista deja de ser `follow-redirects`] → El protagonista se calcula, no se
  fija. Los textos de la guía lo leen del monitor simulado.
- [El re-review simulado cierra la alerta pero el plan no muestra el CVE] → Es una limitación aceptada (Non-Goals).
  La guía dice que el CVE «pasa a ser parte del review», sin mostrar el plan.
- [Refactor de props de `PackageSearch` y `AlertsPanel` (de `Connection` a `MonitorSource`) con riesgo de regresión
  en el modo conectado] → Los tests existentes del modo conectado deben pasar sin cambios de aserciones, sólo de
  setup.
- [Animación con timers dentro de la fuente: fugas si se desmonta la app] → El store cancela su timer al fijar otra
  etapa y al hacer reset.

- [Los tests que renderizan la app completa quedan cerca del timeout de 5 s cuando la suite corre en paralelo: la
  demo ahora pinta la columna de alertas, la sección del monitor y la búsqueda] → `testTimeout: 15000` en
  `vite.config.ts`. Por separado tardan entre 1,5 y 2,8 s.

## Migration Plan

Es sólo frontend y no tiene datos persistentes. Rollback: revertir el change. La demo vuelve a no mostrar
alertas.

## Open Questions

1. ¿Los textos de los pasos 1, 3 y 9 se validan con el área comercial antes de cerrar el copy? Hoy salen del
   diseño de `add-portfolio-cve-monitoring` (D2, D6 y D16).
2. ¿Se muestra en la placa del paso 3 el tamaño real medido (1.523 componentes distintos en 38 s) o sólo el
   componente simulado? Recomendación: sólo datos de la demo, para no mezclar fuentes.
