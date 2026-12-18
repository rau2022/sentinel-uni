<#
  SentinelUNI -> Kubernetes (Docker Desktop). Despliega TODO el sistema en el namespace "sentineluni".

  Uso (desde la carpeta del proyecto, en PowerShell):
      powershell -ExecutionPolicy Bypass -File k8s\deploy.ps1
  Opciones:
      -SkipBuild   no vuelve a construir las imágenes (más rápido si no cambiaste código)
      -Restart     reinicia los pods para que tomen cambios de configuración

  Qué hace:
    1. Verifica kubectl, el contexto docker-desktop y el archivo .env
    2. Construye las imágenes del proyecto (docker compose build)
    3. Obtiene la CA interna y los certificados TLS (los mismos de docker compose)
    4. Crea los Secrets (contraseñas del .env y certificados) y los ConfigMaps (WAF, Traefik,
       Keycloak, PostgreSQL, observabilidad) a partir de los MISMOS archivos que usa compose
    5. Aplica los manifiestos (kubectl apply -k k8s) y espera a que todo esté listo
#>
param([switch]$SkipBuild, [switch]$Restart)
# 'Continue': en Windows PowerShell 5.1 los avisos que docker/kubectl escriben en stderr
# no deben cortar el script; cada paso revisa su código de salida ($LASTEXITCODE).
$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $PSScriptRoot
$NS = 'sentineluni'
Set-Location $Root

function Step($n, $msg) { Write-Host "`n[$n] $msg" -ForegroundColor Cyan }
function Ok($msg) { Write-Host "    OK  $msg" -ForegroundColor Green }
function Fail($msg) { Write-Host "    ERROR  $msg" -ForegroundColor Red; exit 1 }
function Kube { & kubectl @args; if ($LASTEXITCODE -ne 0) { Fail "kubectl $($args -join ' ')" } }
# Crea (o vuelve a crear) un ConfigMap/Secret. kubectl lee los archivos directamente: NO se pasa
# el contenido por una tuberia de PowerShell, que en Windows PowerShell 5.1 cambia la codificacion
# y rompe los caracteres no ASCII (por ejemplo el punto medio o las tildes terminaban como "??").
function KubeRecreate([string[]]$CreateArgs) {
  $kind = $CreateArgs[1]
  $name = if ($kind -eq 'secret') { $CreateArgs[3] } else { $CreateArgs[2] }
  & kubectl delete $kind $name -n $NS --ignore-not-found 2>$null | Out-Null
  & kubectl @CreateArgs -n $NS | Out-Null
  if ($LASTEXITCODE -ne 0) { Fail "kubectl $($CreateArgs -join ' ')" }
  Ok "$kind $name"
}

# -- 1. Requisitos ------------------------------------------------------------
Step 1 'Verificando requisitos'
if (-not (Get-Command kubectl -ErrorAction SilentlyContinue)) { Fail 'No se encontró kubectl. Activa Kubernetes en Docker Desktop (Settings > Kubernetes).' }
$ctx = (& kubectl config current-context) 2>$null
if ($ctx -ne 'docker-desktop') { Write-Host "    Aviso: el contexto actual es '$ctx'. Cambiando a docker-desktop..." -ForegroundColor Yellow; Kube config use-context docker-desktop | Out-Null }
& kubectl get nodes | Out-Null
if ($LASTEXITCODE -ne 0) { Fail 'Kubernetes no responde. Revisa que en Docker Desktop diga "Kubernetes running".' }
if (-not (Test-Path "$Root\.env")) { Fail 'Falta el archivo .env en la carpeta del proyecto (copia .env.example a .env).' }
Ok "contexto $(& kubectl config current-context), archivo .env encontrado"
# El WAF de Kubernetes usa los puertos 80/443 de tu PC: si docker compose sigue corriendo, se detiene
# (con "stop": los contenedores y datos de compose se conservan, solo se apagan).
$composeWaf = & docker compose ps -q waf 2>$null
if ($composeWaf) { Write-Host '    docker compose está corriendo: se detiene para liberar los puertos 80/443' -ForegroundColor Yellow; & docker compose stop | Out-Null }

# -- 2. Imágenes --------------------------------------------------------------
if (-not $SkipBuild) {
  Step 2 'Construyendo las imágenes del proyecto (docker compose build, puede tardar varios minutos)'
  & docker compose build
  if ($LASTEXITCODE -ne 0) { Fail 'docker compose build falló' }
  Ok 'imágenes sentineluni-* listas (Kubernetes de Docker Desktop las usa directamente)'
} else { Step 2 'Imágenes: se omite la construcción (-SkipBuild)' }

# -- 3. Certificados TLS ------------------------------------------------------
Step 3 'Obteniendo la CA interna y los certificados TLS'
$certDir = "$Root\k8s\.certs"
& docker rm -f sentineluni-certs-export 2>$null | Out-Null
& docker run --name sentineluni-certs-export -v sentineluni_certs:/certs `
  -v "$Root\infra\certs\gen-internal-certs.sh:/gen-internal-certs.sh:ro" `
  --entrypoint /bin/sh alpine/openssl /gen-internal-certs.sh
