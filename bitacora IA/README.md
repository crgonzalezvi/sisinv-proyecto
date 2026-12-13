# Bitácora de uso de IA

## 14/11/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 14/11/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Implementación del API Gateway y flujo de autenticación centralizada con JWT (ms-usuarios). |
| **Prompt utilizado (resumen)** | "Ayúdame a configurar el enrutamiento del api-gateway hacia los microservicios y validar el esquema de autenticación Bearer JWT desde ms-usuarios." |
| **Nivel de intervención humana** | Alto |
| **Resultado / aprendizaje** | Se estructuraron las rutas proxy en el Gateway y la validación de tokens. Se ajustaron los endpoints y respuestas JSON para trabajar con el usuario real de pruebas y se verificó el flujo de login en Thunder Client. |

## 15/11/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 15/11/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Integración de los microservicios de catálogo (ms-productos, ms-proveedores) y registro de inventario (ms-inventario). |
| **Prompt utilizado (resumen)** | "Apóyame en la validación de entradas en ms-inventario consultando ms-productos vía HTTP y el cálculo de stock actual por bodega." |
| **Nivel de intervención humana** | Medio |
| **Resultado / aprendizaje** | Se implementó la verificación remota de productos antes de registrar entradas (POST /api/inventario/entradas) manejando códigos 422, 502 y 503, y se validó el cálculo dinámico de stock mediante suma de movimientos. |

## 16/11/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 16/11/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Comunicación segura e idempotencia entre ms-ordenes y ms-inventario para recepciones de compra. |
| **Prompt utilizado (resumen)** | "Revisa el endpoint POST /api/inventario/recepciones para asegurar que solo acepte peticiones de ms-ordenes y evite recepciones duplicadas." |
| **Nivel de intervención humana** | Alto |
| **Resultado / aprendizaje** | Se aplicó validación mediante cabecera interna (X-Ordenes-Key con hash\_equals), transacciones en base de datos y control de duplicados por huella SHA-256 (409 Conflict), asegurando integridad en el ingreso de mercancía. |

## 18/11/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 18/11/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Contenerización multi-lenguaje (Laravel, Flask, Node.js) con Dockerfiles y orquestación en docker-compose.yml. |
| **Prompt utilizado (resumen)** | "Ayúdame a estructurar los Dockerfiles, docker-compose.yml, init.sql y .env.example para ejecutar SisInv en Windows y Ubuntu sin Kubernetes ni multi-stage builds." |
| **Nivel de intervención humana** | Alto |
| **Resultado / aprendizaje** | Se definieron los 6 contenedores de aplicación y el contenedor de MySQL con aprovisionamiento de bases de datos independientes (init.sql). Se aprendió a desacoplar credenciales mediante .env y garantizar portabilidad entre sistemas operativos. |

## 19/11/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 19/11/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Depuración de red interna en Docker y configuración de config/services.php en ms-inventario. |
| **Prompt utilizado (resumen)** | "En ms-inventario, ¿la variable MS\_PRODUCTOS\_URL dentro de docker-compose.yml debe apuntar a http\://ms-productos:8002 o a 127.0.0.1:8002?" |
| **Nivel de intervención humana** | Medio |
| **Resultado / aprendizaje** | Se detectó que faltaba inyectar MS\_PRODUCTOS\_URL en el servicio de inventario dentro de Docker Compose. Se comprendió la resolución DNS interna de la red sisinv-net frente al localhost aislado de cada contenedor. |

## 20/11/2026 · Miguel Ángel Ocampo

| Campo | Registro |
| --- | --- |
| **Fecha** | 20/11/2026 |
| **Integrante** | Miguel Ángel Ocampo |
| **Herramienta de IA** | Codex |
| **Tarea / actividad apoyada** | Implementación del microservicio de Inventario en Laravel. |
| **Prompt utilizado (resumen)** | Ayúdame a crear un servicio para registrar bodegas y entradas de mercancía, validar los productos y consultar el stock por bodega desde el API Gateway. |
| **Nivel de intervención humana** | Medio |
| **Resultado / aprendizaje** | Se implementó el registro de bodegas y entradas. Inventario consulta al servicio de Productos para comprobar que el producto existe y calcula el saldo sumando las entradas por producto y bodega. |

