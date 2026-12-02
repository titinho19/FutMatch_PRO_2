# 📱 Jogo Bonito — App Android (Capacitor)

Esta carpeta ya contiene el proyecto Android creado con **Capacitor 9** y un APK de prueba compilado.

> **Estado actual:** es el caparazón Android de la app v3. Todavía usa SheetDB para los jugadores. La migración a datos 100 % locales y multiequipo es la siguiente fase.

## Lo que ya está hecho

- Proyecto Capacitor creado con:
  - **App ID:** `com.jogobonito.walkingfc`
  - **Nombre:** `Jogo Bonito`
  - **WebDir:** `www`
- Proyecto Android nativo en `android/`.
- APK debug generado y copiado a:
  - `dist/JogoBonito-v3-debug.apk`
- La app web se copia a `www/` y de ahí a los assets de Android.

## Requisitos

- **Node.js LTS** (22 o superior).
- **Android Studio** con:
  - Android SDK 37
  - Build Tools 36
  - JDK incluido en Android Studio (`jbr`)
- Windows con PowerShell.

## Comandos

Instalar dependencias (solo la primera vez):

```powershell
npm install
```

Copiar la web y sincronizar con Android:

```powershell
npm run cap:sync
```

Abrir el proyecto en Android Studio:

```powershell
npm run android:open
```

Compilar un APK debug desde consola:

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
npm run android:build
```

El APK queda en:

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

También se copia a `dist/JogoBonito-v3-debug.apk`.

## Icono y pantalla de arranque

El icono y el splash se generan con Python + Pillow:

```powershell
py scripts\make_icons.py
```

Genera:

- Iconos legacy en `mipmap-*` (`ic_launcher.png`, `ic_launcher_round.png`).
- Capas adaptive para Android 8+ (`ic_launcher_foreground.png` e `ic_launcher_background.png`).
- Splash en todas las densidades y orientaciones.
- Vistas previas en `dist/`: `icon-512.png`, `icon-preview.png`, `icon-adaptive-preview.png` y `splash-preview.png`.

El diseño es un escudo lima con balón, monograma **JB** y estrella dorada, sobre fondo verde de campo.

## Instalar en el móvil

Por USB con depuración activada:

```powershell
adb install -r dist/JogoBonito-v3-debug.apk
```

O copia el APK al móvil y ábrelo (tendrás que permitir “instalar apps desconocidas”).

## Importante antes de publicar

- El APK actual es **debug**: sirve para probar, no para Play Store.
- Para Play Store hay que generar un **AAB firmado** con un keystore propio.
- La versión final **no debe usar SheetDB ni Internet**. La capa local y el import/export JSON son la siguiente fase.
- Si el usuario desinstala la app sin exportar antes, pierde sus datos. Hay que añadir avisos y copias de seguridad.

## Siguiente fase: local + multiequipo

1. Sustituir SheetDB por almacenamiento local (SQLite/IndexedDB dentro del WebView).
2. Añadir varios equipos por dispositivo y un selector de equipo.
3. Exportar/importar equipos en JSON.
4. Compartir archivos con la hoja nativa de Android.
5. Quitar ajustes de API y toda la lógica de sincronización.
6. Probar en móvil real y generar un APK de release.