if ($LASTEXITCODE -ne 0) { Fail 'no se pudieron generar los certificados' }
if (Test-Path $certDir) { Remove-Item -Recurse -Force $certDir }
& docker cp sentineluni-certs-export:/certs $certDir
& docker rm -f sentineluni-certs-export | Out-Null
if (-not (Test-Path "$certDir\ca.crt")) { Fail 'no se copiaron los certificados' }
Ok 'misma CA que docker compose (el navegador y la app móvil no notan el cambio)'

# -- 4. Namespace, Secrets y ConfigMaps ---------------------------------------
Step 4 'Creando namespace, Secrets y ConfigMaps'
Kube apply -f "$Root\k8s\00-namespace.yaml" | Out-Null

# Secret con las contraseñas del .env (se lee línea por línea: admite fines de línea Windows)
$envArgs = @('create', 'secret', 'generic', 'sentineluni-env')
foreach ($line in Get-Content "$Root\.env") {
  $l = $line.Trim()
  if ($l -eq '' -or $l.StartsWith('#') -or -not $l.Contains('=')) { continue }
  $i = $l.IndexOf('=')
  $envArgs += "--from-literal=$($l.Substring(0, $i).Trim())=$($l.Substring($i + 1).Trim())"
}
KubeRecreate $envArgs
KubeRecreate @('create', 'secret', 'generic', 'sentineluni-certs', "--from-file=$certDir")

KubeRecreate @('create', 'configmap', 'waf-exclusions', "--from-file=$Root\infra\waf\REQUEST-900-EXCLUSION-RULES-BEFORE-CRS.conf")
KubeRecreate @('create', 'configmap', 'keycloak-realm', "--from-file=$Root\infra\keycloak\sentineluni-realm.json")
$theme = "$Root\infra\keycloak\themes\sentineluni\login"
KubeRecreate @('create', 'configmap', 'keycloak-theme', "--from-file=$theme\theme.properties", "--from-file=$theme\resources\css\sentineluni.css",
  "--from-file=$theme\resources\fonts\vt323.woff2", "--from-file=$theme\resources\fonts\plex-mono-400.woff2", "--from-file=$theme\resources\fonts\plex-mono-600.woff2")
KubeRecreate @('create', 'configmap', 'postgres-init', "--from-file=$Root\infra\postgres\init-databases.sh", "--from-file=$Root\infra\postgres\pg_hba.conf")
KubeRecreate @('create', 'configmap', 'traefik-static', "--from-file=$Root\gateway\traefik.yml")
KubeRecreate @('create', 'configmap', 'traefik-dynamic', "--from-file=$Root\gateway\dynamic\routes.yml", "--from-file=$Root\gateway\dynamic\tls.yml")
KubeRecreate @('create', 'configmap', 'otel-config', "--from-file=config.yaml=$Root\observability\otel-collector.yaml")
KubeRecreate @('create', 'configmap', 'prometheus-config', "--from-file=$Root\observability\prometheus.yml")
KubeRecreate @('create', 'configmap', 'grafana-datasources', "--from-file=$Root\observability\grafana\provisioning\datasources")
KubeRecreate @('create', 'configmap', 'grafana-dashboards-provider', "--from-file=$Root\observability\grafana\provisioning\dashboards")
KubeRecreate @('create', 'configmap', 'grafana-dashboards', "--from-file=$Root\observability\grafana\dashboards")

# -- 5. Manifiestos -----------------------------------------------------------
Step 5 'Aplicando los manifiestos (kubectl apply -k k8s)'
Kube apply -k "$Root\k8s"
if ($Restart) { Kube rollout restart deployment -n $NS | Out-Null; Ok 'pods reiniciados con la configuración nueva' }

# -- 6. Espera ----------------------------------------------------------------
Step 6 'Esperando a que los servicios estén listos (Keycloak tarda 1-3 minutos la primera vez)'
foreach ($sts in 'postgres', 'redis', 'mongo', 'nats', 'minio') {
  & kubectl rollout status "statefulset/$sts" -n $NS --timeout=300s
}
foreach ($dep in 'keycloak', 'user-service', 'incident-service', 'triage-service', 'notification-service',
                 'audit-service', 'traefik', 'waf', 'shell', 'mfe-incidents', 'mfe-notifications', 'mfe-audit',
                 'otel-collector', 'jaeger', 'prometheus', 'grafana') {
  & kubectl rollout status "deployment/$dep" -n $NS --timeout=420s
}
Kube get pods -n $NS -o wide
Kube get svc waf -n $NS

Write-Host "`nListo. Abre https://localhost  (usuarios: analista/analista123, usuario/usuario123, admin/admin123)" -ForegroundColor Green
Write-Host 'Paneles: kubectl port-forward -n sentineluni svc/grafana 3001:3000   (ver k8s\README.md)'
