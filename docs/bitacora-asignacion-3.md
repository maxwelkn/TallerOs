# Bitácora de delegación de la Asignación 3

La revisión toma como punto de partida `practica-5` (`4262693`). El contexto y los criterios originales quedaron registrados en `de8fec2`. Los tres hallazgos se comprobaron con cuentas ficticias, bases SQLite aisladas y, donde correspondía, peticiones a la API en loopback. El encargo de la sesión fue evaluar primero la entrega y después implementar el plan aprobado. Las correcciones de esta bitácora fueron delegadas al agente.

## H01 · Notificación sin administradores elegibles · Baja

**Qué se pidió.** En RF-NOT-01 y RF-NOT-03 se definió que los administradores activos y confirmados deben recibir un aviso al crearse una solicitud válida o recibirse una orden válida. La prueba original partía de dos administradores elegibles y otro deshabilitado.

**Qué entregó el agente.** Desde `2f5a5f1`, si la consulta devuelve cero destinatarios, el publicador termina sin preparar avisos ni correos. En la auditoría se deshabilitaron los administradores en una base de demostración y se enviaron simultáneamente dos solicitudes de `WorkOrders.Read` con dos cuentas Estándar. Ambas peticiones devolvieron 201, se guardaron dos solicitudes y quedaron cero avisos y cero correos. La prueba sobre el padre del arreglo encontró cero advertencias.

**Por qué pasó.** El criterio comprobaba quién recibe avisos cuando hay administradores disponibles. Con cero destinatarios, la operación quedaba correctamente persistida, pero nadie podía distinguir en los registros operativos entre ese escenario y una revisión que solo contara avisos.

**Corrección.** El encargo aprobado fue comprobar el caso sin administradores y conservar la operación válida. El agente agregó una advertencia de nivel `Warning` al consultar destinatarios administrativos y obtener cero elegibles. El mensaje evita correos, identificadores y datos del evento. El caso con un administrador elegible sigue encontrando su destinatario sin emitir la advertencia. Commit `a909014`.

