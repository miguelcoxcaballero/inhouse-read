# inhouse read

## 1.9.58 — Menos escrituras durante el movimiento del libro

El lienzo 3D conserva su posición, sus atributos de accesibilidad y los datos de la cubierta mientras no cambien. Al mover el libro o recuperar un lienzo compartido se vuelven a comprobar sus dimensiones y estilos.

## 1.9.57 — Zoom al soltar los dedos

Si terminas de ampliar la estantería antes de que llegue el siguiente fotograma, se aplica la escala final al levantar los dedos. Al cancelar el gesto o usar movimiento reducido se evita volver a dibujar la misma posición.

## 1.9.56 — Verificación de Chromium ante fallos de instalación

La verificación pública conserva las fuentes y dependencias de Chromium si el índice de paquetes de Microsoft rechaza el acceso. No se reintentan las pruebas del lector.

## 1.9.55 — Evaluación reproducible de calidad

El [informe de calidad](docs/quality-evidence.md) separa diez dimensiones y registra dónde faltan pruebas. Incluye comprobaciones específicas del resaltado y el audio al cambiar de página, voz o velocidad.

## 1.9.54 — Prioridad al PDF durante el arranque

Si eliges un archivo cuando la estantería todavía está preparando su primera imagen, la aplicación abre el lector antes de dibujarla. Al iniciar la biblioteca, la simulación de los libros evita acumular dibujos mientras la gráfica sigue ocupada.

## 1.9.53 — Liberar audio al terminar cada fragmento

Durante la lectura en voz alta en la web, el reproductor suelta cada fragmento de audio reproducido aunque la frase siga recibiendo audio. El resaltado continúa siguiendo el reloj de salida.

## 1.9.52 — Continuar el arrastre tras ampliar

Cuando la gráfica sigue dibujando la estantería, el zoom recoge el último movimiento de los dedos y evita acumular dibujos intermedios. Al soltar, prepara también el espacio alrededor para que puedas seguir arrastrando a resolución de pantalla.

## 1.9.51 — Recuperación de páginas y vuelta al estante

Si falla el cambio de página de un PDF, se mantiene la página que estabas leyendo y puedes volver a intentarlo. Al cerrar un libro abierto desde Android, la estantería evita redibujar la sala detrás de la página.

## 1.9.50 — Selección de libros tras ampliar

Al tocar un libro después de arrastrar la estantería ampliada, se reutilizan las posiciones ya calculadas. Si cambia el tamaño de la pantalla, se recalculan antes de seleccionar.

## 1.9.49 — Cambiar de dirección después del zoom

Al volver a arrastrar la estantería, puedes cambiar de dirección mientras se preparan las texturas. En Android, la aplicación da prioridad al archivo que has abierto y reserva su hueco al volver al estante.

## 1.9.48 — Gestos encadenados en la estantería 3D

Al soltar el zoom puedes seguir moviendo la estantería mientras se preparan los detalles de los libros. Al abrir un archivo durante el arranque, el lector tiene prioridad.

## 1.9.47 — Cambios de cuenta durante el arranque

Si sales de Drive mientras se carga la sincronización, se cancelan las transferencias y los cambios de sala que esperaban a la cuenta anterior. Un cierre de sesión pendiente ya no borra una conexión posterior.

## 1.9.46 — Fondo de lectura durante la apertura de EPUB

La página conserva el fondo de lectura mientras se prepara el contenido de un libro. El paginador mantiene sus dimensiones y la vista aparece al retirarse el indicador de carga.

## 1.9.45 — Carga de bibliotecas grandes

La estantería evita volver a pintar todos los lomos y portadas cuando las fuentes ya estaban disponibles. Los libros de la vista general comparten el dibujo de los cantos y conservan sus acabados individuales. Se mantiene la resolución de pantalla.

## 1.9.44 — Conservar los libros ante fallos de transferencia

Si Android interrumpe el envío, entrega un bloque ilegible o supera el tamaño anunciado, se conserva la copia de la cola para volver a leerla desde el principio al regresar a la aplicación.

## 1.9.43 — Cámara 3D y descargas de Drive

Al desplazar la estantería ampliada, el lector mueve la cámara sin recalcular la posición de cada objeto cuando la escena está quieta. Conserva la resolución de pantalla y el suavizado.

Si Drive devuelve una respuesta parcial o vacía, el lector avisa de que la sincronización está incompleta. La siguiente sincronización puede volver a descargar el libro.

## 1.9.42 — Reanudar la voz tras una interrupción

El lector conserva el resaltado y el avance de página cuando el navegador alterna entre una pausa y una interrupción de audio. Los avisos esperan a que el reloj de audio vuelva a funcionar.

## 1.9.41 — Importaciones interrumpidas y lectura sin conexión

Si Android devuelve un bloque vacío al abrir un archivo, el lector conserva la copia pendiente y vuelve a intentarlo al regresar a la app.

Si llega el aviso de una versión web nueva justo después de perder la conexión, el lector espera a recuperar la red antes de recargar. Mientras lees, se suspende el temporizador que busca versiones nuevas.

## 1.9.40 — Reinicio de la lectura en voz alta

Al detener o reiniciar una frase desde el aviso de inicio de audio de Android, se descartan el resaltado y el audio pendientes de la frase anterior aunque se reutilice su número.

## 1.9.39 — Portada y privacidad del widget

Al ocultar el libro, el lector pide retirarlo sin esperar a la carga de la portada. Si falla la comunicación con Android, vuelve a intentarlo en la siguiente actualización.

## 1.9.38 — Importación de archivos en Android

Con un puente Android compatible con avisos, la cola de libros de Archivos continúa cuando termina la transición del lector. Si el puente devuelve un bloque ausente, el lector conserva el original para reintentar la importación. Los cambios nativos que permiten recibir avisos en lugar de consultar la cola cada segundo requieren una futura actualización de la aplicación Android.

## 1.9.37 — Una sola comprobación de tamaño por libro

Al dibujar la biblioteca se comprueba una sola vez por libro si ya se conoce el tamaño del lomo. La distribución, las acciones de apertura o reintento y el estado de la estantería usan ese mismo resultado.

## 1.9.36 — Movimiento de la estantería y sincronización

Al desplazar una vista ampliada de la estantería, el gesto aprovecha las coordenadas del cuadro que ya está en pantalla. Cuando se sincronizan varios libros, Inhouse Read localiza la carpeta de progreso una vez por pasada y consulta por separado el estado de cada libro.

## 1.9.35 — Pausa de avisos de voz con el reloj de audio detenido

Si el navegador mantiene el audio suspendido, las marcas de página y los avisos de inicio y final esperan a que el reloj vuelva a avanzar. Detener o recortar la cola elimina los avisos descartados.

## 1.9.34 — Recuperación de subidas y estanterías de varios módulos

Si Drive guarda un libro y se pierde la respuesta, al reintentar la subida Inhouse Read busca el archivo por el identificador que reservó antes de enviarlo. La reserva se conserva al cerrar la aplicación y se comprueba por cuenta y versión del archivo.

Los módulos BAGGEBO de una misma estantería comparten la geometría 3D. Al cerrar un PDF se libera el lienzo de la página y se limita la espera si deja de responder el análisis del color del papel.

## 1.9.33 — Una sola subida por libro entre pestañas

En navegadores compatibles, dos pestañas que guardan el mismo libro coordinan la subida. La segunda vuelve a consultar la biblioteca local antes de decidir si hay que enviar el archivo. Los libros distintos pueden seguir subiendo en paralelo.

## 1.9.32 — Diagnóstico de arranque y sincronización

Las pruebas de arranque ahora miden qué operaciones gráficas retrasan la estantería con la CPU normal y limitada. Las pruebas de sincronización distinguen los libros locales de las copias enviadas al Drive simulado.

## 1.9.31 — Apertura en paralelo de PDF

Al elegir un PDF en el selector o recibir los bytes desde Android, el lector puede descargar el motor PDF mientras se preparan los controles. La comprobación de los primeros bytes del libro sigue decidiendo qué lector se usará.

## 1.9.30 — Comprobaciones de portadas e importación

Antes de publicar se comprueba que la apertura, el cierre y el reemplazo de un libro mantienen la portada y los datos de la sesión correcta.

## 1.9.29 — Primer fotograma antes del trabajo en segundo plano

La estantería espera al siguiente fotograma tras detectar que el lienzo se ha dibujado antes de liberar las tareas pendientes de arranque. Se conserva el límite de espera de ocho segundos si el navegador no consigue dibujar.

## 1.9.28 — Preparación del lector al abrir desde Android

Si Android tiene un archivo pendiente al arrancar en primer plano, el lector empieza a cargar sus controles mientras se prepara la estantería. El importador conserva el control de los datos y de la confirmación de entrega.

## 1.9.27 — Preparación del audio en WebView

El reproductor de Android prepara el conversor de compatibilidad solo cuando se necesita y lo reutiliza mientras vive el reproductor.

## 1.9.26 — Sincronización incremental y lectura sin conexión

Los cambios directos consultan únicamente los libros afectados. El registro del servicio sin conexión se aplaza durante el arranque de la estantería. Se amplían las pruebas de reapertura sin red a MOBI, AZW3, FB2 y CBZ.

## 1.9.25 — Envío de audio al reproductor de Android

En dispositivos compatibles, la narración convierte directamente los bytes de cada fragmento al formato que recibe Android. Los WebView antiguos mantienen la conversión anterior. Se conserva la validación de la frase completa antes de reproducir el primer fragmento.

## 1.9.24 — Arrastre y guardado simultáneo

El arrastre reutiliza el estado de sala que ya tiene la estantería. Al mover la vista con las luces encendidas, la estantería vuelve a preparar una imagen a densidad de pantalla para el resto del gesto. Dos lectores pueden mover libros distintos sin perder sus posiciones y conservar las citas y marcadores que guardan al mismo tiempo.

## 1.9.23 — Marcas de página en la narración de Android

El reproductor prepara cada corte de audio directamente desde las marcas ordenadas. Cuando dos marcas coinciden, conserva la primera. Se mantienen los mismos datos de audio y el orden de lectura.

## 1.9.22 — Reanudación de voz tras cambiar la cola

Cuando la última frase conservada ya ha terminado, el texto nuevo puede empezar sin esperar a que transcurra la duración del audio cancelado. El reproductor de Android también descuenta ese audio al calcular cuánto queda preparado.

## 1.9.21 — Giro de estantería en equipos lentos

Si la estantería tarda al menos un cuarto de segundo en dibujar cada imagen durante tres fotogramas consecutivos, el giro avanza más en cada paso. Conserva la posición de desplazamiento al volver a la vista frontal.

## 1.9.20 — Lectura compartida en directo

Los dos lectores abiertos incorporan los marcadores y las citas que el otro dispositivo añade o retira. La conexión directa divide las bibliotecas grandes en mensajes y envía los cambios recientes primero. Las portadas editadas localmente se conservan hasta que Drive pueda guardarlas.

## 1.9.19 — Color de página desde la primera imagen

Al abrir un libro, la cabecera y la pantalla de carga adoptan el color de papel elegido antes de mostrar los controles. Durante el arranque en frío aparece el contorno de las baldas hasta que esté lista la escena. El indicador estático respeta el movimiento reducido.

## 1.9.18 — Guardado y densidad de la sala 3D

Al guardar o compartir una sala, la estantería resuelve una sola vez la identidad de cada libro. Las pantallas táctiles anchas conservan la densidad de pantalla cuando el trackpad es el puntero principal.

## 1.9.17 — Compatibilidad de listas vacías

Los libros sin marcadores ni citas mantienen el formato de sincronización anterior. Al borrar la última anotación se conserva el registro de su retirada para que una copia antigua no la restaure.

## 1.9.16 — Separar el avance de las anotaciones

Al recibir una posición de lectura más reciente desde Drive, el lector conserva las listas de marcadores y citas que gestiona la biblioteca. Sigue importando las listas ausentes y las de libros antiguos sin identidad compartida.

## 1.9.15 — Vista previa a densidad de pantalla

Al arrancar, la estantería comprueba los píxeles del PNG guardado antes de mostrarlo. Si la imagen tiene menos resolución de la que ocupa en la pantalla, espera a la escena 3D.

## 1.9.14 — Marcadores y citas concurrentes

Los manifiestos de la biblioteca y la entrega directa conservan las altas de marcadores y citas de otros dispositivos. Cada elemento tiene su propia fecha de cambio. El lector conserva la lista que conocen las versiones anteriores y registra un borrado sin copiar el texto de la cita.

## 1.9.13 — Continuidad al pasar páginas PDF

