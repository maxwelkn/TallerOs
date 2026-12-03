# TallerOS Web · Mesa de trabajo

Interfaz de evaluación para iniciar sesión, recibir un vehículo, buscar y consultar órdenes, registrar diagnósticos y avanzar una orden hasta la entrega. Incluye registro, activación, recuperación, cambio de contraseña, administración de usuarios y resolución de solicitudes de acceso. Incluye gestión de documentos privados, historial de auditoría, notificaciones, reportes, revisión climática y correo administrativo. Usa la API y la máquina de estados de TallerOS.

## Arranque local

Selecciona la rama de revisión `feature/pulido-ux-ui`. Necesitas Docker Desktop activo y Node.js 22.12 o posterior compatible con Vite. Desde la raíz, en una copia de evaluación nueva:

```powershell
Copy-Item .env.example .env
docker compose up --build -d --wait
npm --prefix frontend ci
npm --prefix frontend run dev
```

Abre [TallerOS](http://127.0.0.1:5173) e inicia sesión con el Administrador ficticio definido en `.env.example`. La API se consulta mediante el proxy local de Vite en `http://127.0.0.1:5000`. Si la API de evaluación está en otro puerto, define `$env:TALLEROS_API_URL` con su origen antes de iniciar Vite. Si ya tienes una instalación, usa su configuración de desarrollo y sus cuentas autorizadas.

Para compilar ejecuta `npm --prefix frontend run build`. La salida queda en `frontend/dist`. Para comprobar esa compilación localmente usa `npm --prefix frontend run preview` y abre la URL que indique Vite.

## Prueba rápida

1. Entra a **Recepción**. En **Vehículo**, selecciona **Registrar un vehículo nuevo**. En **Cliente**, selecciona **Registrar un cliente nuevo**, completa nombre y teléfono ficticios y guárdalo. Registra placa, descripción y tipo. Escribe el motivo y confirma la recepción.
2. Abre **Consultar orden**. Vuelve a la mesa y busca la placa para comprobar que aparece como **Recibida**.
3. Abre la orden, registra un diagnóstico y márcala como diagnosticada. Confirma la autorización del cliente, inicia la reparación y confirma la entrega con ambas casillas. La orden se puede volver a localizar desde el filtro **Entregadas**.
4. Con un Estándar sin lectura, comprueba el aviso y **Solicitar acceso**. El Administrador puede resolver la solicitud en **Administración → Solicitudes**. El usuario puede volver a consultar con **Comprobar acceso**. Si recibe un vehículo antes de tener permiso, la confirmación de recepción funciona de todas formas.
5. Comprueba **Cerrar sesión**.

## Menú y expedientes plegables

| Prueba | Resultado esperado |
| --- | --- |
| En escritorio, oculta **Menú**, entra a **Mi cuenta** desde la barra superior y abre el menú de nuevo. | El contenido recupera el ancho de la barra lateral y la elección se conserva entre pantallas. |
| Busca una placa, aplica un filtro y selecciona su orden. Escribe un diagnóstico, pulsa **Ocultar expediente** y luego **Mostrar expediente**. | La lista recupera el ancho al ocultar el panel. La búsqueda y el filtro se mantienen. Al abrir el expediente aparecen la misma orden y el texto sin guardar. |
| Con un diagnóstico sin guardar, selecciona otra orden y cancela la confirmación de descarte. | Se mantiene la orden original con el borrador y la visibilidad que tenía. |
| A 390 px, abre **Menú**, recorre sus controles con Tab y pulsa Escape. Abre una orden y luego pulsa **Ocultar expediente**. Repite la apertura y el cierre del expediente a 768 px. | El menú móvil se cierra y devuelve el foco a su botón. El expediente ocupa el ancho útil y permite volver a la lista. |
| Como Administrador, abre el detalle de un usuario y de una solicitud. En la solicitud, escribe un motivo sin enviar y pliega el detalle. | La lista recupera el espacio y al mostrar la solicitud se recupera el motivo. |

## Acceso y administración

1. En **Crear cuenta**, registra una cuenta ficticia. Desde otra terminal ejecuta `docker compose run --rm --no-deps app send-mail` y consulta el mensaje por el [buzón de demostración](../README.md#correo-local-y-activación). Abre el enlace original del correo o pégalo en **Activar cuenta**. Si solicitas otro enlace, procesa la cola de nuevo.
2. Entra como Estándar. En la Mesa de trabajo o en **Mi cuenta → Mis solicitudes**, solicita acceso a órdenes. En otra ventana o perfil, entra como Administrador, abre **Administración → Solicitudes**, elige la cuenta y aprueba o rechaza con motivo. El Estándar puede consultar el resultado y volver a la mesa.
3. En **Administración → Usuarios**, selecciona una cuenta para revisar su rol y estado. Confirma los cambios de rol, habilitación o restablecimiento. En caso de restablecimiento forzado, procesa la cola y usa el código en **Olvidé mi contraseña → Ya tengo un código**.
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
4. En **Administración → Correo**, revisa los mensajes y sus intentos en **Cola de envío**. Después de ejecutar `docker compose run --rm --no-deps app send-mail`, usa **Buzón de demostración** para listar y abrir el texto de un mensaje en Mailpit. El buzón funciona con `DEMO_MODE=true`.

## Alcance de la entrega

La interfaz utiliza las 39 operaciones de producto y las dos del buzón de demostración. El endpoint de salud, la puesta en marcha de Compose y los comandos administrativos del servidor se mantienen como herramientas operativas.

La sesión se mantiene en memoria y se pierde al recargar. `send-mail` procesa los correos encolados. Los datos de ejemplo de Compose son para un entorno local aislado.
