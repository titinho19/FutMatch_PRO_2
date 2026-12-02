# 🍎 Jogo Bonito — App iOS (Capacitor)

El proyecto iOS ya está generado en `ios/` con Capacitor 9, y el icono y el splash están personalizados.

> **Importante:** este entorno es Windows. No se puede compilar, firmar ni generar un `.ipa` aquí. Para un IPA real hace falta macOS + Xcode y una cuenta de Apple (gratuita o de desarrollador).

## Lo que ya está hecho

- Proyecto Xcode en `ios/App/App.xcodeproj`.
- App ID: `com.jogobonito.walkingfc`.
- Icono iOS 1024×1024 generado en `AppIcon.appiconset`.
- Splash iOS generado en `Splash.imageset`.
- Web copiada a los assets de iOS.
- Manifest PWA e iconos para probar también desde Safari.

## Opción rápida: probar ahora en iPhone sin IPA

La app puede abrirse en Safari como web app y añadirse a la pantalla de inicio:

1. En el PC, arranca el servidor en la red local:

```powershell
py -m http.server 8765 --bind 0.0.0.0
```

2. Averigua la IP del PC:

```powershell
ipconfig
```

3. En el iPhone, con el mismo Wi-Fi, abre:

```text
http://TU_IP:8765
```

4. En Safari: **Compartir → Añadir a pantalla de inicio**.

Así pruebas la app, el icono y el modo a pantalla completa sin Mac ni cuenta de Apple. Para que funcione como PWA instalable con HTTPS, súbela a Netlify, GitHub Pages o Cloudflare Pages.

## Compilar en un Mac

Requisitos:

- macOS con Xcode 16 o superior.
- Node.js LTS.
- Apple ID (gratis para probar en tu iPhone; 99 $/año para TestFlight/App Store).

Pasos:

```bash
npm install
npm run copy:web
npx cap sync ios
npx cap open ios
```

En Xcode:

1. Abre el target **App**.
2. Ve a **Signing & Capabilities**.
3. Elige tu **Team**.
4. Cambia el **Bundle Identifier** si quieres usar otro distinto de `com.jogobonito.walkingfc`.
5. Conecta el iPhone y pulsa **Run ▶**.

Con una cuenta gratuita la app caduca a los 7 días. Con la cuenta de pago puedes usar **TestFlight** para instalarla en varios iPhones.

## Generar un .ipa

En Xcode:

1. **Product → Archive**.
2. **Distribute App**.
3. Elige:
   - **Development** para tus dispositivos.
   - **Ad Hoc** para un grupo limitado.
   - **App Store Connect** para TestFlight.

## Instalar con AltStore paso a paso

AltStore no compila la app: solo firma e instala un `.ipa`. Por eso primero hay que generarlo en un macOS. Como aquí no hay Mac, el proyecto incluye un workflow de GitHub Actions que lo compila en la nube.

### 1. Generar el IPA sin firmar

El workflow ya está en:

```text
.github/workflows/ios-unsigned.yml
```

Si aún no has subido el proyecto a GitHub, sube al menos estos archivos:

```powershell
git add package.json package-lock.json capacitor.config.json index.html styles.css app.js manifest.webmanifest icons scripts ios .github
git commit -m "Add iOS project and unsigned IPA workflow"
git push
```

En GitHub:

1. Entra en el repositorio.
2. Pestaña **Actions**.
3. Workflow **iOS unsigned IPA**.
4. **Run workflow** → rama `main` → **Run workflow**.
5. Espera a que termine.
6. Abre la ejecución y descarga el artifact **JogoBonito-unsigned-ipa**.
7. Descomprime el ZIP: dentro está `JogoBonito-unsigned.ipa`.

### 2. Preparar AltServer en Windows

En el PC:

1. Descarga **AltServer para Windows** desde `altstore.io`.
2. Instala **Apple Devices** o **iTunes** de Apple (para los drivers del iPhone).
3. Conecta el iPhone por USB, desbloquéalo y pulsa **Confiar**.
4. Activa la sincronización por Wi-Fi si quieres que AltStore renueve la app sin cable.
5. Abre AltServer. Verás su icono en la bandeja del sistema.
6. Inicia sesión con el **mismo Apple ID** que usas en AltStore.
   - Si tienes verificación en dos pasos, puede pedirte una **contraseña de app** de appleid.apple.com.

### 3. Pasar el IPA al iPhone

La forma más sencilla desde Windows:

- Súbelo a **iCloud Drive**, OneDrive o Google Drive y ábrelo en la app **Archivos** del iPhone.
- O usa el menú de AltServer: **Sideload .ipa** si tu versión lo incluye.
- O envíalo por correo y guárdalo en **Archivos**.

### 4. Instalar con AltStore

En el iPhone:

1. Abre **AltStore**.
2. Ve a **My Apps**.
3. Pulsa **+**.
4. Elige el archivo `JogoBonito-unsigned.ipa` desde **Archivos**.
5. Inicia sesión con tu Apple ID si te lo pide.
6. Espera a que firme e instale la app.

AltStore y AltServer deben estar en la misma red Wi-Fi y con la misma cuenta.

### 5. Confiar en la app

En el iPhone:

1. **Ajustes → General → VPN y gestión de dispositivos**.
2. En **App de desarrollador**, elige tu Apple ID.
3. Pulsa **Confiar**.
4. En iOS 16 o superior: **Ajustes → Privacidad y seguridad → Modo desarrollador** → activar y reiniciar.

### 6. Abrir y mantenerla

- Abre **Jogo Bonito** desde la pantalla de inicio.
- Con Apple ID gratuito, la app caduca a los **7 días**.
- AltStore la renueva automáticamente si AltServer está encendido y en la misma Wi-Fi.
- También puedes renovarla a mano desde **AltStore → My Apps → Refresh**.
- Límites de Apple ID gratuito: máximo 3 apps y 10 App IDs por semana.

### Si AltStore no instala

- Comprueba que AltServer está abierto y en la misma red.
- Comprueba que el iPhone está desbloqueado y confiado.
- Si el IPA no aparece, ábrelo desde **Archivos** y elige **Compartir → AltStore**.
- Si el error es de firma, revisa la contraseña de app de Apple.
- Si el workflow falla, envíame el log de GitHub Actions y lo ajusto.

> AltStore PAL (la versión de la UE) funciona distinto: no usa AltServer ni instala IPAs sin firmar. Este paso a paso es para **AltStore clásico con AltServer**.

## Opción sin Mac: Mac en la nube + Sideloadly/AltStore

Se puede compilar un IPA **sin firmar** en un runner macOS (GitHub Actions, Codemagic, Bitrise) y luego firmarlo/instalarlo desde Windows con **Sideloadly** o **AltStore** usando tu Apple ID.

Flujo orientativo:

1. Subir el proyecto a GitHub.
2. Crear un workflow macOS que ejecute:

```bash
npm ci
npm run copy:web
npx cap sync ios
cd ios/App
xcodebuild -project App.xcodeproj -scheme App \
  -configuration Release -sdk iphoneos \
  -derivedDataPath build \
  CODE_SIGNING_ALLOWED=NO
```

3. Empaquetar `App.app` dentro de `Payload/` y comprimirlo como `.ipa`.
4. Descargar el IPA y firmarlo con Sideloadly/AltStore en Windows.

Con Apple ID gratuito caduca a los 7 días. Para algo estable, cuenta de desarrollador + TestFlight.

## Limitaciones actuales

- No hay Mac ni iPhone en este entorno, así que no puedo compilar el IPA ni probarlo físicamente.
- La app sigue usando SheetDB; la migración a local + multiequipo es la siguiente fase.
- El manifest PWA ya está listo, pero el service worker/offline se añadirá con la capa local.
