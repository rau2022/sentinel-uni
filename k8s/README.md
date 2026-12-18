# SentinelUNI en Kubernetes

Todo el sistema (WAF, API Gateway, Keycloak, microservicios, Event Bus, bases de datos, object
storage, frontends y observabilidad) corre **centralizado en un clúster de Kubernetes**, en el
namespace `sentineluni`. Es la misma arquitectura de `docker-compose.yml`, con las mismas
configuraciones y la misma seguridad (WAF + TLS + Keycloak), más lo que aporta Kubernetes:
réplicas, autorreparación (si un pod cae, se recrea), probes de salud, volúmenes persistentes,
Secrets/ConfigMaps y segmentación de red con NetworkPolicies.

```
Internet / app móvil ──▶ Service waf (LoadBalancer :443) ──▶ traefik ──▶ frontends · user-service · incident-service · consumers
                                                                  └──▶ keycloak            │
                                                     postgres · mongo · redis · nats · minio (StatefulSets + PVC)
                                                     otel-collector · jaeger · prometheus · grafana
```

| Archivo | Contenido |
|---|---|
| `00-namespace.yaml` | Namespace `sentineluni` con Pod Security (baseline) |
| `10-datos.yaml` | PostgreSQL (TLS), Redis, MongoDB, NATS JetStream (TLS), SeaweedFS S3 — StatefulSets con PVC |
| `20-seguridad.yaml` | Keycloak (HTTPS) y WAF ModSecurity + OWASP CRS (único `LoadBalancer`) |
| `30-gateway.yaml` | Traefik v3 con la configuración de `gateway/` |
| `40-backend.yaml` | User Service, Incident, Triage, Notification y Audit |
| `50-frontend.yaml` | Shell + 3 microfrontends |
| `60-observabilidad.yaml` | OpenTelemetry Collector, Jaeger, Prometheus, Grafana (los 3 últimos apagados por defecto) |
| `70-networkpolicies.yaml` | Deniega todo el tráfico entrante y permite solo el necesario (Zero Trust) |
| `kustomization.yaml` | Une todo: `kubectl apply -k k8s` |
| `deploy.ps1` / `deploy.sh` | Despliegue completo en un comando |

Los ConfigMaps y Secrets **no se escriben a mano**: los scripts los crean a partir de los mismos
archivos que usa compose (`gateway/`, `infra/`, `observability/`) y del `.env`. Así no hay dos
copias de la configuración ni contraseñas dentro del repositorio.

## Paso a paso (Windows + Docker Desktop)

1. **Activa Kubernetes**: Docker Desktop → ⚙ *Settings* → *Kubernetes* → marca *Enable Kubernetes*.
   Si te deja elegir el *provisioner*, elige **kubeadm** (comparte las imágenes que construyes con
   Docker). *Apply & restart* y espera a que abajo diga **Kubernetes running** (2-5 min la primera vez).
2. **Memoria**: en *Settings → Resources* (o en `.wslconfig` si usas WSL 2) deja al menos **6 GB**.
3. **Comprueba** en PowerShell:
   ```powershell
   kubectl config use-context docker-desktop
   kubectl get nodes          # debe salir "docker-desktop   Ready"
   ```
4. **Despliega** desde la carpeta del proyecto:
   ```powershell
   cd $HOME\Downloads\sentineluni_v4_movil\sentineluni
   powershell -ExecutionPolicy Bypass -File k8s\deploy.ps1
   ```
   El script detiene docker compose si está corriendo (libera los puertos 80/443, sin borrar
   nada), construye las imágenes, crea Secrets y ConfigMaps, aplica los manifiestos y espera.
   La primera vez tarda **5-15 minutos**.
5. **Abre** `https://localhost` e inicia sesión (`analista` / `analista123`).
   Es la misma CA interna que con compose, así que el navegador se comporta igual.
6. **App móvil**: igual que antes — `cloudflared tunnel --url https://localhost:443 --no-tls-verify`
   y en la app pones la dirección `https://….trycloudflare.com`.

> Los datos de Kubernetes son **independientes** de los de compose: el clúster empieza con la
> base vacía (los usuarios de prueba vienen del realm de Keycloak). Reporta incidentes nuevos.

## Comandos para la demostración

```powershell
kubectl get all -n sentineluni                          # todo lo desplegado
kubectl get pods -n sentineluni -o wide                 # pods, réplicas y estado
kubectl get pvc -n sentineluni                          # volúmenes persistentes
kubectl get networkpolicy -n sentineluni                # segmentación de red
kubectl logs -n sentineluni deploy/waf --tail=20        # el WAF (bloqueos aparecen aquí)
kubectl logs -n sentineluni deploy/triage-service -f    # ver el triage en vivo
kubectl describe pod -n sentineluni -l app.kubernetes.io/name=keycloak

# Escalado horizontal: más réplicas del User Service
kubectl scale deployment user-service -n sentineluni --replicas=3

# Autorreparación: borra un pod y mira cómo Kubernetes lo recrea solo
kubectl delete pod -n sentineluni -l app.kubernetes.io/name=incident-service
kubectl get pods -n sentineluni -w
```

### Paneles de operación (no se exponen fuera del clúster)

