# Seguimiento de calidad de Inhouse Read

## 2026-12-13 · referencia 1.9.0

Fuente [354f7a9](https://github.com/miguelcoxcaballero/inhouse-read/commit/354f7a926f6b41957671d607275ab79a2ed79ce0). [Deploy](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/46875233649) correcto. La rama gh-pages referencia main-Ds9oebkg.js. Falta comprobar HTTPS y comportamiento público. [CI original](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/46875233670) sobre el build local, sin equivalencia física demostrada.

- Vitest 9520 pasan, 6 omitidas. Playwright general 578 pasan, 3 fallan incluso al reintentar. Voces reales 318 pasan (motor 21, lectura 15, idiomas 41, Supertonic 241). No acredita naturalidad, sincronía ni autonomía.
- Job 143439548919, native-legacy-shelf-return-contract:88. IndexedDB completó la preparación, pero no se encontró el lomo en 8 s. No llegó al cierre. Comprobar lectura inicial y montaje.
- Job 143439548720, shelf-motion-performance:580. Texturas 34 antes y 35 al reanudar, resolución estable. Separar asignación diferida de fuga repitiendo el ciclo y registrando altas y liberaciones.
- Mismo job, shelf-zoom:80. Tras tres movimientos de 20 px separados por 16 ms y soltar a 64 ms, pan horizontal ≈60 px, sin superar 61 en 3 s. Trazar reloj de eventos y primer cuadro de inercia en rust-ui/src/shelf_zoom.rs. No relajar aserciones.

Reproducir en checkout limpio del SHA, Node 22, Python y rustup según rust-toolchain.toml. Repetir en candidato con mismo equipo, versión Chromium, trazas y orden. Conservar también fallos y reintentos.

```sh
npm ci
npx playwright install --with-deps chromium
npm run build
PLAYWRIGHT_SUITE=general npx playwright test native-legacy-shelf-return-contract shelf-motion-performance shelf-zoom --grep 'el regreso nativo|mobile room stays idle|a finger flick' --workers=1 --retries=0 --repeat-each=3 --trace=on
npm run test:unit
for suite in engine reading languages supertonic general; do
  PLAYWRIGHT_SUITE=$suite npx playwright test --workers=1 --retries=0 || exit 1
done
```

## Protocolo previo a cambios de producto

Primero reproducir las tres regresiones, luego gestos y voz, después apertura y memoria, persistencia concurrente y resto de pantallas. Mantener PDF, EPUB, MOBI, AZW3, FB2 y CBZ sin DRM. Conservar originales y estado, probar migración y reversión con copias. Web y Android se evalúan por separado. Mover lógica a Rust o Android solo con equivalencia y beneficio medido. No tocar vendor ni publicar APK.

Por versión guardar SHA, URL, hashes y licencias del corpus, comandos, dispositivo, sistema, navegador, DPR, Hz observados, batería, temperatura y trazas sin datos privados. Alternar referencia y candidato, cinco pares por perfil tras calentamiento, arranque frío separado. Móvil modesto, móvil físico 120 Hz, tableta y escritorio. Repetir web con CPU normal y 4× limitada. Biblioteca de 1000 libros, PDF de 500 páginas con imágenes, EPUB largo y muestra de cada formato. Capturar al menos 60 s por gesto sostenido y 100 acciones discretas. P50/P95/P99 por rango más próximo, sin eliminar colas. Comparar por escenario y peor perfil, nunca mezclar hardware. Usar Perfetto FrameTimeline y presentación real en Android, trazas Chromium para diagnóstico. RAF simulado no acredita FPS.

## Diez evaluaciones independientes

Cada fila exige evidencia original revisable de todas sus pruebas. Cada prueba vale 100 × casos conformes / casos previstos en la matriz fijada antes de ejecutar. Puntuación de fila = mínimo de sus pruebas y perfiles sin redondear. Ausencia de trazas, casos omitidos o evidencia solo simulada para un requisito físico = NV. Sin media si falta una fila. Meta ≥95 por fila y ≥97 de media. Cualquier pérdida, corrupción, bloqueo grave o regresión crítica veta la aprobación. Exigir además el umbral de fluidez en cada interacción sostenida. No sustituir pruebas por autoevaluación.

|Área|Condiciones de conformidad|Estado|
|---|---|---|
|Fluidez|≥99% dentro de 1000/120 ms, incluidos cuadros perdidos en el denominador, cero tareas >50 ms en scroll lento y rápido, zoom, página, transición, menú, selección y arrastre|NV|
|Latencia|Entrada a respuesta visible P95 ≤50 ms y P99 ≤100 ms, apertura local caliente P95 ≤500 ms y arranque frío P95 ≤2 s|NV|
|Lectura|Vídeo sin blancos ni saltos, posición y selección restauradas tras giro, cambio de fuente y cierre. Voz sin omisiones, duplicados ni audio obsoleto al cambiar página, velocidad o voz|NV|
|Android|Trazas y pruebas nativas de gestos, archivos, restauración, audio bloqueado y trabajo en segundo plano, sin depender de la vista web en las rutas migradas|NV|
|Energía|Medidor físico, brillo y red fijos, 20 min por reposo, lectura y voz. Sin aumento de julios frente al control más allá del error instrumental, sin actividad periódica propia en reposo|NV|
|Memoria|Pico PSS sin aumento, crecimiento residual ≤5% tras 30 aperturas y cierres, sin OOM ni recursos huérfanos bajo presión|NV|
|Sincronización|Dos dispositivos, edición simultánea, corte, muerte de proceso y reconexión. Convergencia ≤5 s con red estable, conflictos recuperables e indicador veraz|NV|
|Diseño|Capturas y vídeos claro/oscuro, movimiento reducido, teclado, lector de pantalla y texto 200%. Sin recortes ni cambios visuales no aprobados, contraste WCAG AA|NV|
|Arquitectura|Build limpio, pruebas de contratos y equivalencia, límites de módulos documentados, verificación de vendor y compatibilidad de datos|NV|
|Fiabilidad|Unitarias, E2E, voces y comprobaciones públicas sin fallos, omisiones ni reintentos. Archivos originales idénticos por hash|NV|

En cada ciclo añadir problema, causa confirmada, cambio, mediciones emparejadas, evidencia, regresiones, decisión, versión y comprobación pública. Las entradas de diagnóstico no son versiones de producto.

## 1.9.1 · transporte de voz en WebViews sin fromBase64

Referencia 354f7a9. El decodificador convertía la cadena binaria con Uint8Array.from y una llamada por carácter. El candidato reserva el búfer final y copia por índice. No afecta al códec directo, al modelo ni al contenido de los archivos.

Microprueba V8 aislada con Date.now, sin fromBase64, atob identidad sobre una cadena binaria de 131072 bytes (0…255 repetido 512 veces), tipo float32 y forma [32768]. Ocho decodeTensor por lote, una ronda de calentamiento y siete alternando el orden de las versiones. Comprobar longitud y último byte tras cada llamada. Lotes en ms:

- Base 91, 88, 92, 91, 95, 87, 89. Mediana 91.
- Candidato 43, 44, 39, 44, 42, 38, 39. Mediana 42.

Prueba aislada del adaptador con puente simulado: 100 fallos consecutivos de begin y dispose dejan 100 listeners en la base y 0 en el candidato. 96 comprobaciones de bytes y rechazo de longitudes erróneas por versión (dos códecs, dos tipos, doce tamaños). Pruebas de integración añadidas a tests/unit/native-ort.test.js, pendientes de CI. No mide síntesis completa, latencia audible, energía ni Android real. Sin cambios en las puntuaciones. Los tres fallos previos de estantería siguen abiertos.

Para resumir una traza ver el formato en scripts/interaction-report.mjs. Ejecutar node scripts/interaction-report.mjs --self-test y node scripts/interaction-report.mjs traza.json. Las pérdidas calculadas son estimaciones, contrastar con FrameTimeline.

## 1.9.2 · suspensión del temporizador de versiones web

Referencia 0bcc854. El callback evitaba la petición en segundo plano, aunque el intervalo seguía programado. Suspenderlo mientras la página esté oculta o sin red. Al volver a primer plano o recuperar la conexión, conservar la comprobación de lectura y actividad y permitir un único intervalo. Sin cambios en el actualizador Android.

Prueba V8 sobre initContentFreshnessChecks con reloj, eventos y red simulados. Empezar visible sin service worker. En cada uno de 100 ciclos ocultar, desconectar, mostrar, reconectar con la aplicación ocupada, enfocar y volver a emitir visibilitychange en reposo. Contar intervalos activos al ocultar y al mostrar sin red. Base 100/100 y 100/100, candidato 0/100 y 0/100. Ambos sin consulta inicial, máximo un intervalo en primer plano y 100 consultas en reposo. El identificador de temporizador 0 es válido. Prueba Vitest añadida en content-freshness.test.js. No se midieron despertares físicos ni julios. Métricas de energía y demás áreas siguen NV.

### Comprobación de 1.9.2

[Pages](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49114050270) publicado desde a1c620b. Comprobados en gh-pages main-C6-tD7Hc.js y shelf-launch-cache-BEsS-6hl.js con versión 1.9.2. HTTPS directo pendiente. [CI](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49114050333) con 9523 unitarias correctas y 6 omitidas, incluidas 9 correctas de native-ort y 15 de content-freshness. Voces 21 + 15 + 41 + 241 aprobadas. Grupo 3/6 en rojo por tres reintentos de EPUB (dos montajes de foliate-view a 8 s y una salida a 30 s). No atribuirlos al motor de voz sin aislar la causa. Grupos 1, 2 y 6 pendientes al registrar.

## 1.9.3 · composición de capas de la estantería

Referencia a1c620b. El shader native_room_shaders.rs devuelve vec4(0.) antes de leer una capa desactivada. Se retira su DataTexture auxiliar de 1×1 y se reutiliza el primer fotograma validado. Sin cambios en shader, resolución, tiempos ni aserciones de energía. En V8 con renderizador y política de geometría simulados, 100 ciclos con 3, 2 y 1 capas (300 composiciones) mantienen todas las capas activas y sus indicadores. Identidades de textura incluidas las tres capturas: 4 → 3. Tras dispose: 0 en ambos casos. Repetir con tests/unit/native-room-cache.test.js y shelf-motion-performance:557 en Chromium. No demuestra una fuga ni confirma que explique el contador 34 → 35. Sin mediciones de VRAM ni cambios de puntuación.

### Comprobación de 1.9.3 y sincronización pendiente

[Despliegue de 9624bc4](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49119368580) confirmado en gh-pages. [Integración](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49119368576) en curso al preparar el siguiente cambio. En 1.9.2, live-room-sync:22 mostró dos lomos en lugar de uno al conectar el escritorio y pasó al reintentar (job 151080173231). Comprobar identificadores de Drive, manifiestos, IndexedDB y DOM antes de atribuirlo a duplicación de archivos. No deduplicar por nombre ni eliminar copias.

## 1.9.4 · propiedad de los datos de voz

Base 9624bc4. Cada respuesta del puente ONNX pasa por decodeTensor y NativeTensor.dispose no invalida el array. La sesión declara esa propiedad explícitamente. Piper usa directamente los Float32Array de esas respuestas y conserva la copia para las demás sesiones. Las entradas y salidas se liberan también al fallar la inferencia.

Ensayo aislado V8 de NativeSynthClient._run con sesión simulada y escalas fijas. 100 llamadas con 65536 muestras Float32 y 128 duraciones por llamada. Comparar todos los valores y contar las salidas cuyo buffer difiere del original. Base 200 copias (26 265 600 bytes acumulados), candidato 0 en modo independiente y 200 en modo prestado. Al rechazar run con sid, llamadas a dispose de las entradas 0 → 4. No equivale a memoria residente, aceleración audible ni mejora de batería. Añadidas aserciones de propiedad, validez después de liberar y error en tests/unit/native-synth-client.test.js y native-ort.test.js. Mantener NV hasta completar mediciones físicas.

## Verificación pública después de Pages

El trabajo verify-public abre HTTPS desde Chromium en perfiles nuevos sin cuenta, compara la versión con package.json, abre un PDF móvil y un EPUB de escritorio y vuelve a la estantería. Ejecutar localmente con npm ci, npx playwright install chromium y node scripts/check-published-reader.mjs. Solo se espera la propagación de Pages antes de empezar. Los fallos de interacción no se reintentan. Se registran tiempos de pared del escenario con vídeo activo, no tiempos físicos de fotograma. Revisar las capturas y vídeos del artefacto published-reader-evidence antes de calificar diseño. No cambia la versión de la aplicación.

### Resultados iniciales de producción · 1.9.4

[Chromium público](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49120890276) desde cf0024d confirmó versión 1.9.4 y main-DodZCIs0.js en la URL publicada. PDF 390×844, apertura 812 ms y cierre 3383 ms. EPUB 1280×900, apertura 857 ms y cierre 5084 ms. Sin pageerror. Una observación por escenario, movimiento reducido, perfiles limpios y vídeo activo. La apertura incluye la importación y el cierre incluye las esperas del controlador de pruebas. No comparar estos tiempos con P95 de apertura caliente ni certificar 120 Hz.

El observador de cierre registra en ms desde pointerdown el clic, la clase de cierre, la página retenida, la salida del lector, el montaje del libro de retorno, la entrega de la página y el final de la clase de cierre. Un campo ausente indica que no se observó esa transición. Son marcas DOM, no presentación en pantalla. El observador se desconecta al terminar.

[1.9.3 grupo 6](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49119368576/job/151096907427) completó 81 pruebas sin reintentar, incluida la igualdad de texturas tras reanudar y el gesto con inercia. Una pasada no descarta intermitencia. [1.9.4 unitarias](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49120457854/job/151100343950) 9526 aprobadas, incluidas las 11 de native-synth-client, y 6 omitidas. Continúan pendientes la revisión de capturas, las pruebas físicas y la convergencia bajo fallos.

## 1.9.5 · regreso con movimiento reducido

[Base 9454bbd, versión 1.9.4](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49123049456). Desde pointerdown, en ms, PDF y EPUB respectivamente. Inicio del cierre 3,2 / 4,1. Página retenida 91,9 / 65,8. Montaje del retorno 513,7 / 156,4. Entrega de página 1094,3 / 624,3. Fin del cierre 3176,6 / 4188,9. La mayor espera ocurre después de entregar la página, aunque las fases con movimiento reducido se configuren en 1 ms.

Conservar la página hasta vaciar la cola de cambios y dibujar el lomo. Evitar la creación del modelo de retorno únicamente con movimiento reducido, página retenida conectada y hueco reservado. Sin cambios en la persistencia ni en las fases con movimiento normal. Antes de actualizar Pages, exigir en Chromium cierre doble, reapertura en la página 2, cero vuelos de retorno y cero capas residuales. Repetir después el escenario HTTPS. Los tiempos de una sola ejecución no certifican fluidez.

## 1.9.6 · seguimiento de la vuelta directa

[Producción 1.9.5](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49124110733). El primer intento no obtuvo la nueva versión en 180 s. El segundo sí recibió main-C-O_lkdH.js y completó PDF y EPUB sin errores. Inicio de cierre 2,5 / 3,6 ms, página retenida 118,6 / 69,8 ms, entrega 874,7 / 424,7 ms, final 875,2 / 425,1 ms. Antes 3176,6 / 4188,9 ms hasta el final. Sin montaje de vuelo en ambos casos. Una muestra por perfil. Los tiempos externos completos fueron 2438 / 1754 ms. Sin conclusiones de FPS ni batería.

La comprobación de código en reader-book-timing.test.js:44 falló en 1.9.5 al introducir una variable para el modo reducido. La 1.9.6 conserva la llamada original y la desplaza después del retorno directo. Las 14 comprobaciones de ese caso pasan al ejecutarlas sobre ambos archivos desde V8. Se mantiene la prueba sin modificar. El grupo 6 de 1.9.4 pasó la prueba de texturas pero volvió a fallar el gesto con inercia. En live-room-sync:110 se observaron dos lomos en la segunda pestaña. Añadido diagnóstico solo en caso de fallo para comparar DOM, IndexedDB, PDF subidos y manifiestos del Drive de prueba. Mismos límites y aserciones. No hay deduplicación automática.


## 1.9.7 · importaciones en Android y diagnóstico de apertura

[Web 1.9.6](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49126105733) validada sin errores en los dos perfiles. PDF y EPUB respectivamente, una muestra por perfil. Apertura externa 837 / 2842 ms. Cierre desde pointerdown hasta el final DOM 804,6 / 538,3 ms. El escenario completo de cierre tardó 3116 / 2290 ms incluyendo automatización. [CI 1.9.6](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49126105728) con 9526 unitarias correctas y 6 omitidas. Continúa la investigación de la dispersión de EPUB. El ensayo público ahora distingue la inserción del elemento, la clase de lectura, las descargas de módulos y la comprobación externa. La inserción no prueba que el contenido ya se haya pintado. Solo se generan miniaturas de perfiles limpios y archivos de prueba públicos después de las mediciones.

El puente Android actual no notifica la llegada de nuevos archivos. Conservar su consulta en primer plano. El guard de Rust ya evitaba acceder a la cola oculta pero el intervalo seguía entrando en WASM. Ensayo V8 del adaptador con reloj y puente simulados, intervalo de 1 s, 60 s oculto, 3 s visible y 100 ciclos de visibilidad. Antes 60 llamadas de reloj oculto, después 0. En ambos casos 3 en primer plano, un intervalo tras los ciclos y cero tras detener. Probados los dos estados iniciales. Sin datos físicos de energía, RAM o frecuencia de CPU. Ninguna nota nueva.

Puerta previa a Pages con Vitest y WASM compilado. El ensayo diferencial de 300 colas conserva el reloj continuo de la referencia mediante inyección, sin cambiar el oráculo ni sus aserciones. Los dos casos nuevos ejercitan el reloj real de producción con tiempo simulado, incluyendo dos avisos consecutivos, acuse único y parada. Mantener la importación en curso cuando se oculte la página. No publicar APK. Para revertir, restaurar el adaptador y el registro en app.js junto con sus pruebas desde c645db5.


## 1.9.8 · continuidad de voz entre páginas

[Despliegue 1.9.7](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49128667815). Las 9 pruebas de importación pasaron y el cierre con reapertura pasó en 13,9 s. La web no devolvió la nueva versión en los primeros 180 s. Segundo intento con main-DWBNiRIA.js correcto. PDF / EPUB en ms desde change hasta montaje 438,6 / 184,7 y hasta comprobación 818,4 / 439,8. Tiempos externos de apertura 836 / 2078. La diferencia de EPUB se concentra antes del evento change, sin atribuirla al motor. Cierre DOM 1257,2 / 614,6. La dispersión requiere más muestras. Se revisaron las seis miniaturas públicas. Al iniciar en escritorio oscuro el fondo todavía no muestra la estantería y el papel de EPUB aparece claro. Investigar preferencia inicial y primer pintado sin imponer un cambio de tema a lectores con elección explícita.

CI 1.9.6 grupo 2, las dos pruebas de live-room-sync pasan. Grupo 3, 68 pasan, 4 intermitentes y 2 fallos de reader-return-canvas con movimiento normal. PDF adaptable no aparece en 8 s y el cierre EPUB permanece en is-reader-page-leaving tras 30 s. Sin cambios de límites. En 1.9.5 habían pasado. Siguen abiertos.

Voz. En el manejador JS de referencia, dos eventos done del mismo ID con el avance pendiente producen dos llamadas y un boundary tardío aún llega al resaltado. voice_advance incrementa el índice antes de esperar y voice_dispatch asigna un ID único al emitir el fragmento siguiente. Registrar un único ID terminado antes de ejecutar callbacks evita duplicados incluso reentrantes. Prueba en voice-session-wasm con el avance Rust real, promesa de página retenida, fin repetido, eventos obsoletos y continuidad con un ID nuevo. Incluir sesión y avance en la puerta previa a Pages. Revertir voice_session.rs y la nueva prueba si el avance normal cambia. Sin evaluación auditiva física ni nota nueva.


## 1.9.9 · color de página al iniciar

[Producción 1.9.8](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49129909115). Antes de publicar, 17 pruebas de importación y voz correctas y reapertura correcta. El caso nuevo con WASM verificó una sola petición de página, cero resaltados tardíos y continuidad del siguiente fragmento. El primer intento HTTPS superó los 180 s de propagación. El siguiente recibió main-Q2PApDs4.js. PDF / EPUB desde change hasta montaje 1924,1 / 235,2 ms y hasta comprobación 2038,7 / 548,7 ms. Cierre DOM 1976,2 / 623,6 ms. Hay mucha variabilidad y no se atribuye al cambio de voz. [CI 1.9.7](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49128667396) 9528 unitarias correctas y 6 omitidas. Grupo 3 con 74 correctas, incluidas las dos que fallaron en 1.9.6. Sin causa raíz confirmada para esos fallos intermitentes.

Las capturas públicas de 1.9.7 y 1.9.8 con perfil limpio muestran papel claro en EPUB abierto desde la interfaz oscura. Resolver el color inicial en la entrada de las preferencias del lector, usando el tema que ya resolvió la aplicación. Mantener el normalizador general y los datos guardados. Ensayo V8 del normalizador JS con dependencias de WASM ausentes, 3 modos de interfaz por 6 elecciones de papel por 3 tamaños. 54 casos correctos. Solo cambian los 3 sin tema y con la aplicación oscura. Se comprueba también antes de cargar el lector, desde shelf y desde UI con el módulo compilado. Validar visualmente en HTTPS. Para revertir, restaurar la normalización de 1.9.8 sin migración de datos.

Verificación pública. Se mantiene la alerta de propagación en 180 s y se observa hasta 420 s para registrar el retraso sin reiniciar el escenario. No se repiten interacciones fallidas. El informe incorpora fotogramas de las grabaciones WebM de perfiles sintéticos, fuera de la ventana medida. No son mediciones de FPS.

## 1.9.10 · liberación del lienzo de portada PDF

En d6dea11, al entregar el JPEG, la prueba todavía observaba el lienzo temporal de 900 × 600. El render y el codificador siguen recibiendo el mismo viewport y usan el mismo JPEG con calidad 0,9. Una vez terminado el trabajo, incluso si se canceló o rechazó, sus dimensiones pasan a 0 × 0. La liberación del documento retenido tras cerrar conserva su propia vida útil. Son dimensiones observadas con PDF.js simulado. Falta medir PSS, memoria de GPU y batería en hardware.

Reproducir con `npx vitest run tests/unit/pdf-cover-close-cancel.test.js tests/unit/cover-encode.test.js tests/unit/pdf-reader-wasm.test.js` después del build. La referencia falla en la aserción de liberación y conserva 900 × 600. El candidato pasa 32 pruebas. La suite diferencial recorre 150 guiones. Mantener sin verificar las puntuaciones de memoria y fiabilidad.

[Verificación pública](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49132064995). Chromium recibió 1.9.10 y main-wztsjzty.js. El PDF móvil y el EPUB de escritorio completaron apertura y vuelta a la estantería sin errores de página. Montaje desde `change`, 483,5 / 1923 ms. Cierre desde `pointerdown` hasta el final DOM, 857,6 / 633 ms. Una muestra por formato con instrumentación activa.


## 1.9.11 · Lectura limitada de portadas al preparar la estantería

[Producción 1.9.9](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49131169516). 106 pruebas previas y reapertura correctas. Propagación 372,5 s, superior al objetivo de 180 s. Revisadas capturas y muestras de las dos grabaciones. El EPUB de escritorio ya usa papel nocturno y el PDF móvil mantiene el claro. En ambos vídeos la estantería todavía falta a los 4 s y está presente a los 6,72 s, con Chromium de CI y vídeo activado. El montaje después de change tardó 559,1 / 1708,9 ms en PDF / EPUB. El cierre DOM tardó 934,9 / 594,4 ms. Investigar el primer pintado en frío por separado. Se integra sobre 22cc3c0 y se mantiene la liberación de lienzo PDF de 1.9.10.

El cálculo de la clave abría todos los Blob de portada simultáneamente. En V8 con 1024 lecturas asíncronas simuladas y una función de resumen de prueba, máximo de 1024 a 4 lecturas en curso. Cancelando en el primer turno, de 1024 lecturas y 1025 resúmenes a 4 lecturas y 0 resúmenes. Sin afirmar ahorro de RAM en un dispositivo. No se permite guardar una clave incompleta. Contrastar con la referencia congelada y SHA-256 real en Vitest. Las pruebas incluyen cancelación, fallo de lectura y respuestas desordenadas.

Medición en dos procesos Node 22 independientes con 1024 Blob de 64 KiB, calentamiento de 8 portadas, 5 pasadas y GC antes de cada una. Ejecutar node --expose-gc scripts/launch-key.bench.mjs reference y repetir con candidate. Comparar clave, tiempos y máximo RSS del proceso en KiB, que incluye Vite y los datos de entrada. Restaurar los dos módulos shelf-launch desde 22cc3c0 si se altera alguna clave o se confirma una regresión.

## 1.9.11 · comprobación de publicación

El verificador automático agotó el plazo de propagación. Cuando Pages sirvió `main-D3Q7XyFm.js` y la caché `shelf-launch-cache-Do2UmJBi.js` de la 1.9.11, se abrieron y cerraron un PDF móvil y un EPUB de escritorio en perfiles nuevos de Chromium, ambos sin errores de página. [Verificación inicial](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49133744412) · [Publicación de Pages](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49136039922).

## 1.9.12 · paneo ampliado a densidad nativa

La referencia 1.9.8 hace tres composiciones y trece renderizados completos en dieciséis desplazamientos de 18 px a DPR 3. Agotado el margen de 64 px, el render móvil descartaba la imagen reutilizable y seguía renderizando hasta soltar. Una captura al rebasar el margen redujo los renderizados de 13 a 3. En una comparación de 16 callbacks con CPU limitada 4× y Chromium SwiftShader, el P50 bajó de 12,4 a 3,7 ms y el máximo subió de 24,5 a 49,9 ms. Ese primer candidato no se publicó. Dos imágenes intermedias de 1170 × 2058 px mostraron un error medio RGB inferior a 0,016 sobre 255. La diferencia máxima en un canal fue 16.

La segunda implementación conserva el fotograma ampliado en el lienzo que ya presenta la sala. Si el lector va a reutilizar el contexto, guarda el fotograma en la ranura de inspección. La exportación 2D lee el fotograma vigente directamente. La prueba `reuses new full-density tiles` mantiene 3 renderizados, 13 composiciones, DPR mínimo de 3 y cero copias a texturas durante el recorrido, incluidas dos lecturas 2D en mitad del gesto. Después de incorporar 3512fe2, pasaron los tres recorridos de gestos y 21 unitarias dirigidas. Los dos PNG intermedios de la segunda implementación son idénticos a los del primer candidato y conservan la diferencia media inferior a 0,016 sobre 255 frente a la referencia.

En 32 pasos consecutivos a DPR 3, Chromium 153 con SwiftShader y CPU limitada 4×, 29 → 5 renderizados completos, P50 11,3 → 1,9 ms, P95 20,2 → 20,4 ms y P99 25,6 → 20,7 ms. Los tiempos corresponden a callbacks del navegador. La prueba de regresión reproduce la secuencia de dieciséis desplazamientos con `npx playwright test tests/e2e/shelf-zoom.spec.mjs --grep 'reuses new full-density' --workers=1 --retries=0`. El perfil de estantería admite el Chromium de Playwright instalado y registra P50, P95 y P99. La matriz física permanece sin verificar.

Pages sirvió `main-Byzji_yr.js` y la caché `shelf-launch-cache-CgHND0Hl.js` con versión 1.9.12. La verificación oficial y una sesión independiente abrieron y cerraron un PDF móvil y un EPUB de escritorio sin errores de página. [Verificación pública](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49135532022).

En Chromium, dos contextos independientes con Drive de prueba abrieron canales RTC y convergieron tras el arrastre de un libro, la modificación de su aspecto y el avance de lectura mientras el libro estaba abierto. El caso tardó 2,5 min de reloj, incluida su preparación.

El caso original de inercia falló en el primer candidato con un desplazamiento de 60 px exactos tras soltar. Persiste la incidencia histórica. Tres recorridos trazados sobre la referencia produjeron entre 11,8 y 12,8 px adicionales, con 16–16,1 ms entre el último movimiento y la suelta aun con entrega tardía. No se reprodujo el fallo en esos tres recorridos ni se atribuye al reloj sin una traza fallida. Mantener las aserciones originales. Los tiempos de callbacks y los contadores de dibujo no son tiempos de presentación.

La compilación conjunta pasó 24 pruebas unitarias y los tres recorridos de zoom, inercia y paneo. El retorno nativo fraccional volvió a fallar en la aserción inicial del lomo, antes del gesto de apertura. Se reprodujo el mismo fallo en la referencia 1.9.10. Su traza mostraba la escena montada a 8526,8 ms y la última respuesta registrada de un recurso local a 1029,1 ms. La traza no distingue compilación, preparación de modelos y primer dibujo. Una segunda ejecución en el candidato completó el cierre en 2296,6 ms de su reloj de movimiento, conservó el mismo contexto WebGL a DPR 2,75 y guardó dos PNG idénticos antes y después de exportar. La ejecución sigue registrada como fallo por superar el límite global de 60 s al final del caso. Mantener los límites y el diagnóstico de arranque.

### Referencia de lectura con un PDF de 500 páginas

Ejecutar `IHR_READER_CPU=4 node scripts/perf/measure-pdf-reader.mjs https://miguelcoxcaballero.github.io/inhouse-read/ 1.9.9` con el Chromium de Playwright instalado para exigir esa versión. Omitir el argumento de versión para medir la servida o usar la URL de un preview de una compilación concreta. El corpus de 2 392 964 bytes tiene SHA-256 `54863b386803ad0d1e03f04c200fd7d661953859bee9e040f7e0888eae9f4fe3`. Alterna tamaños de texto y comparte la fotografía CC0 documentada en el corpus de portadas. Es un PDF ilustrado sintético.

En producción 1.9.9, a 390 × 844 CSS px, DPR 3 y CPU limitada 4×, la primera página llegó al estado DOM de lista en 2061,5 ms desde `change`, con seis tareas largas. Doce avances desde `pointerdown` hasta la página lista dieron P50 233 ms y P95/P99 381,3 ms, sin errores de página. El primer intento del observador exigía una etiqueta sin el prefijo accesible y agotó su plazo aunque el documento se había abierto. Se conserva como fallo del instrumento. Los resultados incluyen solo un perfil y doce acciones. El contador de memoria mide el heap V8. La latencia visible, la memoria de GPU y las puntuaciones de lectura y rendimiento siguen sin verificar.

### Diagnóstico de arranque con 36 libros

En una recarga tras preparar la misma biblioteca sintética, Chromium con SwiftShader y CPU limitada 4× dio 10 172 ms hasta el primer cuadro de escena en 1.9.10 y 7012 ms en el candidato. El perfil atribuyó 3204 y 3219 ms respectivamente a `getProgramParameter`. Una repetición instrumentada del candidato dio 10 124 ms hasta el primer cuadro, de los que 2722,7 ms se emplearon en 34 consultas `ACTIVE_UNIFORMS`. El tiempo incluye la espera que introduce el controlador en esa llamada. Estos datos localizan un coste en el perfil software, con dispersión alta, y no acreditan una mejora de arranque ni latencia física.

Reproducir con `PERF_SPEC=startup PERF_ROUNDS=1 PERF_BOOKS=36 PERF_THROTTLE=4 PERF_TRACE_SHADER=1 PERF_OUT=/tmp/read-startup.json npx playwright test -c scripts/perf/scene-frame.config.mjs`, apuntando `PERF_DIST` al build evaluado. El perfil JSON incluye los enums de WebGL para contrastar `ACTIVE_UNIFORMS` (35718) y `ACTIVE_ATTRIBUTES` (35721).

En una recarga de la compilación 1.9.13, el observador registró el primer cuadro de la escena a 15 605,5 ms desde la navegación. Hasta ese punto hubo 32 consultas `ACTIVE_UNIFORMS` por 3247,8 ms. Los programas de `MeshPhysicalMaterial` sumaron 1823,6 ms en 15 consultas y los de `MeshStandardMaterial` 1045,2 ms en siete. Las 32 consultas `ACTIVE_ATTRIBUTES` sumaron 1,1 ms. El navegador ejecutó el perfil software con CPU limitada 4× y había una compilación concurrente en el entorno. Conservar como localización de costes. La comparación de latencia de arranque y el tiempo de presentación real siguen sin verificar.

En una repetición instrumentada, el navegador enlazó 29 programas antes de que la escena registrara su primer cuadro y utilizó 28. El único programa todavía sin uso era de tipo `RawShaderMaterial`. En este escenario, diferir los programas que se enlazan antes del primer cuadro y no se usan aún solo afectaría a uno.

Con 1000 libros sintéticos en la misma compilación, Chromium con SwiftShader y CPU limitada 4× tardó 204 106 ms hasta el primer cuadro de la escena y 250 497 ms hasta que quedó quieta. Había compilaciones y suites de navegador concurrentes en el entorno. En el perfil muestreado, `drawImage` acumuló 30,4 s, la reflexión de programas 13,6 s y la decodificación de texto 12,9 s. Casi todo el tiempo de `drawImage` pasó por el envoltorio de capturas nativas, que también intercepta las copias 2D ordinarias. Hace falta separar esos orígenes antes de atribuir el coste a las transferencias WebGL. Este dato registra un caso de estrés y queda fuera de las comparaciones de latencia física.

Con 160 libros, el instrumento `PERF_TRACE_CANVAS=1` midió 1280 copias entre lienzos HTML, 0,92 s acumulados en `drawImage` y 7,22 s en 30 consultas de uniformes. En ese perfil hubo 27,53 s hasta el primer cuadro y 30,15 s hasta quedar quieta. Cambian la biblioteca y la carga del equipo respecto al caso de 1000 libros.

### Densidad de la vista previa de la estantería

En un viewport móvil de 390 × 844 CSS px a DPR 3, una caché con la clave correcta y un PNG de 390 × 844 px aparecía en 1.9.13 mientras WASM seguía retenido. La prueba nueva espera a que se decodifique antes de comprobar el DOM. El navegador mostró un elemento de vista previa en la referencia y ninguno en el candidato. El candidato conserva los PNG válidos. El recorrido web a DPR 1 reutilizó exactamente los 228 206 bytes guardados y luego abrió el libro desde la estantería interactiva.

Pasaron las dos pruebas a DPR 3 con el candidato local, antes de renumerarlo a 1.9.15 para incorporar la publicación de sincronización de 1.9.14. La vista válida rellenó 390 × 783 CSS px con el PNG de 1170 × 2349 px y mantuvo los 1 343 731 bytes guardados. La vista inicial estaba disponible a los 472,3 ms del reloj del navegador incluso con WASM retenido. Después se comprobó la apertura del libro con teclado desde la estantería viva. La primera ejecución positiva había completado las aserciones y fallado al cerrar el contexto por compartir el directorio de trazas. La repetición usó un directorio dedicado.

### Continuidad al pasar una página física de PDF

En 1.9.12, con el corpus ilustrado de 500 páginas, los seis avances muestreados mostraron transparencia y blanco antes de que terminara el dibujo. El candidato conserva el lienzo y el texto anteriores montados hasta que los nuevos estén listos. Después libera los píxeles de la página anterior. La cancelación, el avance rápido y el cierre liberan el lienzo de destino descartado. El PDF en papel también evita reiniciar el mismo lienzo dos veces por eje.

Con `IHR_READER_CPU=4 IHR_READER_TURNS=6 IHR_READER_PIXELS=1 node scripts/perf/measure-pdf-reader.mjs URL VERSION`, Chromium 153 con CPU limitada 4× y DPR 3 leyó un píxel dentro de la foto repetida. La referencia obtuvo 32 muestras, de las que 10 fueron transparentes, 9 blancas y 13 del color final. Las 40 muestras del candidato conservaron RGBA (238, 93, 2, 255). La mediana hasta el cambio de página en el DOM fue 173,9 → 137,0 ms y el máximo 195,2 → 246,5 ms. Es una pareja corta con lecturas de píxeles y sin medición de pantalla ni de memoria de GPU. La consistencia de las colas permanece sin verificar.

La primera prueba táctil del candidato registró un desplazamiento residual de −70,86 px tras el avance. El nodo nuevo había copiado la transformación temporal del gesto anterior. La preparación de la página elimina ese estilo y la pista de composición al clonar las superficies. El recorrido original pasó con las mismas aserciones en la compilación 1.9.13. Pasaron 83 pruebas unitarias, incluida la comparación diferencial de 150 sesiones. En el candidato anterior pasaron nueve recorridos de orden de lectura, narración y fidelidad de imágenes.

La compilación 1.9.13 repitió los seis avances con 37 lecturas del mismo color y cero errores. En dos pares de doce avances con el orden alternado y sin lecturas de píxeles, P50 de referencia → candidato fue 240,1 → 232,0 ms y 249,7 → 121,9 ms. P95/P99 fue 342,6 → 486,5 ms y 468,5 → 170,2 ms. Estas rondas no confirman una mejora de cola. El recorrido de doble pulsación en cerrar y reapertura en la página guardada pasó con la compilación 1.9.13.

La verificación automática de la 1.9.13 agotó su plazo de propagación. Una vez servidos `main-B9sef61A.js` y `shelf-launch-cache-Cz5yRwOc.js`, la comprobación independiente abrió y cerró un PDF móvil y un EPUB de escritorio sin errores de página. [Trabajo de publicación](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49137956977) · [Propagación de Pages](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49139327748).

En las capturas públicas de 1.9.12 y 1.9.13 coincidieron todos los píxeles del PDF abierto y de los dos regresos a la estantería. En el EPUB abierto cambiaron 1348 de 1 152 000 píxeles, con diferencia media absoluta de 0,01455 sobre 255 entre canales RGB. Las capturas son de dos perfiles sintéticos de Chromium.

### Incidencia de marcadores y citas concurrentes en 1.9.12

Dos almacenes IndexedDB independientes parten del mismo libro. Cada uno añade un marcador y una cita sin ver lo que hizo el otro. Tras sincronizar A → B → A con manifiestos Drive simulados, los dos almacenes terminan sin el marcador ni la cita de A. La prueba de entrega directa pone en cola el marcador de A mientras B añade otro y quita el original. Tras intercambiar sus capturas, ambos terminan con el marcador de B y pierden el de A, sin lecturas ni escrituras de Drive en esa fase. El registro compartido decide actualmente sobre la lista entera. La incidencia queda abierta hasta verificar una convergencia que conserve las altas concurrentes y respete la retirada explícita.


## 1.9.14 · Marcadores y citas concurrentes

El informe de la versión 1.9.12 reproduce una pérdida de elementos al resolver toda una lista con una fecha única. Se conserva el formato value, at y device de cada campo. El registro opcional placeClocks asigna una fecha y un dispositivo a cada elemento, incluidas las retiradas observadas. Las citas se identifican por id y los marcadores por localizador o, si no lo tienen, fracción. No aplicar el algoritmo a listas con identidades duplicadas ni inventar retiradas de listas antiguas. Dos registros antiguos mantienen la resolución anterior. Un cambio directo en cola todavía no se ha visto en el dispositivo y no puede interpretarse como una eliminación local.

Antes de publicar en Pages, comprobar dos almacenes independientes con Drive simulado, entrega directa simultánea y entrega repetida tras quitar y reponer una cita. También se exige la suite de CloudSync. Queda por verificar el recorrido separado del fichero de progreso de Drive, los límites de 100 marcadores y 200 citas, la convivencia con clientes antiguos que escriban y los conflictos del mismo elemento. No certificar la ausencia de pérdidas. No hay migración destructiva ni eliminación de documentos. Para revertir, restaurar los módulos de copia de 6e0a346 y preservar los manifiestos.

[Medición de portadas 1.9.11](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49133744412/job/151148019898) con 1024 entradas. Claves SHA-256 idénticas. Referencia 99,5 / 73,5 / 77,8 / 67,6 / 57 ms y pico RSS 372404 KiB. Candidato 50,4 / 53,3 / 77,5 / 62,2 / 56,3 ms y pico 203932 KiB. Medianas 73,5 y 56,3 ms. No son mediciones de Android. La verificación pública de esa versión no obtuvo el recurso en 420 s y la siguiente versión ya estaba publicada al reintentar.

El fallo de live-room-sync en 1.9.10 registró dos subidas de PDF con el mismo MD5 e identificadores diferentes en el Drive simulado. No fusionar por checksum, puede haber copias deliberadas. En 1.9.7 y 1.9.8 se reprodujeron los fallos de inercia y de giro a densidad alta. Se mantiene la investigación sin alterar aserciones.

La 1.9.14 superó la comprobación de PDF y EPUB en Chromium sobre Pages. El navegador independiente también recibió `main-Bkpyfn4D.js` y `shelf-launch-cache-BT4HcOi3.js` y comprobó el PDF móvil sin errores de página. [Verificación pública](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49138697923/job/151165263774).

## 1.9.15 · Densidad mínima de la vista previa

Pasaron 106 pruebas unitarias dirigidas y los cinco recorridos de arranque en la compilación 1.9.15. Incluyen web a DPR 1, emulación del contenedor Android, web a DPR 3, cambio de iluminación y rechazo del PNG de baja densidad mientras WASM sigue retenido. En el arranque válido a DPR 3 volvió a mostrarse el mismo PNG de 1170 × 2349, con el primer acceso al nodo a 438,5 ms del reloj del navegador. Se comunicaron 390 × 783 píxeles CSS. El recorrido abre el libro tras entregar el control a la escena 3D. Prueba reproducible con `npx playwright test tests/e2e/shelf-launch.spec.mjs --workers=1 --retries=0`. Sin medición física de nitidez ni frecuencia de pantalla.

La comprobación automática agotó su plazo de propagación. Tras completar el despliegue de Pages, la ejecución independiente recibió `main-Byc3PZUX.js` y `shelf-launch-cache-Dne-QrnY.js`. PDF móvil y EPUB de escritorio abrieron y regresaron a la estantería sin errores de página. Frente a 1.9.14, el PDF abierto y la estantería de escritorio coincidieron píxel a píxel. En la estantería móvil tras cerrar el PDF cambiaron seis píxeles. La captura móvil inicial de 1.9.15 tomó la pantalla antes del primer cuadro de la sala. El recorrido público de giro a DPR 3 agotó su límite de 30 s durante la animación, a progreso 0,9806. El lienzo del último cuadro observado tenía 1170 × 2349 píxeles. Esta ejecución queda registrada como fallo de latencia de extremo a extremo en Chromium con renderizado por software. [Publicación](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49141457648) · [Propagación](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49142050846).

Con movimiento reducido, la ejecución pública adicional pasó en vista frontal e isométrica. El mínimo observado fue DPR 3 para 390 × 844 CSS px y 2,75048 para 393 × 852 CSS px a DPR 2,75. Se tomó un cuadro en cada orientación. La latencia del giro animado queda abierta.


## 1.9.16 · Separar el avance de las anotaciones

La 1.9.14 superó las 82 pruebas dirigidas de sincronización, incluidas las tres reproducciones de concurrencia y reenvío. La validación pública de PDF y EPUB acabó sin errores. La ruta de progreso seguía copiando las listas del archivo de posición cuando ganaba su fecha de lectura. Una página más reciente podía deshacer la fusión de marcadores o recuperar una cita retirada.

Reutilizar la identidad compartida que ya protege la ubicación en la estantería. Proteger solo campos ya presentes como listas, incluidas las vacías. La cuenta, los libros sin identidad compartida, la página, el historial y la lectura inicial de un campo ausente siguen la ruta existente. No fusionar por texto ni eliminar archivos. Añadir a las pruebas previas un caso unitario y un recorrido con dos bases independientes, archivo de progreso desfasado y nueva sincronización de manifiestos. Verificar los dos almacenes antes de afirmar convergencia. La interoperabilidad con clientes antiguos que solo escriben el archivo de progreso sigue sin verificar. No asignar nota.

El trabajo de 1.9.16 quedó cancelado en la cola de Pages cuando se encoló la 1.9.17. El código de 1.9.17 incorpora ese cambio. [Trabajo cancelado](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49141597984).

## 1.9.17 · Compatibilidad de listas vacías

Las suites completas de 1.9.14 y 1.9.15 detectaron en el escenario 3, paso 18 de cloud-differential, seis diferencias por placeClocks vacío. En ambas ejecuciones pasaron 9545 pruebas, una falló y 6 se omitieron. La prueba diferencial queda intacta y pasa a ser requisito previo de publicación. Omitir los relojes solo si tampoco hay retiradas. El nuevo caso de biblioteca contrasta una lista virgen con otra tras borrar su último elemento. No se toca la información ya guardada.

## 1.9.18 · Estado físico y densidad táctil

### Densidad con pantalla táctil y trackpad

Con Chromium emulando 760 × 560 CSS px a DPR 2,25, el `pointer` principal era fino y `any-pointer` indicaba un puntero grueso disponible. La referencia 1.9.15 presentó el primer fotograma de la sala a DPR 2. El candidato conserva al menos DPR 2,25 en el primer cuadro y en cada muestra durante el giro hacia la vista isométrica. El primer ensayo usó los mismos módulos WASM de 1.9.15 para aislar el cambio web. Reproducir con `npx playwright test tests/e2e/shelf-zoom.spec.mjs --grep 'primary pointer is fine'`. Falta comprobar una tableta física.

### Resolución de identidades del estado físico de la sala

Cada pose buscaba su libro desde el principio de la lista. En el caso de 64 libros, los módulos de interfaz y estantería leían el identificador 2080 veces. El candidato lee los 64 una vez, conserva el primer resultado ante duplicados y mantiene las identidades UTF-16. La geometría, los formatos antiguos y el orden del estado publicado conservan sus contratos. Pasaron 62 unitarias dirigidas.

Cinco parejas con el orden alternado, usando el WASM de producción en Node 24. Medianas y máximos en ms. La referencia es 1.9.15. Candidato basado en 1.9.17. Coincidieron todos los bytes al convertir el estado de ida y vuelta, incluido el SHA-256 del formato portátil. Comando `node scripts/perf/measure-room-identity.mjs RUTA_REFERENCIA RUTA_CANDIDATO` después de compilar ambos.

|Libros|Mediana al convertir a Drive|Mediana al adaptar a otro dispositivo|Máximos respectivos|
|---|---:|---:|---:|
|1|0,139 → 0,178|0,059 → 0,098|0,166 → 1,152 / 0,133 → 0,472|
|36|3,956 → 0,695|2,184 → 0,354|4,471 → 0,985 / 2,911 → 0,587|
|160|35,017 → 1,401|35,979 → 0,924|36,979 → 1,802 / 38,357 → 2,188|
|1000|1587,685 → 8,742|1453,493 → 6,207|1613,004 → 30,326 / 1573,108 → 22,731|

La serie mide la conversión de identidades y coordenadas. Falta cronometrar el ciclo completo de persistencia, transferencia e instalación del estado en hardware físico. Las colas de mil libros aún superan el presupuesto de 8,33 ms en este ensayo.

La compilación 1.9.18 pasó 129 unitarias, incluidos los 70 escenarios diferenciales de sincronización. Pasaron el paneo a DPR 3 y el giro en pantalla táctil con trackpad. El recorrido de colocación entre dos navegadores agotó el plazo al montar la segunda estantería durante la ejecución paralela. En solitario, con las mismas aserciones, pasó en 1,6 min. Verificó la colocación final mientras Drive y el canal de estado fiable estaban retenidos, el cambio de tamaño, la recarga y el rechazo de un cuadro antiguo.

Pages sirvió `main-B54jL_Lk.js` y `shelf-launch-cache-CKD_N2Lt.js` con versión 1.9.18. El verificador oficial comprobó PDF móvil y EPUB de escritorio. El primer intento independiente agotó el plazo antes de terminar el despliegue. [Verificación pública](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49146173437/job/151184213536).

La captura de la estantería isométrica de 12 libros a DPR 3 coincidió píxel a píxel entre el artefacto publicado de 1.9.17 y el build de 1.9.18. Ambos PNG miden 1170 × 2532 y tienen SHA-256 `17f9664e244f856269dd3f18629280cb223b34cca73c949701aa96d044af1ea7`. Se comprobaron los 12 lomos antes de capturar e inspeccionar las imágenes. El ensayo usa Chromium SwiftShader y representa una vista en reposo.

El APK publicado 1.1.27 abrió la estantería interactiva en el emulador Android 15. El comprobador se detuvo porque buscaba el inicio de sesión directamente en la estantería, mientras el control de producción está dentro de «Cuenta y ajustes». El comprobador ahora abre ese menú cuando corresponde. Pasaron 62 pruebas Python, que incluyen los dos recorridos de acceso. Queda por repetir el ensayo del APK y completar su comprobación de lectura. [Ejecución del emulador](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49143412859).


La repetición con el APK 1.1.27 en Android 15 emulado abrió la estantería y llegó a la pantalla de acceso de Google. Importó un PDF mediante un URI de contenido y comprobó el modo lectura al abrir, pasar al fondo, volver y cerrar. El WebView ocupó 1080 × 2214 píxeles. Es una prueba del APK publicado y del modo de la ventana en el emulador. [Ejecución completa](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49146186820).

## 1.9.19 · Color de página desde la primera imagen

[1.9.17 en producción](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49143332568). 9549 pruebas unitarias aprobadas y 6 omitidas. Las 86 pruebas dirigidas de sincronización incluyen la comparación de 70 escenarios sin cambiar el oráculo, la eliminación del último elemento, la recepción de una página reciente con anotaciones antiguas y dos bases locales independientes. La cola de Pages omitió la 1.9.16 y publicó el cambio junto con la corrección de la 1.9.17. El primer intento HTTPS superó 420 s. El segundo recibió main-CFOE4rNC.js y verificó PDF y EPUB sin errores. Montaje desde change 697,8 / 2460,4 ms y cierre DOM 1037,2 / 653 ms. No son percentiles.

En el vídeo de escritorio oscuro de 1.9.17 se observó una pantalla de carga clara a 9,76 s y papel nocturno a 11,12 s. Aplicar los colores del lector antes de revelar la pantalla. Las cinco paletas conservan sus códigos en un ensayo del adaptador con nodos simulados. Playwright bloquea la descarga de Foliate y comprueba el fondo calculado de cabecera, página y área de lectura durante la espera y después del montaje. Se mantiene la comprobación de accesibilidad y de voz. Registrar por separado aparición del canvas y primera entrega de la escena, primera pintura de contenido y tareas largas hasta la captura de inicio. No atribuir una mejora de velocidad al contorno de carga ni confundir entrega con presentación física.

La 1.9.19 sirvió `main-a3qNhSi7.js` y `shelf-launch-cache-D3DjM2Q9.js`. El verificador de Pages y una ejecución independiente abrieron y cerraron un PDF móvil y un EPUB de escritorio sin errores de página. [Verificación pública](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49146381447/job/151189861088).

## 1.9.20 · Entrega directa con el lector abierto

Los cambios de marcadores y citas se aplican como altas y retiradas sobre el registro actual dentro de IndexedDB. El panel del lector vuelve a leer sus listas mientras está abierto y descarta respuestas de una apertura anterior. El recorrido con dos navegadores verifica los dos índices locales y ambos paneles antes de soltar la escritura del manifiesto de Drive. El candidato anterior, basado en 1.9.17, completó altas y retiradas en 56,6 s de tiempo de prueba después de corregir la simulación de selección de texto.

Se reprodujo el descarte de un estado superior a 2 MiB con 1000 libros y dos citas de 1200 caracteres por libro. Los paquetes nuevos contienen registros v1 que se pueden aplicar por separado, con los cambios más recientes en el primer paquete. El ensayo del adaptador comprobó el libro reciente primero, el reensamblaje de las 1000 entradas y una pausa de transporte entre partes. El buzón cifrado sigue limitado a la primera parte. Drive guarda el manifiesto completo. Falta medir latencia y memoria en dispositivos físicos y con bibliotecas más grandes.

Al actualizar una posición directa, se reprodujo una regresión de portada local 15 → 11 antes de guardarla en Drive. El flujo directo conserva los bytes y la revisión local pendiente. La siguiente sincronización durable sube la portada y comprueba su revisión junto con los bytes.

El build 1.9.20 pasó 176 unitarias dirigidas, incluidos los 70 escenarios diferenciales de sincronización, y seis recorridos en Chromium con un solo trabajador. Se verificaron la colocación final con el manifiesto retenido, el arrastre entre móvil y escritorio, la reapertura, los cambios y retiradas de marcadores y citas, dos pestañas sin RTC y la carga del lector en modo nocturno.

La primera suite completa detectó que el contador de referencias WASM de los modelos 3D bajó de 400 a 370 mientras se ejecutaba una prueba que esperaba igualdad exacta. La suite creaba modelos de calentamiento y comparación sin liberarlos. Ahora los libera al terminar cada comparación, conserva el oráculo de igualdad y pasa las seis pruebas de ese archivo. La corrección afecta al montaje de pruebas.

La misma ejecución encontró un doble de pruebas RTC que todavía exponía el último paquete como texto. El doble ahora ofrece los dos mensajes del estado dividido y comprueba su cola binaria al abrir el canal. Pasaron 80 pruebas de protocolo, transporte y RTC tras actualizarlo.


## 1.9.21 · Giro de estantería en equipos lentos

En las ejecuciones de 1.9.7 y 1.9.8 con GPU por software, el segundo giro a densidad completa seguía en 0,9851 y 0,9988 al agotar 30 s. El reloj aceptaba como máximo 50 ms de cada intervalo. Ahora acepta hasta 100 ms desde el tercer intervalo consecutivo de 250 ms o más, y vuelve al límite anterior en el primer intervalo normal. En la simulación con intervalos fijos de 250 y 2.000 ms pasa de 14 a 8 pasos. Los ensayos a 8,33, 16, 50 y 100 ms no cambian. Esto mide la progresión lógica, no FPS físicos. Antes del despliegue se exige equivalencia en las secuencias de referencia y el recorrido de ida y vuelta a densidad completa en Chromium. Registrar el reloj de entrada si falla el ensayo de inercia.

En [producción 1.9.19](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49146381447/job/151189861088) las muestras del vídeo EPUB conservaron el fondo oscuro. En el arranque las tareas más largas duraron 1.446 ms en el perfil PDF y 2.158 ms en el perfil EPUB con GPU por software. El arranque sigue pendiente.


## 1.9.22 · Reanudación de voz tras cambiar la cola

Si la frase conservada ya salió del mapa, truncateAfter eliminaba las siguientes pero dejaba nextTime con el final descartado. En el modelo del reloj web con una frase de 1 s, otra de 4 s y recorte a 1,10 s, el reemplazo quedaba programado a 5,03 s en vez de 1,13 s. Esta diferencia de 3,90 s es aritmética de programación, no una medida acústica. Ambos reproductores recalculan ahora el final de las unidades retenidas incluso si la colección queda vacía. Se mantiene la distinción entre cola agotada y parada explícita. Validar en WASM con reloj web controlado y puente Android simulado, incluida una marca interna de página y recibos tardíos. Pendiente comprobar la salida física.

La [puerta de publicación de 1.9.21](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49149521927/job/151198386843) superó 245 pruebas dirigidas y cuatro recorridos de navegador. El ensayo completo de giro de ida y vuelta pasó en 43,6 s incluyendo preparación. No es una medida de FPS. La verificación pública de 1.9.20 agotó el plazo de propagación.


## 1.9.23 · Marcas de página en la narración de Android

En el puente PCM se buscaba cada marca desde el principio de la lista y se recorrían los cortes previos para descartar duplicados. Después de la ordenación estable, eliminar duplicados y recorrer una vez los límites evita esas búsquedas cuadráticas. Comparación de los algoritmos en V8 con 1.000 conjuntos sintéticos y 25.182 cortes equivalentes. Validar en el módulo compilado la forma de onda byte a byte, marcas repetidas, inválidas y en los extremos. Pendiente medir el tiempo físico en Android.

[1.9.22](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49152134649/job/151203443288) pasó 280 pruebas dirigidas y cuatro recorridos en Chromium. La suite completa dio 9.562 aprobadas, seis omitidas y un fallo también observado en 1.9.21. ReaderExperience expone 39 métodos desde la incorporación de refreshPlaces en 1.9.20. Se comprueba expresamente su presencia y se mantiene la validación del despacho Rust de todos los miembros antes de publicar.

La verificación pública de 1.9.21 tampoco vio la nueva versión en 420 s. Conservar el aviso a 180 s y la comprobación estricta de versión. Continuar observando hasta 900 s y evitar descargar los mismos módulos en cada consulta al HTML. Simulando una propagación de 550 s se hicieron 60 solicitudes en vez de las 168 de consultar los tres archivos en cada intento. Los errores HTTP y las interacciones fallidas siguen deteniendo la prueba.

## 1.9.24 · Conservar cambios concurrentes

### Anotaciones confirmadas antes de enviar el estado

Un ensayo entre dos lectores registró la cita de la página 2 en IndexedDB, pero su dispositivo recibió la cita de la página 4 antes de publicar la propia. Ambas bases terminaron con solo la cita de la página 4. La prueba unitaria de 1.9.20 reproduce esa ventana dejando pasar la entrega directa entre la transacción local y la notificación de captura.

La transacción del lector registra las altas y retiradas observadas junto con las anotaciones. La recepción directa y la copia durable fusionan esos cambios por elemento. Después de guardar el estado fusionado se retiran los cambios ya incluidos, con una comprobación de la revisión por si el lector volvió a editar durante la escritura. Pasaron las pruebas de incorporación, retirada y edición durante la limpieza, y los 70 escenarios diferenciales de sincronización. Un ensayo independiente vuelve a abrir IndexedDB después del cierre entre la transacción y la captura y comprueba que la cita se envía al otro lector. Si el dispositivo que borra una cita tiene su reloj atrasado, la edición parte de la marca de tiempo que ya observó. Pasaron la entrega directa y la restauración desde Drive con un desfase de 60 s. Las listas antiguas vacías conservan el registro previo.

La compilación dirigida sobre Node 22 pasó 237 pruebas en 13 archivos, incluidos los 70 escenarios diferenciales con las mismas comparaciones de estado, tráfico y resultados. Se incluyen contratos del lector, RTC, almacenamiento y reproducción de voz web y Android.

### Posiciones físicas concurrentes

Dos almacenes independientes con un estado inicial de 0,10 y 0,20 movieron libros distintos a 0,27 y 0,37. La 1.9.20 conservó el estado entero del último emisor y dejó 0,10 y 0,37. El candidato conserva las dos posiciones con una marca por objeto compatible con el registro del estado completo. Se comprueba también otro par de cambios con un mensaje remoto en cola durante la captura, la restauración desde un Drive simulado y la retirada de un libro mientras otro se mueve. Si cambia el tipo de mueble, se aplica el estado completo más reciente para mantener sus posiciones compatibles con la geometría.

El valor que usan versiones anteriores sigue siendo el arreglo JSON de la sala. El registro opcional `poseClocks` conserva la última edición por objeto y las retiradas observadas. Las coordenadas físicas conservan su escala, la geometría y los anclajes ya normalizados. Pasaron 53 pruebas dirigidas, incluidos los 70 escenarios diferenciales de sincronización, y el caso adicional de retirada de un libro. Reproducir con `npx vitest run tests/unit/library-backup.test.js tests/unit/cloud-compat-fixtures.test.js tests/unit/cloud-differential.test.js tests/unit/live-room-native.test.js`.

El prototipo sobre 1.9.21 pasó 212 pruebas dirigidas en 12 archivos. Incluyen el registro de anotaciones, las posiciones independientes, las referencias WASM de los modelos, el giro y el contrato de despacho del lector.

Con Node 22 pasó la comprobación adicional de dos movimientos simultáneos sobre el mismo libro. En un empate de tiempo ambos almacenes aplican el mismo orden por identificador de dispositivo. El recorrido Chromium de dos lectores abiertos pasó altas y retiradas de marcadores y citas antes de soltar la copia de Drive simulada.

En Chromium, dos clientes táctiles movieron libros de baldas distintas mientras se retenían los mensajes de movimiento y la escritura de Drive. Cada cliente mantuvo su edición local antes de recibir al otro. Tras liberar la entrega, ambos tuvieron las dos poses y un tercer perfil recuperó las mismas posiciones desde el Drive simulado con los dos primeros cerrados. El ensayo pasó sobre el prototipo basado en 1.9.21. Se repitió con el build 1.9.24 de colaboración y pasaron los dos recorridos de colocación y el de lectores abiertos. La prueba de colocación final mantuvo la pose ante el cambio de tamaño, una recarga y cuadros atrasados. Los tres recorridos usan Chromium y el Drive simulado. En ensayos anteriores el segundo perfil agotó 30 s de arranque con GPU por software, y un bloqueo de la prueba interrumpió las señales de salud de RTC. El ensayo final conserva esas señales y reserva 60 s al montaje de los dos libros.


### Inicio del arrastre y paneo

La primera muestra de un arrastre recalculaba el identificador de un estado que la estantería ya había instalado. Se reutiliza el identificador vigente al emitir la primera muestra. La prueba del adaptador observó un cálculo adicional en la referencia y ninguno en el candidato. Comprobó también el identificador que lleva el mensaje y el cambio posterior de identidad del libro.

Con el WASM de producción, Node 22 y 100 agarres sintéticos por perfil, el cálculo redundante costó una mediana de 0,47 ms con 36 libros, 2,53 ms con 160 y 9,35 ms con 1000, tomando la mediana de cinco rondas alternadas. Con 1000 libros, la mediana de los P95 por ronda fue de 30,89 ms. El candidato conserva el mismo identificador byte a byte. Reproducir con `node scripts/perf/measure-room-grab-revision.mjs`. Esta medición aísla el cálculo del identificador.

En el prototipo anterior, Chromium con SwiftShader, 12 libros, dos luces y CPU limitada 4× entregó 53 grupos de callbacks durante un paneo de 36 movimientos táctiles. A DPR 3, 18 grupos quedaron dentro de 8,33 ms (34,0%). P50, P95 y P99 fueron 70,3, 374,5 y 537,2 ms. El perfil identificó repintados completos iniciados en `setInspectionView`. El ensayo usa CPU y GPU por software en un equipo compartido. Se reproduce con `PERF_DPR=3 PERF_BOOKS=12 PERF_THROTTLE=4 PERF_SCENARIOS=pan PERF_ROUNDS=1 PERF_FRAMES=36 PERF_OUT=/tmp/read-pan.json npx playwright test -c scripts/perf/scene-frame.config.mjs`. Activar `PERF_TRACE_PAN=1` para registrar las causas por las que se descarta la imagen guardada.

Las capturas de la 1.9.20 y del prototipo posterior, ambas de 1170 × 2532 y con 12 libros, coincidieron en 2 939 191 de 2 962 440 píxeles. La diferencia media fue de 0,036 sobre 255 y la variación se concentró en el material de una planta. El mueble, los libros y los controles mantuvieron el mismo aspecto en la revisión. Repetir con `PERF_SPEC=startup PERF_DPR=3 PERF_BOOKS=12 PERF_THROTTLE=1 PERF_ROUNDS=1 PERF_CAPTURE_SCENE=1 PERF_OUT=/tmp/read-cabinet.json npx playwright test -c scripts/perf/scene-frame.config.mjs`, poniendo en `PERF_DIST` el build correspondiente.


El trazado siguiente localizó el primer fallo al superar el margen de 64 píxeles CSS. Después de cuatro muestras compuestas, las 33 siguientes redibujaban la sala. El cálculo de luces de la nueva vista impedía conservar ese primer cuadro como mosaico aunque las luces ya se hubieran actualizado al pintar. Ahora se conserva el mosaico completo cuando el resto de la sala está quieta.

En Chromium con dos lámparas encendidas, el prototipo anterior hizo 13 repintados y 3 composiciones en 16 muestras táctiles de un mismo recorrido. El ensayo conserva el umbral original de hasta cinco repintados, al menos diez composiciones y cero copias GPU en el gesto. El build 1.9.24 registró 3 repintados, 13 composiciones y cero copias en ese mismo recorrido. Las 16 muestras mantuvieron DPR ≥3. Las dos exportaciones 2D conservaron píxeles opacos.

El despliegue de Pages de 1.9.22 terminó 15 min y 2 s después del inicio de su verificador. El plazo de propagación queda en 20 min para dar margen a la publicación. El aviso de los 180 s y las comprobaciones sobre la versión esperada se mantienen. [Despliegue de Pages](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49153563164).

La 1.9.22 se verificó en el dominio de producción con `main-r1rAS1Ey.js` y `shelf-launch-cache-DRt_abRf.js`. PDF en móvil y EPUB en escritorio abrieron y cerraron sin errores de página.

La comprobación oficial y una ejecución independiente de la 1.9.24 en producción abrieron y cerraron un PDF móvil y un EPUB de escritorio sin errores de página. Pages sirvió `main-Do8kAFNx.js` y `shelf-launch-cache-BvPhKTAH.js`. [Verificación oficial](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49155464282/job/151217595309) · [Propagación](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49157258570).

Frente a 1.9.23, las tres capturas de escritorio del recorrido EPUB y el PDF abierto coincidieron píxel a píxel. Tras cerrar el PDF, 318 199 de 329 160 píxeles coincidieron. Las diferencias se concentraron en el primer libro y sus bordes, con una media de 0,397 sobre 255. La captura inicial de 1.9.23 mostró el cuadro provisional y la de 1.9.24 mostró la sala ya pintada. La comparación visual de arranque requiere igualar ese punto de captura.

El grupo 6/6 de la suite completa de 1.9.24 pasó 84 pruebas y falló el recorrido de inercia en ambos intentos. El sondeo se quedó en 60 px hasta vencer los tres segundos y la traza posterior mostró 195 px. La prueba adoptada en 1.9.25 observa la primera posición publicada desde el fin del toque y mantiene el mismo límite. En la compilación local final de 1.9.26, ese recorrido detectó 72,33 px a los 100,6 ms y comprobó que un segundo toque detiene el movimiento. [Suite de 1.9.24](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49155464220/job/151211849029).

Sobre el build final 1.9.24, Chromium volvió a comprobar los movimientos simultáneos. El tercer perfil recuperó las dos poses del manifiesto con sus coordenadas exactas. El recorrido de ida y vuelta entre la vista frontal y la isométrica conservó el mismo canvas con DPR ≥3 y sus dimensiones físicas, sin copias de textura durante la vuelta a la vista frontal.

En un par adicional con las mismas entradas y el mismo equipo, se midió primero el candidato y después el control. Con la corrección, los repintados bajaron de 33 a 4 y las composiciones subieron de 4 a 33 en el paneo de 36 muestras. P50 y P95 bajaron de 41,5 y 133,4 ms a 2,4 y 98,8 ms. El P99 pasó de 185,5 a 426,9 ms en ese par. Los callbacks dentro del presupuesto pasaron de 17/50 a 36/48. El límite de 8,33 ms sigue sin acreditarse.

En un build local de la 1.9.24, Chromium Linux con SwiftShader a DPR 3 completó 30 reaperturas del mismo PDF. Cada apertura recuperó la página 2 y cada cierre retiró las capas de retorno. El archivo mantuvo su SHA-256 `60bfbe266a9e17688bae7d003d2aab3121c1095fa280a064d5a5d2b8571b72e6`. La suma del PSS de los procesos de Chromium fue 791 946 KiB tras la importación, 931 243 KiB tras cinco rondas y 964 197 KiB al final. El heap JS tras GC pasó de 12 040 592 a 14 039 712 y 14 790 180 bytes. Entre las muestras 5 y 30 el PSS aumentó un 3,54 % y el heap un 5,35 %. Las dos muestras tenían 1 894 nodos DOM. Reproducir con `node scripts/perf/measure-reader-lifetime.mjs URL 1.9.24 pdf`. La memoria en dispositivos físicos y la serie equivalente de EPUB quedan pendientes.


## 1.9.25 · Envío de audio al reproductor de Android

La ruta anterior volvía a copiar el fragmento en WASM y creaba una secuencia UTF-16 y una cadena intermedia para btoa. En plataformas little-endian con Uint8Array.toBase64 se usa una vista limitada por byteOffset y byteLength. Los búferes compartidos siguen en la ruta anterior. Comparación aislada de 200 vistas con desplazamiento en V8, 1.005.000 muestras Float32 idénticas. Repetir con node scripts/pcm-encoding.bench.mjs tras el build para comparar la conversión anterior del WASM y la nueva en Chromium con 60 repeticiones por longitud. No mide síntesis ni salida física.

En [el gesto de 1.9.21](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49149521933/job/151192952211) el último sondeo externo leyó 60 px, pero la traza al fallar mostró 195 px en ambos intentos. Medir la primera posición que supera el desplazamiento del dedo en más de un píxel desde pointerup con MutationObserver. Se mantienen los tres segundos máximos y el segundo toque para detener el movimiento. La publicación exige también este recorrido.

En [producción 1.9.23](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49153702375/job/151211915162) se confirmó la versión a los 431 s del inicio del sondeo. Abrieron y cerraron PDF y EPUB. La suite unitaria pasó 9.564 pruebas con seis omitidas. Las tareas largas de arranque llegaron a 2.063 y 3.000 ms con renderizado por software. Las categorías siguen sin puntuación verificada.

La ejecución independiente de la 1.9.23 cargó `main-Cn14_22I.js` y `shelf-launch-cache-lKb1f8ZE.js` y comprobó el PDF móvil y el EPUB de escritorio sin errores de página. [Propagación](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49155484125).

## 1.9.26 · Trabajo diferido y sincronización incremental

### Aplicación parcial de mensajes directos

En dos bases IndexedDB independientes con 160 libros, aplicar el mensaje de un solo libro consultaba 162 veces las retiradas. El prototipo consultó dos veces. El segundo mensaje actualizó su propio libro y los dos avances sobrevivieron a la copia de Drive simulada. Repetir un mensaje de progreso ya aplicado conservó una sola notificación de cambio para la estantería.

### Registro del servicio sin conexión

Con Chromium, 36 libros y una demora controlada de 15 s solo en el módulo WASM de la estantería, la referencia pidió registrar el servicio sin conexión a los 10 459 ms, sin cuadros 3D. Su primer cuadro se observó a los 22 845 ms. El candidato inicial también se adelantó, a los 17 619 ms, porque el contenedor todavía no tenía un ancho medido. El candidato corregido registró el servicio a los 27 300,6 ms, 35,5 ms después de su primer cuadro y con la estantería a 390 px de ancho. Los tiempos dependen de la carga del equipo. La prueba intercepta el registro sin iniciar las descargas, por lo que demuestra el orden de arranque. El manifiesto de referencia contiene 115 recursos y 39 720 561 bytes.

Reproducir con `PERF_SPEC=startup PERF_ROUNDS=1 PERF_BOOKS=36 PERF_THROTTLE=1 PERF_TRACE_SHADER=1 PERF_TRACE_OFFLINE_REGISTRATION=1 PERF_SHELF_MODULE_DELAY=15000 PERF_OUT=/tmp/read-offline-registration.json npx playwright test -c scripts/perf/scene-frame.config.mjs`, indicando en `PERF_DIST` el build correspondiente. Se conserva la salida de arranque alternativa para una estantería 2D montada. Falta medir latencia y energía durante la instalación real del servicio.

El observador del primer cuadro sustituye la consulta recurrente de 100 ms. En JSDOM con reloj fijo, la referencia ejecutó 30 consultas hasta un cuadro inyectado a 3000 ms. El candidato recibió el cuadro a esos mismos 3000 ms sin ejecutar su único temporizador. Sin WebGL, la referencia ejecutó 81 consultas y terminó a 8100 ms con el muestreo de 100 ms. El candidato ejecutó un solo temporizador a 8000 ms. `npx vitest run tests/unit/idle-startup.test.js tests/unit/offline-shell.test.js` cubre el arranque JS, la política adoptada por Rust y el descarte de una página. Sin medición de julios o despertares físicos.

### Comprobación de conexiones en directo

Dos versiones del WASM, ejecutadas con un reloj simulado durante un minuto, comprobaron una conexión activa 31 y 16 veces. Los mensajes de comprobación bajaron de 31 a cero con tráfico activo y de 31 a 15 cuando el otro lector estaba conectado y en reposo. En el ensayo sin respuesta, la detección pasó de 14 000 a 12 001 ms. Pasaron 82 pruebas de protocolo y almacenamiento directo. Reproducir con `node scripts/perf/measure-room-health.mjs RUTA_BASE RUTA_CANDIDATA`. Falta comparar la energía medida en un móvil.

La primera compilación integrada pasó 185 pruebas unitarias, incluidos los 70 escenarios diferenciales, y cuatro recorridos de Chromium. Una vista móvil y otra de escritorio compartieron el movimiento, colocación, color y avance, recuperaron el enlace tras cerrarlo y conservaron el avance de los libros abiertos. El mensaje de movimiento observado llegó en 1 ms dentro del mismo equipo y el cambio visible del arrastre tardó 4 573 ms de reloj de pared con GPU por software. El avance y las citas se verificaron con Drive simulado. Los recorridos sin conexión borraron la caché HTTP, reabrieron un PDF y un EPUB mediante el servicio sin conexión y conservaron sus SHA-256, sin copias en Drive ni errores de página.

La candidata versionada reconstruyó los módulos WASM de interfaz, estantería y voz y pasó 146 unitarias dirigidas. La suite contiene los 70 escenarios diferenciales y verifica la cola de audio de Android, el arranque y el servicio sin conexión. Pasaron también cuatro recorridos que importaron y reabrieron sin red MOBI, AZW3, FB2 y CBZ. Chromium dibujó texto o la imagen de la primera página y conservó el SHA-256 de cada original. Las muestras MOBI y AZW3 proceden del EPUB de prueba convertido con Calibre 9.20.0. Pandoc generó el FB2 y el CBZ contiene dos imágenes geométricas de prueba. Reproducir con `npx playwright test tests/e2e/additional-book-formats.spec.mjs --workers=1`.

El comprobador de codificación PCM actualizado pasó 60 repeticiones por longitud con vistas desplazadas y salida idéntica en Chromium. Para 88 200 muestras, la mediana de la conversión aislada pasó de 7 a 0,1 ms y el P99 de 27,4 a 0,6 ms. Para 2 205 muestras, el P99 pasó de 0,3 a 1,7 ms. La salida acústica de Android requiere su propia medición.

La compilación final pasó seis recorridos de Chromium. Dos comprobaron la colaboración y la reconexión entre lectores, dos la reapertura sin red de PDF y EPUB, y dos la inercia táctil y el uso del framebuffer a densidad nativa durante el giro. Los cuatro recorridos de MOBI, AZW3, FB2 y CBZ se ejecutaron sobre esa misma compilación.

GitHub Pages publicó `2226a89`. La [verificación oficial](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49160594066/job/151236292387) y la ejecución independiente abrieron y cerraron PDF y EPUB en HTTPS con el módulo `main-CqfpLsZC.js` y la caché `shelf-launch-cache-D017dmxy.js`. Las seis capturas emparejadas coinciden píxel a píxel con 1.9.25. La [suite unitaria general](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49160594081/job/151228306872) pasó 9 580 casos, omitió seis y falló en el orden de arranque. La [prueba de navegador de ese orden](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49160594081/job/151228307182) también falló dos veces. El diagnóstico y la corrección se registran en 1.9.28.


## 1.9.27 · Preparación del audio en WebView

Una llamada de WASM a JavaScript enlazaba btoa para cada fragmento incluso en dispositivos que no lo usaban. En una prueba aislada de 1.000 envíos con cada ruta se observan cero accesos en la moderna y uno en la de compatibilidad. Verificar los bytes y la llamada diferida en el reproductor con WASM.

[Pruebas previas de 1.9.25](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49159733371/job/151225556667). El P95 de conversión de 88.200 muestras pasó de 3,7 a 0,2 ms. Con 2.205 muestras el P99 pasó de 0,2 a 1 ms. Con 60 repeticiones ese percentil es el máximo. Repetir con 1.200 pares para las cortas y 400 por cada longitud restante, 20 pares de calentamiento, orden alterno y máximo separado. No extrapolar al dispositivo ni a la batería. El primer avance por inercia se registró a 72,7 ms y a 68,6 ms en el grupo completo. La [web 1.9.25](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49159733371/job/151228051368) abrió y cerró PDF y EPUB. En la suite amplia el caso de importación nativa en frío falló dos veces en el primer commit de 1.9.25. Sigue pendiente.


## 1.9.28 · Preparación del lector al abrir desde Android

En [1.9.25](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49156708380/job/151215877661) la prueba de apertura en frío no encontró la página del PDF dentro de 8 s en ambos intentos. El importador iniciaba la descarga del módulo de interfaz tras la primera imagen 3D, cuyo límite de espera también es 8 s. Adelantar únicamente el precalentamiento del lector al detectar metadatos de un archivo pendiente, sin adelantar la lectura de bytes. Es una consulta adicional de metadatos al arrancar con el puente visible. En 200 casos simulados se consultó la cola 100 veces, todas en primer plano, y se precargó en las 33 aperturas visibles con un archivo. Sin cambios en el instalador. Se añade al despliegue la prueba completa con la portada retenida y el límite original de 8 s. Registrar los tiempos de recursos y los errores, sin incluir archivos del usuario. Aún se necesita comparar en Android real.


## 1.9.29 · Primer fotograma antes del trabajo en segundo plano

El observador de cambios de 1.9.26 notificaba el contador de dibujo antes de la pintura. En 1.9.28 la descarga de la interfaz para Drive comenzó a 1.913 y 1.477 ms frente a la primera observación en pantalla a 2.863 y 2.867 ms. Al detectar el cambio se desconecta el observador y se pide una sola devolución de requestAnimationFrame. Se conserva la salida inmediata para una estantería ya dibujada, el límite de espera y la limpieza al cerrar. Actualizar la prueba del relevo JS a WASM para probar dos turnos inactivos separados tras el fotograma, sin asumir el sondeo retirado de 100 ms. Comprobar el orden real en Chromium antes de publicar.

[Ensayo 1.9.28](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49163919321/job/151242405092). La importación simulada consiguió página visible a los 7.884 ms desde navegación, con una sola confirmación. Este tiempo deja poco margen. En Chromium el P99 de conversión de voz bajó de 0,2 a 0,1 ms para 1.200 pares de 2.205 muestras, con máximo de 0,7 a 1,2 ms. Para 400 pares de 88.200 muestras bajó de 3,6 a 0,2 ms. La [verificación pública de 1.9.27](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49162571227/job/151241274801) tardó 8.703 ms en abrir el EPUB. Sigue pendiente reducir la variabilidad de apertura.


## 1.9.30 · Comprobaciones de portadas e importación

Las simulaciones del importador en las pruebas de la aplicación carecían del método de precarga añadido en 1.9.28. Esto interrumpía 31 pruebas antes de realizar las comprobaciones. Añadir la función a los tres dobles y ejecutar esos archivos antes de publicar, sin eliminar aserciones. La verificación pública de 1.9.28 no encontró el módulo de entrada en la respuesta, aunque la rama gh-pages incluía main-DGU36OB8.js. Conservar el fallo y registrar únicamente metadatos de respuestas inesperadas. No se verificó 1.9.28 en producción.

[En 1.9.29](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49165959554/job/151245429974) se superaron 334 pruebas dirigidas y siete recorridos de navegador. Pasó el orden de arranque de Drive, la página de una importación nativa simulada se observó a los 7.488 ms y la primera posición por inercia se publicó a los 103,7 ms. Pendiente comprobar la suite completa y reducir esas latencias.


## 1.9.31 · Apertura en paralelo de PDF

En [1.9.30](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49166955202/job/151248605905) el retorno del PDF adaptable superó el límite de apertura de 8 s en el primer intento. En la prueba de Android el módulo PDF se solicitó a 4.780 ms y la página se observó a 5.056 ms. Iniciar la descarga al recibir una intención explícita con extensión PDF y MIME compatible, sin leer el archivo dos veces. El test retiene el módulo de controles y exige una única descarga del motor, una página visible tras soltar los controles y el recorrido de retorno adaptativo sin reintentos. Mantener sin verificar la mejora de tiempo hasta comparar ejecuciones.

La [web 1.9.30](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49166955155/job/151257235443) abrió PDF móvil en 923 ms y EPUB de escritorio en 1.088 ms. Los vídeos conservaron el color del papel. Se observaron tareas de arranque de hasta 2.477 ms en software. El módulo de interfaz de Drive volvió a respetar el primer fotograma y las 9.583 pruebas unitarias activas pasaron con seis omitidas. En 400 pares de 88.200 muestras el P99 de conversión de voz pasó de 2,9 a 0,1 ms. Para 1.200 pares de 2.205 muestras, el P99 pasó de 0,2 a 0,1 ms y el máximo de 0,6 a 1,2 ms.

El primer candidato inició la descarga del PDF a 380 ms pero no mostró página ni había confirmado la entrega al observar el fallo a 9.579 ms. El control de publicación lo rechazó. Retirar la carga del motor al detectar solo los metadatos de Android. Esperar a recibir los bytes y mantener el calentamiento de controles independiente. Se conserva el umbral original y la descarga en paralelo del selector web.


## 1.9.32 · Diagnóstico de arranque y sincronización

En [producción 1.9.31](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49172092626/job/151268296250) el módulo PDF comenzó a descargarse en el milisegundo 1. PDF móvil y EPUB de escritorio abrieron en 465 y 535 ms y cerraron en 3.477 y 2.696 ms. Las tareas más largas de arranque alcanzaron 3.546 y 4.093 ms en esos dos perfiles, con vídeo. El segundo candidato de importación Android mostró la página en 5.916 ms y confirmó una sola entrega. No se puede atribuir todo el cambio de tiempo a la precarga.

Ejecutar tras el build `npx playwright test tests/e2e/shelf-startup-profile.spec.mjs --workers=1 --retries=0`. Dos contextos móviles sin grabación ni servicio offline, CPU ×1 y ×4. Medir hasta la segunda devolución de animación tras el primer envío. Cada fila de calls muestra función, número de llamadas, suma y máximo en ms. Cada fila slow recoge función, inicio, duración y dimensiones. Las envolturas tienen coste, no sumar duraciones anidadas ni equiparar callbacks a presentación física. La prueba de movimiento simultáneo de 1.9.30 falló una vez antes de abrir el segundo dispositivo al no encontrar un manifiesto de seis libros en 60 s. Registrar IDs de los datos sintéticos si falla de nuevo, sin alterar la espera.


## 1.9.33 · Una sola subida por libro entre pestañas

El mapa de tareas pendientes solo protegía una instancia. La biblioteca compartida se consultaba antes del envío y se actualizaba después, dejando una ventana para dos solicitudes. En un modelo de 100 pares concurrentes se observaron 200 envíos sin exclusión y 100 con ella. Usar Web Locks por identidad local durante la comprobación, el envío y la actualización de IndexedDB. Mantener el comportamiento previo si la API no está disponible. Conservar generación y cancelación ante cambio de cuenta. Verificar dos conexiones de almacenamiento con WASM, reintento tras error, cancelación en cola y dos pestañas de Chromium con un bloqueo previo y Drive simulado. No cubre el cierre del proceso entre la aceptación remota y la escritura local ni dispositivos distintos.

[Perfil 1.9.32](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49173894414/job/151270822218). En Chromium 153 con CPU ×1 y ×4 se observaron 609 y 782 ms acumulados en getProgramParameter. Primer envío a 2.024 y 4.270 ms, segunda devolución de animación a 4.388 y 5.918 ms. Las consultas de programas solo explican parte del coste. Las mediciones no certifican la frecuencia del panel.

## Ensayo descartado · Margen de paneo en la dirección del gesto

Cuando el dedo cruza el borde del mosaico a zoom fijo, el nuevo cuadro dedica más del mismo margen a la dirección del gesto y conserva espacio para volver atrás. El tamaño del framebuffer y la densidad siguen siendo los mismos. El recorte de presentación, la proyección del mosaico y sus exportaciones usan los desplazamientos de cada eje. Pasaron 36 unitarias, incluidas 5.000 ubicaciones de mosaico comparadas con la proyección de referencia.

En dos builds de Chromium con el mismo WASM y dos lámparas encendidas, la referencia centrada repintó 3 veces en 16 muestras táctiles y compuso las otras 13. El candidato hizo 2 repintados y 14 composiciones. El DPR mínimo fue 3 y hubo cero copias de textura en ambos recorridos. Reproducir con `npx playwright test tests/e2e/shelf-zoom.spec.mjs --grep 'reuses new full-density tiles' --workers=1`.

El recorrido de 120 muestras con varios cambios de dirección pasó de 9 a 10 repintados completos. El P99 de callbacks subió de 180,7 a 300,1 ms y la fracción dentro de 8,33 ms bajó del 88,0 al 79,2 %. En el primer cambio de dirección, el margen orientado agotó sus píxeles tras retroceder 25,4 px CSS. Se conserva el margen centrado en el producto. Repetir con `PERF_DPR=3 PERF_BOOKS=12 PERF_THROTTLE=4 PERF_SCENARIOS=pan PERF_ROUNDS=1 PERF_FRAMES=120 PERF_TRACE_PAN=1` usando el perfil de estantería.

## Candidato · Selección al tocar la estantería

Cuando un rayo sale por el fondo o por un hueco, la búsqueda seguía probando los triángulos de mallas cuyas cajas ya había descartado. La prueba reprodujo un rayo que cruza la esfera de una malla alta sin entrar en su caja y sigue alcanzando el hijo visible. El candidato conserva el hijo y se salta los triángulos de la malla descartada. Las mallas con selección propia conservan su prueba normal.

En Node 22, con 32 mallas densas y 160 lomos sintéticos, cinco rondas alternadas de 120 rayos mantuvieron el mismo objeto, distancia e índice de cara para cada acierto. Las medianas por ronda de P50, P95 y P99 pasaron de 12,38, 39,47 y 57,31 ms a 0,034, 0,081 y 0,141 ms. Este ensayo aísla la consulta en un caso con muchas cajas descartadas. Pasaron 12 pruebas, incluida la comparación con el orden original de Three para 480 rayos. Reproducir con `node scripts/perf/measure-ray-misses.mjs RUTA_BASE RUTA_CANDIDATA`. Queda medir la latencia táctil del recorrido completo.

## Candidato · Liberación del lienzo de PDF al cerrar

La referencia quitaba el lienzo visible del documento y lo retenía en el lector cerrado. La prueba a DPR 3 conservó un lienzo de 1 170 × 1 755 hasta la siguiente apertura o la recolección del objeto. Ahora el cierre libera el búfer al retirar el lienzo y suelta las referencias de la página. La animación conserva su propia copia de los píxeles.

Pasaron 83 pruebas unitarias, incluidas las de portadas que terminan después de cerrar, páginas preparadas para narración y reapertura en la página guardada. Pasaron tres recorridos de Chromium con PDF real, incluidos el retorno por WebGL, el de respaldo y el doble toque de cierre. Ambos retornos preservaron la instantánea sin una segunda copia para la transición. Falta comparar la memoria residual a lo largo de 30 aperturas y cierres con el mismo corpus.

## Candidato Drive · Reintentos de una subida aceptada

Chromium con el adaptador HTTP de Drive reprodujo dos originales (`drive-5` y `drive-6`) en 1.9.18 después de guardar el primer archivo, cortar la respuesta y recargar la app. El candidato conserva el id reservado en IndexedDB antes de enviar bytes. Tras arrancar de nuevo, el mismo caso conserva una sola copia y el identificador local original, y compara el SHA-256 local y remoto con el PDF de prueba. Pasó en 16,7 s de tiempo de recorrido. Reproducir con `npx playwright test tests/e2e/drive-library-restore.spec.mjs --grep 'upload reply is lost' --workers=1`.

El candidato confirma una reserva retirada solo si Drive devuelve el id para la misma cuenta. Una reserva sin confirmar se guarda como alias local. Las 134 unitarias, incluidos los 70 escenarios diferenciales, cubren reservas, reintentos, actualización de contenido y el id en HTTP multipart y reanudable. El escenario diferencial conserva las comparaciones de archivos, progreso y manifiestos y excluye del oráculo legacy solo la reserva local que el cliente anterior no tenía. No se escribieron archivos en cuentas reales durante estas pruebas.

En tres pruebas repetidas con la compilación 1.9.26, dos pasaron y una mostró siete lomos en el segundo navegador con seis libros de origen. La traza muestra una solicitud de subida interrumpida por la navegación y dos ids de Drive para `motion-0.pdf`. El segundo navegador recibió el id sin metadatos de biblioteca como «Motion-0». El ensayo determinista corta la respuesta de Drive tras aceptar los bytes y comprueba la recuperación del mismo id al reiniciar.

## Candidato · Cierre de PDF, subidas reintentables y publicación web

### Muestreo opcional del papel durante el cierre

La referencia se queda esperando indefinidamente si el Worker acepta la tarea y su respuesta se pierde. La prueba unitaria reproduce la espera. El candidato libera el Worker al vencer el plazo de un segundo y usa el mismo muestreo local. Pasaron 48 unitarias dirigidas. En Chromium se suprimió la respuesta del Worker con un PDF real abierto en la segunda página. El lector volvió a la estantería sin una capa de transición huérfana, terminó el Worker y conservó la página para la siguiente apertura.

### Tamaño del artefacto de Pages

GitHub Pages rechazó el [artefacto de 1.9.25](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49160508223) de 1 181 260 237 bytes tras advertir que excedía su límite de 1 GB. El commit `5ccd786` de `gh-pages` conserva su historial y retira 5 242 mapas de depuración de la versión servida. Se comprobó que el árbol cambia exclusivamente en las rutas `assets/*.map` y que esos archivos no forman parte del manifiesto sin conexión. El [artefacto de recuperación](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49161770914) ocupa 727 438 321 bytes. La compilación de producción deja de generar mapas para Pages. Las compilaciones locales los conservan para perfilar el código. Las versiones antiguas mantienen sus módulos de ejecución publicados.

La web recuperada sirvió exactamente 1.9.25. Las comprobaciones pública e independiente abrieron y cerraron PDF y EPUB sin errores de página. Las seis capturas emparejadas tras montar la estantería, abrir el libro y regresar a la estantería coinciden píxel a píxel con 1.9.24 en el PDF móvil y el EPUB de escritorio.

### Arranque con una sesión de Drive

En la [prueba de navegador de 1.9.26](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49160594081/job/151228307182), el módulo de Drive empezó a descargarse en 2 372 ms y el observador del navegador registró el primer cuadro en 4 772 ms. El reintento reprodujo el orden. El observador de mutaciones detectaba el lienzo listo antes de que el navegador pudiera presentarlo. Ahora el arranque retoma Drive en una tarea posterior al siguiente cuadro, con el mismo límite de ocho segundos para el modo sin WebGL. Pasaron 33 unitarias de entrega, secuenciación, cancelación y espera en segundo plano.

En la compilación precursora, Chromium registró el cuadro a 7 775,5 ms y el inicio de la descarga a 7 826,2 ms. Esa ejecución también restauró PDF y EPUB sin red. En un segundo recorrido del mismo ciclo se mantuvieron DPR 3 y cero copias de textura a lo largo de 16 muestras táctiles con dos lámparas. Se compusieron 13 muestras sin repintar la escena y se repintó en las otras tres. Pasaron los recorridos de recuperación de originales, movimiento simultáneo entre dos bibliotecas y cierre de PDF, incluido el caso de Worker sin respuesta. Son mediciones locales en Chromium con GPU por software.

### Geometría de BAGGEBO y compatibilidad con la apertura desde Android

La escena conservaba una copia de los mismos vértices e índices por módulo. Ahora el conjunto de módulos es propietario de las cuatro geometrías. Cada módulo conserva sus materiales, textura, transformación y posición. La vista del catálogo sigue siendo independiente.

En Chromium con WebGL por software, `tests/e2e/rust-baggebo.spec.mjs` comparó tres módulos en un lienzo de 720 × 440. Las llamadas a `bufferData` pasaron de 13 556 400 a 4 518 800 bytes y las geometrías de 12 a 4. Ambas imágenes coincidieron en todos los canales, con 56 613 píxeles distintos del fondo. Tras liberar el conjunto quedaron cero geometrías registradas en ambos casos. La prueba de topología comprobó 3 735 464 bytes. Estas mediciones solo cuantifican transferencias de geometría en esa escena. Siguen sin verificar los FPS físicos, la memoria total de GPU y el consumo energético.

En el precursor anterior a integrar `ffa921d` pasaron nueve casos de Chromium, incluidas dos sesiones simultáneas, pérdida de respuesta de Drive, reapertura sin red de PDF y EPUB y paneo y giro con DPR 3. La primera petición del módulo de nube se registró 12,2 ms después del cuadro observado en esa ejecución. Tras integrar el arranque Android y la geometría compartida, pasaron 255 pruebas en 13 archivos, incluida la colocación y liberación de los tres módulos por la escena completa. La evaluación global sigue sin verificar.

## 1.9.34 · Recuperación entre pestañas y coste de la escena

Tras integrar el bloqueo de `b5cab0b`, la pestaña que obtiene el turno vuelve a consultar IndexedDB. Si encuentra una reserva para el mismo contenido y cuenta, consulta ese identificador antes de decidir si hay que subir el fichero. Pasaron 290 pruebas en 16 archivos contra el módulo de interfaz recompilado, entre ellas dos clientes de la misma base, pérdida de respuesta del primero y recuperación por el segundo con una única subida. El paquete público contiene 115 recursos de arranque y cero mapas de fuentes.

En la compilación local `8cbcb9f`, previa a integrar el bloqueo, pasaron 11 casos de Chromium sin reintentos. Se comprobaron la importación Android simulada, el movimiento simultáneo de dos libros, la reapertura local de PDF y EPUB sin red, la pérdida de respuesta de Drive, el bloqueo del muestreador de papel, el arranque con sesión, el renderizado y la persistencia de BAGGEBO, el paneo con dos luces y el giro de la estantería. Las 16 muestras del paneo conservaron DPR 3, con tres dibujos completos, trece composiciones y cero copias de textura registradas. El módulo de nube empezó a descargarse 49,5 ms después de observar el primer cuadro.

El [perfil de arranque de 1.9.32](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49173894414/job/151270822218) registró 609 ms acumulados en 44 consultas a getProgramParameter a CPU ×1. La más larga duró 236 ms. Con CPU ×4 registró 782 ms en 34 consultas y un máximo de 118 ms. Se añade el parámetro consultado al final de las filas lentas de esta función para distinguir las consultas de compilación de las de atributos y uniformes. Las mediciones corresponden a Chromium con WebGL por software.

En Chromium pasaron la recuperación tras perder la respuesta de subida, el movimiento de libros distintos desde dos sesiones, el arranque con Drive y los dos perfiles de CPU. La prueba de pestañas falló al pedir dos clientes en la cola del libro. La copia de seguridad de la cuenta ya estaba serializada mediante Web Locks. El test corregido observa al propietario de la cuenta esperando por el libro y a otro cliente esperando por la cuenta. En una ejecución de 23,7 s se liberaron las dos colas, apareció un lomo en cada pestaña y Drive recibió un solo PDF idéntico al original byte por byte. El caso unitario de las dos llamadas directas sigue exigiendo que ambas soliciten el bloqueo del libro.

Las consultas más lentas de los dos perfiles locales fueron de ACTIVE_UNIFORMS. Con CPU ×1 la consulta más larga duró 393 ms. Con CPU ×4 duró 122 ms. El coste varía con la carga del equipo. Las pruebas sobre software siguen dejando sin verificar el rendimiento del móvil físico.


## 1.9.35 · Pausa de avisos de voz con el reloj de audio detenido

Antes de que Web Audio haya llegado a reproducir, la suspensión no se trata como una interrupción de la narración. Con el reloj a cero, los temporizadores volvían a pedir el tiempo restante indefinidamente. En una simulación aislada de 60 s del adaptador con avisos a 30, 530 y 1.030 ms se observaron 2.171 ejecuciones antes y tres después. Los avisos vencidos comparten un listener de statechange. La reanudación vuelve a consultar el reloj y la latencia en WASM. Se comprueba que recortar o detener no recupera voz descartada, incluso al reutilizar un identificador. El test de suspensión ahora emite el evento de reanudación antes de mover el reloj simulado. No se ha medido energía en Android.

La verificación de [1.9.32](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49173894414/job/151274349219) comprobó ambos formatos. El despliegue de 1.9.33 se detuvo al observar un cliente en la cola del libro en lugar de dos. La prueba corregida en 1.9.34 incluye la cola de la cuenta.

## 1.9.36 · Paneo de la sala y progreso de Drive

En una composición nativa, el controlador del gesto pedía el centro del lienzo justo después de cambiar su transformación. La respuesta se calcula ahora con los mismos límites empleados para mostrar la sala. El inicio de un gesto y las consultas públicas siguen midiendo el lienzo actual. La prueba de origen comprueba que al desplazar la sala no se relee el rectángulo y que una consulta nueva detecta un cambio de posición.

Reproducción con dos compilaciones y el mismo WASM de estantería sobre `8cbcb9f`. Usar `PERF_BOOKS=12 PERF_THROTTLE=4 PERF_DPR=3 PERF_FRAMES=120 PERF_ROUNDS=1 PERF_SCENARIOS=pan PERF_TRACE_PAN=1 PERF_OUT=/tmp/pan.json npx playwright test -c scripts/perf/scene-frame.config.mjs` en Chromium con WebGL por software. Las dos parejas se ejecutaron en orden inverso entre sí. El equipo compartido también ejecutaba tareas de compilación durante parte de la primera pareja.

|Orden|Callbacks|P50 ms|P95 ms|P99 ms|≤8,33 ms|Intervalo P99 entre callbacks ms|Dibujos completos|
|---|---:|---:|---:|---:|---:|---:|---:|
|Referencia 1|159|4,4|140|242,8|81,8 %|266,7|10|
|Cambio 1|139|2,2|120|197,7|86,3 %|250,1|10|
|Cambio 2|146|1,1|39,3|192,3|90,4 %|200|10|
|Referencia 2|150|1,8|121,2|264,3|83,3 %|283,3|10|

Los 120 eventos generan cantidades diferentes de callbacks. El porcentaje usa los callbacks observados como denominador. Faltan pruebas de presentación física y los cuatro ensayos exceden el presupuesto. Fluidez sigue NV.

La exploración del progreso reutiliza la carpeta encontrada durante esa pasada de la biblioteca y comprueba la generación de la sesión. Cada libro conserva su propia consulta y lectura. Ejecutar `node scripts/perf/measure-drive-progress-requests.mjs ruta-referencia ruta-candidata` con los dos módulos de interfaz compilados. Frente a 1.9.34, para seis libros se pasó de 24 a 14 solicitudes HTTP simuladas y para 160 de 640 a 322. Se verificaron los mismos valores de progreso. Las 135 pruebas de los seis archivos de sincronización pasaron. Energía sigue NV.

### Ensayo descartado · Preparación de parámetros WebGL

En la compilación 1.9.34 se repartió la primera lectura de los parámetros de los programas entre llamadas a la comprobación de disponibilidad. En el ensayo `shelf-startup-profile` el envío inicial pasó de 2.513 a 2.001 ms con CPU ×1 y de 4.557 a 3.947 ms con CPU ×4. Sin embargo, la tarea más larga pasó de 2.408 a 2.556 ms y de 2.694 a 2.903 ms respectivamente. A CPU ×4, el segundo callback pasó de 6.381 a 6.720 ms. Se descartó la modificación. Las pruebas de fluidez y de batería físicas siguen pendientes.

### Integración con 1.9.35 y controles de regresión

[La batería de 1.9.34](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49177084241/job/151280980763) registró 9.599 pruebas unitarias aprobadas y seis omitidas. En la primera tanda local del cambio de paneo, con prioridad reducida mientras se medía memoria, el caso del vuelo hasta la papelera tardó 5.521 ms y superó su límite de 5.000 ms. Con prioridad normal pasó en 1.130 ms y luego pasaron juntas las 247 pruebas con sus límites originales. Tras integrar la actualización de voz de `c3a494e` pasaron 265 pruebas en 16 archivos.

El perfil Android simulado de tres pruebas de aplicación carecía de idioma. La inicialización para Node de PDF.js sustituía el navegador por otro con agente de usuario vacío durante la importación diferida. El fallo persistió al esperar explícitamente la consulta de Drive y se observó la pérdida de identidad en el segundo arranque. Se completó el navegador de prueba con `language: 'es-ES'` manteniendo la aserción original de restauración silenciosa. Pasaron 31 casos de los tres archivos.

### Producción 1.9.34 · Momento de captura de la estantería

[Publicación verificada](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49177084235) y [Pages](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49178658773) correctos. Dos recorridos adicionales sobre la URL pública con perfiles limpios abrieron un PDF a 390 × 844 en claro y un EPUB a 1280 × 900 en oscuro y volvieron a la biblioteca sin errores. La primera captura de inicio de escritorio difería de 1.9.26 en 614.040 píxeles. En el vídeo se veía el marcador de carga antes de aparecer la madera. El lienzo ya tenía dimensiones mientras se preparaban los programas WebGL.

La comprobación espera un contador de dibujos positivo y dos callbacks de animación antes de la captura de inicio. El vídeo sigue desde la navegación. Se comprobó el script con el proxy del entorno en Chromium. Con ImageMagick `compare -metric AE` contra las capturas públicas 1.9.26 las seis diferencias fueron cero (inicio, lectura y vuelta para ambos perfiles). Con renderizado por software y otras pruebas concurrentes, la primera entrega al DOM tardó 4.881 y 4.964 ms y las tareas más largas alcanzaron 8.162 y 8.831 ms. Quedan pendientes el arranque rápido y la medición de pantalla física. Las aperturas después de esta nueva espera deben compararse con ejecuciones que usen el mismo protocolo.

### Memoria de 30 reaperturas sin red

Un perfil limpio por versión, Chromium Linux con gráficos por software, móvil 390 × 844 a DPR 3, CPU ×1. Reproducir con `IHR_MEMORY_CYCLES=30 node scripts/perf/measure-reader-lifetime.mjs URL VERSION pdf` contra el build de cada versión. En ambas series el lector abrió la página 2 del PDF pequeño `reading-journey.pdf` (1.960 bytes) en todos los ciclos. Hubo cero errores y coincidió el SHA-256 del archivo almacenado con el de la entrada.

|Versión|PSS total inicial, ciclo 5, ciclo 30 (KiB)|Heap JS usado, ciclos 5 → 30 (bytes)|Nodos 5 → 30|Listeners 5 → 30|
|---|---|---|---|---|
|1.9.26|761096 / 889845 / 931619|14020968 → 14788384|1894 → 1894|285 → 285|
|1.9.34|788622 / 881026 / 946772|14027388 → 14766700|1894 → 1894|287 → 281|

PSS suma cinco procesos, incluido el proceso GPU. El valor final subió un 1,63 % entre versiones. Dentro de 1.9.34 creció un 7,46 % entre los ciclos 5 y 30 y osciló entre 881026 y 946772 KiB. Parte de la serie coincidió con la verificación pública en otro navegador. Una pareja no permite atribuir el cambio a una modificación concreta. Falta repetir con documentos grandes, perfiles aislados y Android físico. Memoria y estabilidad siguen NV.

### 1.9.36 · Pruebas de navegador antes de publicar

Ocho casos de Chromium pasaron a la primera con un trabajador en 350 s. Se verificaron la exclusión entre dos pestañas, un reinicio tras perder la respuesta de subida, el arranque con sesión Drive y dos perfiles que movían libros distintos al mismo tiempo y veían el movimiento remoto. Se usó un doble de Drive. Los cuatro recorridos táctiles cubren zoom, selección, inercia, interrupción, cambios de tema y cruce del margen de una estantería iluminada a DPR 3. La primera posición de inercia observada fue 71,27 px a los 99,4 ms. No acredita 120 Hz.


## 1.9.37 · Una sola comprobación de tamaño por libro

La clasificación consultaba el estado en dos recorridos de todos los libros y otra vez para crear cada fila pendiente. En un modelo de 10.000 libros con 2.500 pendientes, las llamadas pasaron de 22.500 a 10.000 con el mismo orden y resultados. El nuevo vector de pares en Rust vive solo durante el renderizado. El ensayo del módulo compilado comprueba los cuatro estados, el lomo visible y los botones. No se infiere un tiempo de apertura a partir del conteo. Se registran también los tiempos de creación de estantería, lomo, canvas y envío en la prueba de 393 px que agotó el plazo original en 1.9.31.

La [web 1.9.35](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49178012315/job/151291866254) abrió PDF y EPUB en 1.403 y 1.530 ms respectivamente. Pasaron 9.601 pruebas unitarias y se omitieron seis. En la prueba de movimiento de dos dispositivos de 1.9.33 se registraron siete archivos para seis libros locales, antes de incorporar la recuperación del identificador de Drive en 1.9.34. Comprobar si reaparece en versiones posteriores.

## Candidato Android · Lectura nativa de archivos pendientes

El puente Android abría el archivo temporal y reservaba otro bloque de 192 KiB en cada lectura. El lector conserva un descriptor y reutiliza un bloque, busca la posición cuando se reintenta un desplazamiento y libera el descriptor al llegar al final, descartar el archivo o cerrar la actividad. El archivo temporal se borra después de confirmar el retiro de la cola nativa.

En un JVM 21 se alternaron cinco parejas de 512 bloques para un archivo de 96 MiB en caché. Los bytes Base64 coincidieron en todas las pasadas. El codificador recibió 512 → 1 buffers distintos. La mediana de lectura y codificación acumulada fue 186,66 → 182,25 ms. Las medianas de P95 y P99 por bloque fueron 0,507 → 0,506 ms y 0,706 → 0,678 ms. Se conserva el dato de asignaciones. La duración incluye ruido del entorno y usa el codificador JVM. Falta cronometrar el puente WebView y medir memoria residente en Android.

`python .github/scripts/test_book_import_chunks.py` usa archivos reales y el lector de producción. Comprueba el último bloque, el rebobinado, el reemplazo de archivo activo, el descarte y el cierre. Pasaron también las 22 pruebas del contenedor Android y las ocho del reloj PCM con el compilador Eclipse sobre Java 21. Los dos fuentes se compilaron contra clases Android API 19. Esta comprobación local no genera un APK ni cambia el instalador.

En el puente con notificaciones se reproduce una interrupción de lote. El primer libro cambia la clase del lector durante la apertura y la siguiente entrada pierde su turno. Antes solo se confirmaba el primero. Ahora la comprobación previa a cada archivo recuerda la interrupción. Al terminar la transición se lee la cola una vez más y se confirman los dos originales en orden, una vez cada uno. En 60 segundos de reloj simulado en reposo solo hay una lectura inicial. Los puentes antiguos conservan el sondeo en primer plano.

Pasaron 98 pruebas en ocho suites, incluidas 300 colas comparadas con el importador anterior. Una primera ejecución tuvo un fallo de espera en la prueba de controles al restaurar la lectura, donde se sustituye el importador. La repetición sin modificar código ni plazos pasó. Queda por determinar su frecuencia bajo carga.

Una notificación recibida en segundo plano provocaba dos consultas consecutivas al recuperar el foco si la cola estaba vacía. La reproducción falló con dos llamadas en lugar de una. Ahora el reintento de Rust en primer plano absorbe la notificación diferida, salvo que haya una importación activa. Pasaron 50 pruebas de importación e inicio, incluida la regresión.

Una prueba de inyección de fallos devolvió `null` desde el puente cuando quedaban tres bytes. Convertir ese valor a la cadena «null» generaba tres bytes Base64 válidos (158, 233, 101). El tamaño coincidía y se entregaba al lector un archivo modificado. Ahora el decodificador exige una cadena. El fallo conserva la entrada y el siguiente intento recupera los bytes originales. Pasaron 51 pruebas en cuatro suites. El puente Java normal devuelve cadenas y este fallo se reprodujo en un doble de prueba.

### Ensayo descartado sobre 1.9.36 · Transformación del lienzo durante el paneo

El prototipo conservaba el estilo de la sala y cambiaba solo la transformación entre dos muestras del mismo mosaico. También evitaba una segunda lectura de posición al cruzar el borde. Pasaron 45 pruebas. Se midieron dos parejas en orden inverso con `PERF_DPR=3 PERF_BOOKS=12 PERF_THROTTLE=4 PERF_SCENARIOS=pan PERF_ROUNDS=1 PERF_FRAMES=120 PERF_TRACE_PAN=1 PERF_OUT=/tmp/pan.json npx playwright test -c scripts/perf/scene-frame.config.mjs`. Cada pase tuvo 120 eventos táctiles entregados por Chromium con 120 cambios observados. El perfil registra el intervalo desde la marca temporal del puntero hasta que MutationObserver detecta el cambio de posición. Esto excluye el tiempo posterior hasta la presentación física.

|Orden|Callbacks dentro de 8,33 ms|CPU P50 / P95 / P99 ms|Puntero a posición P50 / P95 / P99 ms|Tareas largas|
|---|---:|---|---|---:|
|Referencia|137/151|1,9 / 118,1 / 294,1|35,2 / 231,4 / 367,9|12|
|Prototipo|139/160|1,1 / 98,2 / 285,6|43,8 / 238,8 / 422,7|17|
|Prototipo|119/140|1,2 / 63,1 / 169,8|37,4 / 138,8 / 284,3|11|
|Referencia|135/152|1,4 / 63,3 / 224,8|36,6 / 224,6 / 652,3|13|

La mediana de CPU bajó en las dos parejas pero la mediana de latencia empeoró y el porcentaje de callbacks dentro del presupuesto bajó en ambas. Se incorpora solo la medición. La vista conserva el comportamiento de 1.9.36.

## 2026-12-14 · Verificación web y arranque de Android

[1.9.36 en Pages](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49180735729) se verificó en dos perfiles públicos con una segunda ejecución local del script desde un proxy. PDF móvil y EPUB de escritorio abrieron y regresaron sin errores. Frente a 1.9.34 coinciden los tres PNG de escritorio y el PDF abierto. En móvil se aprecian variaciones de la madera. El error absoluto medio normalizado fue 0,00353 al iniciar y 0,00488 al volver. No se ha establecido la causa.

En el precursor Android fallaron dos pruebas. Había dos consultas iniciales a la cola vacía y el PDF comenzó a descargarse a los 8.719 ms (módulo del lector). Después de aprovechar la primera comprobación de la cola y anticipar la descarga con los metadatos de la intención, pasaron los siete recorridos y la solicitud empezó a los 324 ms. La página seguía apareciendo tarde al esperar la primera sala.

En el arranque con avisos y un documento pendiente, el lector se inicia antes de construir la sala y conserva la página hasta que esté lista la primera ubicación. Se probó la salida si el módulo falla o llega después del cierre. La ruta anterior conserva la sala inicial. En la compilación 1.9.38 sobre 7294f86 pasaron 108 unitarias y los diez casos de Chromium en 240 s sin reintentos. La observación de página visible en el caso con portada retenida pasó de 11.082,5 a 1.106,5 ms desde la navegación. Los recorridos completos duraron 28.033 y 27.949 ms. El coste de crear la sala se desplaza al regreso. Los recorridos incluyen preparación, comprobaciones y un bloqueo intencionado del análisis. No permiten atribuir el tiempo restante al cierre ni certificar la latencia en Android.

Queda abierto el [fallo del primer lomo en 1.9.34](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49177084241/job/151280981324). Se reprodujo en 1.9.38 con 393 px y DPR 2,75. La primera inserción del lomo se observó a los 5.515 ms bajo carga y a los 4.248 ms en solitario, pero Playwright agotó los ocho segundos sin confirmar visibilidad. El caso no llegó a comprobar la vuelta del libro. Fiabilidad sigue NV.


## 1.9.39 · Portada y privacidad del widget

En el contrato de Chromium, una actualización de minutos con `keepCover` podía confundirse con una portada perdida. El doble conserva únicamente la imagen anterior y exige la firma PNG desde el primer libro. En Rust se distingue una lectura rechazada de una biblioteca vacía y se aplaza la deduplicación hasta que la llamada vuelve sin excepción. El puente Java devuelve void y no permite confirmar la escritura en disco. Pruebas de rechazo, borrado durante una lectura pendiente y reenvío en `reading-streak-differential.test.js`, junto con la prueba de Chromium como requisitos del despliegue. Sin APK ni validación física. La 1.9.37 pasó 9605 pruebas unitarias, con 6 omitidas. Las consultas de geometría del modelo de 10 000 libros bajaron de 22 500 a 10 000, sin extrapolar a FPS.


## 1.9.40 · Reinicio de la lectura en voz alta

El modelo de recepción síncrona con el mismo identificador reproducía tres envíos (inicio antiguo, reemplazo y resto antiguo). Con la comparación de identidad conserva solo los dos primeros. En `neural-native-player.test.js` se exigen dos casos sobre WASM, parada y sustitución, con comprobación del audio en cola, las marcas, el reloj y el descarte de recibos tardíos. No mide la calidad acústica ni AudioTrack físico.

La prueba de fugas de la 1.9.38 registró cero importaciones porque su host de prueba no implementaba `decodeChunk` (trabajo 151300034070). Se añade la operación al doble y se exigen 400 archivos con nombre y tamaño correctos, 400 confirmaciones y cero errores, sin cambiar las comprobaciones de memoria y referencias. Se incluye en el despliegue. La 1.9.37 superó la verificación pública de Chromium con apertura PDF de 839 ms y EPUB de 388 ms en una ejecución. Son tiempos de escenario, no percentiles ni mediciones de 120 Hz.

### Cálculo reproducible de las diez filas

Ejecutar `node scripts/perf/quality-summary.mjs plan.json report.json`. El evaluador consolida recuentos revisados de forma independiente. La persona responsable de cada prueba debe contrastar los criterios de la tabla con las trazas originales. La herramienta verifica la integridad de los archivos y los mínimos de muestra, pero no interpreta un vídeo ni certifica que un dispositivo sea físico.

Congelar antes de medir un plan JSON con el SHA completo en `commit` y una lista `cases`. Incluir una fila por combinación de `area`, `check` y `profile`, con su denominador `planned`. Los identificadores están en `areas` en el script. Se exige cada prueba de cada fila. Desglosar los perfiles y el corpus conforme al protocolo anterior. Los diagnósticos de Chromium con reloj simulado se archivan aparte.

El informe usa el mismo `commit`, una lista `critical` de incidentes graves (vacía solo si se han descartado) y una lista `cases` con las mismas claves. Cada caso incluye `executed`, `conforming`, `reviewer` y `trace` con `file` relativo al informe y `sha256` en hexadecimal. Contar también los fallos y los cuadros perdidos. Para varias trazas usar un archivo que contenga todas las muestras de la fila.

- En fluidez, latencia, Android, energía, memoria y sincronización aportar `physical` verdadero y `pairs` con al menos cinco pares por perfil.
- Para fluidez declarar `hz` de 120, `seconds` por recorrido (al menos 60) y `longTasks` total. El denominador debe cubrir todas las oportunidades de presentación. Latencia exige al menos 100 acciones por pareja.
- En energía indicar al menos 1200 `seconds` por recorrido. Memoria exige 30 reaperturas por pareja y sincronización al menos dos `devices`.
- En fiabilidad declarar `retries`. Cualquier fallo o reintento impide aprobar.

La salida JSON identifica las ausencias en `missing`, los vetos en `vetoes` y las puntuaciones NV con `null`. Solo se devuelve código de salida cero al superar todas las condiciones. Los casos sintéticos de `tests/unit/quality-summary.test.js` comprueban la aritmética y los rechazos. No se asignan puntos al producto a partir de esas pruebas.

### Ensayo descartado en 57b4402 · Muestreo de la sala

En Chromium con WebGL por software el caso `native-legacy-shelf-return-contract` a 393 × 844 y DPR 2,75 falló también aislado. La aplicación ya había creado el lomo a los 4248 ms pero la consulta de visibilidad acabó fuera del plazo. En otro perfil se observaron tareas de 7517, 3890 y 3855 ms. Desactivar MSAA solo en el lienzo compartido táctil permitió completar dos recorridos con el mismo framebuffer de 1081 × 2154. En la comparación de capturas a 1081 × 2321 hubo diferencias visibles en los bordes de las plantas (MAE normalizado 0,001006).

Con el comando de paneo de 1.9.36 y DPR 2,75, en orden referencia, ensayo, ensayo, referencia, el P95 de CPU de callbacks fue de 67,8 / 132,8 / 105,3 / 62,3 ms. El P99 de entrada hasta cambio del DOM fue de 340,8 / 367,6 / 256,7 / 567,8 ms. A DPR 3 ese último indicador fue de 361,5 / 424,1 / 372,2 / 272,5 ms. La mejora de apertura no justifica el coste en interacción y fidelidad visual. Se conserva el suavizado original. El bloqueo en equipos con GPU por software queda abierto.

## 1.9.41 · Conexión y lectura local

En `8927ec7` dos pruebas nuevas detectaron que una respuesta recibida después de perder la conexión podía recargar la página y que durante la lectura seguía programada la comprobación cada diez minutos. La primera llamó una vez a `reload` sin conexión y la segunda mantuvo el intervalo al mostrar el lector. Ahora se comprueba la conexión al recibir la respuesta, antes de registrar un intento. Los cambios de visibilidad del lector suspenden o reanudan el temporizador sin solicitar el documento durante la transición de cierre.

Se verificaron los dos fallos antes de aplicar el cambio. Después pasaron 25 pruebas en `content-freshness`, `content-freshness-plan` y `quality-summary`. La prueba de desconexión exige una sola recarga al reconectar. Falta un medidor de energía físico, así que energía sigue NV.

### Importación interrumpida en Android

`BookImportBridge.readChunk` devuelve una cadena vacía cuando falla la lectura. Antes, el rechazo de ese bloque terminaba en `acknowledge`, que saca la entrada de la cola y puede borrar la copia de importación sin haber guardado el libro. El fichero de origen de Archivos es independiente. Se reprodujo una confirmación errónea en los dos modos del puente tras devolver dos bytes válidos y un bloque vacío.

El decodificador trata esa señal como una interrupción recuperable antes de convertir Base64. La cola evita reintentos continuos y vuelve al primer byte al regresar a la aplicación. Pasaron 17 pruebas de la bandeja y la comparación de 300 escenarios. Para el caso de la cadena vacía el doble de la referencia congelada lanza el error recuperable esperado. El candidato recibe el valor literal de Android. Las dos pruebas nuevas exigen cero confirmaciones durante el fallo y una sola tras recuperar los cinco bytes exactos. La aplicación web aporta la corrección sin cambiar la APK.

### Validación del widget y compilación

Una comprobación local inicial con el módulo de estantería anterior dio dos fallos del widget. El controlador de la racha se compila en `shelf`. Tras recompilar tanto `ui` como `shelf` desde los fuentes de 1.9.40 pasaron 500 pruebas de ocho archivos, incluida la prueba de 400 importaciones que había fallado en el [trabajo de 1.9.39](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/49184423898/job/151304612138). Se verificó el PNG inicial y se cambió únicamente el tiempo de lectura. El segundo envío conservó la imagen sin devolver a Android los bytes de la portada. Dos recorridos completos de Chromium pasaron a la primera en 48,7 s con el puente simulado y el paquete local 1.9.41.

En Chromium a 390 × 844 se contaron los intervalos activos de 600 000 ms en la estantería, al abrir `lectura-es.pdf`, al desconectar, al reconectar y al volver a la estantería. La referencia de 1.9.39 dio 1 / 1 / 0 / 1 / 1 y el candidato dio 1 / 0 / 0 / 0 / 1. Reproducir con `tests/e2e/reader-update-timer.spec.mjs`. En el caso de lectura interrumpida de `android-file-import.spec.mjs` se devolvieron los primeros 64 bytes de `tiny.pdf` y luego una cadena vacía. Se verificaron cero confirmaciones durante el fallo, una tras volver al primer plano y todos los bytes del PDF almacenados en IndexedDB. El puente es simulado. No se generó una APK.


## 1.9.42 · Reanudar la voz tras una interrupción

En el controlador web de 1.9.41, la secuencia suspended → interrupted → running perdía los tres avisos aparcados en una reproducción con reloj simulado. En la candidata se entrega una vez cada aviso (inicio, marca y fin) en los dos órdenes de pausa y se libera el listener al cerrar. `tests/unit/neural-voice-player.test.js` exige además cero temporizadores pendientes durante las pausas de 60 s y el orden exacto con el reloj de pruebas. No acredita ahorro de batería ni comportamiento ante llamadas físicas.

La 1.9.40 pasó 9618 pruebas unitarias y omitió 6 (trabajo 151307774165), incluidas las 23 del reproductor nativo y las 6 de fugas de recursos de nube e importación. La 1.9.39 pasó 458 comprobaciones dirigidas y 16 recorridos Chromium antes del despliegue. Su verificación pública caducó con los módulos de 1.9.37 aún servidos. La cola de Pages sustituyó el despliegue de 1.9.40 por 1.9.41. Sin certificación pública de esas versiones intermedias.

## 1.9.43 · Integridad de los archivos locales

### Descargas completas de Google Drive

El cliente solicitaba el archivo completo sin cabecera Range. Las respuestas HTTP 206, 204, 205 y 200 con cero bytes podían pasar el control de éxito de HTTP y entregar un File aunque faltaran bytes. Se reprodujeron los cuatro casos. El cambio en `drive_client.rs` rechaza los tres primeros estados antes de leer el cuerpo y un Blob vacío antes de construir el archivo. Se mantienen los controles de sesión y no se hace una segunda lectura del documento.

En Chromium con el servidor simulado de Drive, los primeros 64 bytes de `tiny.pdf` con HTTP 206 produjeron un aviso de sincronización incompleta y ningún contenido guardado en IndexedDB. Tras recargar con una respuesta completa se verificaron tamaño y SHA-256 del original, además del enlace a Drive. Reproducir con `tests/e2e/drive-library-restore.spec.mjs -g 'rejects a partial PDF'`. El cambio no permite detectar por sí solo todos los truncamientos posibles de una respuesta HTTP 200 no vacía.

La primera prueba del reintento llegó a convertir el Blob de Node en el texto de 13 bytes `[object Blob]` mediante File de jsdom. Se usa File nativo en esa prueba. La comparación diferencial generaba respuestas vacías para registros sintéticos que solo tienen metadatos. Para contrastar descargas normales se les proporciona contenido a ambos clientes y se prueban los cuerpos vacíos aparte. Después pasaron 90 pruebas de cinco archivos, incluidas las comparaciones de 120 escenarios del cliente y 70 de sincronización y copia de seguridad.

### Ensayo descartado · Recuperación de la textura central al invertir un gesto

Se conservó la textura inicial de la sala ampliada mientras se trasladaban las luces con la estantería a zoom fijo. El retorno al origen recuperaba esa textura mientras siguieran válidos la escena, la densidad, el tamaño y el contexto WebGL. Se invalidaba ante cambios de contenido. En Chromium, con dos lámparas encendidas, un recorrido de 18 posiciones a DPR 3 necesitó tres redibujos y cero copias de textura durante el movimiento. El SHA-256 de todos los píxeles RGBA del lienzo coincidió al volver a la posición inicial. Pasaron 11 pruebas de sala, incluidas las inversiones de sentido a DPR 2,75 y 3.

Se usó el recorrido de 1.9.36 en dos compilaciones diagnósticas con los mismos módulos WASM de estantería de 1.9.38. Ambas emplearon el mismo controlador y cronómetro de entrada. En orden referencia, ensayo, ensayo, referencia, los redibujos en las 120 entradas fueron 9 / 5 / 5 / 9 y el P95 de CPU de callbacks fue de 87,7 / 30,4 / 31,3 / 68,1 ms. El P99 de entrada hasta cambio del DOM pasó de 233,3 a 396,5 ms y de 326,3 a 339,9 ms. La peor latencia en ambas parejas impide integrar el cambio, pese al menor número de redibujos. La traza de Chromium no mide presentación física.

### Desplazamiento de la cámara ortográfica

Durante un paneo de la sala ampliada se puede trasladar la imagen con el compositor mientras el mosaico cubra la pantalla. Antes, al alcanzar el borde se volvía a calcular la disposición de objetos, luces, proyecciones y zonas táctiles. El prototipo conserva la escena ya colocada e iluminada y traslada la cámara para dibujar un nuevo mosaico en el mismo framebuffer. Al soltar se vuelve a proyectar el contenido interactivo. Se exige escena estable, mismo zoom, mismo tamaño, mismo DPR, misma superficie y propiedad del lienzo. Si falla alguna de esas comprobaciones se usa el recorrido completo.

Se compararon compilaciones locales sobre `326a1c7` con y sin el cambio. El ensayo de dos lámparas de `shelf-zoom.spec.mjs` recorre 18 posiciones en una pantalla táctil emulada de 390 × 844 a DPR 3. La densidad mínima fue 3. Se comprobaron los píxeles de todo el framebuffer con SHA-256 antes de mover y al volver al origen. En el candidato coincidían. Con la ruta anterior se observaban variaciones muy pequeñas al volver.

Para la comparación visual adicional guardar el PNG del lienzo nativo y la captura de página al inicio y tras las muestras 4, 8, 14 y 18, con desplazamientos horizontales de 0, 72, 144, 72 y 0 px CSS. Medir con `compare -metric MAE` de ImageMagick. El error medio absoluto normalizado en pantalla entre la referencia y el candidato fue 0 / 0,000183 / 0,000163 / 0,000183 / 0,000149. En el lienzo fue 0 / 0,000136 / 0,000130 / 0,000136 / 0,000266. La comparación de la captura inicial entre compilaciones dio cero píxeles distintos.

Medición en Chromium con WebGL por software, 390 × 844, DPR 3, 12 libros, dos lámparas y CPU limitada 4×. Ejecutar el comando de 1.9.36 con `PERF_TRACE_PAN=1`. Cada fila contiene 120 movimientos táctiles y nueve redibujos dentro del gesto. Cada movimiento produjo un cambio separado del DOM. El coste de CPU agrupa los callbacks de animación por cuadro observado.

|Orden|CPU P50 / P95 / P99 ms|Callbacks ≤8,33 ms|Entrada a cambio DOM P50 / P95 / P99 ms|Intervalo rAF P99 ms|Tareas largas|
|---|---|---|---|---:|---:|
|Cámara 1|1,3 / 73,2 / 184,7|133/152|44,7 / 171,2 / 232,7|216,7|11|
|Referencia 1|1,2 / 73,6 / 240,5|132/151|35,1 / 244 / 282,7|283,3|12|
|Referencia 2|1,2 / 54,6 / 300,1|137/153|34,7 / 176,5 / 357,5|333,4|10|
|Cámara 2|1,1 / 30,9 / 127,7|138/154|34,9 / 146,1 / 224,1|166,6|8|
|Referencia 3|0,9 / 71,8 / 281,3|134/151|36,7 / 209,8 / 352,5|300,1|10|
|Cámara 3|0,9 / 37,1 / 90|134/149|36,3 / 90,6 / 120,8|116,7|7|

La cámara 2 coincidió con la verificación pública de 1.9.39, por lo que se repitió la pareja completa (3). La mediana de entrada empeoró 9,6 ms en la primera pareja y mejoró 0,4 ms en la repetición. En las dos parejas sin solapamiento bajaron los P95 y P99 de entrada, el P99 de CPU y las tareas largas. El mejor resultado de la cámara fue 134/149 dentro de 8,33 ms. Faltan 120 Hz físicos y pruebas prolongadas. Fluidez y latencia siguen NV.

### Verificación de la compilación conjunta

Sobre `43eb3d3` pasaron 632 pruebas locales de 17 archivos. Se construyó la web 1.9.43 con los dos módulos Rust modificados recompilados. Seis casos de Chromium sin reintentos pasaron en 3,5 minutos. Cubren la importación Android interrumpida, el PDF parcial de Drive, la selección tras el zoom, el frenado de inercia, la densidad al ampliar y el paneo con lámparas. En este último se observaron cuatro redibujos para 18 posiciones, cero copias de textura durante el movimiento, densidad mínima 3 a DPR 3 y el mismo SHA-256 del framebuffer al volver al origen. Queda pendiente la comprobación pública de esta versión.

La tarea de verificación de la web 1.9.39 agotó sus 20 minutos mientras GitHub Pages esperaba un ejecutor. Al propagarse se comprobaron PDF claro en móvil y EPUB oscuro en tableta, sin errores de página. Se inspeccionaron las capturas y las grabaciones. El esqueleto de carga fue visible varios segundos en el equipo compartido con WebGL por software. El arranque en frío continúa abierto.


## 1.9.44 · Conservar los libros ante fallos de transferencia

Con el importador de referencia en memoria, cuatro fallos del segundo bloque (Base64 inválido, espacios, exceso de longitud y excepción de lectura) produjeron cuatro confirmaciones sin entregar ningún archivo. `BookImportBridge.acknowledge` elimina la copia de la cola tras guardar los metadatos. No hay constancia de pérdida de archivos de usuarios. La candidata clasifica como recuperables los fallos de transporte y construcción de Blob y File. Se conservan las reglas de rechazo de formato y permisos. Los cuatro casos de `android-file-import.test.js` requieren cero confirmaciones durante el fallo, reinicio desde cero y una sola entrega de los cinco bytes exactos. El ensayo diferencial mantiene el importador congelado y modela las respuestas de transporte fallidas en el lado de referencia.

La 1.9.42 pasó 9629 pruebas unitarias, incluidas las 20 del reproductor web, y omitió 6. La web 1.9.41 respondió tras 1043,6 s de propagación. En el recorrido público se midieron 845 ms de apertura de PDF y 499 ms de EPUB. El ensayo de regreso a 393 px de 1.9.41 falló en el primer intento aunque registró el lomo a los 2936 ms y pasó al repetirlo. Fiabilidad sigue sin verificar.

## 2026-12-14 · Bibliotecas grandes y texturas de la vista general

### Producción 1.9.41

GitHub Pages completó la publicación y la comprobación pública de los dos formatos (ejecuciones 49189732365 y 49187049871). En un perfil nuevo de Chromium con otra carga gráfica simultánea, el PDF claro de móvil abrió en 1.710 ms y volvió en 8.249 ms. El EPUB oscuro de tableta abrió en 2.370 ms y volvió en 6.588 ms. Cero errores de página. Se inspeccionaron las seis capturas y muestras de ambos vídeos. Siguen viéndose esperas largas antes de la estantería y del texto. No son tiempos de un dispositivo físico.

### Medición reproducible de las reservas de WebGL

Para cada compilación pública local, usar el mismo script con PERF_DIST apuntando al directorio dist. Repetir con 36 y 1.000 libros. Este modo toma una recarga sin limitar CPU, con lámpara y planta, 390 × 844 y WebGL por software. El PDF pequeño se replica con títulos distintos. No representa 1.000 documentos únicos con fotos.

```sh
PERF_BOOKS=1000 PERF_DPR=2.75 PERF_SPEC=startup PERF_TRACE_STORAGE=1 PERF_CAPTURE_SCENE=1 \
PERF_PORT=4483 PERF_OUT=/tmp/storage.json npx playwright test -c scripts/perf/scene-frame.config.mjs
```

El observador suma los bytes solicitados por bufferData y texStorage2D, con los niveles de mipmap. El total vivo descuenta sustituciones y borrados explícitos. No mide memoria física, copias intermedias, renderbuffers, liberaciones del recolector ni consumo de energía. Las cantidades en la tabla son bytes. No hubo formatos desconocidos.

|Libros|Cambio sobre 1.9.43|Texturas acumuladas|Texturas vivas|Buffers acumulados|Reservas de color de lomo de 64 × 256|
|---:|---|---:|---:|---:|---:|
|36|Referencia|76050560|52221128|1596972|72|
|36|Fuentes|61466096|52221128|1550892|36|
|1000|Referencia|862393072|448024104|21895452|2000|
|1000|Fuentes|457269072|448024104|20615452|1000|

Con 1.000 libros el navegador anunció que las fuentes seguían cargando, pero no cambió ninguna de las ocho caras cargadas observadas. Esperar el final de la maquetación provocaba regenerar tanto los lomos como las cubiertas sin foto. Comparamos las identidades y estados de las fuentes antes del dibujo y al resolverse la promesa de disponibilidad. Una cara nueva, sustituida o modificada sigue provocando el repintado. Si sólo faltaba la maquetación, se permite presentar las fotos ya decodificadas sin rehacer el texto.

Los PNG de control y del primer cambio coinciden píxel a píxel en ambos tamaños de biblioteca, 1.073 × 2.321, con el lienzo 3D de 1.073 × 2.154. Con 1.000 libros ambas pruebas contaron 24 dibujados y 6.150 llamadas de dibujo en el cuadro final. Se evitaron 405.124.000 bytes de reservas acumuladas, sin cambio en las texturas vivas. El primer envío a dibujar tardó 34.618 y 34.747 ms respectivamente. Hubo otras tareas en la máquina durante ambas mediciones. La observación de carga con CPU limitada 4× en 1.9.43 dio 111.485 ms hasta el primer envío y una tarea de 49.891 ms. Queda pendiente reducir el coste inicial. El experimento de forzar el modo de lectura frecuente de canvas no evitó duplicados y se descartó.

### Papel de la vista general

El patrón de 32 × 32 de los cantos es independiente del libro. La primera propuesta compartía el dibujo también en modelos sueltos. Falló la comparación con el modelo de referencia. Se limitó la reutilización a los modelos que construye la estantería. Cada libro conserva su propia textura y material, puede cambiar su acabado y puede liberarse sin que cambie el vecino. Las cuatro suites del modelo pasaron sin cambiar la referencia.

En 1.9.45, que incorpora también la corrección de importación Android de aa9799b, el mismo ensayo aislado con 1.000 libros pasó de 1.000 reservas de este dibujo a una. Se solicitaron 451.814.532 bytes de texturas en total y quedaron 442.569.564 sin liberar explícitamente. La diferencia de 5.454.540 bytes vivos coincide con 999 copias de la cadena completa de mipmaps. El lienzo conserva DPR 2,75 y la captura es idéntica a la de control (MAE 0). El primer envío ocurrió a 22.884 ms. No se compara con las pruebas que compartían CPU.

En cuatro ejecuciones aisladas alternadas con 36 libros, primer envío en ms por orden de ejecución, 1.9.45 dio 7.899, 1.9.43 dio 4.955 y 7.536, y 1.9.45 dio 7.642. El candidato resultó más lento en esa muestra. La disponibilidad de shaders y las reservas de composición variaron entre ejecuciones. No se acredita una aceleración del primer dibujo. El cambio reduce tanto las reservas de papel como la regeneración de los libros tras el primer dibujo. Las diez evaluaciones globales siguen sin evidencia suficiente para aprobar los objetivos. No hay medición física de 120 Hz ni energía.

### Verificación local de 1.9.45

Compilación pública con Rust UI reconstruido, shell aaba59094626. Pasaron 241 pruebas en 20 archivos, incluidas las importaciones y las pruebas diferenciales del modelo. La primera ejecución en paralelo con el compilador agotó 30 segundos al abrir la ficha de fuente tardía. En la repetición aislada ese recorrido tardó 20.878 ms sin modificar plazos. Los siete casos pasaron sin reintentos en 2,9 minutos. Incluyen recuperación de importación Android, tipografía real, catálogo, regreso al PDF, cambios de tamaño con la sala oculta y desplazamiento a densidad nativa bajo dos lámparas.


## 1.9.46 · Fondo de lectura durante la apertura de EPUB

En el vídeo público de la 1.9.41, `reading-journey.epub` en oscuro mostró una superficie clara a los 6,72 s (trabajo 151321790543). La vista de Foliate se monta antes de inicializar el paginador. La prueba de 1280 × 900 detiene ese módulo y fuerza una superficie blanca. Comprueba los píxeles de un área libre de barras y que se mantiene el tamaño de la página. El análisis del vídeo público comprueba una cuadrícula de 32 × 18 por muestra decodificada y marca como fallo que más del 60 % sea casi blanco tras una muestra oscura. No acredita la ausencia de destellos entre muestras.

La prueba de 393 px de 1.9.42 registró inserciones a 3833 y 3085 ms pero falló por visibilidad en ambos intentos (151318126204). Se exige geometría visible del libro correcto y envío de la escena dentro de los primeros 8000 ms desde la navegación. Se conserva además la comprobación de visibilidad de Playwright y el presupuesto independiente del cierre. Los tiempos de envío no equivalen a presentación física.

1.9.44 pasó 9639 pruebas unitarias, con 6 omitidas, y la verificación pública de PDF y EPUB. Se observaron 919 y 516 ms de apertura respectivamente en una sola ejecución. El arranque en frío de la sala sigue siendo lento.

## 1.9.47 · Aislar las operaciones que esperan al módulo de sincronización

### Cambio de sesión durante el arranque

La protección de Rust empieza al entrar en el objeto nativo. Una operación solicitada antes del primer fotograma o durante la descarga de WASM podía llegar después de cerrar la sesión y conectar otra cuenta. Se reprodujo localmente con IndexedDB real, Rust y Drive simulado. En una petición de subida seguida inmediatamente de reset y cambio de perfil, se observó una reserva y una subida, y la ficha local quedó asociada a la segunda cuenta. También se inició una descarga y una sincronización de la sesión anterior. Esto demuestra el riesgo en la prueba, sin evidencia de transferencias indebidas en cuentas reales.

Se comprueba la sesión antes de delegar en Rust. Los cambios de cuenta cancelan las operaciones de Drive, los avances de lectura y la aplicación de cambios de la biblioteca que esperaban al módulo. Una consulta de revisión antigua no puede reemplazar ni limpiar la consulta de la sesión actual. La eliminación de la copia local conserva su ruta independiente. Se mantiene la cancelación inmediata del proveedor OAuth. Repetir el cierre al crear el cliente futuro borraba credenciales posteriores en la prueba con almacenamiento simulado.

Reproducción con `npx vitest run tests/unit/cloud-bridge-preload.test.js tests/unit/cloud-sync.test.js`. Los tres casos iniciales de transferencia y sincronización, los cinco de biblioteca y los dos de cliente Drive fallaron antes de sus respectivas correcciones. Se añadieron además dos casos de progreso. La prueba corregida exige cero reservas y cero subidas para la petición cancelada, que la ficha siga sin vincular y que sólo la petición del perfil activo consulte la cuenta. Las pruebas de cuenta no usan credenciales reales.

### Estantería y producción

En la web 1.9.43 se verificaron PDF en móvil claro y EPUB en tableta oscura, con apertura y vuelta de 1.398/7.046 ms y 1.680/4.794 ms respectivamente. Cero errores de página. Se revisaron las capturas y muestras de ambos vídeos. Hubo actividad gráfica paralela. La comprobación de GitHub también pasó.

Se descartaron dos prototipos. Limitar a cuatro los recorridos anticipados de luces antes de compilar la escena completa reducía los recorridos de doce a cuatro en la prueba, pero en dos comparaciones de 1.000 libros el primer envío pasó de 23.000 a 22.398 ms y de 22.592 a 32.513 ms. En la segunda ejecución hubo una diferencia en la reutilización del entorno de iluminación. Con 36 libros pasó de 3.956 a 4.956 y de 7.344 a 10.924 ms. El otro prototipo aplazaba hasta dos cuadros intermedios del asentamiento inicial sin interacción. Pasó dos de tres recorridos completos de regreso nativo, frente a tres de tres en la repetición de control 1.9.45. El control también había fallado antes de esa serie. En una traza en frío se registró el primer envío a 3.870 ms y una tarea hasta 9.141 ms, con varios cuadros de física. Se conserva la distinción entre enviar el cuadro, poder interactuar y verlo presentado. Los objetivos globales continúan sin verificar.

### Validación conjunta sobre 544d7f8

1.9.45 se subió a main, pero su despliegue 49193733504 se detuvo antes de publicar al superar los 30 s de cierre tras importar en frío (cold-reader-return-readiness:327). No hay verificación pública de esa versión. La 1.9.47 incluye sus cambios y la protección de EPUB oscuro de la 1.9.46. No se tocaron los umbrales de las pruebas.

Pasaron 209 pruebas unitarias en 16 archivos, con 70 escenarios diferenciales de sincronización y 120 de Drive. La compilación final (shell b8124be486af) pasó ocho recorridos de Chromium sin reintentos en 3,1 min. Cubren dos pestañas con un único original, recuperación de PDF y EPUB, respuesta de subida perdida, descarga parcial, visibilidad del lomo a los 3.901 ms, fondo oscuro al abrir EPUB y arranque con perfil previo. Pasaron también los dos recorridos de importación en frío con y sin notificaciones y el límite de cierre de 30 s. No se ha descartado la intermitencia en CI. Las dos pestañas, las cuentas simuladas y el puente Android simulado no validan por sí solos dispositivos físicos distintos ni la red de producción. Las diez categorías globales siguen sin verificación completa.

## 1.9.48 · Continuar el movimiento después de ampliar la estantería

### Reproducción y criterios

En Chromium móvil de 390 × 844, DPR 3, CPU limitada por 4 y SwiftShader, se amplía de 1× a 2× y se inicia un desplazamiento de 40 px unos 70 ms después de enviar el final de la pinza. La escena contiene 12 libros. Se registran el reloj de la página, las respuestas del protocolo, las tareas largas y los cambios de la escena. Para repetir sobre una compilación pública local se usa el mismo árbol de pruebas con cada directorio de salida.

```sh
PERF_SPEC=release PERF_BOOKS=12 PERF_DPR=3 PERF_THROTTLE=4 PERF_DIST=dist PERF_OUT=/tmp/release.json npx playwright test -c scripts/perf/scene-frame.config.mjs
```

En 1.9.47 se crearon 12 modelos entre el final de la pinza y la respuesta de la cámara. El segundo contacto ya había llegado. El protocolo tardó 5816 ms en completar el inicio y el movimiento. La página registró 31260 ms entre ese contacto y el cambio de posición. La primera tarea larga de la suelta duró 551 ms. Estos tiempos incluyen las esperas del navegador bajo renderizado por software. Una sola muestra no determina la latencia en un teléfono.

### Corrección

Se conserva durante 160 ms el último fotograma nativo si la cámara ya está exactamente en el destino y no hay una transformación superpuesta pendiente. Otra entrada cancela el trabajo, incluso entre dos modelos. Cada turno de preparación toma un único candidato. Al cambiar la proyección se descarta la cola y Rust vuelve a decidir qué recursos corresponden. Los modelos anteriores se retienen hasta que sus sustitutos estén preparados. También se reparte la vuelta de las texturas de inspección al tamaño original. La geometría, las dimensiones del lienzo y la iluminación mantienen sus reglas.

Las pruebas con reloj controlado interrumpen el proceso antes de la primera preparación y tras la primera de tres, resuelven una decodificación durante el gesto y comprueban el detalle final sin duplicados. Pasaron 69 pruebas en siete archivos, incluidas calidad, despacho de eventos, proyección y planificación.

La batería de zoom de Chromium pasó los siete escenarios. La vuelta sobre 18 desplazamientos recuperó exactamente los píxeles y mantuvo DPR 3. La primera posición con inercia llegó a 69,4 px en 110 ms. En la primera iteración con preparación por turnos, la posición se actualizó en 39 ms, pero la prueba agotó los 60 s esperando el detalle final. Con marcas de entrada fijas para separar parada e inercia (`PERF_FLING=1`), la posición se actualizó en 79 y 54 ms. Ningún modelo se creó entre los gestos. Se observaron tareas posteriores de 39 945 y 50 491 ms respectivamente bajo SwiftShader. Se investigó una espera no bloqueante antes de enviar las texturas a WebGL.

### Apertura en frío desde el selector

En el trabajo 151345977167 de 1.9.47 no apareció la primera página en 8 s. La prueba de zoom del PDF y la vuelta adaptativa pasaron localmente sin cambiar ese límite. Para aislar la carrera, `cold-picker.spec.mjs` retiene la descarga WASM de la estantería hasta que el usuario haya seleccionado el PDF y cronometra desde que la libera. En la referencia se montó la escena oculta y la página tardó 7985 ms. Con prioridad del lector fueron 788 ms sin montar la escena. Se verificó la vuelta con un único lomo. La señal de la bandeja Android y los selectores pendientes se contabilizan de forma independiente hasta que termina la última apertura. Se probaron también errores y solapamientos, con 42 pruebas superadas en cuatro archivos.

La verificación pública de 1.9.47 pasó en GitHub y en el entorno local con PDF claro y EPUB oscuro. En el trabajo 151357703728 el intervalo entre pulsación y fin del cierre fue de 967 y 462 ms. En la ejecución local concurrente con las pruebas de zoom fue de 2680 y 2388 ms. Los tiempos completos de automatización fueron mayores. Las capturas y el muestreo del vídeo confirmaron el regreso a la estantería. Ninguna de estas medidas certifica 120 Hz físicos.

### Presentación de alta resolución y GPU

Se conservó la espera no bloqueante. Con la cámara parada, WebGL coloca una marca después de las órdenes anteriores. Cada consulta usa espera cero y se cancela al mover, ocultar o destruir la escena. La prueba unitaria nueva simula una GPU ocupada y comprueba que se pueda mover la cámara y liberar la marca. En la compilación pública local 2fd4e6cc494e con parada, se midieron 36 ms en el protocolo y 57 ms desde la entrada hasta publicar la posición. Hubo cero altas de modelos entre gestos y 12 libros en alta resolución al terminar, con el lienzo de 1170 × 2349 durante todas las muestras. La captura de 1170 × 2532 difirió en un píxel de la referencia y coincidió byte a byte con la de la prueba sin marca.

La tarea más larga pasó de 39 945 a 752 ms frente a la iteración sin marca. Persisten tareas largas y el detalle final tardó unos 39 s bajo SwiftShader. La marca deja el hilo disponible entre consultas, sin garantizar la velocidad de presentación del dispositivo. Las marcas de la cámara miden la actualización del estado, no la llegada física de los píxeles. Falta medir el percentil 99 en hardware.

En la compilación final pasaron cinco recorridos de Chromium sin reintentos. Se cubrieron dos importaciones Android, el selector en frío (844 ms), el zoom y desplazamiento de PDF y la vuelta desde PDF adaptativo.

## 1.9.49 · Cambio de dirección tras ampliar y apertura desde Android

La web pública de 1.9.48 pasó la verificación de PDF y EPUB en el trabajo 49202768153. En la prueba pública de zoom, la segunda entrada tardó 120 ms en reflejarse en el estado de la cámara. En la suite general fallaron el fin del gesto con dos lámparas (151363941801) y las dos vueltas en frío (151363941858). Sin notificaciones, la página tardó 9223 y 9658 ms. Con ellas, el cierre superó 30 s. Se mantienen los límites y la comprobación de cada fase.

### Gestos consecutivos

Se separó el fin del gesto del trabajo de detalle. Los candidatos que sobreviven a una interrupción conservan su identidad. Si el objetivo sigue siendo el mismo, se vuelve a esperar a la GPU sin bloquear la entrada y sin crear otro modelo. Si cambia, Rust vuelve a validar el destino. Se espaciaron las consultas con la GPU ocupada hasta 128 ms. Una sala que solo tiene lámparas no inicia la espera de texturas de libros.

Para reproducir, usar una compilación pública local, el mismo navegador y la misma CPU. Repetir en 0a2304e con el guion de medición del candidato y cambiar PERF_OUT. La tercera pulsación llega tras emitir la primera marca de GPU. Las medidas de posición registran la cámara en la página. La presentación física y el gasto energético siguen NV.

```sh
PERF_SPEC=release PERF_REVERSE=1 PERF_BOOKS=12 PERF_THROTTLE=4 PERF_DPR=3 PERF_PORT=4518 PERF_DIST="$PWD/dist" PERF_OUT=/tmp/reverse.json npx playwright test -c scripts/perf/scene-frame.config.mjs -g 'pinch release'
```

### Android con la aplicación cerrada

Una bandeja con archivo confirmado activa el lector en los dos protocolos. La espera de una portada no debe competir con la apertura del documento. En el regreso, la página del lector cubre la primera composición y el lomo se reserva desde el primer diseño. La prueba del hueco falló antes del cambio de Rust y pasó después.

En Chromium con puente simulado pasaron las dos importaciones con comprobación de bytes y los dos regresos con el análisis retenido. Primera página sin avisos en 1247 ms y con avisos en 901 ms. Del clic de salida al final registrado transcurrieron 25,36 y 20,91 s respectivamente, incluidos 374 y 452 ms de retención deliberada. Se conservó la página original y se verificaron las cinco fases. El cierre continúa lento en renderizado por software. Transcurrieron 13,53 y 9,23 s desde el clic hasta comenzar el zoom de salida. Estas mediciones sirven para localizar el atasco y no representan el rendimiento de un teléfono.

```sh
npx playwright test tests/e2e/cold-reader-return-readiness.spec.mjs tests/e2e/android-file-import.spec.mjs -g 'app cerrada|a cold native' --workers=1 --retries=0
```

### Espera de un fotograma tras levantar el dedo

En el candidato intermedio, el tercer gesto actualizó la posición de la cámara 3 ms después del movimiento y dejó la imagen exacta en el compositor. Tras levantar el dedo, el indicador de movimiento tardó 37 802 ms en apagarse. La tarea larga máxima fue de 698 ms. Sin velocidad y dentro de los límites, el controlador seguía pidiendo otro fotograma a Chromium para concluir. En la prueba unitaria sin entrega de fotogramas quedó una solicitud pendiente.

El montaje de la estantería ahora activa el cierre inmediato de un gesto ya presentado, dentro de los límites y sin inercia. Si hay un movimiento aún sin pintar, velocidad residual o exceso de desplazamiento, se conserva el reloj de animación. Se añadieron pruebas de una nueva pulsación tras ampliar, de una pausa sin fotogramas y de la última muestra aún pendiente. Se mantienen la comparación diferencial del controlador con la opción por defecto y las pruebas de liberación de recursos.

| Chromium móvil simulado, CPU ×4, DPR 3 | Primer pan desde pulsación | Último gesto hasta estado de reposo | Último gesto hasta detalle final | Tarea máxima |
| --- | ---: | ---: | ---: | ---: |
| 1.9.48 publicada, compilación local | 161 ms | 97 ms | 27 098 ms | 1095 ms |
| Intermedia, con reanudación de GPU y espera de fotograma | 50 ms | 37 802 ms | 41 502 ms | 698 ms |
| 1.9.49, compilación pública local 61a74c5a01ce | 65 ms | 19 ms | 31 389 ms | 797 ms |

Un recorrido por fila. La pausa extrema correspondió al candidato intermedio. Frente a la referencia, la última fila entregó antes el estado de reposo, pero tardó 4291 ms más en completar texturas con SwiftShader. La variación de los tiempos impide extrapolar a otros equipos. El cambio de dirección en la última fila actualizó la posición en 5 ms desde el evento de movimiento. El lienzo sostuvo 1170 × 2349 en todas las muestras, se crearon los mismos 12 modelos de detalle y la captura final coincidió píxel por píxel con 1.9.48. Se emitieron dos marcas de GPU frente a una en la referencia. La segunda marca requirió esperar trabajo real pendiente. Las diez notas globales, el percentil 99 físico y la autonomía permanecen NV.

Los siete recorridos de zoom en Chromium pasaron antes del ajuste del controlador. Después pasaron las 15 pruebas del controlador y el recorrido con cambio de dirección. Se conservan las pruebas de inercia, límites y gestos interrumpidos.

La selección conjunta final de 30 archivos pasó con 326 pruebas, incluidas las de sincronización de física de sala, importación y ciclo de vida del lector.

## 1.9.50 · Pulsar de nuevo mientras se completan las texturas

En la compilación final de 1.9.49 pasaron los siete recorridos de zoom y los diez del lector sin reintentos. La primera página desde el selector se vio en 868 ms sin construir la sala oculta.

### Proyección de los objetos

Con una imagen de la estantería a densidad nativa ya colocada, el cálculo del objeto bajo el dedo volvía a dibujar la escena y cancelaba la espera de GPU. El renderizador simulado de la prueba tenía un lienzo de tamaño fijo y no alcanzaba este caso. Al ajustar el lienzo según el tamaño y el DPR, el contador de dibujos pasó de 3 a 4 en vez de quedarse en 3. También se detectó que un desplazamiento con imagen reutilizable iniciaba las tres preparaciones de textura sin la pausa de 160 ms disponible para el zoom recién dibujado.

En el candidato se conservan las coordenadas calculadas al finalizar el gesto. La selección actualiza las matrices de la sala sin dibujarla. Las modificaciones de escena, el movimiento y los cambios de ventana obligan a actualizar la proyección. Se comprobaron la identidad del libro seleccionado, el número de dibujos, la marca de GPU y el cambio de tamaño antes de tocar. La primera preparación espera el mismo intervalo en ambos caminos. El dedo puede interrumpir la cola antes y después del primer modelo.

### Comparación local con 1.9.49

Se añade una pulsación después del cambio de dirección, tras la segunda marca de GPU. Comparar el mismo guion en ambas compilaciones. PERF_GPU_IDLE separa el coste de GPU del arranque, sin forzar una espera síncrona ni modificar el producto.

```sh
PERF_PICK=1 PERF_REVERSE=1 PERF_GPU_IDLE=1 PERF_SPEC=release PERF_BOOKS=12 PERF_THROTTLE=4 PERF_DPR=3 PERF_PORT=4518 PERF_DIST="$PWD/dist" PERF_OUT=/tmp/pick.json npx playwright test -c scripts/perf/scene-frame.config.mjs -g 'pinch release'
```

| Condición y versión | Dibujos al tocar | Desde pointerdown hasta lectura del estado | Ida y vuelta del protocolo |
| --- | ---: | ---: | ---: |
| Arranque normal 1.9.49 | 1 | 141 ms | 27 933 ms |
| Arranque normal candidata | 0 | 44 ms | 39 394 ms |
| GPU libre al empezar 1.9.49 | 1 | 208 ms | 21 976 ms |
| GPU libre al empezar candidata | 0 | 47 ms | 20 866 ms |

En cada pareja coincidieron todos los píxeles de la captura final. Cada fila corresponde a una ejecución de Chromium con SwiftShader. Se elimina un dibujo y se conserva la densidad en todas las muestras. No se demuestra una mejora general en la entrega de eventos. La primera comparación incluye cantidades distintas de trabajo de arranque. En ambas hay una espera larga antes de recibir el evento en la página y siguen pendientes la GPU física, la autonomía y las diez puntuaciones globales.

### Verificación conjunta

El trabajo 49211999007 publicó y comprobó la web 1.9.49. La ejecución de Vitest 151393628319 registró 9670 pruebas superadas y 6 omitidas. En perfiles nuevos de la web pública se observó el cierre desde el clic hasta el final en 1701 ms para el PDF y 708 ms para el EPUB. En 265 muestras de vídeo del EPUB oscuro no se detectaron destellos. No se ha verificado todavía la suite general completa de navegador.

La candidata pasó dos selecciones solapadas de 328 y 236 pruebas. La segunda incluye las 45 pruebas diferenciales de la escena, la selección por rayos, el arrastre y la publicación del movimiento de sala. La compilación pública local generó 115 archivos de la caché inicial con identificador 6f9fa4f2eb67.

En la web pública de 1.9.49 se midieron 112 ms hasta el primer pan y 28 ms hasta el fin del gesto de inversión. Los 12 libros llegaron a alta resolución tras 30 614 ms, con una tarea máxima de 813 ms. El lienzo se mantuvo en 1170 × 2349 y la captura final coincidió con la compilación local.

Los tres recorridos en Chromium de la compilación final pasaron sin reintentos. Se comprobó el zoom táctil con selección de libro, la densidad durante el gesto y el desplazamiento entre zonas de una estantería iluminada.

## 1.9.51 · Volver al estante en frío y recuperar la página visible

### Regresión en la publicación anterior

La publicación 49214585543 de 1.9.50 falló en los regresos en frío de Chromium. En un caso, el clic ocurrió a los 1197 ms y el cierre lógico a los 29 197 ms. El navegador no confirmó la retirada de la clase dentro de los 30 s. La web siguió en 1.9.49. No se amplió el umbral ni se quitó ninguna fase.

En la carga en frío, la sala aún no existía cuando se pidió mantener el dibujo en espera. Además, las portadas vecinas podían terminar de prepararse durante el vuelo. Ahora se calculan las posiciones detrás de la página retenida y se espera a la alineación para dibujar el fondo. Las notificaciones de calidad se agrupan con la llegada del libro. Si el cierre se interrumpe, la limpieza del lector también libera la espera. Los cambios de geometría siguen invalidando la sala.

Una traza local instrumentada del caso sin notificaciones, con análisis de portada retenido y gráficos por software, pasó de cinco dibujos de la sala a dos, uno al presentar la página alineada y otro al restaurar el lomo. El intervalo entre clic y fin lógico bajó de 27 538 a 20 134 ms. La mayor tarea registrada pasó de 13 078 a 6007 ms. Otra ejecución inicial con tres dibujos ya tardaba 21 525 ms. Estas muestras muestran la variabilidad y el trabajo eliminado, no una estimación del rendimiento en Android. Sigue habiendo bloqueos graves.

### Error transitorio al avanzar en PDF

Antes del cambio, un fallo de carga o de pintura dejaba el lector ocupado, la posición interna adelantada y la captura y la voz ligadas al error. El lector ahora restaura la página física y sus referencias, libera el lienzo fallido y devuelve el error al llamante. Una operación antigua no puede deshacer el avance posterior. El aviso de reintento se retira al tocar, cambiar de página o cerrar. Los comandos de navegación que parten de eventos observan el rechazo.

Se actualizó expresamente el modelo de referencia diferencial para representar la restauración y la espera de la página vigente. Se conservaron las 150 sesiones comparadas y se añadieron comprobaciones independientes del lienzo visible, la posición, la voz y el reintento. Pasaron 700 pruebas en 47 archivos del lector y gestos. El paquete público local generó 115 archivos de caché inicial con identificador da38fb4ff866.

### Verificación de la candidata

Pasaron 123 pruebas en 11 archivos de escena, incluidas la liberación por cancelación y la restauración del hueco. En Chromium pasaron los cuatro recorridos de importación y vuelta sin reintentos. Las dos primeras páginas con análisis retenido aparecieron en 1428 y 1197 ms. El cierre lógico tardó 19 240 y 19 017 ms respectivamente. En otra prueba móvil a DPR 3 se inyectó el fallo de lienzo dos veces, al avanzar con el botón y con el borde. En ambos casos se conservó el lienzo original, se mostró el aviso, se liberó el destino y el siguiente toque avanzó una página sin errores sin gestionar.

La web pública queda pendiente de despliegue y verificación. Las diez evaluaciones integrales, la media y el percentil de presentación en una pantalla física de 120 Hz siguen NV. No se ha probado un móvil físico ni se ha publicado APK.

### Comprobación pública de 1.9.51

Pasaron el despliegue 49216935591 y la verificación de la web. En el trabajo 151409433700 el PDF importado en frío apareció en 685 y 627 ms. El intervalo del clic al final del cierre fue de 11 480 y 10 744 ms. Vitest 151409433887 registró 9683 pruebas superadas y 6 omitidas en GitHub. La suite general de navegador sigue en curso.

En perfiles nuevos de la web pública se comprobó la apertura y el cierre del PDF claro y del EPUB oscuro. Se observaron 304 y 312 muestras de vídeo respectivamente. El evaluador de destellos del EPUB no detectó ninguna transición clara tras ver el fondo oscuro.

## 1.9.52 · Evitar la cola de ampliaciones al soltar los dedos

### Por qué seguía bloqueándose

En la prueba de 1.9.50, el último toque tardó 47 ms en ser atendido una vez recibido. El tiempo de ida y vuelta de la automatización fue de 20 866 ms. El registro de eventos muestra casi toda la espera antes de recibir el toque. La escena había solicitado imágenes completas para las tres escalas sucesivas y otro dibujo para desplazar la cámara. El coste de la cola de GPU quedaba fuera de la medición del manejador de entrada.

La cámara acepta cada objetivo. Durante la ampliación, si la GPU todavía procesa el dibujo anterior, se conserva la última posición solicitada y se consulta la finalización sin bloquear. Se limitan las consultas para evitar la espera indefinida. Un cambio de sala puede forzar un dibujo inmediato. Al soltar los dedos con una posición ya calculada pendiente se dibuja esa posición con margen nativo, de modo que el primer desplazamiento pueda utilizar los píxeles ya preparados. La ocultación conserva la necesidad de pintar y libera la espera GPU. Se conserva el requisito de densidad nativa en todas las imágenes presentadas.

### Perfil de liberación

Se repitió el comando de 1.9.50 con PERF_GPU_IDLE, PERF_REVERSE y PERF_PICK activados, 12 libros, DPR 3 y CPU limitada 4×. Se separan las marcas de dibujo durante el gesto de las de preparación de texturas para enviar los dos últimos toques en la misma fase. El contador de sala es la diferencia entre el final y el inicio de cada traza.

| Compilación local | Dibujos de sala | Primer desplazamiento desde el segundo toque | Último toque, ida y vuelta | Tarea larga máxima |
| --- | ---: | ---: | ---: | ---: |
| 1.9.50 | 5 | 100 ms | 20 866 ms | 673 ms |
| Prototipo sin margen al soltar | 4 | 207 ms | 18 201 ms | 777 ms |
| Con margen | 3 | 27 ms | 12 058 ms | 752 ms |
| Con margen y reanudación al volver a primer plano | 3 | 23 ms | 10 334 ms | 658 ms |

Las cuatro capturas finales coinciden píxel a píxel. Todas las muestras del lienzo conservaron 1170 × 2349. En la última fila, levantar el dedo tras invertir el gesto hasta la señal de reposo tardó 62 ms frente a 56 ms en la base. El último toque una vez recibido tardó 54 ms frente a 47 ms. Una ejecución por variante en SwiftShader no permite estimar percentiles ni atribuir toda la diferencia a la aplicación. Persisten tareas largas y una espera grave antes de entregar el último toque.

### Pruebas de la escena

Pasaron las 321 pruebas de 28 archivos, entre ellas 45 sesiones y controles de equivalencia y cuatro casos de GPU ocupada que terminan al levantar los dedos, recibir la señal, alcanzar el límite de consultas u ocultar la sala. En Chromium pasaron los siete recorridos de zoom y el de dos sesiones que mueven a la vez libros distintos. Cada sesión mostró el movimiento remoto mientras su propio libro seguía en arrastre. Se simuló Drive y se bloquearon los service workers en esa prueba. La compilación pública local generó 115 archivos de caché inicial con identificador 1e23cc9b2af4.

En la web pública 1.9.51, el mismo perfil con toque final tardó 75 ms en mostrar la posición en el DOM y 22 281 ms en completar el envío del último toque. La captura coincidió con la base 1.9.50.

En el paquete final local 1.9.52 se midieron 26 ms hasta el desplazamiento, 21 ms hasta la señal de reposo tras invertir, 37 ms dentro de la página al pulsar y 10 307 ms de ida y vuelta del último toque. La tarea más larga fue de 702 ms. Se registraron una marca de ampliación y cuatro consultas sin espera. El contador de dibujos de sala avanzó de 12 a 15. La variación previa al gesto (12 dibujos en esta ejecución frente a uno en otra) queda pendiente de diagnóstico. La captura de 1170 × 2532 difirió de la web anterior en un píxel, con diferencia máxima de 1/255. El lienzo conservó 1170 × 2349.

Las diez evaluaciones globales y la media siguen NV. No hay medición de presentación física a 120 Hz ni de energía. No se publicó APK.


## 1.9.53 · Liberar audio al terminar cada fragmento

Se invocó `_released` de las dos versiones con 32 fragmentos de 22 050 muestras Float32 para una misma frase. Tras 32 eventos de fin, las referencias desde `unit.sources` retenían 2 822 400 bytes de muestras en la referencia y cero en la candidata. Es un conteo de referencias de la cola en un modelo JavaScript. No mide la memoria total del navegador, el momento de recogida de basura ni energía. `neural-voice-player.test.js` comprueba 32 entregas, latencia simulada de 200 ms, marcas posteriores a la desconexión y parada del último fragmento aún activo. La trayectoria Android de AudioTrack permanece intacta.

En las verificaciones públicas de EPUB oscuro de 1.9.46 y 1.9.51 se analizaron 203 y 235 muestras respectivamente sin detectar destellos. En la 1.9.46 el primer lomo fue visible a 4420 y 3655 ms pero el recorrido de regreso agotó los 60 s. Se conserva la incidencia para comprobarla con la sala actual.

## 1.9.54 · Arranque de la sala y apertura durante la primera imagen

### Línea base de zoom sostenido

La ejecución 49219247269 de 1.9.52 pasó los dos regresos en frío y falló al esperar la primera página del PDF adaptable en 8 s. No llegó a producción. La rama se actualizó primero a 5293e84 para conservar la mejora de audio de 1.9.53.

En el paquete local de 1.9.52, con 12 libros y gráficos por software, se midieron 102 movimientos en una sala ampliada. El 92,37 % de las 118 llamadas agrupadas por fotograma entró en 8,33 ms. Se observaron 5 tareas largas. Los 102 movimientos publicaron su desplazamiento. Desde la entrega del evento, la mediana del cambio de posición fue de 3,3 ms para las 94 reutilizaciones de píxeles y de 28,9 ms para los 8 redibujados. Los intervalos de los callbacks de animación no miden los fotogramas que entrega una pantalla física.

```sh
PERF_BOOKS=12 PERF_DPR=3 PERF_THROTTLE=4 PERF_ROUNDS=1 PERF_FRAMES=102 PERF_TRACE_PAN=1 PERF_SCENARIOS=pan PERF_OUT=/tmp/pan.json npx playwright test -c scripts/perf/scene-frame.config.mjs -g 'scene frame cost'
```

| Medida (ms) | P50 | P95 | P99 |
| --- | ---: | ---: | ---: |
| Trabajo de los callbacks | 1,2 | 26,5 | 59,5 |
| Intervalo observado entre callbacks | 33,3 | 50,1 | 83,4 |
| Entrada hasta recepción | 30,9 | 50,6 | 64,8 |
| Entrada hasta cambio en el DOM | 34,5 | 71,3 | 88,1 |

### Física de arranque

Cinco aperturas del mismo perfil produjeron un único dibujo cada una. En perfiles nuevos la simulación podía agotar los 80 ms de preparación inicial y encargar otro dibujo por cada paso hasta llegar al reposo. Se sigue calculando la física a su frecuencia original. Solo durante ese arranque, si el dibujo anterior sigue pendiente en la GPU, se conserva la imagen y se agrupan las poses intermedias durante un máximo de 250 ms por dibujo. La pose final se presenta siempre. La interacción local, el movimiento compartido, el cambio de ventana y la petición explícita de dibujo tienen prioridad.

Se registraron los contadores de sala con la biblioteca de 12 libros del perfil de zoom, en perfiles nuevos, después de esperar a la GPU. Dos aperturas sin limitar pasaron de 1 y 12 dibujos a 3 y 3. Con CPU limitada 4× pasaron de 9 y 12 a 4 y 4. Las cuatro capturas finales coincidieron con la imagen de referencia. Se redujo el trabajo en los casos de acumulación. No se puede inferir una mejora en todas las aperturas.

### Prioridad del selector

Al elegir un PDF mientras se preparaba la primera imagen, la escena ya existía y quedaba fuera de la protección para importaciones en frío. En una ejecución limitada 4×, dos tareas de 3865 y 2024 ms se interpusieron entre el evento del archivo y el lector. La inserción de la página adaptable tardó 7182 ms. Ahora se suspende el dibujo pendiente antes de cargar los controles y se mantiene la espera si aún hay otro selector o una entrega de Android. Si falla la apertura y sigue visible la biblioteca, se reanuda la sala.

Al entregar el PDF ilustrado en la primera microtarea tras montar la sala, el tiempo desde el evento hasta la inserción en el DOM pasó de 7722 a 1715 ms sin limitar y de 1829 a 1445 ms con CPU limitada. En el guion con selección desde Playwright, las cuatro muestras anteriores fueron 456, 535, 7182 y 1078 ms. La candidata registró 498, 540, 1428 y 1243 ms. Estos intervalos empiezan al recibir el archivo. El propio evento llegó a veces varios segundos después del inicio, una demora aún pendiente. Las pruebas funcionales conservan el límite original.

### Validación local del paquete

La compilación con la mejora de audio de 1.9.53 produjo 115 archivos de caché inicial, identificador c7aa545649f0. Pasaron 496 pruebas en 39 archivos y tres recorridos de Chromium sin reintentos. Con el módulo de estantería retenido la primera página se mostró en 1365 ms y no había salas montadas. Con la sala recién montada, el PDF adaptable mostró ambas imágenes sin enviar un dibujo de la sala. Al cerrar, la estantería volvió a dibujarse con un único lomo. El recorrido de retorno adaptable con captura nativa pasó con el límite de 8 s para la página. El trabajo 151420223015 también superó ese recorrido en 1.9.53, donde la carrera no ocurre en todas las ejecuciones.

Sigue pendiente comprobar esta versión en producción. Las diez evaluaciones, la media y la presentación a 120 Hz permanecen NV. No se midió energía ni se probó en dispositivos físicos. Sin publicación de APK.


## 1.9.55 · Evaluación reproducible de calidad

El plan versionado genera 1012 filas de evidencia entre casos, perfiles y repeticiones. Sin expediente revisado las diez áreas y la media siguen NV. Las pruebas del evaluador usan exclusivamente datos de frontera inventados para comprobar el código. Incluyen evidencia ausente o repetida, datos de otro commit, umbral físico del 99 %, fallos individuales y vetos críticos. No puntúan la aplicación. El despliegue verifica el comportamiento con el plan vacío. Véase [protocolo](quality-evidence.md).

La 1.9.53 pasó 9688 pruebas unitarias con 6 omitidas y las 21 del reproductor web. En la web publicada se observaron 379 ms para abrir PDF y 415 ms para EPUB, con cierres de 3682 y 2649 ms en una ejecución. No se encontraron destellos en 260 muestras del vídeo EPUB oscuro. Permanecen pendientes la memoria del proceso y las mediciones físicas de energía y fluidez.


## 1.9.56 · Verificación de Chromium ante fallos de instalación

En 1.9.54 la compilación y el despliegue terminaron, pero la comprobación pública 151433649731 falló con código 100 antes de iniciar Chromium. El índice de Microsoft para Ubuntu 26.04 devolvió 403. Omitir la instalación cambiaría las fuentes respecto a los ensayos anteriores. En ese caso concreto se reintenta la instalación completa con las fuentes de paquetes de Ubuntu ya configuradas y firmadas en el ejecutor de GitHub. Se retira la configuración temporal al salir. No se relajan firmas, plazos ni pruebas. Seis escenarios en `.github/scripts/test-browser-setup.sh` comprueban ejecución normal, errores ajenos, recuperación, segundo fallo y exclusión de equipos propios. La prueba usa un directorio temporal y sustitutos de los comandos. Falta observar una recuperación real durante el mismo incidente.

## 1.9.57 · Soltar antes de recibir el fotograma

### Entrega de la escala final

Con el reloj de fotogramas detenido, dos dedos se separan de 100 a 200 píxeles y se levantan sin desplazamiento del centro. El controlador anterior devolvía zoom 1 aunque la posición pendiente ya tenía zoom 2. Al cancelar el gesto, perder la captura o soltar con movimiento reducido se publicaba la posición dos veces, una al soltar y otra cuando volvía el reloj. Los cuatro casos fallaron sobre el módulo de 1.9.54 antes del cambio. También se cubre el caso en el que solo ha llegado el fotograma intermedio.

Cuando la escala pendiente difiere de la escala de la escena y el gesto termina sin inercia dentro de los límites, se cancela la muestra pendiente y se entrega el destino final. Se conserva el cálculo normal de desplazamiento a escala fija, inercia y retorno desde el borde. La cancelación y el movimiento reducido consumen la muestra una sola vez. La ruta se activa con la opción de entrega inmediata que ya usa la estantería.

### Experimentos descartados

Con el recorrido de 102 movimientos de 1.9.54, se alternaron control, transformación CSS simplificada, transformación simplificada y control. El P95 entre el evento y el cambio de posición en el DOM fue de 93,9 / 137,6 / 99,5 / 101,1 ms. Se descartó la simplificación por la variación en latencia. Se probó también copiar el solapamiento de la imagen y redibujar solo la franja descubierta. El P95 fue de 129,4 ms y el porcentaje de callbacks dentro de presupuesto bajó a 66,9 %. En una prueba separada, al comparar en el mismo búfer con un dibujo completo de la cámara, aparecieron diferencias de hasta 62 niveles por canal en los cuatro desplazamientos. Ninguno de estos experimentos se incluye en el producto.

### Comprobación de producción anterior

En 1.9.53 se abrieron y cerraron el PDF claro y el EPUB oscuro sin destellos detectados en 285 y 248 muestras de vídeo. La secuencia de zoom de 1.9.52 en la web pública pasó de cinco dibujos de sala en 1.9.51 a tres. El lienzo permaneció en 1170 × 2349. Un píxel de la captura final de pantalla difirió en un nivel de 255. La primera posición tras el segundo contacto tardó 123 ms y el último toque tardó 35 ms una vez recibido. Su ida y vuelta por CDP duró 10 837 ms frente a 22 281 ms en 1.9.51. Son ejecuciones individuales con SwiftShader y CPU limitada 4×. Sigue habiendo una espera grave antes de recibir el último evento en este entorno.

### Inercia al separar los dedos

La comprobación en 1.9.54 publicada abrió y cerró PDF y EPUB sin destellos detectados en 306 y 312 muestras, respectivamente. También pasaron en producción la elección del PDF adaptable durante el montaje y la vuelta desde ese modo. El verificador de GitHub falló antes del navegador por el 403 de apt registrado en 1.9.56. Las comprobaciones públicas se hicieron desde el entorno de desarrollo.

El perfil de zoom de 1.9.54 falló la comprobación del contador de modelos antes de mover otra vez la cámara (17 en vez de 16). Entre las señales de dos dedos simétricos se publicó una imagen a escala 1,175 con centro desplazado. La posición volvió a cero a escala 2 pero, al soltar, avanzó otros −0,00045 píxeles y se hizo un dibujo adicional. La reproducción unitaria separa las señales de los dos contactos por un fotograma. Antes del cambio se programaba otra muestra al soltar. Ahora la entrega de un gesto de dos dedos al dedo restante descarta la velocidad residual si el centro ha vuelto a menos de medio píxel CSS del origen. Otra prueba comprueba que un centro que se desplaza conserva el impulso.

### Diagnóstico de la entrega de eventos

Sobre el paquete web compilado de producción, con Chromium y gráficos por software, ejecutar una sola prueba a la vez.

```sh
PERF_DELIVERY=1 PERF_PICK=1 PERF_GPU_IDLE=1 PERF_REVERSE=1 PERF_SPEC=release PERF_BOOKS=12 PERF_DPR=3 PERF_THROTTLE=4 PERF_OUT=/tmp/zoom.json npx playwright test -c scripts/perf/scene-frame.config.mjs -g 'pinch release'
```

La opción de diagnóstico añade las marcas de cada petición de fotograma atendida en `raf`, las de un temporizador de 50 ms en `pulse` y el tipo de evento, su marca de creación y la de recepción en `arrival`. No se activa en la aplicación. El reloj de los gestos intermedios se fija para ensayar la inercia de forma reproducible. Para la latencia de entrega se toma el último pointerdown, sin marca impuesta.

En una traza exploratoria de la primera corrección pasaron 17 909 ms entre la marca del toque final y su recepción. Se ejecutaron 347 pulsos pero hubo 17 889 ms sin recibir fotogramas. El toque se procesó en 31 ms. Estas sondas añaden trabajo y la posición de la pausa varía entre ejecuciones. No equivalen a medidas de presentación en un panel físico.

### Validación local

Pasaron 381 pruebas de 55 archivos sobre la primera corrección, y los dos microbenchmarks opcionales al activar SCENE_BENCH. La batería de ocho recorridos de zoom en Chromium pasó sin reintentos. Después de corregir también el centro del gesto, pasaron 22 pruebas del controlador, incluidas 500 secuencias contra la referencia del modo anterior. El paquete final 6b0aae489163 pasó los recorridos de inercia, escala entregada antes del primer fotograma y densidad durante el gesto. La misma prueba de entrega inmediata recibió 1× en lugar de 2× en producción 1.9.53. En el paquete final recibió 2× antes de salir del evento.

El perfil final con PERF_DELIVERY completó la inversión del gesto y el toque siguiente, conservó 1170 × 2349 y realizó tres dibujos de sala. La primera posición tardó 61 ms y la parada 34 ms. El toque final llegó 11 730 ms después de su marca y se atendió en 44 ms. En la captura de pantalla final cambió un píxel en un nivel por canal como máximo frente a 1.9.53. No se ha resuelto la espera de entrega en SwiftShader. Las diez puntuaciones y la media siguen NV, al igual que la presentación física a 120 Hz y el consumo.


## 1.9.58 · Menos escrituras durante el movimiento del libro

En un modelo de 120 poses después de la primera pintura, se ejecutaron las asignaciones de presentación y atributos de ambas versiones sobre objetos instrumentados. Con geometría estable se contaron 1200 escrituras en 1.9.57 y cero en la candidata. Variando solo la posición X y el ángulo y manteniendo fija la proyección de prueba fueron 1200 y 240. Son llamadas de escritura simuladas. No miden tiempo de GPU, cierres ni FPS. `book-absent-bookmark-motion.test.js` exige 12 dibujos reales del controlador con GPU simulada, cero mutaciones redundantes observadas en los atributos medidos y restauración tras alterar clase, accesibilidad y posición. La caché débil compara el estilo solicitado y el atributo aplicado para respetar la cesión de lienzo.

La verificación pública de 1.9.56 pasó PDF y EPUB. Se revisaron 241 muestras del EPUB oscuro sin destellos. Las seis pruebas de preparación del navegador pasaron con sustitutos. En 1.9.55 el retorno EPUB de `reader-return-canvas.spec.mjs` superó los 30 s y solo pasó al reintentar (151430944169). Sigue abierto.
