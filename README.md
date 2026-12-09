# DETECT GPS

Aplicación iOS de asistencia a la conducción.

## Estado actual
- App nativa Expo: panel de conducción sin mapa interactivo.
- Versión web/PWA: mapa vectorial personalizado con MapLibre.
- Velocidad GPS en directo.
- Rumbo y orientación cardinal.
- Coordenadas y precisión GPS.
- Configuración iOS preparada para permisos de ubicación en segundo plano.

## Próximas fases
1. Seguimiento GPS en segundo plano con permisos explícitos.
2. Integración de fuentes oficiales de radares y avisos de carretera en España.
3. Aviso hablado a 500 metros indicando el límite del radar.
4. Pitidos progresivamente más rápidos al aproximarse al radar.
5. Detener los pitidos al pasar el radar. Sin avisos de exceso de velocidad.

Los avisos de radares aún no están activos: falta integrar y validar la base de datos de radares.


## Fuentes oficiales identificadas (9 de diciembre de 2026)

Se ha documentado el catálogo NAP de la DGT para radares fijos y las fuentes de incidencias DGT, SCT (Cataluña) y DT-GV (País Vasco) en `data/sources.json`.

**Estado honesto de integración:** las fuentes están identificadas, pero sus recursos todavía no se han descargado, interpretado ni contrastado. Por tanto, la aplicación no debe mostrar radares como activos ni emitir avisos reales todavía. La ficha de radares fijos DGT declara una actualización cada hora y excluye Cataluña y País Vasco.

## Motor de avisos

`src/radar-engine.js` contiene funciones puras para calcular distancias geográficas, seleccionar el radar más cercano, determinar el intervalo de pitidos según distancia, decidir el aviso hablado a 500 m y detectar el paso del punto. El motor no incorpora ubicaciones ficticias ni datos de radares.

## Próximo trabajo técnico

1. Descargar y validar el XML DATEX2 oficial (coordenadas, tipo, límite y sentido cuando estén disponibles).
2. Completar Cataluña y País Vasco con sus fuentes oficiales y documentar las lagunas restantes.
3. Convertir los registros validados a un formato común y probar el motor con datos reales.
4. Integrar avisos por voz y pitidos en la app nativa, con seguimiento GPS en segundo plano.


## Importador DATEX II de radares

Se ha añadido `scripts/parse_dgt_radars.py`, que convierte elementos `PredefinedLocation` con coordenadas válidas en `data/radars.json`. El importador:
- Rechaza XML que no contenga ubicaciones geográficas válidas.
- Filtra coordenadas fuera del ámbito geográfico español ampliado.
- Deduplica por coordenadas.
- Deja `speedLimitKmh` como `null`: no inventa límites que el feed no publica.
- No genera datos ficticios si falla el análisis.

Pruebas: `tests/test_radar_parser.py` cubre extracción de coordenadas y rechazo de XML vacío.

**Bloqueo de integración en producción:** el nuevo recurso DATEX2 v3.7 localizado aparece en el entorno `nap-test.dgt.es`, y su ficha no expone una URL de acceso directa en los metadatos visibles. No se debe programar una descarga de producción ni activar avisos hasta verificar el endpoint de descarga real y validar el XML recibido. La versión histórica en `infocar.dgt.es` no se tomará como actual sin comprobar su fecha de actualización.


## Cartografía vectorial personalizada

La interfaz del mapa utiliza MapLibre GL JS y el estilo oscuro de OpenFreeMap como base vectorial. El adaptador de compatibilidad está en `src/maplibre-bridge.js` y aplica la paleta propia de DETECT GPS a carreteras, agua, edificios, zonas verdes y etiquetas.

OpenFreeMap publica una instancia gratuita que declara no imponer límites de visualizaciones ni solicitudes, no requiere clave API y ofrece descargas semanales del planeta para autoalojamiento. La atribución de OpenStreetMap/OpenMapTiles debe mantenerse visible.

**Estado:** la versión web/PWA incorpora un panel para descargar la zona visible en varios niveles de zoom. Las teselas vectoriales, el estilo y los recursos servidos desde OpenFreeMap se guardan en Cache Storage y el service worker intenta servirlos cuando no hay conexión. Hay un límite preventivo de 1.800 teselas por descarga para evitar guardar áreas excesivas.

**Limitaciones importantes:** esta primera implementación está en la versión web/PWA (`index.html`), no en la app nativa Expo (`App.js`). Requiere abrir la aplicación con conexión y descargar previamente cada zona. La disponibilidad real depende de la cuota de almacenamiento del navegador y del soporte de caché del dispositivo. La búsqueda de destinos y el cálculo/recalculo de rutas siguen dependiendo de servicios online; todavía no hay navegación ni cálculo de rutas completamente offline. Pendiente de prueba real en iPhone y Android.
