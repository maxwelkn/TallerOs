# TallerOS Web · Mesa de trabajo

Interfaz de evaluación para iniciar sesión, recibir un vehículo, buscar y consultar órdenes, registrar diagnósticos y avanzar una orden hasta la entrega. Incluye registro, activación, recuperación, cambio de contraseña, administración de usuarios y resolución de solicitudes de acceso. Incluye gestión de documentos privados e historial de auditoría. Usa la API y la máquina de estados de TallerOS.

## Arranque local

Requisitos. Docker Desktop activo y Node.js 22.12 o posterior compatible con Vite. Desde la raíz, en una copia de evaluación nueva:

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
5. Reduce el ancho a 390 px. Comprueba la lista, el detalle y **Volver a las órdenes**. Usa Tab para recorrer los controles. Comprueba **Cerrar sesión**.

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

La sesión se mantiene en memoria y se pierde al recargar. `send-mail` procesa los correos encolados. Los datos de ejemplo de Compose son para un entorno local aislado.
