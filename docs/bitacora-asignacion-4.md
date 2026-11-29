# Bitácora de delegación — Asignación 4

**Sesión del 29 de noviembre de 2026 · TallerOs**

## Petición y respuesta del agente

La solicitud fue completar la rúbrica del historial de auditoría, preparar la bitácora con evidencia y dejar enlazadas las guías para estudiar después. Durante la sesión pedí verificar si se trabajaba después de la Asignación 3 y confirmé el orden: «hazle merge antes de empezar el codihgo y continua hasta termianr siguiendo la rua de evaluavcion y ayudandome con la bitacora».

El agente verificó que la etiqueta `asignacion-3` terminaba en `b5e718c`, que todavía estaba fuera de `main`. Integró esa entrega en el merge [`3045096`](https://github.com/maxwelkn/TallerOs/commit/3045096c721127bf65116b967f58dc49a6ef5207) y actualizó desde ahí la rama de la Asignación 4. Después implementó el registro de cambios con SQLite, una consulta de Administrador y pruebas. Esta bitácora identifica la revisión y las comprobaciones que ejecutó el agente durante el trabajo delegado.

## Errores detectados y correcciones

| Qué hizo el agente | Cómo se detectó | Corrección y resultado |
| --- | --- | --- |
| Preparó la prueba de inmutabilidad con un catálogo de rutas mínimo, pero dejó sin registrar `AuditService` e `ICurrentActor` en el montaje de la prueba. | La ejecución dirigida falló en `RF_AUD_06_EndpointCatalogContainsOnlyTheReadOperationWithoutStartingAHost`. ASP.NET Core reportó `Body was inferred but the method does not allow inferred body parameters`. Pasaron 20 casos y falló ese caso. | El agente registró ambos servicios en el montaje con un lector que falla si se lo invoca. La prueba ahora inspecciona la ruta y verifica que solo se expone `GET`, sin iniciar un servidor. La suite terminó con 481 casos aprobados. El caso se conserva en [el commit de pruebas](https://github.com/maxwelkn/TallerOs/commit/3d3c823). |
| La primera función de PowerShell del README reenviaba directamente la salida de `Invoke-RestMethod`. El verificador la contó como un objeto contenedor. | La demostración terminó con `Filas inesperadas: 1`. Una segunda consulta, enumerando el arreglo devuelto, mostró diez filas y los filtros esperados. | El agente guardó la respuesta en una variable y emitió sus elementos de forma explícita. Repetir los bloques del README permite contar y filtrar cada fila desde PowerShell. |

## Evidencia de la rúbrica

| Criterio | Resultado observado | Cómo repetirlo |
| --- | --- | --- |
| RF-AUD-01 a 05 | La demostración produjo diez filas. Las solicitudes quedaron `Applied` y `Rejected`, el documento pasó por `Available` y `Deleted`, la segunda cuenta cambió de rol y de estado dos veces, y se distinguieron el restablecimiento propio, el forzado y su finalización. Las pruebas verificaron actor, acción, entidad, identificador, fecha UTC, antes y después. La prueba del restablecimiento propio también comprobó que ni la contraseña, el código ni sus hashes aparecieran en el registro. | Ejecutar [Auditoría](../README.md#auditoría) y revisar `AuditEventTests`. |
| RF-AUD-06 y 07, RD-06, RD-07 y RD-11 | La demostración devolvió 10 filas totales, 6 por actor Administrador, 2 por entidad Documento, 10 por fecha y 2 al combinar filtros de la primera cuenta y Documento. Las llamadas directas devolvieron 401 sin sesión, 403 al Estándar y 400 con fecha inválida. Se comprobó el último tick del día UTC. Las pruebas HTTP intentaron escribir en el historial y confirmaron que la fila se conservó completa. | Ejecutar los filtros del README y las pruebas `AuditEventTests` y `AuditHttpTests`. |
| RD-03, RD-09 y RD-12 | Los eventos se guardan en la misma unidad de persistencia que su cambio. Al simular el fallo de la inserción se conservaron la solicitud pendiente, la cuenta activa y el almacén sin documento nuevo. Tras `docker compose down` y `up`, las diez filas conservaron sus IDs y valores. También se comprobó que las migraciones conservan un documento previo y permiten consumir un código vigente anterior al historial. | Ejecutar [Pruebas](../README.md#pruebas), revisar los casos sin servidor en `AuditEventTests` y repetir la recreación de Compose con el mismo proyecto. |

## Paralelo con un commit real

El registro proviene de la demostración con cuentas ficticias. El commit es [`a89ef9190cb6b305f0fe1d131c175153e14d5c11`](https://github.com/maxwelkn/TallerOs/commit/a89ef9190cb6b305f0fe1d131c175153e14d5c11). Para inspeccionarlo, ejecuta `git show a89ef91`.

| Campo del registro de TallerOs | Ejemplo observado | Correspondencia en Git |
| --- | --- | --- |
| `actorId` | `3a290f6e-fe80-472c-a403-4041472b9078` | Autor del commit, registrado en Git como Maxwel Kenen Sael Soriano. En TallerOs es el identificador de la sesión Administrador que efectuó el cambio. |
| `action` | `RoleChanged` | El mensaje `feat(audit): record core changes` explica el propósito del commit. En TallerOs la acción pertenece a un conjunto definido por la aplicación. |
| `entity` | `UserAccount` | Las rutas afectadas se ven en el diff. Por ejemplo, este commit agrega la política de lectura en `src/TallerOs.Api/Access/AccessAuthorization.cs`. |
| `entityId` | `8a84ec7a-a938-4b7f-82fb-6f4210d7726d` | Git ubica el cambio por las rutas y líneas del diff. El ID de entidad identifica la cuenta afectada en TallerOs. |
| `id` | `e4255ca2-c36c-407b-bfda-837449b1a8b2` | El SHA identifica el commit completo. El ID de auditoría identifica una operación individual. |
| `occurredUtc` | `2026-11-29T12:07:04.0901754Z` | Fecha de autor del commit `2026-11-29T08:07:36-04:00` (12:07:36 UTC). Git también conserva su fecha de confirmación. |
| `before` | `Standard` | Equivale al lado anterior del diff. En la política anterior todavía no figuraba `GET /api/admin/audit`. |
| `after` | `Administrator` | Equivale al lado nuevo del diff. La línea añadida reserva `GET /api/admin/audit` al Administrador. El valor de TallerOs describe el rol almacenado de esa cuenta. |
| `resetOrigin` | `null`, el caso fue un cambio de rol | El origen de recuperación es un dato de TallerOs. Git conserva referencias a commits padres y una instantánea del árbol de archivos. |

El registro permite seguir qué cambió en una cuenta concreta. El commit permite reconstruir la revisión de código, que abarca componentes, migraciones y reglas de autorización.