## 20/11/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 20/11/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Auditoría de alineación con la Entrega 2 e implementación del endpoint de Kardex en ms-inventario. |
| **Prompt utilizado (resumen)** | "Verifica en el documento de la Segunda Entrega si incluimos el Kardex y ayúdame a exponer GET .../kardex en routes/api.php e InventarioController.php." |
| **Nivel de intervención humana** | Alto |
| **Resultado / aprendizaje** | Se confirmó la entidad MOVIMIENTOS KARDEX en el MER de MS-INVENTARIOS. Se implementó el cálculo cronológico de tipo\_movimiento, cantidad\_delta, saldo\_posterior y saldo\_actual reutilizando la tabla entradas, validando el 200 OK vía API Gateway. |

## 21/11/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 21/11/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Diseño de la matriz de 15 pruebas de rendimiento y creación del script locustfile.py automatizado en PowerShell. |
| **Prompt utilizado (resumen)** | "Estructura las 15 pruebas de rendimiento (Carga, Estrés y Capacidad) en Locust sobre los 5 flujos clave de SisInv y automatiza la generación de reportes." |
| **Nivel de intervención humana** | Bajo |
| **Resultado / aprendizaje** | Se definieron 5 flujos (login, productos, stock, kardex, entradas) × 3 perfiles de concurrencia. Se parametrizó locustfile.py con credenciales y UUIDs reales y se ejecutó la batería en modo \--headless exportando CSV y HTML. |

## 22/11/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 22/11/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Diagnóstico de cuellos de botella en Locust (setup: login y WinError 10061), creación del Dashboard HTML y análisis preliminar. |
| **Prompt utilizado (resumen)** | "Analiza los fallos de setup: login y WinError 10061 en Locust, genera un dashboard visual a partir de los CSV y ayúdame a interpretar las anomalías de las pruebas de Carga." |
| **Nivel de intervención humana** | Alto |
| **Resultado / aprendizaje** | Se refactorizó locustfile.py para compartir un único JWT en @events.test\_start, se creó generar\_dashboard.py (Chart.js \+ semáforo) y se identificó que la cola residual de CAPACIDAD causó 401 en CARGA, documentando el techo de \~4 RPS del servidor monohilo de desarrollo y el costo de bcrypt en /login. |

## 20/11/2026 · Miguel Ángel Ocampo

| Campo | Registro |
| --- | --- |
| **Fecha** | 20/11/2026 |
| **Integrante** | Miguel Ángel Ocampo |
| **Herramienta de IA** | Codex |
| **Tarea / actividad apoyada** | Implementación del microservicio de Proveedores en Flask. |
| **Prompt utilizado (resumen)** | Ayúdame a crear un servicio para registrar, buscar, editar y dar de baja proveedores, con acceso desde el API Gateway. |
| **Nivel de intervención humana** | Medio |
| **Resultado / aprendizaje** | Se implementó la gestión de proveedores con SQLite, validación de identificaciones tributarias duplicadas y permisos de administrador para los cambios. La baja lógica conserva el registro del proveedor. |

## 21/11/2026 · Miguel Ángel Ocampo

| Campo | Registro |
| --- | --- |
| **Fecha** | 21/11/2026 |
| **Integrante** | Miguel Ángel Ocampo |
| **Herramienta de IA** | Codex |
| **Tarea / actividad apoyada** | Implementación de Órdenes de Compra en Express e integración con Inventario. |
| **Prompt utilizado (resumen)** | Ayúdame a crear y consultar órdenes de compra, y a recibirlas en una bodega sin duplicar el stock si se repite la solicitud. |
| **Nivel de intervención humana** | Medio |
| **Resultado / aprendizaje** | La orden pasa de `PENDIENTE` a `RECIBIDA` después de registrar la mercancía en Inventario. En una prueba, el stock pasó de 0 a 10 unidades y se mantuvo en 10 al repetir la recepción. |

## 23/11/2026 · Miguel Ángel Ocampo

