# Despliegue en Kubernetes (Minikube)

Los manifiestos crean el namespace `sisinv` con: MySQL (StatefulSet con volumen propio), los cinco microservicios, el
API Gateway y el frontend. Solo `api-gateway` (NodePort 30800) y `frontend` (NodePort 30088) se alcanzan desde fuera;
todo lo demás es `ClusterIP`.

| Archivo | Contenido |
|---|---|
| `00-namespace.yaml` | Namespace `sisinv` |
| `00-sisinv-config.yaml` | ConfigMap `sisinv-config` (URLs internas, `APP_DEBUG=false`, resiliencia del gateway…) y `mysql-initdb` (crea las bases) |
| `01-mysql.yaml` | StatefulSet de MySQL 8 + Service headless |
| `02`–`06` | `ms-usuarios`, `ms-productos`, `ms-proveedores`, `ms-inventario`, `ms-ordenes` (con probes y límites de recursos; los que usan SQLite llevan PVC y estrategia `Recreate`) |
| `07-api-gateway.yaml`, `08-frontend.yaml` | Puerta de entrada de la API y de los navegadores |
| `09-hpa.yaml` | Autoescalado de `api-gateway`, `ms-inventario` y `ms-productos` (requiere `metrics-server`) |
| `crear-secret.sh` | Crea el Secret `sisinv-secrets` a partir del `.env` |

## Pasos

```bash
minikube start
eval $(minikube docker-env)          # las imágenes se construyen dentro de Minikube (imagePullPolicy: Never)
docker compose build                 # genera sisinv-proyecto-<servicio>:latest
cp .env.example .env                 # y completa los valores
k8s/crear-secret.sh                  # Secret con las contraseñas y claves (no se versionan)
kubectl apply -f k8s/
kubectl get pods -n sisinv -w        # espera a que todos estén Ready
minikube service frontend -n sisinv  # abre la interfaz
```

Crea el primer administrador y entra:

```bash
kubectl exec -n sisinv deploy/ms-usuarios -- php artisan usuarios:crear-admin correo@ejemplo.com \
    --nombre="Nombre Apellido" --password=ClaveSegura123
```

Ajusta `FRONTEND_URL` en `00-sisinv-config.yaml` a la URL que te dé `minikube service frontend -n sisinv --url`
(la usa el enlace de recuperación de contraseña).

## Notas

- El Secret no está en el repositorio: `crear-secret.sh` lo genera de tu `.env` (`MYSQL_ROOT_PASSWORD`, `JWT_SECRET`,
  `ORDENES_INTERNAL_KEY`, `GATEWAY_APP_KEY`, `USUARIOS_APP_KEY`, `INVENTARIO_APP_KEY`). Sin él los pods no arrancan.
- `ms-proveedores` y `ms-ordenes` guardan SQLite en un volumen `ReadWriteOnce`, así que se mantienen en 1 réplica.
- Logs: `kubectl logs -n sisinv deploy/<servicio>` (JSON por petición, con `X-Request-Id`).
- Estado del gateway y de sus circuit breakers: `GET /api/health`.