**Qué cambió al delegar.** El [criterio H01](criterios-notificaciones-reportes.md#ajustes-de-aceptación-de-la-asignación-3) fija el resultado de negocio, los dos canales y la señal operativa esperada para cero destinatarios.

## H02 · Reportes que cargaban historial fuera del rango · Media

**Qué se pidió.** RF-REP-03 y RF-REP-05 pedían agregados reales y filtros por días UTC inclusivos, con respuesta vacía si el rango carecía de datos. RF-REP-04 delimitaba los registros visibles por cuenta.

**Qué entregó el agente.** En `b294998`, los adaptadores aplicaban el alcance por cuenta. El servicio filtraba por fecha después de materializar las filas. En el reporte de permisos se sembraron 100 solicitudes del 1 de noviembre de 2026 y se consultó solo el día 2. La API devolvió 200 con cero grupos y el adaptador leyó 100 filas. En la regresión, un interceptor confirmó que ninguna de las dos consultas enviaba los límites de fecha a SQLite.

**Por qué pasó.** La revisión verificaba el JSON, los límites y el aislamiento de los resultados. Ese resultado podía ser correcto aunque ambos adaptadores transfirieran más filas de las necesarias. El criterio carecía de una comprobación del filtro en la consulta de origen.

**Corrección.** El encargo aprobado fue aplicar el rango antes de leer los registros y conservar el significado de los extremos en UTC. El agente pasó el rango validado a ambos adaptadores y aplicó sus límites mediante parámetros SQL. La consulta obtiene el día UTC del instante almacenado y conserva su desplazamiento al hacer la conversión. Se descartan las fracciones después de conservar los segundos, para evitar que SQLite redondee al día siguiente. La aplicación mantiene las agrupaciones y los filtros de autorización. Commit `4b67568`.

**Qué cambió al delegar.** El [criterio H02](criterios-notificaciones-reportes.md#ajustes-de-aceptación-de-la-asignación-3) pide comprobar tanto los parámetros SQL como el agregado, con fechas fuera del rango y un caso en el extremo UTC.

## H03 · Destinatario vacío interrumpía el lote SMTP · Media

**Qué se pidió.** RF-NOT-09 a RF-NOT-11 pedían un procesador independiente, reintentos acotados y resultados visibles en la cola. RD-07 y RD-08 cubren el tratamiento controlado de datos inválidos y errores.

**Qué entregó el agente.** En `0377fa6`, el procesador reconocía `FormatException` al construir el mensaje. Con una fila que tenía destinatario vacío seguida de otra fila, `SendPending` arrojó `ArgumentException`. Al volver a leer SQLite, la primera seguía pendiente con un intento, y la segunda seguía pendiente con cero intentos. Con solo espacios, la prueba observó que el primer correo quedaba pendiente con un intento.

**Por qué pasó.** El criterio original simulaba una caída del servidor SMTP con destinatarios válidos. Ese caso ejercitaba errores de transporte. Un dato inválido en una fila anterior del lote requiere una comprobación adicional de que el procesador continúa con las filas siguientes.

**Corrección.** El encargo aprobado fue aislar la fila inválida, conservar su estado e intentar la siguiente en la misma ejecución. El agente validó el destinatario vacío o de solo espacios antes de construir el mensaje SMTP, guardó el error genérico y marcó la fila como fallida al primer intento. El correo válido siguiente se procesa. Los errores temporales de transporte conservan el máximo de tres intentos. Commit `37a6147`.

**Qué cambió al delegar.** El [criterio H03](criterios-notificaciones-reportes.md#ajustes-de-aceptación-de-la-asignación-3) exige una cola mixta y comprueba el estado de la primera fila y el intento de la segunda.

## Verificación de las correcciones

| Hallazgo | Commit anterior | Prueba | Resultado en el punto anterior | Resultado en Asignación 3 |
| --- | --- | --- | --- | --- |
| H01 | `4262693` | `Assignment3NotificationTests` | Falla porque la lista de advertencias está vacía. | Pasa. Emite una advertencia con cero elegibles. |
| H02 | `a909014` | `Assignment3ReportTests` | Falla porque ambas consultas reciben cero parámetros de fecha. | Pasa. Ambas reciben los límites y los agregados respetan el cambio de día UTC. |
| H03 | `4b67568` | `Assignment3MailTests` | Falla para vacío por `ArgumentException` y para espacios porque sigue pendiente. | Pasan ambos casos. La fila inválida queda fallida y la siguiente se intenta. |

Desde la raíz de un clon, `dotnet test TallerOs.slnx` ejecuta toda la suite. Para aislar una regresión, ejecutar `dotnet test tests/TallerOs.IntegrationTests/TallerOs.IntegrationTests.csproj --filter FullyQualifiedName~Assignment3NotificationTests` y sustituir el nombre por la clase correspondiente en la tabla. Para comprobar la versión anterior, desde un clon de evaluación usar `git switch --detach <commit-anterior>` y `git restore --source=<commit-corrección> -- tests/TallerOs.IntegrationTests/<clase>.cs`. Ejecutar el mismo filtro sobre esa copia.

La comprobación funcional del motor distingue sesión ausente y rol insuficiente, conserva la bandeja por cuenta, el límite de reintentos y el cálculo del reporte en UTC. En los casos provocados, una solicitud con permiso vacío devolvió 400, una fecha fuera del dominio devolvió 400 y un rango válido sin datos devolvió una lista vacía. Los endpoints de las tres piezas entregan los resultados de sus servicios. Los reportes reciben proyecciones a través de contratos de aplicación, con el conocimiento del taller en su adaptador. La composición de la API y el contexto SQLite modelan también el taller. La configuración SMTP consume variables de entorno y los ejemplos usan solo valores de demostración.

La compilación de la solución resultó en cero errores y advertencias. El comando de pruebas del README ejecutó 457 casos, 232 unitarios y 225 de integración. Los 457 pasaron.

## Revisión acumulada en contenedor

Se arrancó la aplicación con Docker Compose y la configuración de ejemplo. La comprobación acumulada ejecutó 197 aserciones con Mailpit y aprobó los seis frentes.

1. Registro, envío por cola, activación y acceso con la cuenta ficticia.
2. Inicio y cierre de sesión, con rechazo de una ruta administrativa para el rol Estándar y rechazo del token revocado.
3. Recuperación por correo y acceso con la contraseña nueva.
4. Creación, aprobación y rechazo de solicitudes, con respuesta 409 al repetir una resolución.
5. Recepción y diagnóstico de orden, con rechazo de la transición directa de `Received` a `InRepair`.
6. Documento descargable con el mismo ID y SHA-256 tras `docker compose down` sin `-v` y un nuevo arranque. La orden de prueba también se conservó.

La misma revisión comprobó el aislamiento de notificaciones y reportes, la preferencia de correo, la caída de Mailpit con tres intentos y una sola entrega al ejecutar dos procesadores simultáneos. La inspección de 38 referencias y 285 blobs del historial encontró cero archivos de entorno reales y cero coincidencias según los patrones de credenciales revisados.