| Campo | Registro |
| --- | --- |
| **Fecha** | 23/11/2026 |
| **Integrante** | Miguel Ángel Ocampo |
| **Herramienta de IA** | Codex |
| **Tarea / actividad apoyada** | Ampliación de las pruebas de rendimiento con Locust. |
| **Prompt utilizado (resumen)** | Revisa qué endpoints faltan en las pruebas de rendimiento y agrega escenarios para medirlos con 5, 20 y 40 usuarios simulados. |
| **Nivel de intervención humana** | Medio |
| **Resultado / aprendizaje** | Se agregaron escenarios para 12 endpoints y se prepararon 36 corridas. Las solicitudes de preparación de datos quedaron fuera de las métricas de cada operación. |

---

# Bitácora de uso de IA – Entrega N.° 4

| Campo | Detalle |
| --- | --- |
| **Proyecto** | Sistema de Gestión de Inventarios – SisInv |
| **Equipo / Integrantes** | Cristian Camilo González Villa y Miguel Ángel Ocampo Loaiza |
| **Entrega N.°** | 4 |
| **Periodo cubierto** | 08/12/2026 – 12/12/2026 |

## 08/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 08/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Auditoría de brechas frente a requisitos (`RF`/`RNF`) y corrección del listado de órdenes en `ms-ordenes`. |
| **Prompt utilizado (resumen)** | "Audita el estado actual de los microservicios de SisInv frente a los requisitos pendientes de la entrega final y ayúdame a corregir por qué las órdenes guardadas en SQLite no se listan desde la interfaz." |
| **Nivel de intervención humana** | Medio |
| **Resultado / aprendizaje** | Se usó como base la matriz de priorización de brechas y la estructura de `GET /api/ordenes` en `ms-ordenes/app.js`. Se ajustaron manualmente el mapeo en el API Gateway y el formato de respuesta JSON para la vista web. Se aprendió a contrastar siempre el contrato extremo a extremo (Gateway, microservicio y persistencia) antes de pasar a pruebas de interfaz. |

## 09/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 09/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Implementación de reportes gerenciales (`RF11`) en `ms-inventario` y exposición en `api-gateway`. |
| **Prompt utilizado (resumen)** | "Diseña e implementa los endpoints `/api/reportes/existencias`, `/api/reportes/valorizacion` y `/api/reportes/rotacion` en `ms-inventario` y protégelos mediante JWT en el API Gateway." |
| **Nivel de intervención humana** | Medio |
| **Resultado / aprendizaje** | Se implementó `ReporteController.php` con el cálculo de valorización y rotación por ventana de días. Se modificaron los filtros de consulta y los encabezados de autorización, validando respuestas `HTTP 200` directamente contra el Gateway. Se comprendió la ventaja de separar la lógica analítica de reportes del controlador transaccional del Kardex. |

## 10/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 10/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Patrones de resiliencia en `api-gateway` (`RNF17`) y logging estructurado en JSON con `X-Request-Id` (`RNF10`). |
| **Prompt utilizado (resumen)** | "Configura timeouts, reintentos para operaciones idempotentes, Circuit Breaker y `GET /api/health` en `api-gateway`, y estandariza logs JSON con trazabilidad `X-Request-Id` en los 6 servicios." |
| **Nivel de intervención humana** | Alto |
| **Resultado / aprendizaje** | Se adoptó el middleware de propagación de `X-Request-Id` y el esquema común de logs para Laravel, Flask y Node.js. Se modificó el almacenamiento del Circuit Breaker para usar `Cache::store('file')` y se calibraron los tiempos (`GATEWAY_TIMEOUT`, `GATEWAY_CB_THRESHOLD`) probando cortes de red en contenedores. Se aprendió a rastrear peticiones distribuidas entre lenguajes distintos mediante un identificador de correlación único. |

## 11/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 11/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Modularización del frontend en React, panel gerencial (`RF14`), flujos de inventario y RBAC visual. |
| **Prompt utilizado (resumen)** | "Modulariza el frontend de SisInv en vistas separadas (Resumen, Catálogo, Proveedores, Inventario/Traslados, Órdenes y Usuarios), integra alertas, recuperación de contraseña y ocultamiento de acciones según `rol_id`." |
| **Nivel de intervención humana** | Alto |
| **Resultado / aprendizaje** | Se utilizó la separación propuesta en 6 componentes bajo `frontend/src/components/`. Se ajustaron manualmente los estados de sesión, las rutas hacia el Gateway y las validaciones con cuentas de Administrador (`rol_id=1`) y Operador (`rol_id=2`). Se reafirmó que el RBAC visual mejora la experiencia de usuario, pero la seguridad real depende del rechazo `403 Forbidden` en los microservicios. |

