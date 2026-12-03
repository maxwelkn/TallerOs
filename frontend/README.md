# TallerOS Web · Mesa de trabajo

Interfaz de evaluación para iniciar sesión, recibir un vehículo, buscar y consultar órdenes, registrar diagnósticos y avanzar una orden hasta la entrega. Incluye solicitud de acceso a órdenes para cuentas Estándar. Usa la API y la máquina de estados de TallerOS.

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
4. Con un Estándar sin lectura, comprueba el aviso y **Solicitar acceso**. El Administrador puede resolver la solicitud mediante la API documentada en el README principal. El usuario puede volver a consultar con **Comprobar acceso**. Si recibe un vehículo antes de tener permiso, la confirmación de recepción funciona de todas formas.
5. Reduce el ancho a 390 px. Comprueba la lista, el detalle y **Volver a las órdenes**. Usa Tab para recorrer los controles. Comprueba **Cerrar sesión**.

La sesión se mantiene en memoria y se pierde al recargar. Registro de cuentas, recuperación y administración siguen disponibles mediante la API. La interfaz de esta entrega se concentra en el flujo del taller. Los datos y contraseñas de demostración de Compose son para un entorno local aislado.