La página anterior permanece visible mientras se prepara la siguiente, con el texto seleccionable alineado con su imagen. El lector libera los lienzos de páginas descartadas y evita reiniciar dos veces el mismo lienzo en el tema de papel.

## 1.9.12 — Paneo a densidad nativa

Al desplazar la estantería ampliada, cada nueva imagen incluye un margen que se reutiliza en los movimientos siguientes. La imagen se mantiene en el lienzo a la resolución de pantalla.

## 1.9.11 — Lectura limitada de portadas al preparar la estantería

La caché de inicio procesa hasta cuatro portadas a la vez. Si la escena ya está lista, interrumpe las lecturas pendientes de la vista previa. Se conserva el orden de las portadas y el formato de la clave.

## 1.9.10 — Liberación del lienzo de portada PDF

El lector libera el lienzo temporal al terminar de generar una portada PDF y cuando el renderizado se cancela o falla. La portada conserva sus dimensiones y la calidad de codificación JPEG.

## 1.9.9 — Papel nocturno al abrir desde el modo oscuro

Si todavía no has elegido un color de página, el lector usa papel nocturno con la aplicación en modo oscuro. Si ya tienes un tema de lectura, se conserva. El color inicial se calcula sin guardar ni sincronizar una preferencia nueva.

## 1.9.8 — Continuidad de la lectura en voz alta

Si llega dos veces el aviso de fin del mismo fragmento mientras el lector prepara otra página, la voz solo solicita un avance. Los eventos tardíos del fragmento terminado ya no cambian el resaltado ni interrumpen la lectura.

## 1.9.7 — Importación de Android en primer plano

El lector suspende la consulta periódica de libros compartidos cuando la app está oculta. Al volver, comprueba los archivos pendientes de inmediato. Al descartar la página libera el importador, salvo cuando el navegador conserva la sesión para volver atrás.

## 1.9.6 — Preparación de animaciones bajo demanda

El regreso directo evita calcular las fases de animación. Si el lector necesita animar el retorno, consulta la preferencia de movimiento justo antes de prepararlo.

## 1.9.5 — Regreso directo con movimiento reducido

Al cerrar un libro con movimiento reducido, la página permanece visible mientras se prepara la estantería. Cuando la página y el hueco del libro están listos, se muestra el lomo sin crear la animación 3D de vuelta.

## 1.9.4 — Menos copias de audio en Piper

El sintetizador de Android reutiliza el audio y las duraciones cuando la sesión entrega búferes independientes. También libera las entradas si la inferencia falla.

## 1.9.3 — Menos texturas al restaurar la estantería

La composición de la sala reutiliza una textura ya disponible cuando una capa está desactivada. El shader conserva la transparencia de esas capas.

## 1.9.2 — Comprobación de versiones en primer plano

La comprobación periódica se suspende al ocultar la aplicación o quedarse sin red. Al volver, espera a que la estantería esté libre para comprobar si hay una versión nueva.

## 1.9.1 — Transferencia de voz más rápida en WebViews antiguas

El motor de voz copia los datos de inferencia en un solo búfer cuando falta el decodificador directo. Si el motor no arranca, se libera el receptor de eventos. [Mediciones y límites](docs/quality-tracking.md).

## 1.9.0 — Nuevo renderizado de la sala y arrastres simultáneos

En movimiento, la estantería presenta el fotograma desde su búfer nativo.
Las copias quedan para los casos que necesitan guardar una vista, como
cuando el lector va a reutilizar el mismo contexto.
Los gestos en directo se aplican por objeto, de modo que dos dispositivos
de la misma sala pueden mover libros distintos a la vez.

## 1.8.19 — Giros sin redimensionar el lienzo

Las vistas frontal y diagonal reutilizan el lienzo nativo al alternar
entre ellas y mantienen la densidad de pantalla.

## 1.8.18 — Colocación precisa en la estantería

El límite de recuperación de la física se aplica a los arrastres continuos
y los giros. Los movimientos puntuales conservan todos sus contactos.

## 1.8.17 — Arrastre fluido y caída estable

La física prioriza el gesto mientras se mueve la estantería y recupera su
ritmo habitual al soltar el libro para que los objetos se asienten.

## 1.8.16 — Movimiento 3D a resolución nativa

El arrastre agrupa las muestras del puntero por fotograma. La física
mantiene sus pasos de 120 Hz sin acumular trabajo tras un salto, y el
desplazamiento en los bordes conserva su velocidad en pantallas rápidas.

## 1.8.15 — Estantería a resolución de pantalla

La estantería 3D del móvil mantiene la densidad de la pantalla en reposo y
durante los giros, arrastres y zoom. Los gestos reutilizan un fotograma
solo cuando conserva suficientes píxeles para la vista actual.

## 1.8.14 — Estantería más nítida y gestos más fluidos

La estantería aprovecha hasta 2,5 píxeles físicos por píxel CSS en reposo.
Al moverla, el navegador presenta directamente la región dibujada. El zoom
también puede mover el lienzo que ya está visible mientras cubra la escena.

## 1.8.13 — Estantería 3D más fluida en móvil

El movimiento usa menos píxeles en pantallas estrechas aunque haya varios
muebles. Si el zoom necesita redibujar el 3D, usa la resolución de movimiento
hasta soltar los dedos y recupera entonces la nitidez. La comprobación de
versiones espera a que la estantería esté libre para recargar.

## 1.8.12 — Dibujos del catálogo en Rust

Los dibujos de lámparas y plantas del catálogo y los tiempos del libro al
abrirlo y cerrarlo pasan de JavaScript a Rust; el catálogo construye sus
dibujos algo más rápido. Se ve exactamente igual.

## 1.8.11 — Libro levantado más rápido

El lienzo del libro que sale empieza en un píxel y el sonido de sacarlo se
prepara en un rato libre; el primer dibujo del libro levantado hace menos
trabajo, sin gastar memoria de GPU de antemano. Se ve y suena igual.

## 1.8.10 — Toque de lomo más ligero

Al tocar un lomo, la estantería deja de comprobar piezas ocultas detrás del
libro tocado y el sonido se prepara justo después del toque, no dentro. En
un libro sin abrir, el toque pasa de 54-62 ms a 13-18 ms. Se ve y suena igual.

## 1.8.9 — Sacar libros sin tirones

Al tocar el lomo de un libro, el lienzo del libro que sale se prepara una
sola vez y a su tamaño final, en el mismo toque; el primer fotograma de la
salida ya no espera a la GPU (antes 24-370 ms, ahora unos 2 ms). Se ve
exactamente igual.

## 1.8.8 — Portada que se abre sin carga extra

Al abrir la portada de un libro sacado de la estantería, la textura de las
guardas y las piezas interiores del libro ya están preparadas de antes, en
un rato libre; el primer fotograma de la apertura no sube nada a la GPU. Se
ve exactamente igual.

## 1.8.7 — Menos memoria en el catálogo y arreglo de Drive

El catálogo de muebles suelta su memoria de dibujo 8 s después de cerrarlo
(unos 26 MB menos en el navegador) y al reabrirlo se ve igual, sin fotogramas
en blanco. Si sacabas un libro de la papelera mientras se sincronizaba Drive,
la sincronización podía volver a quitarlo de la estantería; ya no.

## 1.8.6 — Sala compartida sin repintados de más

En una sala compartida, cuando otro dispositivo se desconectaba, la estantería
se volvía a dibujar aunque no hubiera cambiado nada; ya no. Las pruebas que
dejaban siempre en rojo el CI miden ahora la app y no la velocidad de la
máquina de pruebas.

## 1.8.5 — Más Rust en el libro y el lector de PDF

El movimiento del libro abierto se calcula dentro de Rust (un fotograma de
ese movimiento cuesta un 20-25 % menos) y la apertura de un PDF, su mapa de
texto y los estilos de lectura pasan a Rust. No cambia el aspecto
(estimación local: 77,8 % Rust).

## 1.8.4 — Estantería más fluida en el móvil y menos memoria

Al girar la estantería o arrastrar un libro en el móvil, cada fotograma en
movimiento dibuja un 56 % menos de píxeles, ya no cambia el tamaño del lienzo
y el primer giro no se para a compilar sombras. Al pararse, la imagen es la
misma de siempre. La estantería ocupa la mitad de memoria (32 → 15 MB), cerrar
un libro libera 27 MB y reabrir la app sin cambios ya no trabaja en segundo
plano.

## 1.8.3 — Más Rust y un libro que ya no se abre solo

Si un arrastre se interrumpía al perder el foco la ventana y el botón se
soltaba segundos después sobre el libro, el libro se abría sin querer; ya no.
Pasan a Rust el vuelo a la papelera, tres adaptadores de la escena, los
estudios del catálogo y siete módulos del lector. No cambia el aspecto
(estimación local: 77,8 % Rust).


## 1.8.2 — La copia a Drive vuelve a funcionar en apps Android antiguas

Una sesión de Google todavía válida se rechazaba desde la 1.8.0 en las APK
sin el puente de acceso nuevo; ahora se usa y la copia automática arranca.


## 1.8.1 — Más Rust y mensajes de Google legibles

Pasan a Rust los rectángulos y el empaquetado de la escena, las pasadas del
relieve, la preparación de páginas y las figuras de los PDF. Al cerrar o
bloquear la ventana de Google vuelve a leerse una frase y no un código.
No cambia el aspecto (estimación local: 77,3 % Rust).


## 1.8.0 — Google compartido entre apps

Login común de Inhouse Services Updater y reutilización segura de la cuenta en las APK oficiales. Android 1.1.26 añade el proveedor de sesión compartida.


## 1.7.339 — Un poco más de código en Rust

Pasan a Rust las filas de la escena, la reserva de lienzos del lomo, la cola
de refresco de la estantería, la transición de temperatura de las lámparas y
cinco módulos del lector. No cambia el aspecto (estimación local: 76,8 % Rust).

## 1.7.338 — Más código en Rust

Pasan a Rust la luz y el tinte de las lámparas de la estantería, el estilo de
las cubiertas, la vista de cuenta, la cola de progreso, la copia de seguridad
local y varias piezas de los lectores y la voz. No cambia el aspecto
(estimación local: 76,5 % Rust).

## 1.7.337 — Vuelve el contenido de la 1.7.335

La vuelta atrás de la 1.7.336 no hacía falta: las pruebas que fallaban con la
1.7.335 fallan igual con el código de la 1.7.334 cuando los servidores de
pruebas van lentos. Esta versión recupera la 1.7.335: la regla de macetas y
lámparas, el toque que ya no se pierde tras un deslizamiento y más código en
Rust (estimación local: 75,9 % Rust).

## 1.7.336 — Vuelta atrás a la 1.7.334

La 1.7.335 rompía dos cosas que no había probado antes de publicarla: una sala
sincronizada podía no mostrar los libros en el segundo dispositivo, y volver
del lector a la estantería en Android podía quedarse a medias. Esta versión
es el código de la 1.7.334, sin nada de la 1.7.335, mientras se localiza la
causa.

## 1.7.335 — Vuelve la regla de macetas y lámparas, con el toque arreglado

Vuelve la regla de la 1.7.333: un libro que nunca has colocado a mano no cae
contra una maceta o una lámpara. El fallo que obligó a retirarla no era de la
regla, sino del toque: un deslizamiento que empezaba sobre un libro podía
hacer que el siguiente toque sobre ese libro se perdiera. Está corregido. Por
dentro, más código de la escena, las portadas, el arranque y los lectores pasa
a Rust (estimación local: 75,9 % Rust).

## 1.7.334 — Se retira la regla de macetas y lámparas

La 1.7.333 hacía que un libro no colocado a mano no cayera contra una maceta o
una lámpara. Esa regla tenía un fallo: tras abrir y cerrar varios libros, uno
podía quedar tumbado y el siguiente toque no abría nada. Se retira; los libros
vuelven a colocarse como en la 1.7.332 y pueden quedar inclinados junto a la
decoración. Por dentro, más código de la escena, del relieve, de las voces y
del arranque pasa a Rust (estimación local: 75,4 % Rust).

## 1.7.333 — Los libros ya no se apoyan en macetas ni lámparas

Un libro que nunca has colocado a mano ya no cae inclinado contra una maceta o
una lámpara: se queda de pie en su fila y, si no cabe, pasa al estante
siguiente. Así la estantería llega a reposo y deja de repintarse. Los libros
que colocaste tú se quedan donde los dejaste. Además, al abrir la app se
reutiliza la sala guardada en el dispositivo en lugar de hornearla otra vez.

## 1.7.332 — El relieve de las portadas, en Rust

