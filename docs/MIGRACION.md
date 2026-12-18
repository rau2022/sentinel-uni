# Migración a la arquitectura del curso

Comparación entre lo que pide *Arquitectura Full Stack avanzada, distribuida y orientada a eventos*
(diapositivas del curso), el primer avance y esta versión.

## Por capa

| Capa | Lo que pide el curso | Primer avance | Esta versión |
|---|---|---|---|
| **Frontend** | React Web | React 18 | React 18 |
| | TypeScript | JavaScript | **TypeScript** en todo el frontend, el User Service y la app móvil |
| | Webpack 5 | Vite | **Webpack 5 + Module Federation**: shell + 3 microfrontends desplegados por separado |
| | PWA | — | **PWA**: manifest, íconos y service worker con Workbox (precache del shell; `/api` nunca se cachea) |
| | React Native / móvil | — | **React Native (Expo)** en `mobile/`, mismo API y mismo JWT |
| | HTTPS, REST, JSON, JWT | HTTP, REST, JSON, JWT | **HTTPS** en el gateway (HTTP → HTTPS 301), REST, JSON, JWT HS256 con emisor, audiencia y expiración |
| **API Gateway** | Kong / NGINX / Traefik | Express | **Traefik v3** |
| | Routing | ✅ | Rutas por prefijo, `stripPrefix`, rutas de microfrontends |
| | Autenticación | ✅ (en el gateway) | **forwardAuth** → `user-service /auth/verify`; el gateway reemplaza `X-User`/`X-Role` |
| | Rate limiting | 100/min (chocaba con el panel) | 100/min por IP en la API, **10/min en el login**; health sin límite; el panel usa ~60/min |
| | Seguridad | CORS | HSTS, CSP, `nosniff`, `frame-deny`; servicios internos **sin puertos publicados** |
| | Logging | morgan | Access log JSON (registra `X-User`, **descarta** `Authorization`) |
| **Backend** | Go / NestJS | Node.js + Express | **User Service en NestJS** (TypeORM) · **Incident Service en Go** |
| | Servicios especializados | User, Incident | User, Incident (+ roles: admin, analyst, reporter) |
| | Generar eventos | Publicación directa | **Transactional Outbox**: el evento se guarda en la misma transacción que el incidente |
| **Event Bus** | Kafka / RabbitMQ / NATS | MQTT (Aedes) | **NATS JetStream**: stream persistente, consumidores durables, deduplicación por `Nats-Msg-Id` |
| | Eventos en pasado | ✅ | `IncidentCreated`, `IncidentTriaged`, `IncidentStatusChanged` |
| **Event Consumers** | Go / NestJS | Node.js | **Go**: Triage, Notification, Audit; idempotentes y con reintentos (hasta 5) |
| **Datos** | PostgreSQL | JSON | **PostgreSQL**: una base **y un usuario** por servicio (users_db, incidents_db, notifications_db) |
| | Redis | — | **Redis**: caché de estadísticas de auditoría |
| | NoSQL | — | **MongoDB**: bitácora de eventos como documentos |
| | Object Storage | — | **MinIO (S3)**: evidencia adjunta a cada incidente (PNG, JPG, PDF, TXT · 5 MB) |
| | SQL / ORM / Drivers / SDK | — | TypeORM (NestJS), pgx (Go), mongo-driver, go-redis, minio-go (SDK S3) |

## Herramientas de implantación

| Herramienta | Esta versión |
|---|---|
| Docker | Dockerfile por servicio (multi-stage; imágenes distroless sin root para Go) + `docker-compose.yml` |
| Kubernetes | `k8s/` con kustomize: todo el sistema en el namespace `sentineluni` (WAF LoadBalancer, Traefik, Keycloak, TLS interno, StatefulSets con PVC, probes, Secrets/ConfigMaps, NetworkPolicies) y `deploy.ps1` / `deploy.sh` |
| OpenTelemetry | Trazas desde Traefik, NestJS (auto-instrumentación) y Go (otelhttp + propagación por cabeceras de NATS y por el outbox) → OTel Collector → Jaeger |
| Prometheus | Métricas de Traefik y de todos los servicios (`/metrics`): peticiones, latencias, eventos publicados y procesados, logins |
| Grafana | Datasources y dashboard *SentinelUNI · Mini-SOC* provisionados automáticamente |
| Git / GitHub Actions / CI/CD | `.github/workflows/ci.yml`: gofmt, vet, tests, govulncheck, npm audit, typecheck, builds, validación de compose y k8s, imágenes a GHCR |

## Opcionales del curso que no se usan

- **GraphQL**: el curso indica "REST **o** GraphQL"; se usa REST.
- **gRPC** entre gateway y servicios: el curso indica "REST **o** gRPC"; se usa REST.

## Problemas del primer avance que se corrigieron

1. El panel hacía ~150 peticiones/min y el rate limit era 100/min: a los ~40 s aparecía "Demasiadas peticiones".
2. Los microservicios aceptaban conexiones directas sin pasar por el gateway (y `x-user` se podía falsificar).
3. El secreto del JWT estaba fijo en el código (se podía fabricar un token de admin).
4. Los roles existían pero no se aplicaban.
5. Los estados se podían cambiar en cualquier orden.
6. Si un servicio estaba caído al publicarse un evento, el evento se perdía.

## Entrega de seguridad (punto 7 del curso)

| Lo que pide el curso | Versión 2 | Versión con seguridad |
|---|---|---|
| WAF delante del API Gateway | — | **ModSecurity + OWASP CRS** (contenedor `waf`), único servicio publicado (80/443) |
| TLS cliente → gateway | HTTPS en Traefik | HTTPS en el WAF + **TLS WAF → Traefik** |
| Keycloak como servidor de identidad | JWT HS256 emitido por User Service | **Keycloak 26**: login OIDC (PKCE), JWT **RS256**, roles del realm; User Service valida con JWKS |
| TLS hacia el Event Bus | sin cifrar | **NATS con TLS obligatorio** (`tls://nats:4222`, CA interna) |
| TLS hacia PostgreSQL | sin cifrar | **TLS obligatorio** (`pg_hba` rechaza sin TLS; clientes con `sslmode=verify-full`) |

Detalle y comandos para comprobarlo: [`SEGURIDAD.md`](SEGURIDAD.md).
