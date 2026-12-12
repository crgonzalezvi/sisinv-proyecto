# SisInv — Sistema de Gestión de Inventarios

Sistema de inventarios para PyMEs construido con microservicios, para el curso de Ingeniería de Software II
(Universidad Nacional de Colombia, sede Manizales). Cubre productos y categorías, proveedores, órdenes de compra,
bodegas, movimientos de stock, traslados, alertas, reportes, usuarios y roles.

## Arquitectura

```mermaid
flowchart LR
    U[Navegador] --> F[frontend<br/>React + nginx :3000]
    F -->|/api| G[api-gateway<br/>Laravel :8000]
    G --> US[ms-usuarios<br/>Laravel]
    G --> PR[ms-productos<br/>Flask]
    G --> PV[ms-proveedores<br/>Flask]
    G --> IN[ms-inventario<br/>Laravel]
    G --> OR[ms-ordenes<br/>Node]
    OR --> IN
    OR --> PR
    OR --> PV
    IN --> PR
    PV --> PR
    US --- M[(MySQL<br/>db_usuarios)]
    PR --- M2[(MySQL<br/>db_productos)]
    IN --- M3[(MySQL<br/>db_inventario)]
    PV --- S1[(SQLite)]
    OR --- S2[(SQLite)]
```

| Servicio | Tecnología | Base de datos | Responsabilidad |
|---|---|---|---|
| `api-gateway` | Laravel (PHP 8.5, Apache) | — | Único punto de entrada. Valida el JWT, aplica permisos por rol, reenvía, y protege con timeouts, reintentos y circuit breaker. |
| `ms-usuarios` | Laravel | MySQL `db_usuarios` | Registro, login, roles, recuperación de contraseña. |
| `ms-productos` | Flask + Gunicorn | MySQL `db_productos` | Productos y categorías. |
| `ms-proveedores` | Flask + Gunicorn | SQLite (volumen) | Proveedores y su asociación con productos. |
| `ms-inventario` | Laravel | MySQL `db_inventario` | Bodegas, stock, movimientos, traslados, alertas y reportes. |
| `ms-ordenes` | Node.js | SQLite (volumen) | Órdenes de compra y su recepción. |
| `frontend` | React + Vite, servido por nginx | — | Interfaz web. Reenvía `/api` al gateway. |

Cada servicio tiene su propia base de datos y solo habla con los demás por HTTP; nunca accede a la base de otro.

## Cómo ejecutarlo (Docker Compose)

Requisitos: Docker y Docker Compose.

```bash
cp .env.example .env     # completa los valores (ver abajo)
docker compose up --build -d
```

El `.env` necesita `MYSQL_ROOT_PASSWORD`, `JWT_SECRET`, `ORDENES_INTERNAL_KEY` y las claves de Laravel
`GATEWAY_APP_KEY`, `USUARIOS_APP_KEY` e `INVENTARIO_APP_KEY` (`echo "base64:$(openssl rand -base64 32)"`).

| Qué | Dónde |
|---|---|
| Interfaz web | http://localhost:3000 |
| API (gateway) | http://localhost:8000/api |
| MySQL, solo desde esta máquina | `127.0.0.1:3307` |

Los microservicios **no** publican puertos: todo el tráfico pasa por el gateway. Para depurar uno directamente:
`docker compose -f docker-compose.yml -f docker-compose.debug.yml up -d` (publica 8001–8005 en `127.0.0.1`).

### Primer administrador

El registro público solo crea operadores, así que una instalación nueva necesita un administrador:

```bash
docker compose exec ms-usuarios php artisan usuarios:crear-admin correo@ejemplo.com \
    --nombre="Nombre Apellido" --password=ClaveSegura123
```

### Roles

| Rol | Puede |
|---|---|
| Administrador (1) | Todo, incluida la gestión de usuarios, ajustes de stock, bodegas, stock mínimo y crear órdenes de compra. |
| Operador de bodega (2) | Consultar todo; registrar entradas, salidas, devoluciones y traslados; recibir órdenes de compra. |

## Documentación de la API (OpenAPI)

Los contratos están en [`docs/openapi/`](docs/openapi). Para verlos con Swagger UI:

```bash
docker compose -f docker-compose.yml -f docker-compose.docs.yml up -d swagger-ui
```

Abrir http://localhost:8089, hacer `POST /api/usuarios/login` y pegar el token en **Authorize**.

## Observabilidad

Cada servicio escribe un log JSON por petición (marca de tiempo, servicio, método, ruta, estado, duración y
usuario) en la salida estándar: `docker compose logs -f <servicio>`. El gateway genera un `X-Request-Id` y lo
propaga a todos los servicios, así que una petición se puede seguir de punta a punta:

```bash
docker compose logs --no-log-prefix | grep <request-id>
```

`GET /api/health` muestra el estado de los circuit breakers del gateway.

## Pruebas de rendimiento

Escenarios de Locust en [`tests/rendimiento/`](tests/rendimiento), en tres perfiles (carga 5 usuarios, estrés 20,
capacidad 40). Los resultados y el dashboard están en [`resultados/`](resultados).

```bash
pip install locust requests
TEST_HOST=http://localhost:8000 TEST_EMAIL=admin@ejemplo.com TEST_PASSWORD=... \
    TEST_DURATION=30s tests/rendimiento/ejecutar_todo.sh
```

## Kubernetes

Manifiestos y pasos de despliegue en Minikube: [`k8s/README.md`](k8s/README.md).

### Escalabilidad y limitación conocida (RNF05)

El autoescalado horizontal (`k8s/09-hpa.yaml`) está configurado para `api-gateway`, `ms-inventario` y `ms-productos` (requiere `metrics-server` en el clúster). Por diseño de persistencia políglota, `ms-proveedores` y `ms-ordenes` utilizan SQLite sobre volúmenes `ReadWriteOnce` (`Recreate`), lo que impide escalarlos a más de 1 réplica concurrente por bloqueo de escritura a nivel de archivo; escalar horizontalmente ambos servicios requeriría migrarlos a un motor cliente-servidor (MySQL/PostgreSQL).

## Estructura

```
api-gateway/  ms-usuarios/  ms-productos/  ms-proveedores/  ms-inventario/  ms-ordenes/   servicios
frontend/                                                                                  interfaz web
k8s/                                                                                       manifiestos de Kubernetes
docs/openapi/                                                                              contratos OpenAPI
tests/rendimiento/  resultados/                                                            pruebas de rendimiento
bitacora IA/                                                                               bitácora de uso de IA
```

## Equipo

Cristian Camilo González Villa y Miguel Ángel Ocampo Loaiza. Profesor: Jose Albeiro Montes Gil.
