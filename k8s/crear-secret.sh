#!/usr/bin/env bash
# Crea (o actualiza) el Secret `sisinv-secrets` a partir del .env de la raiz del repositorio.
# El .env debe tener: MYSQL_ROOT_PASSWORD, JWT_SECRET, ORDENES_INTERNAL_KEY, GATEWAY_APP_KEY,
# USUARIOS_APP_KEY e INVENTARIO_APP_KEY (ver .env.example). Los valores nunca se guardan en el repositorio.
set -eu
cd "$(dirname "$0")/.."
[ -f .env ] || { echo "No existe .env: copia .env.example y completa los valores." >&2; exit 1; }
kubectl apply -f k8s/00-namespace.yaml
kubectl create secret generic sisinv-secrets --namespace sisinv --from-env-file=.env \
    --dry-run=client -o yaml | kubectl apply -f -
