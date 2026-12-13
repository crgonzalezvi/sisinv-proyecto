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

## 10/12/2026 · Miguel Ángel Ocampo Loaiza

| Campo | Registro |
| --- | --- |
| **Fecha** | 10/12/2026 |
| **Integrante** | Miguel Ángel Ocampo Loaiza |
| **Herramienta de IA** | Claude Code |
| **Tarea / actividad apoyada** | Catálogo jerárquico, CRUD de productos y filtros en `ms-productos` (`feat/productos-categorias`, PR #5) y asociación de proveedores con productos en `ms-proveedores` (`feat/proveedores-asociacion`, PR #6). |
| **Prompt utilizado (resumen)** | "[Ajustar según prompt real] Implementa categorías y filtros de búsqueda en `ms-productos` con precarga de la aplicación en Gunicorn, asocia proveedores con productos en `ms-proveedores` y almacena la base SQLite en volumen persistente." |
| **Nivel de intervención humana** | [Completar: Alto / Medio / Bajo] |
| **Resultado / aprendizaje** | **Usado tal cual:** [Completar qué se conservó sin cambios de Claude Code]. **Modificado / validado:** se implementaron y verificaron categorías, filtros en el catálogo, precarga con Gunicorn en `ms-productos`, asociación de proveedores con productos en `ms-proveedores` y persistencia de SQLite en volumen (`PR #5` y `PR #6`). **Aprendizaje:** [Completar aprendizaje técnico clave sobre catálogo, asociación con proveedores y persistencia en volumen]. |

## 10/12/2026 · Miguel Ángel Ocampo Loaiza

| Campo | Registro |
| --- | --- |
| **Fecha** | 10/12/2026 |
| **Integrante** | Miguel Ángel Ocampo Loaiza |
| **Herramienta de IA** | Claude Code |
| **Tarea / actividad apoyada** | Validación de firma y expiración JWT, control de acceso por roles en Gateway (`RF07`), gestión de usuarios/perfil/contraseña (`RF08`) y endurecimiento de registro público (`feat/auth-roles`, PR #7). |
| **Prompt utilizado (resumen)** | "[Ajustar según prompt real] Valida firma y expiración de JWT en `api-gateway` sin sesiones en BD, aplica control de acceso por roles (`RF07`), añade gestión de usuarios, perfil y contraseña (`RF08`) y bloquea la autoasignación de rol en el registro público." |
| **Nivel de intervención humana** | [Completar: Alto / Medio / Bajo] |
| **Resultado / aprendizaje** | **Usado tal cual:** [Completar qué se conservó sin cambios de Claude Code]. **Modificado / validado:** se aplicaron la validación de JWT, eliminación de sesiones en base de datos del Gateway, reglas RBAC, comando de creación de administradores, gestión de perfil/contraseña y bloqueo de autoasignación de rol en registro (`PR #7`). **Aprendizaje:** [Completar aprendizaje técnico clave sobre seguridad JWT, RBAC y prevención de escalada de privilegios]. |

## 10/12/2026 · Miguel Ángel Ocampo Loaiza

| Campo | Registro |
| --- | --- |
| **Fecha** | 10/12/2026 |
| **Integrante** | Miguel Ángel Ocampo Loaiza |
| **Herramienta de IA** | Claude Code |
| **Tarea / actividad apoyada** | Libro de movimientos con saldos acumulados (`RF10`), salidas, ajustes y devoluciones (`RF04`, `RF13`), umbrales y alertas (`RF09`), bodegas/stock (`RF05`), traslados entre bodegas (`RF15`) y persistencia SQLite en `ms-ordenes` (`feat/inventario-movimientos`, PR #8). |
| **Prompt utilizado (resumen)** | "[Ajustar según prompt real] Refactoriza `ms-inventario` a un libro de movimientos con saldos, agrega salidas, ajustes, devoluciones, umbrales de stock mínimo, traslados entre bodegas (`RF15`) y permisos para operadores, y guarda la SQLite de `ms-ordenes` en volumen persistente." |
| **Nivel de intervención humana** | [Completar: Alto / Medio / Bajo] |
| **Resultado / aprendizaje** | **Usado tal cual:** [Completar qué se conservó sin cambios de Claude Code]. **Modificado / validado:** se integraron el ledger de movimientos y saldos, operaciones de salida/ajuste/devolución, alertas de stock mínimo, traslados entre bodegas con habilitación para operadores en Gateway y ruta de SQLite en volumen persistente para `ms-ordenes` (`PR #8`). **Aprendizaje:** [Completar aprendizaje técnico clave sobre ledger de movimientos, traslados entre bodegas y persistencia en PVC]. |

## 12/12/2026 · Miguel Ángel Ocampo Loaiza

| Campo | Registro |
| --- | --- |
| **Fecha** | 12/12/2026 |
| **Integrante** | Miguel Ángel Ocampo Loaiza |
| **Herramienta de IA** | Claude Code |
| **Tarea / actividad apoyada** | Revisión y endurecimiento de reportes (`RF11`), Circuit Breaker, logging de usuario JWT y propagación de `X-Request-Id` entre servicios (`fix/review-reportes-gateway`, PR #9). |
| **Prompt utilizado (resumen)** | "[Ajustar según prompt real] Revisa los reportes en `ms-inventario` para valorar productos inactivos y fallar si el catálogo no está disponible, evita disparar el Circuit Breaker por fallos de dependencia, registra el usuario desde el JWT validado y propaga `X-Request-Id` entre servicios." |
| **Nivel de intervención humana** | [Completar: Alto / Medio / Bajo] |
| **Resultado / aprendizaje** | **Usado tal cual:** [Completar qué se conservó sin cambios de Claude Code]. **Modificado / validado:** se ajustaron la valoración de productos inactivos y el manejo de indisponibilidad del catálogo en reportes, el comportamiento del Circuit Breaker ante fallos de dependencia, el registro del usuario autenticado por JWT y la propagación de `X-Request-Id` en llamadas internas (`PR #9`). **Aprendizaje:** [Completar aprendizaje técnico clave sobre resiliencia, trazabilidad y consistencia en reportes]. |

## 12/12/2026 · Miguel Ángel Ocampo Loaiza

| Campo | Registro |
| --- | --- |
| **Fecha** | 12/12/2026 |
| **Integrante** | Miguel Ángel Ocampo Loaiza |
| **Herramienta de IA** | Claude Code |
| **Tarea / actividad apoyada** | Ampliación de escenarios de rendimiento con Locust (`RNF11`) para inventario y reportes y script unificado de ejecución (`test/rendimiento-actualizado`, PR #10). |
| **Prompt utilizado (resumen)** | "[Ajustar según prompt real] Agrega escenarios de Locust para inventario y reportes (`endpoints_inventario.py` y `endpoints_restantes.py`) y crea `ejecutar_todo.sh` para ejecutar carga, estrés y capacidad y regenerar el dashboard de rendimiento." |
| **Nivel de intervención humana** | [Completar: Alto / Medio / Bajo] |
| **Resultado / aprendizaje** | **Usado tal cual:** [Completar qué se conservó sin cambios de Claude Code]. **Modificado / validado:** se incorporaron los nuevos escenarios de inventario y reportes, el script `tests/rendimiento/ejecutar_todo.sh` y la regeneración del dashboard de rendimiento bajo perfiles de 5, 20 y 40 usuarios (`PR #10`). **Aprendizaje:** [Completar aprendizaje técnico clave sobre diseño de pruebas de carga/estrés/capacidad y aislamiento de datos de prueba]. |

## 12/12/2026 · Miguel Ángel Ocampo Loaiza

| Campo | Registro |
| --- | --- |
| **Fecha** | 12/12/2026 |
| **Integrante** | Miguel Ángel Ocampo Loaiza |
| **Herramienta de IA** | Claude Code |
| **Tarea / actividad apoyada** | Imágenes multi-stage, endurecimiento de manifiestos Kubernetes y HPA (`chore/docker-k8s-hardening`, PR #11), recepciones parciales/cancelación (`RF06`) y dashboard en vivo (`RF14`, PR #12), y contratos OpenAPI + `README.md` (`RNF08`, PR #13). |
| **Prompt utilizado (resumen)** | "[Ajustar según prompt real] Crea builds multi-stage y endurece los manifiestos de Kubernetes y HPA, implementa recepciones parciales y cancelación de órdenes (`RF06`) con gráficos de actualización periódica (`RF14`), y genera las especificaciones OpenAPI, Swagger UI y `README.md`." |
| **Nivel de intervención humana** | [Completar: Alto / Medio / Bajo] |
| **Resultado / aprendizaje** | **Usado tal cual:** [Completar qué se conservó sin cambios de Claude Code]. **Modificado / validado:** se integraron las mejoras de imágenes/manifiestos K8s y `k8s/09-hpa.yaml` (`PR #11`), la migración `2026_12_12_000000_recepciones_parciales.php`, `OrdenesView.jsx` y `Graficos.jsx` (`PR #12`), y los contratos `docs/openapi/*.yaml`, `docker-compose.docs.yml` y `README.md` (`PR #13`). **Aprendizaje:** [Completar aprendizaje técnico clave sobre empaquetado de contenedores, contratos API y entrega final]. |

## Balance crítico del uso de IA – Entrega N.° 4

- **Aportes donde la IA aceleró el desarrollo:** estructuración de manifiestos Kubernetes, generación de *boilerplate* de reportes y middlewares de correlación (`X-Request-Id`), modularización de componentes React, ampliación de escenarios en Locust, especificaciones OpenAPI y creación de scripts efímeros de población de datos para pruebas integrales.
- **Decisiones y controles asumidos por el equipo:** diseño de la separación de credenciales sin exponer `.env` en Git, resolución de incidentes dependientes del entorno local (`containerd` frente a `docker-env`, permisos `0755` en `ConfigMap` de inicialización y corrección de tags YAML), verificación empírica del aislamiento MySQL (`ERROR 1044`) y validación de flujos funcionales, RBAC, HPA y *self-healing* sobre el clúster real.
