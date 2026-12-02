# ⚽ Jogo Bonito Walking F.C. — Vestuario v3

Web estática para gestionar la plantilla, las convocatorias, las actas de cada partido y el ranking de leyendas. Sigue usando **Google Sheets + SheetDB**, así que no hay que migrar ningún dato: se leen y escriben los mismos campos de siempre.

Esta versión está pensada **primero para el móvil**: navegación inferior, hojas modales, botones grandes y toda la estadística en español de España.

## Qué hay nuevo en la v3

- **Mover jugadores entre equipos.** Después de generar los equipos, toca **⇄** en cualquier fila para pasarlo al otro equipo al instante. En ordenador también puedes **arrastrar la fila** de un equipo a otro. El marcador, las medias y el equilibrio se recalculan solos.
- **Pachanga arcade.** Minijuego de portada estilo arcanoides con balón de fútbol, ladrillos con guiños (VAR, resaca, chancla, siesta, kebab…), power-ups de cerveza e hielo, vidas, niveles y récord guardado. Se controla con el dedo en móvil o con las flechas en ordenador.
- **Inicio tipo panel de club.** Jornada siguiente, convocados, actas, goles, MVPs, último resultado, pichichi y récords del club en una sola pantalla.
- **Diseño moderno y responsive.** Sidebar en escritorio, barra inferior en móvil, modo oscuro/claro, tarjetas de jugador por niveles, podio, animaciones y `safe-area` para iPhone.
- **Estadísticas 100 % en español.** Media, Ritmo, Tiro, Pase, Regate, Defensa, Físico, Goles, MVPs, Partidos jugados, Victorias, Empates, Derrotas, % de victorias y Goles por partido.
- **Comparador de jugadores.** En Ranking → **Comparar**: elige dos leyendas y mira cara a cara sus atributos y sus números, con barras, veredicto y ganador por apartado.
- **Récords del club.** Pichichi, rey del MVP, mayor goleada y noche épica (máximo de goles en un acta).
- **Historial de actas editable.** Corrige un gol olvidado de cualquier jornada sin tocar la hoja. Los totales se recalculan con la **diferencia**: goles, MVPs y partidos jugados quedan siempre cuadrados.
- **Historial en la nube sin segunda API.** Las actas se guardan en la pestaña **Partidos** del mismo Google Sheets, con la misma URL de SheetDB y `?sheet=Partidos`.
- **Forma reciente (V/E/D)** por jugador y porcentaje de victorias calculado desde las actas.
- **Buscador, filtros y vistas.** Plantilla en tarjetas o lista, orden por media, goles, MVPs, partidos, nombre o posición; filtros por demarcación.
- **Ficha completa del jugador.** Radar de atributos, media en vivo, ajuste rápido por posición, foto, totales editables y trayectoria reciente.
- **Generador de equipos equilibrado.** Reparte porteros y equilibra la media con cientos de combinaciones.
- **Borrador persistente.** Si recargas sin querer, equipos, goles, MVP, fecha y notas siguen ahí.
- **Compartir y exportar.** Convocatoria y actas para WhatsApp, ranking para copiar, copia de seguridad JSON y estadísticas CSV.
- **Detalles de calidad de vida.** Toasts, confirmaciones, skeletons de carga, sincronización visible, modo offline con caché y avatares locales.

## Archivos

| Archivo | Uso |
| --- | --- |
| `index.html` | Estructura y pantallas |
| `styles.css` | Diseño responsive, temas y componentes |
| `app.js` | Lógica, API y estadísticas |

Sigue siendo 100 % estático: puedes abrir `index.html` directamente o subir los tres archivos a GitHub Pages, Netlify o similar. No hace falta compilar nada.

> 📱 **Versión Android:** el proyecto Capacitor y la guía de compilación están en [`README-ANDROID.md`](README-ANDROID.md).
>
> 🍎 **Versión iOS:** proyecto Xcode y opciones para probar en iPhone en [`README-IOS.md`](README-IOS.md).

## Pantallas

| Pantalla | Para qué sirve |
| --- | --- |
| **Inicio** | Resumen del club, próximo partido, último resultado, pichichi y récords |
| **Plantilla** | Convocar, filtrar, ordenar, fichar, editar fichas y generar equipos |
| **Partido** | Marcador, goles, MVP, jornada, fecha, notas y guardado del acta |
| **Historial** | Consultar, buscar, filtrar, compartir, editar o borrar actas |
| **Ranking** | Podio, tabla ordenable, forma, ficha y comparador de jugadores |

## Hoja de jugadores (ya existente)

La API de SheetDB se configura en ⚙ **Ajustes**. Por defecto usa la actual. Columnas esperadas:

```
id | nombre | posicion | pac | sho | pas | dri | def | phy | foto | goles | mvp | partidos
```

`posicion` admite `POR`, `DEF`, `MED` o `DEL`. Los campos que falten se rellenan con valores por defecto para no romper la app.

## Pestaña de actas (misma API, sin crear otra)

El historial reutiliza **la misma API** de SheetDB, apuntando a otra pestaña del mismo documento:

1. Crea una pestaña nueva en el mismo Google Sheets llamada **Partidos** (si aún no existe).
2. En la fila 1 escribe exactamente: `id`, `jornada`, `fecha`, `data`.
3. Abre ⚙ **Ajustes** y comprueba que **Pestaña de actas** dice `Partidos`. Guarda.
4. No hay que publicar una API nueva ni tocar la URL de la plantilla: la app construye `…?sheet=Partidos` automáticamente.

Cada acta se guarda como JSON en la columna `data`. **No edites esa columna a mano**; si quieres corregir algo, usa el botón ✏️ del historial.

> Si dejas la pestaña vacía, el historial funciona solo en ese dispositivo. También puedes usar una API independiente desde **Ajustes → Avanzado**.

## Cómo se recalculan las estadísticas

Cada acta guarda sus propios goles, MVP y jugadores. Al editarla:

1. Se calculan las estadísticas “antiguas” y las “nuevas” del acta.
2. Solo se envían a SheetDB las **diferencias** de cada jugador.
3. Si falla la conexión con algún jugador, el acta queda marcada con un aviso y un botón **Reintentar**; no se pierde nada.

Eliminar un acta también resta sus goles, MVPs y partidos. Si un jugador se borra de la plantilla, sus actas se conservan y dejan de afectar a los totales.

## Consejos

- El historial local vive en `localStorage`. Si limpias los datos del navegador, descarga antes una **copia de seguridad** desde ⚙ Ajustes.
- Con el plan gratuito de SheetDB, guardar un acta implica una petición por jugador. La app usa caché para no gastar lecturas en cada visita.
- Los cambios de nombre de un jugador se propagan también a las actas guardadas.
- En el editor de acta puedes **añadir o quitar jugadores** de un partido pasado; los partidos jugados se ajustan solos.
- El **modo claro/oscuro** se recuerda en el dispositivo. En móvil, el botón está en la cabecera.
- Para compartir el ranking o un acta, usa los botones de **Compartir**: copian el texto listo para pegar en WhatsApp.
- En **Partido**, el botón **⇄** de cada jugador lo cambia de equipo; en ordenador también puedes arrastrarlo. Es la forma más rápida de ajustar un 5 contra 5 después del sorteo.
- En **Pachanga arcade**, toca el campo para sacar. La cerveza ensancha la defensa y el hielo frena el balón. El récord se guarda en el dispositivo.
