# TallerOS Web · Mesa de trabajo

Interfaz de evaluación para iniciar sesión, recibir un vehículo, buscar y consultar órdenes, registrar diagnósticos y avanzar una orden hasta la entrega. Incluye registro, activación, recuperación, cambio de contraseña, administración de usuarios y resolución de solicitudes de acceso. Incluye gestión de documentos privados, historial de auditoría, notificaciones, reportes, revisión climática y correo administrativo. Usa la API y la máquina de estados de TallerOS.

## Arranque local

Usa la versión marcada con la etiqueta `proyecto-final`. Prepara tu cuenta remitente y tu contraseña de aplicación siguiendo los [requisitos de Gmail](../README.md#arranque-con-gmail-y-activación-de-cuentas). Desde la raíz del repositorio:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-gmail.ps1
```

Abre la dirección **TallerOS Web** que imprime la terminal e inicia sesión con el Administrador que elegiste en el primer arranque. La dirección habitual es el [puerto 5173](http://127.0.0.1:5173). Si tienes dos copias abiertas, consulta la [tabla de puertos](../README.md#puertos-de-la-web-y-la-api) y usa la misma dirección web para ambos roles. La terminal mantiene activa la cola SMTP durante la sesión. Las cuentas de TallerOS usan su propia contraseña.

Para compilar ejecuta `npm --prefix frontend run build`. La salida queda en `frontend/dist`. Para comprobar esa compilación localmente usa `npm --prefix frontend run preview` y abre la URL que indique Vite.

## Prueba rápida

1. Entra a **Recepción**. En **Vehículo**, selecciona **Registrar un vehículo nuevo**. En **Cliente**, selecciona **Registrar un cliente nuevo**, completa nombre y teléfono ficticios y guárdalo. Registra placa, descripción y tipo. Escribe el motivo y confirma la recepción.
2. Abre **Consultar orden**. Vuelve a la mesa y busca la placa para comprobar que aparece como **Recibida**.
3. Abre la orden, registra un diagnóstico y márcala como diagnosticada. Confirma la autorización del cliente, inicia la reparación y confirma la entrega con ambas casillas. La orden se puede volver a localizar desde el filtro **Entregadas**.
4. Con un Estándar sin lectura, comprueba el aviso y **Solicitar acceso**. El Administrador puede resolver la solicitud en **Administración → Solicitudes**. El usuario puede volver a consultar con **Comprobar acceso**. Si recibe un vehículo antes de tener permiso, la confirmación de recepción funciona de todas formas.
5. Comprueba **Cerrar sesión**.

## Comprobaciones para el clon limpio

1. Verifica que la pantalla de acceso diga **Instancia Gmail**. Registra una cuenta, abre el enlace desde el correo real y comprueba que el Administrador y el Estándar usan la misma dirección web al probar permisos.
2. En **Recepción**, prueba una orden con vehículo guardado y otra con cliente y vehículo nuevos. Comprueba la placa, el cliente y el motivo en el resumen. En **Notificaciones**, el Administrador debe ver el nombre correcto en cada aviso nuevo de recepción.
3. En **Documentos**, comprueba la descripción y la visibilidad con ambos roles. En **Reportes**, prueba un período rápido, un período manual sin datos y un rango inválido.
4. En una orden **En reparación**, pulsa **Consultar clima**. Con una clave válida debe aparecer la observación. Con la integración deshabilitada debe aparecer el aviso y la entrega debe seguir permitida.

## Menú y expedientes plegables

| Prueba | Resultado esperado |
| --- | --- |
| En escritorio, oculta **Menú**, entra a **Mi cuenta** desde la barra superior y abre el menú de nuevo. | El contenido recupera el ancho de la barra lateral y la elección se conserva entre pantallas. |
| Busca una placa, aplica un filtro y selecciona su orden. Escribe un diagnóstico, pulsa **Ocultar expediente** y luego **Mostrar expediente**. | La lista recupera el ancho al ocultar el panel. La búsqueda y el filtro se mantienen. Al abrir el expediente aparecen la misma orden y el texto sin guardar. |
| Con un diagnóstico sin guardar, selecciona otra orden y cancela la confirmación de descarte. | Se mantiene la orden original con el borrador y la visibilidad que tenía. |
| A 390 px, abre **Menú**, recorre sus controles con Tab y pulsa Escape. Abre una orden y luego pulsa **Ocultar expediente**. Repite la apertura y el cierre del expediente a 768 px. | El menú móvil se cierra y devuelve el foco a su botón. El expediente ocupa el ancho útil y permite volver a la lista. |
| Como Administrador, abre el detalle de un usuario y de una solicitud. En la solicitud, escribe un motivo sin enviar y pliega el detalle. | La lista recupera el espacio y al mostrar la solicitud se recupera el motivo. |

## Acceso y administración

1. En **Crear cuenta**, usa una dirección que controles. Abre **Activa tu cuenta de TallerOS** en tu correo desde la computadora donde ejecutas TallerOS. Puedes seguir el enlace o pegarlo en **Activar cuenta**. Usa **Reenviar activación** si el enlace venció.
2. Entra como Estándar. En la Mesa de trabajo o en **Mi cuenta → Mis solicitudes**, solicita acceso a órdenes. En otra ventana o perfil, entra como Administrador, abre **Administración → Solicitudes**, elige la cuenta y aprueba o rechaza con motivo. El Estándar puede consultar el resultado y volver a la mesa.
3. En **Administración → Usuarios**, selecciona una cuenta para revisar su rol y estado. Confirma los cambios de rol, habilitación o restablecimiento. En caso de restablecimiento forzado, recibe el código en el correo de esa cuenta y úsalo en **Olvidé mi contraseña → Ya tengo un código**.
4. Desde **Mi cuenta**, cambia la contraseña y verifica que la interfaz pide iniciar sesión nuevamente.

## Documentos y auditoría

1. En **Documentos**, elige un archivo ficticio de hasta 10 MiB y selecciona **Subir archivo**. Búscalo por nombre y descárgalo. Como Estándar solo verás los archivos que subiste con tu cuenta. Un Administrador puede consultar los archivos del taller.
2. Pulsa **Eliminar** y confirma. El documento deja de aparecer en la lista y de estar disponible para descarga. El servidor conserva su registro y el historial del cambio.
3. Entra como Administrador y abre **Administración → Auditoría**. Filtra por **Documento**, por el usuario que realizó la acción y por el intervalo de fechas. Los filtros usan días UTC inclusivos. Abre los eventos de subida y eliminación para ver los valores anteriores y nuevos.
4. Para la comprobación de permisos, abre la ruta `/administracion/auditoria` con un Estándar. La interfaz muestra que el acceso está reservado a Administradores.

## Notificaciones, reportes y correo

1. En **Notificaciones**, abre la bandeja, marca un aviso como leído y prueba **Activar correo** o **Desactivar correo**. La pantalla confirma el cambio. Los avisos internos siguen disponibles y el servidor aplica la preferencia a eventos futuros.
2. En **Reportes**, consulta solicitudes y tiempos de entrega con un rango de días UTC. Prueba un rango con datos y otro sin resultados. El Administrador ve el total del taller y el Estándar ve el alcance de su cuenta.
3. Abre una orden **En reparación** y pulsa **Consultar clima**. Si no hay clave válida de WeatherAPI, la interfaz muestra el error controlado y mantiene disponible el flujo de la orden. La clave se configura únicamente en el entorno del backend.
4. En **Administración → Correo**, revisa la cola y sus intentos. El estado **Enviado** confirma la aceptación del mensaje por Gmail. El destinatario abre el mensaje en su propio buzón.

## Alcance de la entrega

La interfaz utiliza las 39 operaciones de producto. El endpoint de salud y los comandos administrativos del servidor son herramientas operativas. La sesión se mantiene en memoria y se pierde al recargar.