## 12/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 12/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Filtros de catálogo contra backend (`RF12`), aislamiento real de usuarios MySQL (`RNF02`) y documentación de escalabilidad (`RNF05`). |
| **Prompt utilizado (resumen)** | "Conecta `CatalogoView.jsx` a los filtros reales de `GET /api/productos` (texto, categoría, proveedor y estado), reemplaza el usuario `root` de MySQL por usuarios dedicados por base de datos en Docker y Kubernetes, y documenta la limitación de réplicas de SQLite." |
| **Nivel de intervención humana** | Alto |
| **Resultado / aprendizaje** | Se integró el script `init-users.sh` y la nota técnica de `RNF05` en `README.md`. Se modificaron `CatalogoView.jsx` (con *debounce* y recarga controlada), `docker-compose.yml`, `.env.example` y los manifiestos `k8s/` para inyectar contraseñas desde `sisinv-secrets` sin versionar `.env`, verificando en `mysql-0` que `usr_usuarios` accede a `db_usuarios` y recibe `ERROR 1044 (Access denied)` sobre `db_productos`. Se aplicó el principio de mínimo privilegio en persistencia por microservicio. |

## 12/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 12/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Despliegue real en Minikube (`RNF04`), depuración de imágenes/containerd, validación de HPA (`RNF05`), *self-healing* y datos de prueba E2E. |
| **Prompt utilizado (resumen)** | "Guíame en el despliegue limpio de los manifiestos en Minikube, diagnostica los fallos de BuildKit y `ErrImageNeverPull`, y genera un script efímero vía API Gateway para poblar datos realistas y probar el sistema completo." |
| **Nivel de intervención humana** | Alto |
| **Resultado / aprendizaje** | Se emplearon los comandos de inspección (`kubectl describe pod`, `rollout status`) y la estructura del script Python en memoria para cargar categorías, proveedores, productos, bodegas, movimientos, alertas, traslados y órdenes. Se resolvieron manualmente la incompatibilidad de `minikube docker-env` con `containerd` (usando Docker local + `minikube image load`) y el error tipográfico en las etiquetas de imagen (`usuariosatest`/`inventarioatest` a `:latest`), comprobando 8/8 pods `1/1 Running`, migración `2026_12_12_000000_recepciones_parciales` aplicada, métricas reales en los 3 HPA con `metrics-server` y recuperación automática de `ms-ordenes` conservando datos en su PVC. |

---

# Bitácora de uso de IA – Entrega N.° 4

| Campo | Detalle |
| --- | --- |
| **Proyecto** | Sistema de Gestión de Inventarios – SisInv |
| **Equipo / Integrantes** | Cristian Camilo González Villa y Miguel Ángel Ocampo Loaiza |
| **Entrega N.°** | 4 |
| **Periodo cubierto** | 08/12/2026 – 12/12/2026 |

## 08/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 08/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Auditoría integral de brechas frente a requisitos (`RF`/`RNF`) y corrección del listado de órdenes en `ms-ordenes` (`RF06`). |
| **Prompt utilizado (resumen)** | "Audita el estado actual de los 6 microservicios de SisInv frente a la matriz de requisitos funcionales y no funcionales de la Entrega 4, prioriza los pendientes críticos y diagnostica por qué las órdenes persistidas en SQLite no aparecen listadas en la interfaz web." |
| **Nivel de intervención humana** | Medio |
| **Resultado / aprendizaje** | **Usado tal cual:** matriz de priorización de brechas y estructura base del endpoint `GET /api/ordenes` en `ms-ordenes/app.js`. **Modificado / validado:** se ajustaron manualmente el enrutamiento en `api-gateway` y el formato del arreglo JSON devuelto para que el frontend renderizara las órdenes y sus detalles sin errores de lectura. **Aprendizaje:** auditar el contrato de punta a punta (interfaz, API Gateway, microservicio y motor de BD) evita asumir que un módulo está completo solo porque la inserción (`POST`) responde correctamente. |

