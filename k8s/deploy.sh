#!/usr/bin/env bash
# SentinelUNI -> Kubernetes (Docker Desktop, minikube o cualquier clúster local).
# Equivalente a deploy.ps1 para Linux, macOS o WSL.   Uso:  bash k8s/deploy.sh [--skip-build] [--restart]
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
NS=sentineluni
cd "$ROOT"
SKIP_BUILD=0; RESTART=0
for a in "$@"; do case "$a" in --skip-build) SKIP_BUILD=1 ;; --restart) RESTART=1 ;; esac; done
step() { printf '\n\033[36m[%s] %s\033[0m\n' "$1" "$2"; }
ok()   { printf '    \033[32mOK\033[0m  %s\n' "$1"; }
gen()  { kubectl "$@" -n "$NS" --dry-run=client -o yaml | kubectl apply -f - >/dev/null
         if [ "$2" = secret ]; then ok "secret $4"; else ok "$2 $3"; fi; }

step 1 "Verificando requisitos"
command -v kubectl >/dev/null || { echo "Falta kubectl"; exit 1; }
kubectl get nodes >/dev/null
[ -f .env ] || { echo "Falta .env (copia .env.example a .env)"; exit 1; }
ok "contexto $(kubectl config current-context)"
if [ -n "$(docker compose ps -q waf 2>/dev/null)" ]; then
  echo "    docker compose está corriendo: se detiene para liberar los puertos 80/443"; docker compose stop >/dev/null
fi

if [ "$SKIP_BUILD" = 0 ]; then
  step 2 "Construyendo las imágenes (docker compose build)"
  docker compose build
  ok "imágenes sentineluni-* listas"
fi

step 3 "Obteniendo la CA interna y los certificados TLS"
CERTS="$ROOT/k8s/.certs"
docker rm -f sentineluni-certs-export >/dev/null 2>&1 || true
docker run --name sentineluni-certs-export -v sentineluni_certs:/certs \
  -v "$ROOT/infra/certs/gen-internal-certs.sh:/gen-internal-certs.sh:ro" \
  --entrypoint /bin/sh alpine/openssl /gen-internal-certs.sh
rm -rf "$CERTS"
docker cp sentineluni-certs-export:/certs "$CERTS"
docker rm -f sentineluni-certs-export >/dev/null
ok "certificados en k8s/.certs (no se suben al repositorio)"

step 4 "Creando namespace, Secrets y ConfigMaps"
kubectl apply -f k8s/00-namespace.yaml >/dev/null
ENV_ARGS=()
while IFS= read -r line || [ -n "$line" ]; do
  line="${line%$'\r'}"
  case "$line" in ''|'#'*) continue ;; esac
  [[ "$line" == *=* ]] || continue
  ENV_ARGS+=("--from-literal=${line%%=*}=${line#*=}")
done < .env
gen create secret generic sentineluni-env "${ENV_ARGS[@]}"
gen create secret generic sentineluni-certs --from-file="$CERTS"
gen create configmap waf-exclusions --from-file=infra/waf/REQUEST-900-EXCLUSION-RULES-BEFORE-CRS.conf
gen create configmap keycloak-realm --from-file=infra/keycloak/sentineluni-realm.json
TH=infra/keycloak/themes/sentineluni/login
gen create configmap keycloak-theme --from-file=$TH/theme.properties --from-file=$TH/resources/css/sentineluni.css \
  --from-file=$TH/resources/fonts/vt323.woff2 --from-file=$TH/resources/fonts/plex-mono-400.woff2 --from-file=$TH/resources/fonts/plex-mono-600.woff2
gen create configmap postgres-init --from-file=infra/postgres/init-databases.sh --from-file=infra/postgres/pg_hba.conf
gen create configmap traefik-static --from-file=gateway/traefik.yml
gen create configmap traefik-dynamic --from-file=gateway/dynamic/routes.yml --from-file=gateway/dynamic/tls.yml
gen create configmap otel-config --from-file=config.yaml=observability/otel-collector.yaml
gen create configmap prometheus-config --from-file=observability/prometheus.yml
gen create configmap grafana-datasources --from-file=observability/grafana/provisioning/datasources
gen create configmap grafana-dashboards-provider --from-file=observability/grafana/provisioning/dashboards
gen create configmap grafana-dashboards --from-file=observability/grafana/dashboards

step 5 "Aplicando los manifiestos (kubectl apply -k k8s)"
kubectl apply -k k8s
if [ "$RESTART" = 1 ]; then kubectl rollout restart deployment -n "$NS"; fi

step 6 "Esperando a que los servicios estén listos"
for s in postgres redis mongo nats minio; do kubectl rollout status "statefulset/$s" -n "$NS" --timeout=300s; done
for d in keycloak user-service incident-service triage-service notification-service audit-service traefik waf \
         shell mfe-incidents mfe-notifications mfe-audit otel-collector jaeger prometheus grafana; do
  kubectl rollout status "deployment/$d" -n "$NS" --timeout=420s
done
kubectl get pods -n "$NS" -o wide
kubectl get svc waf -n "$NS"
printf '\n\033[32mListo. Abre https://localhost\033[0m\n'