Jaeger, Prometheus y Grafana arrancan **apagados** para ahorrar memoria. Para la demo:

```powershell
kubectl scale deployment jaeger prometheus grafana -n sentineluni --replicas=1
kubectl port-forward -n sentineluni svc/grafana 3001:3000       # http://localhost:3001 (admin / GRAFANA_ADMIN_PASSWORD)
kubectl port-forward -n sentineluni svc/jaeger 16686:16686      # http://localhost:16686 (trazas)
kubectl port-forward -n sentineluni svc/prometheus 9090:9090    # http://localhost:9090
kubectl port-forward -n sentineluni svc/traefik 8081:8080       # http://localhost:8081 (dashboard del gateway)
kubectl port-forward -n sentineluni svc/minio 9001:8888         # http://localhost:9001 (evidencias)
```
Cada `port-forward` ocupa su ventana; se cierra con Ctrl+C.

## Actualizar, apagar y borrar

```powershell
# Cambiaste código o configuración → vuelve a desplegar y reinicia los pods
powershell -ExecutionPolicy Bypass -File k8s\deploy.ps1 -Restart
# Solo cambió configuración (gateway/, infra/, .env) → sin reconstruir imágenes
powershell -ExecutionPolicy Bypass -File k8s\deploy.ps1 -SkipBuild -Restart

# Apagar SIN perder datos (los PVC se conservan)
kubectl scale deployment,statefulset --all -n sentineluni --replicas=0
# Volver a encender
powershell -ExecutionPolicy Bypass -File k8s\deploy.ps1 -SkipBuild

# Borrar TODO, incluidos los datos del clúster (no afecta a docker compose)
kubectl delete namespace sentineluni

# Volver a docker compose
kubectl scale deployment,statefulset --all -n sentineluni --replicas=0
docker compose up -d
```

## Si algo falla

| Síntoma | Causa y solución |
|---|---|
| Pod en `ErrImagePull` / `ImagePullBackOff` con imagen `sentineluni-…` | Kubernetes no ve las imágenes locales. Usa el provisioner **kubeadm** en Docker Desktop y vuelve a ejecutar `deploy.ps1`. |
| `kubectl` no existe o no responde | Kubernetes no está activo: Docker Desktop → Settings → Kubernetes → Enable. |
| `https://localhost` no carga | `kubectl get svc waf -n sentineluni` debe mostrar `EXTERNAL-IP localhost`. Si dice `<pending>`, revisa que compose esté detenido y que nada use el puerto 443. |
| Keycloak en `CrashLoopBackOff` | Normal 1-2 reinicios mientras PostgreSQL arranca. Si sigue: `kubectl logs -n sentineluni deploy/keycloak`. |
| `Pending` en varios pods, o `kubectl` responde *TLS handshake timeout* y Kubernetes se reinicia | Falta memoria. Apaga lo que no uses (`kubectl scale deployment jaeger prometheus grafana -n sentineluni --replicas=0`), cierra programas pesados y, si tu PC tiene 16 GB o más, dale más memoria a Docker/WSL. |
| Un pod en `CrashLoopBackOff` y su log dice `exec format error` | La imagen quedó dañada (por ejemplo, tras un error *read-only file system* de Docker). Reconstrúyela con `docker compose build --no-cache <servicio>`; si sigue igual, cambia su imagen base (por ejemplo `node:22-alpine` → `node:22-bookworm-slim`) para que Docker la descomprima desde cero. |
| Docker dice *read-only file system* o *There was a problem with WSL* | Cierra Docker Desktop y reinicia la PC. Si persiste: PowerShell como administrador → `wsl --shutdown` y `wsl --update`. |
| El script no se ejecuta ("la ejecución de scripts está deshabilitada") | Usa `powershell -ExecutionPolicy Bypass -File k8s\deploy.ps1`. |
| La app móvil no conecta | El túnel `cloudflared` apunta a `https://localhost:443`, que ahora atiende el WAF de Kubernetes: vuelve a abrir el túnel y usa la dirección nueva. |

## Notas de diseño

- **Mismos nombres de Service que en compose** (`postgres`, `nats`, `keycloak`, `traefik`…): la
  configuración de Traefik, los certificados TLS (SAN `DNS:postgres`, etc.) y las URLs internas
  funcionan sin cambios.
- **Único punto de entrada**: solo el Service `waf` es `LoadBalancer`; todo lo demás es `ClusterIP`.
- **Llaves TLS** montadas desde el Secret `sentineluni-certs` con permisos mínimos (0440/0400) y
  `fsGroup` del usuario de cada contenedor; cada pod recibe solo los archivos que necesita.
- **Sin token de la API de Kubernetes** en los pods (`automountServiceAccountToken: false`).
- **Réplicas**: todo arranca con 1 réplica para caber en una laptop. Los componentes sin estado (WAF,
  Traefik, User Service, frontends) se escalan en vivo con `kubectl scale`. El Incident Service queda
  en 1 porque su relay de outbox debe publicar cada evento una sola vez.
- **NetworkPolicies**: Docker Desktop no las aplica (su red no lo soporta); quedan listas para un
  clúster con Calico/Cilium o uno administrado (GKE, EKS, AKS).