## 09/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 09/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Diseño e implementación de reportes gerenciales (`RF11`) en `ms-inventario` y exposición segura en `api-gateway`. |
| **Prompt utilizado (resumen)** | "Diseña e implementa en `ms-inventario` (`ReporteController.php`) los endpoints `/api/reportes/existencias`, `/api/reportes/valorizacion` y `/api/reportes/rotacion` con parámetros de periodo y protégelos con autenticación JWT a través del API Gateway." |
| **Nivel de intervención humana** | Medio |
| **Resultado / aprendizaje** | **Usado tal cual:** estructura de `ReporteController.php` y consultas agregadas para consolidar existencias por bodega, cálculo de valorización y rotación por ventana de días (`?dias=30`). **Modificado / validado:** se refinaron los cruces de datos con el catálogo de `ms-productos`, el manejo de parámetros opcionales y las rutas protegidas en `api-gateway`, validando respuestas `HTTP 200` y totales reales mediante peticiones HTTP directas. **Aprendizaje:** aislar la capa analítica de reportes en un controlador independiente evita sobrecargar la lógica transaccional del Kardex y facilita su evolución y pruebas. |

## 10/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 10/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Implementación de patrones de resiliencia (`RNF17`) y endpoint de salud (`GET /api/health`) en `api-gateway`. |
| **Prompt utilizado (resumen)** | "Configura en `GatewayController.php` timeouts de conexión y respuesta, reintentos solo para métodos idempotentes, un Circuit Breaker configurable por variables de entorno y un endpoint `GET /api/health` que exponga el estado de cada microservicio." |
| **Nivel de intervención humana** | Alto |
| **Resultado / aprendizaje** | **Usado tal cual:** flujo de apertura/semi-apertura del Circuit Breaker y estructura del reporte en `GET /api/health`. **Modificado / validado:** se sustituyó el almacenamiento en memoria/caché por defecto por `Cache::store('file')` para persistir contadores entre peticiones HTTP dentro del contenedor sin requerir Redis, y se parametrizaron `GATEWAY_TIMEOUT`, `GATEWAY_CONNECT_TIMEOUT`, `GATEWAY_RETRIES`, `GATEWAY_CB_THRESHOLD` y `GATEWAY_CB_COOLDOWN`, probando la caída controlada de un servicio aguas abajo. **Aprendizaje:** limitar reintentos a operaciones idempotentes previene duplicidad de entradas o recepciones, y el Circuit Breaker evita bloqueos en cascada en el Gateway. |

## 10/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 10/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Estandarización de logging estructurado en JSON y trazabilidad distribuida con `X-Request-Id` (`RNF10`). |
| **Prompt utilizado (resumen)** | "Ayúdame a implementar un middleware en `api-gateway` que genere o propague el encabezado `X-Request-Id` y homologa el formato de logs JSON hacia `stderr`/`stdout` en los servicios de Laravel, Flask y Node.js para rastrear peticiones de extremo a extremo." |
| **Nivel de intervención humana** | Medio |
| **Resultado / aprendizaje** | **Usado tal cual:** estructura de `RequestLoggingMiddleware.php` y campos estándar de bitácora (`timestamp`, `service`, `request_id`, `method`, `path`, `status`, `duration_ms`). **Modificado / validado:** se ajustó la configuración de `LOG_CHANNEL=stderr` en los contenedores Laravel y la propagación explícita de cabeceras hacia `ms-productos`, `ms-proveedores`, `ms-inventario` y `ms-ordenes`, verificando con `grep <request-id>` sobre los logs de los contenedores que una sola petición quedara correlacionada en toda la cadena. **Aprendizaje:** en arquitecturas políglotas, un identificador de correlación propagado por cabecera es indispensable para depurar errores entre servicios escritos en distintos lenguajes. |

