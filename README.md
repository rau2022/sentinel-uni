# 🛡️ SentinelUNI — Mini-SOC universitario

[![CI](https://github.com/rau2022/sentinel-uni/actions/workflows/ci.yml/badge.svg)](https://github.com/rau2022/sentinel-uni/actions/workflows/ci.yml)

> Plataforma para **reportar, clasificar y dar seguimiento a incidentes de seguridad** en la UNI. Tiene app web y app móvil, microservicios orientados a eventos, identidad centralizada con Keycloak, observabilidad completa y despliegue en Kubernetes.

**Curso:** CBS36-M Desarrollo de Aplicaciones Web — Universidad Nacional de Ingeniería

![Panel principal de SentinelUNI](docs/capturas/01_dashboard.png)

---

## 🎯 ¿De qué trata?

En una universidad, los incidentes de seguridad (phishing, equipos comprometidos, accesos indebidos) suelen reportarse por correo o en persona, y se pierden. **SentinelUNI** centraliza ese proceso como un pequeño **SOC (Security Operations Center)**:

1. Cualquier usuario **reporta un incidente** desde la web o desde la app móvil, con evidencias como fotos o archivos.
2. El sistema lo **clasifica automáticamente** por severidad (triage) y **notifica** a los analistas.
3. Los analistas lo **gestionan**, y cada acción queda en una **bitácora de auditoría**.
4. La salud del sistema se monitorea con **métricas y trazas** en tiempo real.

---

## 🖥️ Así se ve

| Inicio de sesión (Keycloak) | Panel de amenazas |
|---|---|
| ![Login](docs/capturas/02_login.png) | ![Dashboard](docs/capturas/01_dashboard.png) |

| Reporte de incidente | Bitácora de auditoría |
|---|---|
| ![Reportar](docs/capturas/03_reportar.png) | ![Auditoría](docs/capturas/04_auditoria.png) |

**App móvil (Android / iOS)**

<p align="center">
  <img src="docs/capturas/05_movil_inicio.png" width="240" alt="Móvil - inicio">
  &nbsp;&nbsp;
  <img src="docs/capturas/06_movil_reportar.png" width="240" alt="Móvil - reportar">
</p>

**Observabilidad (Grafana)**

![Grafana](docs/capturas/07_grafana.png)

---

## 🏗️ Arquitectura

```mermaid
flowchart LR
    subgraph Clientes
        WEB["Web<br/>React + Module Federation"]
        MOB["App móvil<br/>React Native / Expo"]
    end

    GW["Gateway Traefik<br/>TLS + WAF (OWASP CRS)"]
    KC["Keycloak<br/>OIDC / JWT RS256"]

    subgraph Servicios
        US["user-service<br/>NestJS"]
        IS["incident-service<br/>Go"]
    end

    BUS[("NATS JetStream<br/>bus de eventos")]

    subgraph Consumidores
        TR["triage-service<br/>Go"]
        AU["audit-service<br/>Go"]
        NO["notification-service<br/>Go"]
    end

    PG[("PostgreSQL")]
    RD[("Redis")]
    MG[("MongoDB")]
    S3[("Almacenamiento S3<br/>evidencias")]
    OBS["OpenTelemetry · Prometheus · Grafana"]

    WEB --> GW
    MOB --> GW
    GW --> KC
    GW --> US
    GW --> IS
    US --> KC
    IS --> PG
    IS --> S3
    IS -- outbox --> BUS
    BUS --> TR
    BUS --> AU
    BUS --> NO
    AU --> MG
    AU --> RD
    Servicios -.-> OBS
    Consumidores -.-> OBS
```

| Capa | Tecnologías |
|---|---|
| **Frontend web** | React, TypeScript, Webpack 5 Module Federation (shell + microfrontends de incidentes, auditoría y notificaciones) |
| **App móvil** | React Native, Expo, cámara integrada para evidencias |
| **Gateway y seguridad** | Traefik, WAF con OWASP Core Rule Set, TLS, Keycloak |
| **Backend** | NestJS (usuarios y autenticación) y Go (incidentes y consumidores) |
| **Mensajería** | NATS JetStream con patrón *outbox* |
| **Datos** | PostgreSQL, Redis, MongoDB, almacenamiento compatible con S3 |
| **Observabilidad** | OpenTelemetry, Prometheus, Grafana |
| **Infraestructura** | Docker Compose, Kubernetes, GitHub Actions, GHCR |

---

## 🔐 Seguridad aplicada

- **Identidad:** Keycloak (OIDC, JWT RS256) con roles. Los tests cubren tokens expirados, tokens de otro emisor o audiencia y el ataque de **confusión de algoritmo** (HS256).
- **Perímetro:** WAF con OWASP CRS y TLS en el gateway.
- **Mínimo privilegio en Kubernetes:** los pods no montan el token de la service account (`automountServiceAccountToken: false`).
- **DevSecOps:** el pipeline de CI **bloquea dependencias vulnerables** con `npm audit` y `govulncheck` antes de construir y publicar las imágenes Docker en GHCR. Con este control se detectaron y corrigieron vulnerabilidades reales en `multer`, `body-parser`, OpenTelemetry, `pgx` (inyección SQL), `mongo-driver`, `go-redis`, `x/net` y `compress`.

---

## 🚀 Cómo ejecutarlo

### Con Docker Compose

```bash
git clone https://github.com/rau2022/sentinel-uni.git
cd sentinel-uni
cp .env.example .env      # cambia las contraseñas de ejemplo
docker compose up -d --build
```

### En Kubernetes

```powershell
.\k8s\deploy.ps1          # Windows
```
```bash
./k8s/deploy.sh           # Linux / macOS
```

### App móvil

```bash
cd mobile
cp .env.example .env
npm install
npx expo start
```

Los detalles de configuración están en [`k8s/README.md`](k8s/README.md), [`mobile/README.md`](mobile/README.md) y [`docs/`](docs/).

> 🔑 **Credenciales de demo:** el realm de Keycloak incluye usuarios de prueba (`admin`, `analista`, `usuario`). Son **solo para demostración**; no las uses en producción.

---

## 🗂️ Estructura

```
├── frontend/        # shell + microfrontends (incidentes, auditoría, notificaciones)
├── mobile/          # app React Native / Expo
├── gateway/         # configuración de Traefik
├── services/        # user-service (NestJS) e incident-service (Go)
├── consumers/       # triage, audit y notification (Go)
├── pkg/             # librerías Go compartidas (bus, config, http, observabilidad)
├── infra/           # Keycloak, Postgres, WAF
├── observability/   # Prometheus, OpenTelemetry Collector, dashboards de Grafana
├── k8s/             # manifiestos y scripts de despliegue
├── docs/            # documentación técnica
└── .github/         # pipeline de CI/CD
```

---

## 👥 Equipo

| Integrante | Rol |
|---|---|
| Jefferson Rau Zavala ([@rau2022](https://github.com/rau2022)) | **Líder técnico** — arquitectura, desarrollo full stack (web, backend y app móvil), seguridad (Keycloak, WAF, TLS), Kubernetes y pipeline DevSecOps |
| María Gavino Poma | Documentación y pruebas funcionales |
| Regina Villacriz Villavicencia | Levantamiento de requisitos y apoyo en diseño de interfaz |