Nada cambia a la vista: las capturas coinciden con la versión anterior. Por
dentro, decodificar el relieve de una portada, sus miniaturas y su horneado
sobre el libro pasan a Rust, y la escena de la estantería escribe en cada
fotograma solo lo que ha cambiado. Coste asumido: unos 55 µs más por libro con
relieve al arrancar y 54 KB más de wasm.

## 1.7.331 — Bloques de carga en lugar de frases

Mientras algo carga ya no aparece una frase («Abriendo libro…», «Conectando
con Drive…», «Buscando…», «Preparando la voz natural…»), sino un bloque gris
del tamaño de lo que va a llegar, con un brillo suave (quieto si el sistema
pide menos movimiento). Desaparecen textos que repetían lo evidente:
«Conectado», «Inicio»/«Final» bajo la barra de progreso y el subtítulo del
widget de racha. Las frases siguen ahí para los lectores de pantalla.

## 1.7.330 — Autor y título a salvo, voz y portadas en Rust

Un libro vuelve a recuperar de Drive el autor y el título de lomo que le
falten, y un valor vacío ya no borra el que estaba escrito en Drive (fallaba
desde la 1.7.290). Además, sin cambios visibles: la fachada de voz, el motor y
parte de los lectores, el análisis de portada y el recuento por fotograma de
la escena pasan a Rust. Medido en Node, no en teléfono. Detalle en
[docs/rust-migration.md](docs/rust-migration.md).

## 1.7.329 — Lámparas, papelera y voz con menos trabajo

Sin cambios visibles. La papelera y las lámparas en reposo ya no cuestan
trabajo en cada fotograma, las luces de todas las lámparas se calculan en dos
llamadas, cada lomo necesita un tercio de las llamadas entre JavaScript y Rust
que antes, y el trabajador que sintetiza la voz y la instalación de voces son
Rust. Medido en Node, no en teléfono. Detalle en
[docs/rust-migration.md](docs/rust-migration.md).

## 1.7.328 — Estantería y PDF más rápidos

Sin cambios visibles. Los libros en reposo ya no cuestan trabajo en cada
fotograma de la estantería (antes una llamada a Rust por libro y fotograma),
las mallas de cada libro se construyen en una sola llamada (alrededor de un
tercio menos de tiempo), el texto de una página de PDF se prepara en una
pasada (un 28 % menos) y las plantas arrancan antes. Medido en Node, no en
teléfono. Detalle en [docs/rust-migration.md](docs/rust-migration.md).

## 1.7.327 — Estantería más fluida en Rust

Sin cambios visibles. El estado de animación de cada libro (elevación, caída,
vista previa, desplazamiento y pose) vive ahora en memoria de Rust y el
fotograma de la estantería hace una sola llamada nativa: entre un 17 % y un
45 % menos de tiempo por fotograma en reposo o levantando un libro, e igual al
arrastrar (medido en Node, no en teléfono). También pasan a Rust el relieve de
las portadas (a la misma velocidad), el sombreado de las lámparas, la carpeta
recordada y los menús de voz. Se corrige un repintado de la sala de más tras
colocar un libro sin tocar las lámparas, y se reparan pruebas que llevaban
tiempo en rojo. Detalle en [docs/rust-migration.md](docs/rust-migration.md).

## 1.7.326 — Más de la app en Rust

Sin cambios visibles: la pantalla de lectura, el armazón de la app, la racha de
lectura, la voz neuronal, los lectores, el montaje de los libros y parte de la
escena de la estantería corren ahora en Rust (WebAssembly), sin ningún camino
más lento que antes. Detalle en [docs/rust-migration.md](docs/rust-migration.md).

## 1.7.325 / Android 1.1.25 — Compartir libros

La tarjeta del libro (la misma pantalla que lo guarda en Google Drive) tiene un
botón «Compartir». En la app de Android abre la hoja de compartir del sistema
(WhatsApp, correo, Drive…) con el propio archivo del libro en su formato de
ebook: `Título.epub` (`application/epub+zip`), `.pdf`, `.mobi`, `.azw3`,
`.azw`, `.fb2` o `.cbz`, reconocidos por sus primeros bytes y no solo por el
nombre. La app no se ofrece a sí misma como destino. Un libro que solo está en
Drive se descarga antes, como «Descargar para usar sin conexión». En el
navegador usa la Web Share API con el archivo y, si el navegador no comparte
archivos, lo descarga. Se comparte un libro cada vez.

Hace falta la APK 1.1.25: `android/book-share/BookShare.java`, registrada por
`.github/scripts/register_book_share.py`, recibe los bytes en trozos base64 de
una sesión (`begin` devuelve su identificador y `append`/`finish` solo aceptan
esa sesión), los escribe en `cache/shared/` con un nombre de 200 bytes como
máximo y los entrega con el FileProvider `.fileprovider` de la app, nunca con
el del actualizador. Las APK anteriores muestran un aviso para actualizar antes
de iniciar sesión o descargar nada. Límite de 512 MB por libro en Android.
Verificado con pruebas unitarias, de Playwright (puente simulado y Web Share) y
compilando `BookShare.java` contra clases mínimas de Android; no se ha probado
en un teléfono físico.

## 1.7.324 / Android 1.1.24 — Sin avisos al leer

Con un libro abierto y la app en primer plano, Android no muestra las
notificaciones emergentes de otras apps: llegan en silencio al panel. Es un modo
No molestar propio de la app (`android/reading-focus/ReadingFocus.java`, regla
automática «Leyendo en Inhouse Read») que sigue a `applyReadingDisplay`: se
enciende con el lector y se apaga al salir del libro o de la app. Deja pasar las
alarmas, el audio de la lectura y las llamadas. Android pide una vez el permiso
«Acceso a No molestar»; el interruptor «Sin avisos al leer» de Ajustes abre ese
ajuste y permite apagarlo (Android 10 o posterior).

## 1.7.323 / Android 1.1.23 — Portada más grande y menos texto en el widget

La portada del último libro crece (hasta 52×78 dp, enviada a 156×234 px) y el
widget solo dice lo necesario: sin el título del libro, que ya se ve en la
portada, y sin «Hoy ya has leído», porque la llama encendida ya lo indica. El
tiempo que queda del libro va en naranja junto a la racha o bajo la portada; el
estado y la barra solo aparecen mientras falta leer hoy.

## 1.7.322 / Android 1.1.22 — Widget en todos los tamaños, con tu libro

El widget de la racha se puede redimensionar desde 1×1 hasta el ancho completo y
elige solo el diseño que cabe: 1×1 (llama y días), una fila (llama, días y lo
que falta hoy o el tiempo del libro), 1×2, 2×2 con la portada, 3 columnas con la
semana y, desde unos 260 dp, dos columnas con la portada grande, el tiempo que
queda y el título. En Android 12+ lo decide el lanzador al redimensionar; antes,
`onAppWidgetOptionsChanged`. El logo de Inhouse Read va muy pequeño en la
esquina superior derecha, y el fondo brilla en cálido cuando hoy ya cuenta.

Muestra la portada del último libro abierto y el tiempo que queda (palabras sin
leer a 230 por minuto, redondeado para no reescribirlo en cada página). Si el
libro no tiene portada se dibuja una con el título. «Libro en el widget», en
Cuenta y ajustes (solo en la app de Android), lo quita. El widget también se
añade desde la app, en el panel de la racha.

## 1.7.321 / Android 1.1.21 — Widget de la racha

Android 1.1.21 trae un widget para la pantalla de inicio (3×2, redimensionable):
la llama encendida o gris, los días de racha, cuánto falta hoy con una barra de
progreso y la semana con los días leídos. Tocarlo abre la app. La web le pasa
los días cumplidos por `window.InhouseStreak` (como mucho una vez por minuto
mientras se lee, y solo desde la página de Inhouse Read); el widget calcula la
racha con la fecha del teléfono y se actualiza poco después de medianoche, así
que se pone en gris aunque no se abra la app. Si el lanzador lo permite, el
panel de la racha ofrece «Añade la racha a tu pantalla de inicio», que abre el
aviso de Android para colocarlo. Código en `android/streak-widget/`, registrado
por `.github/scripts/register_streak_widget.py`.

En el lector, el contador es ahora una pastilla con el color del tema de
lectura: la llama se llena de naranja desde abajo según los minutos leídos hoy
y la pastilla se vuelve naranja cuando el día ya cuenta. La llama del panel se
llena igual.

## 1.7.320 / Android 1.1.21 — Racha de lectura

Arriba a la derecha, junto a la cuenta, aparece una llama con los días seguidos
de lectura. En gris, hoy aún falta leer; en naranja, hoy ya cuenta. Dentro del
lector, un aro alrededor de la llama muestra el progreso del día. Al tocarla se
abre un panel con el tiempo leído hoy, la racha más larga, los días leídos y un
calendario mensual.

Cuentan los minutos con un libro abierto y la pantalla visible. Si pasan tres
minutos sin tocar la pantalla ni cambiar de página (y sin audio en marcha), el
tiempo deja de contar. Al llegar a 5 minutos en el día aparece una pantalla de
celebración con la llama que se enciende, el número que sube, la semana marcada,
sonidos sintetizados en la app y vibración; respeta «Sonidos de la estantería» y
la preferencia de reducir movimiento. Solo se celebra una vez al día.

La racha se sincroniza con el resto de ajustes en Drive. Solo se suben los días
cumplidos (no el progreso de cada minuto), y dos dispositivos se combinan por
día sin perder lecturas. Android 1.1.21 (versionCode 34) añade el permiso de
vibración, que la WebView necesita para `navigator.vibrate`; se publica solo en
A. Sin esa APK todo funciona igual, pero el teléfono no vibra.

En 1.7.320 el texto accesible del contador cambia por minutos y no cada
segundo, para no generar un evento de accesibilidad por segundo mientras se lee.

## 1.7.318 / Android 1.1.20 — Prueba del actualizador

Versión de prueba para comprobar que 1.1.19, la primera con `UpdateFileProvider`
propio, instala actualizaciones desde la app. Android 1.1.20 (versionCode 33) se
publica solo en A; B no cambia.

## 1.7.317 / Android 1.1.19 — Instalación de actualizaciones desde la app

La actualización desde la app vuelve a instalar. Android crea una sola instancia
por clase de proveedor de archivos, y Capacitor ya registra
`androidx.core.content.FileProvider` para `.fileprovider`. El proveedor
`.update-provider` del actualizador usaba la misma clase, así que esa instancia
rechazaba sus URI y el instalador de Android no podía leer la APK: se cerraba
solo tras elegirlo. Desde 1.1.19 el actualizador registra su propia clase
`UpdateFileProvider`. Las apps 1.1.18 y anteriores llevan el fallo dentro de la
APK: hay que instalar 1.1.19 a mano una vez con «Download APK»; después las
actualizaciones funcionan desde la app. Android 1.1.19 (versionCode 32) se
publica solo en A; B no cambia.

## 1.7.316 / Android 1.1.18 — Logo nuevo dentro de la app

La cabecera, la página de descarga y la pantalla de arranque de Android muestran
el icono nuevo de Inhouse Read (marcapáginas verde con el tejado blanco de
Inhouse) en lugar del tejado verde anterior. Android 1.1.18 (versionCode 31) se
publica solo en A, con el mismo paquete y certificado; B no cambia.

## 1.7.315 / Android 1.1.17 — Instalación de actualizaciones

La actualización desde la propia app vuelve a abrir el instalador de paquetes de
Android con la APK verificada, como el instalador original de Inhouse Photos.
En 1.1.16 y anteriores, al terminar la descarga se abría una pantalla que se
cerraba sola sin instalar nada en algunos teléfonos. Android 1.1.17
(versionCode 30) se publica solo en A, con el mismo paquete y certificado; B no
cambia. Quien tenga 1.1.16 o anterior debe instalar 1.1.17 a mano una vez con
«Download APK», porque su actualizador instalado es el que falla.

## 1.7.314 / Android 1.1.16 — Nuevo icono