## 11/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 11/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Modularización del frontend en React, flujos operativos de inventario (`RF09`, `RF10`, `RF14`, `RF15`) y RBAC visual por rol. |
| **Prompt utilizado (resumen)** | "Refactoriza el frontend monolítico en vistas modulares dentro de `frontend/src/components/` (Resumen gerencial, Catálogo y categorías, Proveedores, Inventario/Traslados/Alertas/Kardex, Órdenes y Usuarios/Recuperación de contraseña) ocultando acciones administrativas cuando el usuario autenticado sea Operador (`rol_id=2`)." |
| **Nivel de intervención humana** | Alto |
| **Resultado / aprendizaje** | **Usado tal cual:** separación en 6 componentes de vista, manejo centralizado de errores/notificaciones y tarjetas KPI de resumen. **Modificado / validado:** se ajustaron manualmente las llamadas contra `frontend/src/api.js`, los flujos de traslados (`PENDIENTE` → `EN_TRANSITO` → `CONFIRMADO`), ajustes, devoluciones y el renderizado condicional por `isAdmin` (`rol_id === 1`), probando sesiones simultáneas con Administrador y Operador. **Aprendizaje:** modularizar el frontend reduce el acoplamiento al integrar ramas del equipo, y el control visual por rol complementa —sin reemplazar— la validación estricta `403 Forbidden` del backend. |

## 12/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 12/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Búsqueda y filtrado de catálogo contra backend (`RF12`) en `CatalogoView.jsx` y documentación de escalabilidad (`RNF05`) en `README.md`. |
| **Prompt utilizado (resumen)** | "Revisa los cambios tras el `git pull` del equipo, conecta `frontend/src/components/CatalogoView.jsx` a los filtros reales de `GET /api/productos` (`q`, `categoria_id`, `proveedor_id`, `activo`) en lugar del filtrado local en navegador, y redacta la nota técnica de limitación de escalabilidad de SQLite en `README.md`." |
| **Nivel de intervención humana** | Medio |
| **Resultado / aprendizaje** | **Usado tal cual:** redacción de la sección *Escalabilidad y limitación conocida (RNF05)* en `README.md` justificando por qué `ms-proveedores` y `ms-ordenes` se mantienen en 1 réplica (`ReadWriteOnce` y bloqueo de escritura a nivel de archivo en SQLite). **Modificado / validado:** se implementó en `CatalogoView.jsx` el envío de parámetros de consulta con *debounce* de 250 ms, filtro de estado (`Activos` / `Dados de baja` / `Todos`), limpieza de filtros y recarga consistente tras crear, editar o dar de baja productos. **Aprendizaje:** consultar al backend permite aprovechar la resolución recursiva de subcategorías (`ids_con_descendientes`) implementada en `ms-productos/app.py` y garantiza consistencia al crecer el inventario. |

## 12/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 12/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Aislamiento real de bases de datos MySQL por microservicio (`RNF02`) con manejo seguro de secretos en Docker Compose y Kubernetes. |
| **Prompt utilizado (resumen)** | "Reemplaza el usuario compartido `root` en `ms-usuarios`, `ms-productos` y `ms-inventario` por usuarios MySQL dedicados (`usr_usuarios`, `usr_productos`, `usr_inventario`) con privilegios exclusivos sobre su base de datos, sin guardar contraseñas en el repositorio Git." |
| **Nivel de intervención humana** | Alto |
| **Resultado / aprendizaje** | **Usado tal cual:** script `init-users.sh` con sentencias `CREATE USER` / `GRANT ALL PRIVILEGES ON db_*.*` y actualización de variables en `.env.example`. **Modificado / validado:** se adaptaron `docker-compose.yml`, `k8s/00-sisinv-config.yaml`, `k8s/01-mysql.yaml` (inyectando `defaultMode: 0755` al `ConfigMap` `mysql-initdb` y leyendo las 3 claves desde `sisinv-secrets`), y los manifiestos `02`, `03` y `05`. Se auditó `git diff --cached` antes del commit `d285a5b` para asegurar que `.env` permaneciera ignorado y se ejecutó prueba directa en `mysql-0`, confirmando que `usr_usuarios` lista tablas de `db_usuarios` y recibe `ERROR 1044 (42000): Access denied` al intentar consultar `db_productos`. **Aprendizaje:** el aislamiento lógico real en un servidor MySQL compartido exige aplicar el principio de mínimo privilegio por esquema y desacoplar completamente las credenciales mediante `Secrets`. |

