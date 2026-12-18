# SentinelUNI Mobile (React Native + Expo SDK 58)

App móvil Android/iOS de SentinelUNI. Consume la **misma API** del proyecto web
(Traefik → WAF → user-service / incident-service / notification / audit) con
autenticación **Keycloak** (token RS256 pedido vía `POST /api/auth/login`).

## Pantallas
| Ruta | Qué hace | Roles |
|---|---|---|
| `login` | URL del servidor + usuario/contraseña (Keycloak) | todos |
| `(tabs)/index` | Lista de incidentes + KPIs | todos (reporter ve solo los suyos) |
| `(tabs)/reportar` | Nuevo incidente con foto (cámara/galería → JPEG 1280px) | todos |
| `(tabs)/avisos` | Notificaciones, marcar leída | analyst, admin |
| `(tabs)/bitacora` | Bitácora de auditoría | analyst, admin |
| `(tabs)/cuenta` | Usuario, rol, salud de servicios, cerrar sesión | todos |
| `incidente/[id]` | Detalle, razones del triage, evidencia, cambio de estado | todos / cambio: analyst, admin |

## Seguridad
- Sesión: el token (15 min) se renueva solo con `POST /api/auth/refresh` (refresh token de Keycloak); al cerrar sesión se borran token, refresh token y el borrador del reporte.
- Token guardado cifrado con `expo-secure-store` (Keychain / Keystore).
- Solo HTTPS (la app rechaza URLs `http://`).
- 401 → cierra sesión automáticamente; 403 del WAF se muestra como mensaje.
- El token caducado (`exp` del JWT) obliga a volver a iniciar sesión.

## Arranque rápido
```bash
# 1) backend
cd ..            # carpeta raíz del proyecto
docker compose up -d
# 2) túnel HTTPS con certificado válido (otra terminal)
cloudflared tunnel --url https://localhost:443 --no-tls-verify
# 3) app
cd mobile
npm install
npx expo start          # o: npm run start:tunnel  si el celular no está en la misma red
```
Escanea el QR con **Expo Go** y en el login pega la URL `https://xxxx.trycloudflare.com`.

Usuarios de prueba: `analista/analista123`, `admin/admin123`, `usuario/usuario123`.

## APK Android
```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```

## Scripts
`npm start` · `npm run start:tunnel` · `npm run typecheck` · `npm run doctor`

Requisitos: Node 22.13+ o 24 LTS, Expo Go (SDK 58) en el celular.