Inhouse Read estrena el icono de la familia Inhouse: un marcapáginas verde con el
tejado blanco sobre fondo blanco. Lo usan el lanzador de Android 1.1.16
(versionCode 29), la página de descarga y, por primera vez, la pestaña del
navegador y el acceso directo de iOS. [APK 1.1.16 publicada en A](https://github.com/miguelcoxcaballero/inhouse-read/releases/tag/android-v1.1.16),
con el mismo paquete y certificado que 1.1.15; B sigue en 1.1.15. El
[build](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/39348902958) pasó la continuidad de firma, las pruebas del loader,
importación y audio en Android 15, y la APK pública coincide byte a byte con
la compilada. No se ha probado en un teléfono físico.

## 1.7.140 / Android 1.1.15 — Resultado de instalación

El actualizador distingue cancelar, reintentar e instalar: abrir el instalador
Android no confirma una actualización. [APK 1.1.15 publicada en A y B](https://github.com/miguelcoxcaballero/inhouse-read/releases/tag/android-v1.1.15),
versionCode 28, con el mismo paquete y certificado que 1.1.14. La promoción a B
se hizo por petición expresa del usuario, conservando la APK y sus metadatos.
La [prueba en Android 15](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/38180160799)
verifica cancelación, reintento y confirmación al reabrir una aplicación de
prueba actualizada, además de importación y audio de Read. No se ha probado
esta versión en un teléfono físico.

Las APK antiguas ofrecen un enlace a la página de esa versión en GitHub desde
el aviso. Desde allí se puede descargar la APK y abrirla desde Descargas si el
instalador de la aplicación no responde. Esta recuperación llega a través de
la web al recargar la aplicación.

## 1.7.136 / Android 1.1.14 — Colores del actualizador

El actualizador compartido usa tonos neutros en los temas claro y oscuro.
Android 1.1.14 se publica únicamente en A; B conserva Android 1.1.13.

## 1.7.135 — Interacción con la estantería

La preparación gráfica de segundo plano cede inmediatamente al pulsar o
arrastrar un libro y durante los gestos de inspección. Conserva las texturas,
los modelos y la resolución. Integra el updater compartido 1.2.0.

## 1.7.134 / Android 1.1.13 — Inhouse services updater

Nuevo panel de descarga y actualización compartido, con versiones A/B y
recordatorio opcional. Android 1.1.13 se publica en B por petición expresa
del usuario y llega también a A. Conserva el paquete y la firma originales.

## 1.7.133 — Arranque del audiolibro

«Leyendo» aparece al comenzar el sonido, sin volver falsamente a preparación.
Android prepara el fonemizador y el modelo en paralelo, y usa transferencia
directa de bytes cuando WebView la admite. Las primeras frases largas pueden
comenzar por una cláusula completa mientras se prepara el resto, conservando
todo el texto, los resaltados y los límites de página.

## 1.7.132 — Liberar voces preparadas inactivas

Volver a elegir la misma voz conserva el plazo de liberación del modelo
tras 90 segundos sin lectura. Mantiene la corrección del primer Play de 1.7.131.

## 1.7.131 — Primer Play tras cambiar de voz

La selección cancela la preparación silenciosa de la voz anterior y empieza
a cargar la elegida inmediatamente. Los perfiles de un mismo paquete reutilizan
el modelo. Play comparte el análisis de página que ya estaba en curso.
La prueba pulsa Play sin esperar al audio preparado: el arranque frío todavía
incluye la carga e inferencia del modelo local; no es instantáneo garantizado.

## 1.7.130 — Audio preparado antes de Play

Al abrir el audio, al cambiar sus ajustes y para quienes ya escuchan al abrir
un libro, se preparan dos fragmentos sin reproducirlos. Play reutiliza incluso
la síntesis en curso. Una frase terminada ya no espera a que se genere la
siguiente. No cambia el modelo, las muestras ni el seguimiento de página.

## 1.7.129 — Preparación de audio en Rust

El ajuste de volumen, recorte de silencios y suavizado de cada fragmento se
calculan en Rust/WASM, tanto en Android como en el worker web. Conserva las
mismas muestras de audio, pausas y voces. La carga del núcleo es opcional y
no retrasa la voz; los fragmentos pequeños mantienen la ruta JavaScript.

## 1.7.128 — Actualizaciones en el perfil

Las actualizaciones se abren desde la foto de perfil, dentro del mismo menú de
cuenta. Se elimina el icono adicional de la cabecera y los ajustes manuales ya no
abren un modal. El menú también permite iniciar sesión y cambiar el tema.
Sin cuenta de Google, sigue disponible mediante la inicial de Inhouse Read.
El actualizador conserva los canales y el consentimiento para A.

## 1.7.127 — Biblioteca completa entre dispositivos

Con una cuenta de Google conectada, los originales se copian automáticamente a
`inhouse read` y se conservan también en este dispositivo. Drive guarda portadas,
progreso, marcadores, citas, personalización, orden y posiciones de los libros,
plantas, lámparas y preferencias. Una instalación vacía recupera esa biblioteca
sin reemplazarla por sus valores iniciales. Los cambios pendientes se reintentan
al reconectar; el cierre del lector no espera a la red.

Para migrar libros que nunca se subieron, abre primero la versión actual en el
dispositivo que conserva los originales y espera a «Biblioteca y estantería
guardadas en Google Drive». Después conecta la misma cuenta en el otro. Los
registros antiguos sin bytes no pueden reconstruir un archivo ausente: se
muestran como pendientes hasta reimportar el original.

Esta política sustituye la subida exclusivamente manual descrita en versiones
anteriores. Las claves OAuth y tokens no se incluyen en las copias de biblioteca.


Lector de PDF, EPUB y MOBI. Hermano de [inhouse notes](https://github.com/miguelcoxcaballero/inhousenotes): misma paleta, misma tipografía (Comfortaa + DM Sans), mismo patrón de despliegue a GitHub Pages.

La biblioteca permite elegir una estantería 3D de nogal o una BAGGEBO de metal blanco, con libros y plantas con volumen. Al tocar un libro, sale de la balda y gira hasta enseñar la portada antes de abrirse.

### Actualización web · 1.7.124

Plantas y relieves más rápidos con Rust.

Conserva el instalador común de Inhouse Services Updater: APK 1.1.11,
canal A. El código compartido mantiene su revisión original verificada.

### Actualización web · 1.7.42

La página anterior sigue visible hasta que la siguiente termina de prepararse, incluidas sus ilustraciones.

- La vista adaptable del PDF incorpora las fotografías, incluidas las giradas, conservando sus colores en todos los temas. Las páginas escaneadas muestran su imagen original.
- Los cambios de tipografía entre líneas ya no rompen un párrafo continuo. El texto completo mantiene sus posiciones al intercalar fotos, navegar, resaltar y narrar.
- Verificación completa: 2.657 unitarias, 522 E2E y 18 casos sobre la web publicada; APK descargada y loader comprobados. [Implementación y resultados](docs/pdf-adaptive-content-1741.md).

### Actualización web · 1.7.40

- La vuelta del lector prepara su hueco sin repintar la habitación bajo la página. Los shaders de profundidad se preparan con la estantería y se reutiliza su imagen mientras el libro entra en su hueco.
- El renderizado del libro y de su inserción usa una ventana menor cuando cabe, con la misma densidad de píxeles, iluminación, materiales y profundidad. El zoom inicial y los casos que no caben conservan el framebuffer completo.
- La web publicada completa el cierre en 6.915 ms con el perfil original DPR 2. Pasan 2.639 unitarias en 173 archivos, 514 E2E y siete casos públicos sin reintentos. Los 20 casos locales de apertura/temas y cinco comparaciones GPU conservan cero diferencias de píxeles. La configuración gráfica forzada adicional tarda 9.275 ms y conserva su fallo; Google necesita su prueba con una cuenta real. [Resultados y pendientes](docs/remaining-wip-verification.md).

### Actualización web · 1.7.39

- El cierre prepara la página y el encuadre del libro antes de pintar, y elimina las copias GPU redundantes. Conserva resolución, materiales y animaciones.
- Las nuevas APK conservan la propiedad del lector durante el bloqueo: Android aplica su lifecycle sin que un cambio de visibilidad tardío vuelva a ocultar las notificaciones al despertar. Las APK anteriores mantienen su puente compatible.
- [APK 1.1.4 publicada](https://miguelcoxcaballero.github.io/inhouse-read/download-android.html), código 17: pasa más de seis minutos de audio bloqueado, controles de notificación y PDF bloqueado. Descarga, firma V2 y loader contrastados con el build real. La web pasa 2.628 unitarias y 514 E2E, sin omisiones ni reintentos. [Verificación y pendientes](docs/remaining-wip-verification.md).

### Actualización web · 1.7.38

La sesión multimedia Android recibe el título, la ruta local y el estado antes de publicar su notificación. Detener tiene también una acción de sesión compatible con los controles modernos. El lector conserva su política de barras entre cambios de foco, sin volver a ocultarlas cada vez que se abre el panel del sistema. La APK 1.1.4 requiere una captura completa nueva antes de publicarse.

### Actualización web · 1.7.37

La nueva APK ejecuta ONNX en un hilo nativo, con los mismos modelos descargados de Piper, Nakdimon y Supertonic y el procesamiento PCM original. Los resultados reales vuelven al lector por el puente de Android; la síntesis deja de depender de la entrega de mensajes a un worker oculto. El navegador y las APK anteriores conservan el worker web. El código no activa voces del dispositivo ni cambia de voz.

La web publicada pasa 2.612 unitarias, 21 E2E locales y seis casos sobre sus archivos HTTP reales. ONNX Java real pasa seis casos Piper (Lessac, neerlandés y Argentina, a 1×/1,25×) y 66 Supertonic (22 idiomas × tres perfiles base). La captura Android original completa 367.915 ms bloqueado, avanza por 23 capítulos y reproduce 30,73 segundos de PCM durante los últimos 30 segundos. El conjunto conserva FAILED porque no encuentra Pausar en la notificación después de despertar. No se ha publicado esa APK; las pruebas de escritorio no acreditan rendimiento ni calidad acústica en un teléfono físico.

### Actualización web · 1.7.36

Los EPUB usan el descompresor JavaScript original de zip.js sobre los bytes locales del archivo. La extracción conserva los documentos, codificaciones y verificaciones del ZIP, y evita depender de la cola nativa de DecompressionStream. La continuidad Android requiere una captura nueva: 1.7.35 terminó su última síntesis pero dejó de entregar audio después de 120 fragmentos. Los diagnósticos de cola se obtienen de cada final real que vacía AudioTrack, mediante su evaluación original, sin polling ni comandos de reproducción adicionales.

### Actualización web · 1.7.35

El fonemizador carga su WASM y datos una vez por worker y reutiliza el código compilado. Cada renovación conserva una memoria y un sistema de archivos nuevos, con el mismo límite de 40 llamadas; no vuelve a descargar ni compilar los archivos durante la lectura. La prueba con espeak real completa 161 llamadas en inglés, neerlandés y español, desconectando la red tras las primeras 40. Los IDs de fonemas se conservan. En Android se registran únicamente fases numéricas en los awaits originales de síntesis, sin timers, polling ni audio añadido.

Esto no acredita todavía continuidad Android: el ensayo de 1.7.35 conserva su fallo después de 120 fragmentos. La batería web y la captura Android mantienen resultados separados.

### Actualización web · 1.7.34

El audiolibro obtiene el capítulo siguiente directamente del archivo local cuando la pantalla está apagada. El texto conserva el CFI exacto del fragmento escuchado, y la página visible se recupera al volver. Su síntesis no espera que navegue un iframe oculto. La continuidad Android con pantalla bloqueada necesita una captura nativa nueva antes de publicar la APK 1.1.4.

### Actualización web · 1.7.33

- Una frase nueva no espera detrás de frases posteriores que ya estén en la caché. Los límites de preparación cuentan el audio que puede reproducirse antes de esa frase.
- Al recibir el inicio o final real de AudioTrack, se entrega el siguiente audio pendiente sin depender sólo del temporizador del navegador. Las frases terminadas dejan de bloquear la cola.
- Cinco fallos reproducidos en la fuente anterior; pasan seis regresiones nuevas, 59 pruebas focales y 2.569 unitarias en 160 archivos y 14 E2E con audio natural real, sin reintentos ni omisiones. La continuidad con Android bloqueado requiere su ensayo independiente.

### Actualización web · 1.7.32

- Las respuestas de Drive conservan su sesión hasta terminar de leer los datos y durante los pasos de listado, subida y progreso. Cambiar de cuenta descarta los datos pendientes de la anterior.
- Un fallo tardío de una carpeta antigua no borra la petición de carpeta de la cuenta actual. Cancelar una conexión invalida sus carpetas recordadas.
- Pasan 61 pruebas focales, 2.563 unitarias en 159 archivos, el build y cinco E2E sin reintentos. Ocho regresiones nuevas conservan cinco fallos en la fuente anterior. No cambia los clientes, permisos ni el login Google de Notes; la prueba con una cuenta real sigue pendiente.

### Actualización web · 1.7.31

- El lector conserva su iframe al cambiar de capítulo y libera las marcas y observadores de la página anterior. Los eventos de carga de un documento anterior no pueden completar la navegación nueva.
- Un error o una cancelación rechaza la carga y libera la navegación; una fuente que termina de cargar tarde no redibuja otro capítulo. Pasan 29 pruebas focales, seis E2E sin reintentos, el build y 75 verificaciones Python.
- El ensayo con Android bloqueado sigue pendiente. Los fallos anteriores permanecen documentados y la APK 1.1.4 no se declara terminada hasta superar sus controles de continuidad.
- Batería local completa aprobada: 2.555 unitarias en 158 archivos. La publicación HTTP, la batería CI y la APK se contrastan por separado.

### Actualización web · 1.7.30

- Las respuestas pendientes de una cuenta anterior se descartan al cambiar de sesión. Un error 401 de un token antiguo tampoco elimina el token que acaba de renovarse. Conserva el flujo Google de Notes y sus clientes OAuth.
- Pasan 53 pruebas focales de Drive y sincronización, incluidas seis regresiones de carreras de sesión. Cuatro de esas regresiones reproducen el fallo sobre la fuente anterior. Esta verificación usa respuestas controladas; la autenticación con una cuenta real sigue pendiente.
- Publicación comprobada por HTTP y cinco casos sobre la web publicada aprobados, con cuatro capturas revisadas. La batería CI de esa fuente se comprueba por separado.

### Actualización web · 1.7.29

- Los capítulos EPUB mantienen el iframe en la maquetación mientras carga su documento. La opacidad evita mostrar contenido sin preparar; se conserva el evento de carga, el cálculo de dirección, el fondo y la maquetación originales.
- Pasan 20 pruebas focales del iframe, navegación y diagnóstico. El último ensayo Android falló esperando la carga del siguiente capítulo; este ajuste necesita su nuevo ensayo bloqueado antes de declarar solucionada la continuidad.
- Pasan 2.540 unitarias en 156 archivos, seis E2E focales y cinco casos sobre la web publicada, sin reintentos. El nuevo ensayo Android también conserva el fallo de continuidad; aún no se publicó la APK 1.1.4.

### Actualización web · 1.7.28

- Una notificación incompleta de maquetación ya no borra la página guardada. Conserva el CFI EPUB/CBZ o la página y posición de texto PDF hasta recibir otra posición válida; una captura de cierre incompleta tampoco sobrescribe el marcador.
- La regresión sobre el lector CBZ real reproduce el borrado con 1.7.27. Pasan 2.536 unitarias en 155 archivos, tres E2E focales y cinco casos sobre la web publicada, sin reintentos. Los 22 módulos y 43 recursos offline coinciden por HTTP con la fuente publicada.
- La prueba isométrica espera que el libro importado aparezca antes de comparar su orden, conservando el plazo de ocho segundos y todas las comprobaciones de cámara y organización.

### Actualización web · 1.7.27

- La voz cede entre segmentos y pasos de inferencia mediante tareas de mensajes, evitando las esperas de timers que Android puede suspender en segundo plano. Cancelar, cambiar de voz y liberar el worker esperan su terminación real, sin polling. Conserva los modelos y la calidad de síntesis.
- Pasan 39 pruebas focales, incluidas cola, cancelación y cambio de voz con timers suspendidos. El worker anterior reproduce el atasco en la regresión. La continuidad con Android bloqueado necesita su nuevo ensayo antes de declarar resuelto el problema.
- La prueba del gesto de portada observa la pose ya pintada antes de enviar el input real, conservando los límites y comprobaciones originales.

### Actualización web · 1.7.26

- Los archivos EPUB comprimidos se leen una vez al abrirlos. Los capítulos y recursos se extraen desde memoria, conservando los bytes originales, codificaciones y tipos de recurso; el PDF conserva su lector.
- La captura Android registra las fases originales del cambio de capítulo sin añadir timers, navegación ni comandos de reproducción. Esta versión necesita otra comprobación con pantalla bloqueada; todavía no se declara resuelta la interrupción.
- Publicación comprobada por HTTP, 2.520 unitarias locales y cinco casos sobre la web real aprobados, sin reintentos. La APK nueva sigue pendiente de su prueba bloqueada. [Pruebas y pendientes](docs/remaining-wip-verification.md).

### Actualización web · 1.7.25

- Los controles del lector y del audiolibro aparecen cuando el documento y su posición guardada están preparados. Durante la carga se muestra «Abriendo el libro…»; las animaciones conservan su propia transición.
- El catálogo de voces mantiene accesible la fila «Voz» para cerrarlo en móvil, incluso con los diez perfiles adicionales. Su contenido se desplaza dentro de una altura limitada.
- Verificación local final: 2.511 unitarias en 152 archivos y cinco casos sobre la web publicada, sin reintentos. La primera tanda pública conserva su fallo HTTP 503; la segunda tiene resultados propios. [Resultados y pendientes](docs/remaining-wip-verification.md).

### Actualización web · 1.7.24

- Diez perfiles naturales Supertonic en los 22 idiomas compatibles: 220 combinaciones, junto con las 39 opciones Piper existentes. Son 259 opciones de idioma y voz, no 259 personas ni voces regionales nuevas.
- Conserva el paquete anterior y sus voces sin conexión. «Ampliar voces» descarga sólo siete perfiles adicionales, unos 2 MB; no vuelve a descargar los modelos. Una descarga interrumpida conserva las voces anteriores y la ampliación no interrumpe el audiolibro activo.
- El paquete completo ocupa 210.204.134 bytes. Sigue siendo de descarga manual, gratuito bajo OpenRAIL-M y utilizable sin Internet tras descargarlo. Hebreo, serbio y chino mantienen sus voces Piper existentes.
- Las 2.500 unitarias pasan; la matriz real de 220 combinaciones, la nueva batería CI y la comprobación pública conservan sus resultados propios en [el informe de verificación](docs/remaining-wip-verification.md). La nueva APK sigue pendiente de resolver la navegación EPUB con Android bloqueado.

### Actualización web · 1.7.23

- El cambio de capítulo EPUB deja de esperar el retardo visual de 100 ms cuando la app está oculta. Conserva la carga del capítulo, el bloqueo de navegación y la espera visible. Diez pruebas focales comprueban el cambio; esto todavía no acredita que la parada con Android bloqueado esté resuelta.
- El despliegue conserva la rama y los módulos de los lectores anteriores. Se recuperaron ocho módulos inmutables de 1.7.21: sus doce comprobaciones HTTP pasaron y los 91 archivos existentes de 1.7.22 conservaron sus bytes.
- Android 1.1.4 sigue pendiente: el ensayo `37140077910` volvió a detectar 65,53 segundos sin PCM antes de despertar. Los 216 callbacks llegaron; la recuperación al encender la pantalla se conserva como diagnóstico, no como aprobado. Esta corrección necesita un nuevo ensayo real y su propia batería completa.

### Actualización web · 1.7.22

- Corrige el índice de capítulo EPUB comunicado al audiolibro y añade datos de diagnóstico para localizar la pausa con Android bloqueado.
- Las nuevas regresiones y las pruebas focales de lectores y voz están aprobadas. Esta versión necesita su propia batería completa y comprobación del despliegue; el aprobado de 1.7.21 se conserva por separado. Android 1.1.4 sigue pendiente.

### Actualización web · 1.7.21

- Desliza la estantería a la izquierda para verla en isométrica y a la derecha para volver al frente. Conserva scroll, pinza y arrastre; con la estantería enfocada también puedes usar las flechas del teclado.
- La portada propone hasta diez colores presentes en su imagen. Puedes combinar varios relieves y ajustar cada intensidad por separado, conservando la tinta y las zonas de los otros colores al girar o reabrir el libro.
- El grosor usa el recuento completo de palabras del texto extraíble. La copia local se guarda primero y el recuento se prepara en segundo plano, sin impedir abrir el libro.
- El PDF adaptable recorre el contenido de una página larga antes de pasar a la siguiente y conserva el punto de lectura al cambiar fuente, tamaño, orientación o reabrir. El seguimiento de voz revela la frase y la preparación PDF puede continuar con la pestaña oculta.

**Verificado:** [2.465 unitarias en 148 archivos y 355 E2E aprobados](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/37137687058) en la fuente `a617036`, sin omisiones ni reintentos. Otros **20 casos sobre la web publicada** mantienen su fuente original `b98265e` y Pages `e942539`; la publicación de `a617036` conserva sus 91 archivos idénticos. [Resultados, procedencia y pendientes](docs/remaining-wip-verification.md).

**Android 1.1.4: pendiente.** El [ensayo 37137718223](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/37137718223) falló durante la lectura con la pantalla bloqueada: hubo avance durante unos 305 segundos y después unos 63 segundos con la cola vacía. El diagnóstico sigue abierto. Las correcciones de 1.7.22 necesitan su propia verificación.

### Actualización web · 1.7.19

- El PDF adaptable y el audiolibro reconstruyen el orden por la posición del texto: columnas completas, frases entre líneas y párrafos separados por su espaciado real.
- Los párrafos cortos repetidos se conservan también al activar la omisión de cabeceras. Búsqueda y resaltado siguen el mismo texto.
- Al acabar un capítulo, la voz espera al giro de página pendiente. Pausa, Detener y cerrar cancelan el avance pendiente.

**Verificado:** [2.262 unitarias y 342 E2E aprobados](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/37126412116), más 37 verificaciones públicas en cuatro tandas: 20 de lectura, 14 del editor, una sesión real de voz de más de seis minutos y dos escenarios completos de editor/papelera. Se contrastaron de nuevo 47 recursos HTTPS y la APK pública. [Correcciones, procedencia y límites](docs/pdf-reading-continuity-1719.md).

### Actualización web · 1.7.18

- El editor propone hasta tres colores distintos presentes en la portada. Cada opción aplica relieve y brillo a las zonas de ese color y balancea el libro para mostrar el reflejo.
- La tinta conserva sus colores. Las letras finas mantienen la cobertura del barniz y las máscaras siguen el mismo encuadre de la portada.
- La selección guarda el color, su tolerancia y la intensidad; cambiar la intensidad reutiliza los mapas preparados. Las portadas de uno o dos colores ofrecen sólo esas opciones.

**Verificado:** [2.191 unitarias y 335 E2E aprobados](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/37118962162), además de 18 casos locales de portada, 20 sobre la web publicada y una descarga nueva de la APK pública. [Funcionamiento y evidencia de 1.7.18](docs/cover-color-relief-1718.md).

### Actualización web · 1.7.17

- El PDF abre directamente en la página guardada y reutiliza su renderizado completo cuando el documento, tamaño y preferencias siguen válidos.
- La estantería conserva los cambios pendientes mientras lees y evita repintados 3D innecesarios.
- Las plantas conservan sus geometrías al ampliar la vista; el marcapáginas reutiliza sus buffers al abrir y cerrar. Se mantienen resolución, modelos, iluminación y sombras.
- Una extracción antigua de portada ya no puede alterar otro libro o una sesión nueva.

**Verificado:** [2.141 unitarias y 331 E2E aprobados](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/37113842421), además de 20 casos en la web publicada y una descarga nueva de la APK pública. [Comparación de rendimiento y calidad visual](docs/performance-1717.md).

### Actualización web · 1.7.16

- Biblioteca local y arranque offline tras una primera carga completa. Los libros se suben a Google Drive cuando eliges **Subir a Google Drive**; los vinculados sincronizan su progreso.
- Libros con grosor según su longitud, portadas proporcionadas y macetas compactas. Se reutilizan los modelos 3D al cerrar el lector y cambiar de catálogo.
- La lectura PDF conserva la página actual hasta que empieza el audio siguiente y se adapta al abrir o cerrar los controles. Las imágenes mantienen sus colores; en PDF complejos se conserva la página completa cuando no se pueden aislar con seguridad.
- **105 opciones de idioma y voz:** 39 Piper y 66 combinaciones Supertonic, no 105 personas. Piper sigue siendo predeterminado. Supertonic se instala manualmente como paquete compartido de **209 MB**, gratuito bajo OpenRAIL-M. Hebreo, serbio y chino conservan una voz cada uno.

**Verificado:** [2.086 unitarias y 330 E2E aprobados](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/37110847248), además de 38 casos en la web publicada. [Resultados, cobertura de voces y límites](docs/overnight-polish-1716.md).

### Actualización web · 1.7.15

- Arranque sin conexión después de una primera carga completa con internet: la app guarda su interfaz y los motores del lector. Los libros y las voces descargadas se conservan en sus almacenes locales; no hace falta mantener una pestaña abierta.
- Cada libro importado conserva sus bytes originales y su progreso en este dispositivo. La importación no exige Google ni una subida: desde la portada puedes pulsar **Subir a Google Drive** y, una vez guardado, aparece **Guardado en Google Drive**. Los libros vinculados siguen sincronizando el progreso en segundo plano al cerrar.
- Los libros encontrados en Drive descargan su copia local en segundo plano. Un libro ya guardado abre desde esa copia sin esperar al progreso remoto.
- El grosor depende de las páginas reales o, para libros sin páginas fijas, de una estimación de su longitud textual. Se conserva la proporción de la portada. Las plantas compatibles pueden usar la nueva MUSKOT compacta de Ø12 × 11 cm exteriores; las macetas ya elegidas mantienen su talla.
- Los temas del lector conservan los colores originales de las fotos y las ilustraciones. Cambiar el tema de un PDF reutiliza el renderizado y su capa de texto.
- El catálogo pausa los modelos fuera de pantalla y conserva sus vistas al cambiar de sección. La devolución del libro reutiliza el modelo de apertura y actualiza el marcapáginas.
- El audiolibro prepara la página siguiente del PDF y sus primeros fragmentos durante la lectura actual; la página cambia al comienzo de su audio.
- Voces gratuitas de descarga manual: 39 opciones Piper de 35 modelos y tres perfiles Supertonic en 22 idiomas compatibles, que añaden 66 combinaciones. Son **105 opciones de idioma y voz**, no 105 personas diferentes. Piper sigue siendo la opción predeterminada. Supertonic comparte un paquete de 208.164.809 bytes (unos 209 MB en el selector), con licencia OpenRAIL-M, que permite sintetizar localmente tras descargarlo.

[Implementación, licencias, límites por idioma y comprobaciones locales de 1.7.15](docs/overnight-polish-1715.md).

### Actualización web · 1.7.14

- El audiolibro prepara la página siguiente del PDF con el mismo documento y motor de renderizado. Mantiene visible la página anterior mientras sintetiza y muestra la continuación al comenzar su audio, con el resaltado ya alineado; las preparaciones pendientes se descartan al navegar o cerrar.

### Actualización web · 1.7.13

- Retirar un libro aplica los cambios pendientes de la biblioteca en una sola actualización de la escena. Las peticiones de repintado ya realizadas se consumen sin repetir el trabajo 3D; se conservan los cambios posteriores y la recuperación si falla el guardado.

### Actualización web · 1.7.12

- La página preparada conserva su imagen y sus texturas al cambiar sólo de posición entre la portada y el lector. Los cambios de tamaño, progreso y preferencias siguen exigiendo una preparación nueva.
- Los controles invisibles se mantienen dentro del área de la app y evitan el desplazamiento de un píxel del documento al cambiar de página.

### Actualización web · 1.7.11

- El click de compatibilidad del mismo toque que saca un libro se consume aunque Android lo dirija al fondo o a los controles de la portada recién creada. El siguiente toque, el teclado y el arrastre siguen disponibles.
- Las lámparas responden al toque breve después de ampliar la vista y conservan el arrastre por pulsación larga.

### Actualización web · 1.7.10

- Los toques táctiles de la estantería se validan al apoyar el dedo y abren el libro al soltarlo, incluso cuando el navegador no genera el clic tras un desplazamiento. Se conservan los gestos de zoom, arrastre y pulsación prolongada, y cada toque abre una sola vez.

### Actualización web · 1.7.9

- El audiolibro utiliza sólo las voces naturales del catálogo y sus idiomas. Los dispositivos lentos esperan a que se prepare el fragmento completo sin cancelar la voz seleccionada ni pasar a otra del sistema. Las preferencias anteriores de voces del dispositivo se migran a selección automática.
- Una frase que cruza de página se divide según sus posiciones reales en el documento. La página avanza cuando empieza a sonar el fragmento que continúa en ella; el resaltado conserva la frase completa.
- El lector mantiene la pantalla encendida mientras está visible, libera la solicitud al salir o pasar a segundo plano y la recupera al volver.
- El indicador de colocación se prepara junto a la estantería y reutiliza sus gráficos al iniciar el primer arrastre. Retirar un libro conserva la escena y sus programas preparados.

### Actualización Android · APK 1.1.3

- En el lector se activa `KEEP_SCREEN_ON`, se oculta la barra de estado completa y se aprovecha su espacio superior. La estantería recupera sus barras e insets normales. Se conservan los ajustes de refresco y la importación desde «Abrir con». Requiere instalar la APK 1.1.3 (versionCode 16).

### Actualización web · 1.7.8

- La página blanca preparada en segundo plano se dibuja antes de comenzar a abrir el libro, incluso si se pulsa la portada antes de terminar la preparación. Los nueve casos de transición conservan las comprobaciones de color y estado desde el primer fotograma.
- Los cambios de página de EPUB conservan el orden de los toques rápidos, incluido volver atrás mientras acaba el avance anterior.
- El editor prepara el material del relieve antes de mostrar las propuestas, también al reabrir una portada con propuestas guardadas en caché. Elegir el primer acabado ya no compila un shader durante el balanceo.
- El giro de la estantería conserva las poses intermedias aunque un fotograma tarde más al preparar los gráficos.
- Las portadas mantienen su tinta al limitar los reflejos ambientales amplios; los reflejos de las lámparas y los acabados mate, satinado y brillante se conservan.
- El punto de toque de la lámpara MITTLED se centra en una parte visible del difusor, incluyendo las coordenadas de toque y clic del móvil. Se recalcula al mover la cámara y se reutiliza durante los cambios de luz.

### Actualización web · 1.7.7

- Catálogo de 36 voces naturales en 27 idiomas: incorpora portugués de Portugal, búlgaro, serbio, hindi y hebreo, y corrige la descarga de turco. La instalación guarda también los diccionarios y, para hebreo, el modelo de vocalización necesarios para sintetizar sin volver a descargarlos al recargar el lector.
- Velocidades de lectura de 0,75×, 1×, 1,25×, 1,5× y 2×, con controles accesibles y distribución adaptada a móviles pequeños. Las preferencias anteriores se conservan en el paso más próximo.
- Las preparaciones de voces se ordenan y se invalidan al liberar el motor; un calentamiento tardío conserva la voz que está leyendo.
- Las páginas físicas del libro 3D son blancas. Al abrir, pasan al tema del lector durante el acercamiento; al cerrar, vuelven al blanco antes de poner el marcapáginas y devolver el libro a la balda. Publicado primero en 1.7.6.
- El arranque de neerlandés y otros idiomas reutiliza los diccionarios que ya incluye el motor, evitando crear dos veces el mismo archivo y pasar a la voz del sistema. Publicado primero en 1.7.5.

### Actualización Android · APK 1.1.2

- La app Android vota por el modo de pantalla más rápido de la resolución actual (hasta 120 Hz) al abrirse, volver al primer plano, ganar el foco o girar, y en Android 15 o posterior pide además la categoría de frecuencia alta. Sin ese voto muchos móviles mantenían el WebView a 60 Hz. Requiere instalar la APK 1.1.2 (versionCode 15); la web no cambia.
- El filtro de brillo del lector sólo se aplica cuando el brillo no es 100 %, de modo que la página no se convierte en una superficie de filtro durante las animaciones.

### Actualización web · 1.6.25

- TÄRNABY ilumina desde cuatro superficies estrechas alineadas con sus filamentos LED, en lugar de una luz puntual en el centro de la bombilla. Los reflejos responden a la longitud y orientación de las fibras.
- El catálogo usa los mismos emisores. Encendido, apagado y atenuación sincronizan la luz de las fibras con su brillo visible; el zoom mantiene la radiancia y la caché del movimiento.

### Actualización web · 1.6.24

- El movimiento y la inercia de la vista isométrica reutilizan la imagen de la escena. Las portadas y apariencias pendientes se agrupan al terminar el gesto; entonces se actualizan los modelos, texturas, sombras y objetivos táctiles con su calidad de inspección.
- El arrastre de objetos evita renders síncronos repetidos por cada evento del dedo y actualizaciones innecesarias de las sombras.
- BAGGEBO conserva las proporciones publicadas de 60 × 25 × 116 cm, con cuatro montantes triangulares orientados hacia las esquinas achaflanadas de las baldas.

### Actualización web · 1.6.23

- La papelera queda delante de la pared, con espacio para el cuerpo, la bisagra y la tapa abierta. La separación se conserva al cambiar de estantería o de tamaño de pantalla.

### Actualización web · 1.6.22

- Portadas, lomos y tapas tienen pequeñas ondulaciones suaves que se descubren en los reflejos de las lámparas y de la habitación. Cada libro conserva su propio patrón al ampliar la estantería o abrirlo.
- La impresión, silueta y sombras del libro se mantienen: las imperfecciones sólo afectan al brillo de su superficie, especialmente visible en los acabados satinado y brillante.
- El efecto reutiliza las mallas y texturas existentes, comparte el programa entre libros y no añade llamadas de dibujo ni animación continua.

### Actualización web · 1.6.21

- Los acabados mate, satinado y brillante de los libros usan reflejos físicos distintos: luz difusa, brillo suave y reflejos definidos de las lámparas y la habitación.
- Cambiar solo el brillo del lomo actualiza también el libro cerrado en la estantería; sus extremos mantienen el mismo acabado.
- El laminado suaviza el relieve de la portada conservando su imagen y resolución. La mejora reutiliza las mismas mallas, texturas y luces, y la escena descansa al terminar cada cambio.

### Actualización web · 1.6.20

- Toca cada lámpara para encenderla o apagarla; su estado se guarda al recargar y al cambiar de estantería. Mantener pulsado sigue sirviendo para moverla.
- Los cuatro filamentos LED del farol retro tienen un centro luminoso cálido y borde ámbar, visibles a través del cristal. El brillo y la iluminación de libros y baldas cambian juntos con una transición breve.
- Las transiciones reutilizan geometría y sombras, y la escena vuelve a descansar al terminar. El movimiento reducido cambia la luz inmediatamente.

### Actualización web · 1.6.19

- Zoom y desplazamiento reutilizan las sombras mientras se mueven los dedos; al soltar, la luz principal ajusta una sola vez su mapa a la vista ampliada. Conserva las resoluciones, el suavizado y los efectos cálidos.
- La BAGGEBO conserva todos sus triángulos y huecos, usando un 33 % menos de memoria en sus buffers. La geometría completa se reutiliza al recrear unidades o abrir el catálogo.
- Los contornos interactivos de las hojas se escalan con la vista sin volver a proyectar cada triángulo. El renderer comparte los fotogramas con los canvas visibles sin retener otro buffer entre renders.

### Actualización web · 1.6.18

- BAGGEBO blanca con rejilla metálica geométrica, agujeros y espesor reales, bordes plegados, pintura fina y tornillos biselados. Mantiene las medidas de 60 × 25 × 116 cm y cuatro lotes de material por unidad.
- Lámparas con más potencia y alcance; el trípode ilumina por debajo de su soporte. Los haces cálidos se reflejan en baldas, cubiertas y en la pared de la habitación detrás del mueble abierto.
- Luz de estudio más suave en la preview de la BAGGEBO y ambiente ajustado para distinguir el metal blanco de la iluminación cálida. El zoom sigue usando los dedos y la escena deja de renderizar al descansar.

### Actualización web · 1.6.17

- Nueva pestaña **Iluminación** en el catálogo IKEA: foco circular bajo balda, farol TÄRNABY con bombilla LED de filamento visible y lámpara compacta de trípode con pantalla de lino.
- Modelos 3D con cristal, latón, metal, veta de madera y tejido; luz cálida de 2700 K que ilumina los libros y las plantas.
- Las lámparas se guardan, se pueden mover entre baldas y retirar con la papelera. Los focos ocupan el techo de la leja sin desplazar los libros; funcionan con madera y BAGGEBO.

### Actualización web · 1.6.16

- Escena 3D móvil a todo el ancho, sin marco lateral ni banda inferior al ampliar con los dedos. El espacio del título y los controles se conserva dentro de su propia fila.
- La superficie de zoom ocupa todo el espacio disponible hasta el borde inferior; el escritorio conserva su ancho máximo de 860 px.

### Actualización web · 1.6.15

- Segunda página del catálogo IKEA para elegir la estantería y guardar la selección sin perder libros ni plantas.
- BAGGEBO de 60 × 25 × 116 cm, con tres baldas interiores, tapa de rejilla, refuerzo trasero y pies regulables. Basada en el manual y la geometría oficiales; [fuentes y precisión del modelo](docs/baggebo-model.md). Las bibliotecas largas usan unidades adicionales con las mismas proporciones.
- Deslizamiento PDF con resistencia y retorno amortiguado; doble toque centrado en el punto pulsado y desplazamiento nativo del PDF ampliado. EPUB conserva su gesto nativo sin pasar página dos veces y respeta el movimiento reducido.


### Actualización web · 1.6.14

- Iluminación de sala de lectura: entorno procedural con ventana y lámpara, sombras suaves (VSM) sólo bajo demanda, oclusión en rincones y sombra de contacto del mueble y la papelera.
- Nogal sin costuras con poro y barniz satinado, cantos redondeados, veta por tablero y zócalo.
- Libros con tapas en tela, lomo con nervios y estampado, bloque de páginas con capas y cinta de marcapáginas saliendo entre las hojas.
- Macetas de cerámica, terracota y metal con tierra visible; papelera de pedal y catálogo con grosor de papel y pinza.
- Editor del lomo rediseñado por secciones, con muestras de tela, controles segmentados y hoja inferior en móvil. Pulido de ficha del libro, cabecera, lector (búsqueda EPUB sin «[object Object]» y resaltado ámbar) y página de descarga.

### Actualización web y Android · 1.6.13 / APK 1.1.1

- Android aparece en «Abrir con» y «Compartir» para PDF, EPUB, MOBI, AZW, AZW3, KF8, FB2 y CBZ. Los archivos se copian inmediatamente con el permiso temporal del proveedor y se importan por el mismo flujo que el selector local, incluyendo la sincronización con Drive.
- Funciona con la app cerrada o abierta. Transferencia por bloques para evitar duplicar libros grandes como una sola cadena base64. Requiere instalar la APK 1.1.1 (versionCode 14).
- PDF usa el [build de compatibilidad oficial de Mozilla](https://github.com/mozilla/pdf.js/wiki/Frequently-Asked-Questions) en el lector y su worker: evita quedarse en «Abriendo libro…» cuando el WebView Android no tiene APIs recientes como `Promise.try`.
- Registro de tipos MIME y extensiones según las [reglas de intents de Android](https://developer.android.com/training/basics/intents/filters).

### Actualización web · 1.6.12

- Al salir del lector, la página actual se aleja en el modelo 3D, recibe el marcapáginas, se cierra la portada y el libro vuelve a su hueco mediante la escena de la estantería. La página y la portada permanecen visibles durante el cambio entre lector y modelo.
- La apertura retira primero el marcapáginas de la página guardada y después acerca la página al lector. El cierre conserva la posición actual, incluida la primera página y la primera salida tras importar un libro.
- Las dos caras del libro abierto se encuadran dentro de la pantalla del móvil antes del zoom, con un desplazamiento y escala continuos durante la bisagra.
- La secuencia admite PDF, EPUB, movimiento reducido y cancelación al girar el móvil, con una alternativa para dispositivos sin WebGL.

### Actualización web · 1.6.11

- El toque largo sobre macetas y hojas no activa la selección de texto ni el menú nativo del móvil. Los objetos de la estantería conservan su arrastre 3D.
- La protección se limita a la estantería: el texto del lector y los campos de edición siguen siendo seleccionables.

### Actualización web · 1.6.10

- Suelo físico invisible: la papelera sigue apoyada junto a la base del mueble sin mostrar una plataforma de madera.
- Papelera con mayor diámetro y altura, conservando su posición real durante el giro de cámara y la animación de retirada.
- Vista isométrica encuadrada por ancho y altura para mostrar toda la estantería sin scroll. La vista frontal conserva el desplazamiento por baldas.
- Los libros pequeños en el encuadre general usan menos geometría y texturas, conservando su volumen y lomo curvo; recuperan el detalle al sacarlos.
- Actualización web compatible con la APK actual; no requiere reinstalar Android.

### Actualización web · 1.6.9

- Las plantas antiguas se convierten al catálogo 3D conservando sus posiciones, tamaños y macetas elegidas.
- Eliminadas las fotos planas y el atlas fotográfico antiguo del renderizado de plantas. Las hojas usan geometría con volumen y texturas procedimentales opacas.
- La migración se guarda al abrir la biblioteca y respeta las plantas retiradas; no repone decoraciones eliminadas.

### Actualización web · 1.6.8

- Corregido el arrastre táctil de plantas cogidas por las hojas: el gesto permanece activo al mover el dedo y al bajar por las baldas hasta la papelera.
- La papelera comprueba su posición actual al soltar, incluso si el último cambio de scroll todavía no se ha dibujado.
- Pruebas con gestos táctiles reales desde el follaje hasta el suelo, además de la retirada y persistencia de plantas.

### Actualización web · 1.6.7

- Papelera apoyada en el suelo junto a la base de la estantería, con posición y tamaño fijos dentro de la escena 3D.
- La papelera entra y sale del encuadre con el giro de la vista; desaparece el efecto de aparición por aumento de escala.
- En bibliotecas largas, la papelera permanece en el suelo al pie del mueble y se alcanza bajando por las baldas.
- Corregido el scroll fuera del mueble al mantener un libro arrastrado en el borde inferior de la pantalla.

### Actualización web · 1.6.6

- Las baldas recuperan todo el ancho disponible, sin reservar una franja permanente para la papelera.
- La papelera aparece sólo en la vista isométrica, junto al mueble girado, y sigue accesible al desplazarse por una estantería larga.
- El cambio de vista conserva la colocación de libros y plantas, el catálogo lateral y las animaciones 3D de retirada.

### Actualización web · 1.6.5

- Ocho plantas modeladas a partir de referencias de IKEA: SANSEVIERIA, MONSTERA DELICIOSA, CHAMAEDOREA ELEGANS, NEPHROLEPIS, HEDERA HELIX, ZAMIOCULCAS, SUCCULENT y FEJKA. Hojas curvas, tallos, nervaduras y detalles propios de cada especie.
- Cuatro macetas intercambiables: MUSKOT, MUSKOTBLOMMA con plato, ÅKERBÄR galvanizada y GRADVIS. Cerámica, terracota y metal comparten la iluminación de la estantería.
- Un pequeño catálogo 3D está sujeto al lateral derecho del mueble y aparece en vista isométrica. Ábrelo para elegir una planta y una maceta en un manual ilustrado con estética IKEA.
- Mantén pulsada una planta y arrástrala hasta la papelera para retirarla con la misma animación 3D que los libros. Las plantas elegidas, las macetas y sus posiciones se guardan en ese dispositivo; una colección vacía permanece vacía al reiniciar.
- Modelos limitados en geometría y dibujados bajo demanda dentro de la escena compartida. Actualización web compatible con la APK actual; no requiere reinstalar Android.

### Actualización web · 1.6.4

- Lector con cabecera y barra inferior de 48 px, controles táctiles de 44 px y progreso compacto. El modo de pantalla completa oculta ambas barras y se desactiva tocando el centro de la página.
- EPUB aprovecha la altura disponible con márgenes verticales de 12 px. PDF se adapta al ancho real, incluso en móviles estrechos; sus modos de texto y original se reajustan al girar o mostrar controles.
- Tema AMOLED con fondo negro puro y texto gris claro (#c6c6c6), guardado entre sesiones y aplicado al documento y sus controles.
- Paneles ajustados al espacio visible en horizontal y sobre el teclado. El reproductor de voz y el acceso para volver a la posición anterior reservan su altura real sin tapar el texto.
- El visor de cómics y páginas fijas espera a que termine de cargar la nueva página antes de recalcular su tamaño, evitando errores durante los cambios de capítulo o de espacio disponible.
- Actualización web compatible con la APK actual; no requiere reinstalar Android.

### Actualización web · 1.6.3

- Papelera 3D a la derecha del mueble, accesible con scroll y en vista isométrica. Mantén pulsado un libro y arrástralo hasta ella: abre la tapa, recibe el libro y se cierra.
- Retirar un libro elimina el registro, el archivo guardado y la portada de la app. El original de Drive o del dispositivo se conserva; la sincronización automática respeta la retirada.
- Puedes volver a añadirlo desde el selector de archivos o la lista de Drive; al recuperarlo de Drive se carga su página guardada y la personalización antes de abrirlo. En teclado, Supr sobre un libro realiza la misma retirada.
- Actualización web compatible con la APK actual; no requiere reinstalar Android.

### Actualización web · 1.6.2

- Marcapáginas de tela con volumen, más ancho y alto, y las mismas proporciones en la balda y al sacar el libro. Se retira hacia arriba al acercar la página.
- Apertura con bisagra en el borde de la portada. La página que aparece en el modelo es la última página PDF o el texto visible del CFI guardado en EPUB, con los ajustes del lector aplicados.
- El zoom utiliza esa misma página 3D hasta alinearla con el lector; los controles aparecen después. Se reserva su espacio para evitar que EPUB cambie de página al mostrarlos.
- Actualización web compatible con la APK actual; no requiere reinstalar Android.

### Actualización web · 1.6.1

- Plantas con hojas curvas texturizadas, tallos, nervaduras y macetas torneadas; modelos distintos por especie. Atlas botánico propio de alta resolución, con transparencia conservada y optimizado en WebP.
- Estantería con cantos biselados, frentes perfilados, paneles y juntas reales, vetas a escala física y relieve fino de la madera. Sombras suaves de los objetos sobre las baldas mediante una luz compartida y limitada al área visible.
- Renderizado bajo demanda y un solo mapa de sombras de 1024 px; la escena deja de renderizar cuando termina el movimiento.

### Actualización web · 1.6.0

- Mantén pulsado cualquier libro o planta para sacarlo y colocarlo en otro punto o balda. Se conservan los huecos que dejes; los vecinos se apartan durante el arrastre y el objeto se inserta en 3D al soltar, también en vista isométrica.
- La posición de los libros se guarda con su estado y se sincroniza con Drive. La posición de las plantas se conserva en ese dispositivo. En teclado, Mayús y las flechas mueven el objeto horizontalmente o entre baldas.
- Las actualizaciones de biblioteca, portadas y fuentes esperan a que termine el arrastre. La devolución del libro utiliza la profundidad de la estantería para que los vecinos lo oculten correctamente durante la inserción.

### Actualización web · 1.1.3

- Acabados dorado y plata rehechos como foil satinado: bandas de reflejo amplias y suaves, gradación metálica controlada y menos brillo duro. El material y la luz siguen siendo los mismos en la balda, el editor y las animaciones.
- Ajustes del metal aplicados también a los remates curvos del lomo; la vista de prueba cubre letras y encuadernación en ambos acabados.
- Actualización web compatible con la APK 1.1.0; no requiere reinstalar Android.

### Actualización web · 1.1.2

- Interfaz del lector reorganizada en tres accesos directos: Texto, Contenido y Audio. Cada uno abre una hoja sencilla; las tarjetas y formularios anidados se sustituyen por filas, listas y controles sin fondos añadidos.
- Tipografía con botones A−/A+, temas en muestras circulares y espaciado avanzado desplegable. Cabecera con el título del libro y controles que siguen los colores del papel, también en Noche.
- Navegación por página/progreso, índice, marcadores y posiciones recientes. El marcador de la página actual se añade o quita con un toque.
- Reproductor de voz compacto al cerrar sus ajustes, con pausa, continuación y parada junto al libro. El campo de navegación se mantiene sobre el teclado móvil.
- Disponible también en la APK 1.1.0 al cargar la web actualizada; no requiere reinstalación.

### Actualización web · 1.1.1

- Letras del lomo a 2048 px, filtrado anisotrópico y vistas de alta densidad. Su proporción depende del grosor del libro; los títulos largos reducen su tamaño o terminan en puntos suspensivos, sin aplastar las letras.
- Editor en una sola hoja, con color independiente para el lomo y las letras, contraste automático y acabados dorado y plata. Materiales PBR con un entorno de reflexión compartido por estantería, edición y animaciones.
- Interruptor de texto grabado: geometría hundida y mapa de relieve fino sobre el lomo curvo. Las actualizaciones se agrupan mientras se escribe para evitar reconstrucciones por cada pulsación.
- Tres propuestas cromáticas distintas inspiradas en la portada; las portadas neutras incluyen una alternativa cálida y otra verde. Los colores, acabados, grabado y tipografía se sincronizan junto al estado del libro en Drive.
- Actualización web compatible con la APK 1.1.0; no requiere reinstalar Android.

### Actualización web y Android · 1.1.0

- Madera de nogal texturizada, profundidad y sombras de contacto; plantas fotográficas propias en cerámica y terracota. Recursos optimizados en `src/assets/library/`, con los prompts de creación en `docs/library-assets.json` y `docs/succulent-asset.txt`.
- Lector con temas Papel, Sepia, Noche y Salvia; fuentes, tamaño, interlineado, márgenes, alineación y desplazamiento continuo para EPUB. Los PDF añaden zoom y un modo de texto adaptable para personalizar su texto extraíble.
- Navegación por porcentaje, página PDF e índice de capítulos. Los marcadores, la última página y las posiciones anteriores a un salto se guardan en el dispositivo y se sincronizan con el progreso en Drive. El botón «Volver a…» recupera el punto anterior incluso después de cerrar el libro.
- Lectura en voz alta con pausa, continuación, selección de voz natural, velocidad y temporizador; avance automático sincronizado con los fragmentos de audio. Se descargan las voces naturales del catálogo una vez y se conservan sus recursos para usarlas sin conexión. Los documentos escaneados sin texto necesitan OCR; la función no genera archivos de audiolibro.

### Actualización web · 1.0.27

- El editor del lomo permanece abierto al aparecer o desaparecer el teclado del móvil y desplaza el campo activo para que puedas ver lo que escribes.

### Actualización web · 1.0.26

- El modelo conserva el mismo brillo al salir de la estantería, también con el tema oscuro.
- El editor sitúa el lomo en el centro del espacio disponible y usa una hoja inferior más sobria, con los controles y colores integrados en el estilo de la app.

### Actualización web · 1.0.25

- Al editar un libro en el móvil, el editor gira y muestra el lomo curvo en 3D, y actualiza su textura ligera sin reconstruir el modelo entero al tocar cada control.
- El modelo completo y el lomo de la estantería solo se actualizan al terminar de editar; la portada queda fuera de la vista mientras se personaliza el lomo.

### Actualización web · 1.0.24

- El botón «Editar» de cada libro reúne el color, la familia y el tamaño de letra y el texto del lomo; los cambios se conservan al volver a abrir la app.
- «Organizar» activa el arrastre de libros o el reordenado con flechas. La estantería anima cada movimiento en 3D y guarda el orden para próximas visitas.

### Actualización web · 1.0.23

- Antes de leer un libro puedes elegir el color del lomo entre tres tonos de su portada o definir uno propio; la elección queda guardada para las siguientes visitas.

### Actualización web · 1.0.22

- Los títulos importados desde archivos y Drive sustituyen guiones bajos, recuperan mayúsculas legibles, eliminan extensiones y colas truncadas, y conservan el título principal cuando hay subtítulos largos.

### Actualización web · 1.0.21

- La estantería guarda en IndexedDB el análisis de color, tipografía y proporción de cada portada. En un inicio en frío, prepara los lomos antes de mostrarlos para evitar que cambien de aspecto después de abrir la app.

### Actualización web · 1.0.20

- La portada del modelo 3D adopta la proporción real de su imagen, también en la estantería, la animación de apertura y el regreso al hueco. La imagen y la tipografía de la cubierta conservan sus proporciones.

### Actualización web · 1.0.19

- Cada lomo toma el color dominante de la portada, ajusta automáticamente el contraste y reutiliza ese acabado en el modelo 3D y la animación de apertura.
- Si la portada es una imagen, compara los trazos del título con las familias tipográficas de la app y elige la más parecida; si no puede leerlo, ajusta la elección al aspecto general de la portada.

### Actualización web · 1.0.18

- La importación en Android espera a que Google Drive confirme la subida y muestra una pantalla de carga con el nombre del libro; si hace falta, abre el acceso a Google antes de subirlo.
- Al terminar la subida, el libro queda vinculado a Drive y aparece en la estantería al volver desde el lector.

### Actualización web · 1.0.17

- Al volver del lector, el modelo 3D empieza en el primer fotograma de la estantería. Las actualizaciones de biblioteca completadas mientras el home está oculto conservan el lomo como destino hasta que termina el regreso.

### Actualización web · 1.0.16

- Baldas de roble con veta fina, sombras de apoyo, macetas de cerámica y recuentos de libros.
- Modelo compartido entre balda y portada: lomo elíptico continuo, tapas biseladas, bisagras de tela y cantos de papel estratificados.
- Giro sin rebotes, zoom de portada y aparición del lector ya preparado debajo de la transición. La portada sigue esperando un segundo toque para abrir el documento.
- Botones, radios, iconos y colores de superficie acordes con Notes; modo oscuro, teclado, movimiento reducido y composición horizontal en móviles.
- Regreso animado desde el lector hasta el hueco original, incluso si la balda se redibuja durante el cierre. Las portadas PDF se generan a mayor resolución, las texturas 3D usan el doble de píxeles y las miniaturas antiguas se regeneran al volver a abrir el libro.
- Drive sincroniza libros y posiciones de lectura al iniciar sesión, al volver a abrir la app y al recuperar la conexión. Los avances se guardan en una carpeta de estado de Inhouse Read y se conservan si llega una subida anterior más tarde.
- Los libros antiguos que aún tengan copia en la carpeta local autorizada se recuperan automáticamente antes de subirlos a Drive.

Esta actualización se entrega desde la web al abrir la app Android. La APK sigue siendo la **1.0.14**, con su cargador remoto; no se modifica el manifiesto Android para anunciar una APK inexistente.

## Formatos soportados — con honestidad

| Formato | Motor | Estado |
|---|---|---|
| PDF | [PDF.js](https://github.com/mozilla/pdf.js) (`pdfjs-dist`) | Sólido. Render por página a canvas, texto seleccionable, zoom. |
| EPUB | [foliate-js](https://github.com/johnfactotum/foliate-js) | Sólido. Paginación vía columnas CSS nativas. |
| MOBI / AZW3 | foliate-js (parser interno) | **Funcional para archivos sin DRM, no "production-grade" al nivel de PDF/EPUB.** foliate-js es la única librería JS mantenida con soporte MOBI client-side puro en 2026; su propio autor advierte que la API es inestable y que el rendimiento en KF8 comprimido (HUFF/CDIC) puede ser pobre. Pruébalo con tus propios archivos antes de confiar en él para una biblioteca grande. |
| MOBI/AZW con DRM de Amazon | — | **No soportado, y no lo estará.** Es una limitación criptográfica de Amazon (claves ligadas al dispositivo/cuenta), no algo que un lector cliente pueda resolver sin infringir el DRM. Usa un archivo DRM-free (exportado por ti mismo o convertido con Calibre). |
| FB2, CBZ | foliate-js | Funcional, soporte de bonus vía el mismo motor que EPUB/MOBI. |

## Arquitectura

HTML/CSS/JS vanilla (ES modules) + [Vite](https://vitejs.dev) solo como bundler/dev-server — sin framework de UI, siguiendo el mismo criterio que inhouse notes. Sin backend propio: todo corre en el navegador.

El procesamiento de fuentes y color dominante de portada, filas y columnas PDF,
clasificación multicolor del relieve, cinco operaciones de mapas, colocación
durante arrastres prolongados y las mallas del marcapáginas, lomo curvo y páginas usan un núcleo Rust
compilado a WebAssembly. La migración completa
de la aplicación sigue pendiente; [alcance y comprobaciones](docs/rust-migration.md).

```
src/
  css/            tokens.css (paleta/tipografía heredadas de Inhouse), base.css, app.css, bookshelf.css
  js/
    app.js                    orquestación: pantallas, biblioteca, Drive
    format-detect.js          detección de formato por firma de bytes + extensión
    library-store.js          recientes/progreso en IndexedDB
    drive-client.js           Google Drive (OAuth vía Google Identity Services + Drive API v3)
    gestures.js               swipe/tap/doble-tap compartido por los lectores
    bookshelf.js              home screen: estantería animada (ver HANDOFF-BOOKSHELF.md)
    bookshelf-layout.js        empaquetado determinista de lomos/plantas en baldas
    plants.js                 ilustraciones SVG de las plantas
    readers/
      pdf-reader.js            wrapper de PDF.js
      foliate-reader.js        wrapper de foliate-js (EPUB/MOBI/AZW3/FB2/CBZ)
      reader-controller.js     enruta al motor correcto según el formato
demo/bookshelf.html           banco de pruebas aislado del home screen (npm run dev)
tests/unit/                   Vitest — parsing de formatos, estado de biblioteca, layout
tests/e2e/                    Playwright — flujo real: abrir un PDF, navegar, volver
android/                      wrapper WebView (ver sección Android)
.github/workflows/            CI (tests) + deploy a GitHub Pages
```

## Desarrollo local

Requiere Node.js, Python 3 disponible como `python` y Rust instalado con `rustup`. `rust-toolchain.toml` fija el
compilador y el destino WASM. Los comandos de desarrollo, build y pruebas unitarias
compilan el núcleo automáticamente. Puede indicarse otro ejecutable mediante
`CARGO` y otro directorio de compilación mediante `CARGO_TARGET_DIR`.

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # genera dist/
npm run preview      # sirve dist/ para probar el build de producción
```

## Tests

```bash
npm run test:unit    # Vitest — rápidos, sin navegador real
npm run test:e2e     # Playwright — build de producción + Chromium real
npm test             # ambos
```

## Carpeta local persistente

Los bytes originales de cada libro importado se guardan en IndexedDB antes de dar la importación por terminada. No hace falta elegir una carpeta ni conectar Google. Los libros antiguos con una copia en una carpeta local autorizada se recuperan desde allí; cuando no existe ninguna copia accesible, deben importarse de nuevo. Al conectar Drive, los libros descubiertos descargan su copia local en segundo plano. El progreso se guarda primero en este dispositivo.

**Limitación real**: `showDirectoryPicker` solo está disponible en navegadores Chromium de escritorio. En móvil, Safari y el APK, la copia de IndexedDB permite reabrir el libro mientras el almacenamiento del navegador no se borre y haya cuota suficiente.

## Google Drive

La versión web utiliza Google Identity Services con el mismo cliente web de Inhouse Notes. A partir del APK v1.0.13, Android usa el mismo flujo de Notes: Custom Tab, código de autorización con PKCE, callback nativo y renovación de sesión. El cliente OAuth Android de Read debe estar registrado en el proyecto Google `inhouse-notes` para el paquete `com.inhousesoftware.read` y el SHA-1 del certificado de firma. Cada app conserva su propia sesión.

Desde 1.7.127, conectar Google inicia la copia automática de los originales locales a `inhouse read`. Las portadas, el progreso, la personalización, el orden de los libros, las plantas, las lámparas y las preferencias se guardan en `.inhouse-read-state`. Otro dispositivo con la misma cuenta restaura la biblioteca y descarga sus originales para abrirlos también sin conexión. Para migrar libros antiguos que nunca se subieron, abre primero la versión actualizada en el dispositivo que conserva sus archivos y espera a «Biblioteca y estantería guardadas en Google Drive». Sin cuenta conectada se sigue trabajando localmente. La foto de la cuenta aparece arriba a la derecha y su menú permite sincronizar, cambiar el tema y cerrar sesión.

## Despliegue (GitHub Pages)

La configuración Android incluye **Enable custom URI scheme** en las opciones avanzadas del cliente de Read. El 2026-09-28 se corrigió este ajuste, que provocaba `invalid_request` incluso con el paquete y certificado correctos. Ver [configuración y comprobaciones OAuth](android/README.md#google-drive-en-android). La versión 1.0.14 también recupera el callback tras recargar Android y corrige la foto oculta por la inicial en el menú de cuenta.

Igual que inhouse notes: build de Vite, publicado a la rama `gh-pages` vía `peaceiris/actions-gh-pages`, sirviendo la rama directamente desde Settings → Pages (no el deployment nativo de Actions, que en el repo hermano dio timeouts). Se dispara en cada push a `main` — ver `.github/workflows/deploy-pages.yml`.

## Android

App-shell WebView (Capacitor) que apunta a la URL en vivo de GitHub Pages, con el mismo pipeline de firma automatizado que Inhouse Notes (`.github/workflows/build-android.yml`, disparo manual desde la pestaña Actions). **Descarga**: https://miguelcoxcaballero.github.io/inhouse-read/download-android.html — página real del sitio que consulta en vivo el último release (no un link fijo que se desactualiza). Detalles en `android/README.md`.

## Inhouse services updater

Android usa el [actualizador común](https://github.com/miguelcoxcaballero/inhouse-services-updater). En los ajustes de actualizaciones puedes elegir **A: cambios recientes; B: versiones revisadas** y comprobar manualmente. El aviso es opcional y «Recordármelo más tarde» lo aplaza 14 días. B solo se publica por petición expresa. A incluye todas las versiones A y B y ofrece la de mayor `versionCode`; B recibe solo versiones B. [Reglas de publicación y sincronización](UPDATER.md).

La integración se publica en **Android 1.1.11 · A** y web **1.7.123**, conservando las mejoras de lectura incorporadas en paralelo. [APK firmado](https://github.com/miguelcoxcaballero/inhouse-read/releases/download/android-v1.1.11/inhouse-read-release-v1.1.11.apk) · [Pruebas de Android 15](https://github.com/miguelcoxcaballero/inhouse-read/actions/runs/38152535152).