## 12/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 12/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Despliegue limpio en Kubernetes/Minikube (`RNF04`), depuración de `containerd`/imágenes y activación de `metrics-server` para HPA (`RNF05`). |
| **Prompt utilizado (resumen)** | "Guía el despliegue limpio de los manifiestos actualizados (StatefulSet de MySQL, PVCs, Secrets y HPA) en Minikube, diagnostica el fallo de BuildKit al usar `minikube docker-env` y el estado `ErrImageNeverPull` en `ms-usuarios` y `ms-inventario`." |
| **Nivel de intervención humana** | Alto |
| **Resultado / aprendizaje** | **Usado tal cual:** comandos de verificación de despliegue (`kubectl rollout status`, `kubectl describe pod`, `minikube addons enable metrics-server`). **Modificado / validado:** se identificó que Minikube v1.39 ejecutaba el runtime `containerd` (incompatible con BuildKit bajo `docker-env`), por lo que se revirtió con `eval $(minikube docker-env -u)`, se compilaron las 7 imágenes localmente con `docker compose build` y se cargaron al nodo con `minikube image load`. Además, al inspeccionar los eventos de los pods se detectó y corrigió un error tipográfico en las etiquetas de imagen de `k8s/02-ms-usuarios.yaml` y `k8s/05-ms-inventario.yaml` (`usuariosatest` / `inventarioatest` → `:latest`), logrando 8/8 pods en `1/1 Running`, 3 PVCs en `Bound` y métricas reales en los 3 HPA (`api-gateway 4%/70%`, `ms-inventario 4%/70%`, `ms-productos 2%/70%`). **Aprendizaje:** con `imagePullPolicy: Never` y `containerd`, el flujo de carga local de imágenes y la exactitud de los tags YAML son determinantes para el arranque del clúster. |

## 12/12/2026 · Cristian Camilo González Villa

| Campo | Registro |
| --- | --- |
| **Fecha** | 12/12/2026 |
| **Integrante** | Cristian Camilo González Villa |
| **Herramienta de IA** | Gemini |
| **Tarea / actividad apoyada** | Validación integral en clúster: migraciones `RF06`, carga efímera de datos realistas E2E y prueba de autocuración (*self-healing*) con persistencia. |
| **Prompt utilizado (resumen)** | "Verifica que la migración de recepciones parciales haya corrido en `ms-inventario`, genera un script Python efímero (sin crear archivos basura en el repositorio) que inyecte datos realistas vía API Gateway para validar todos los módulos, y guía la prueba de *self-healing* en Kubernetes." |
| **Nivel de intervención humana** | Alto |
| **Resultado / aprendizaje** | **Usado tal cual:** script Python ejecutado por entrada estándar contra `http://192.168.49.2:30800` para poblar 1 operador RBAC, 5 categorías jerárquicas, 3 proveedores, 9 productos (1 dado de baja lógica), 3 bodegas, entradas, salidas, ajuste físico, devolución, alertas de stock bajo, 1 quiebre de stock, traslados en los 3 estados y 3 órdenes de compra (1 recibida y 2 pendientes). **Modificado / validado:** se ejecutó `php artisan migrate:status` confirmando `2026_12_12_000000_recepciones_parciales` como `[1] Ran`, se creó el administrador con `usuarios:crear-admin`, se comprobó el resumen generado por `/api/reportes/existencias` y `/api/reportes/rotacion`, y se eliminó manualmente el pod de `ms-ordenes` (`kubectl delete pod -n sisinv -l app=ms-ordenes`), verificando su recreación automática y la conservación íntegra de los datos en el volumen `ordenes-pvc`. **Aprendizaje:** poblar el sistema a través del propio API Gateway valida de forma simultánea autenticación JWT, reglas de negocio entre microservicios y persistencia real en volúmenes Kubernetes. |

## Balance crítico del uso de IA – Entrega N.° 4

* **Aportes donde la IA aceleró el desarrollo:** estructuración de manifiestos Kubernetes, generación de *boilerplate* de reportes y middlewares de correlación (`X-Request-Id`), modularización de componentes React y creación de scripts efímeros de población de datos para pruebas integrales.
* **Decisiones y controles asumidos por el equipo:** diseño de la separación de credenciales sin exponer `.env` en Git, resolución de incidentes dependientes del entorno local (`containerd` frente a `docker-env`, permisos `0755` en `ConfigMap` de inicialización y corrección de tags YAML), verificación empírica del aislamiento MySQL (`ERROR 1044`) y validación de flujos funcionales, RBAC, HPA y *self-healing* sobre el clúster real.
