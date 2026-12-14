# Evaluación reproducible de Inhouse Read

La matriz y los criterios se fijan antes de medir en [quality-tracking.md](quality-tracking.md) y [quality-evaluators.mjs](../scripts/quality-evaluators.mjs). Ejecutar con Node 22 desde la raíz.

```sh
node --test scripts/quality-evaluators.test.mjs
node scripts/quality-report.mjs --plan > plan.json
node scripts/quality-report.mjs plan.json
node scripts/quality-report.mjs plan.json --details
```

El plan vacío arroja diez NV y código de salida 1. El comprobador devuelve cero únicamente con aprobación completa. Las pruebas de frontera usan datos artificiales en memoria y se ejecutan por separado. No son resultados del producto.

## Recogida

1. Fijar antes de las pruebas los SHA completos en minúsculas de `commit` y `baseline`. Mantener los campos `area`, `profile`, `name` y `run` de todas las filas generadas. Repetir ambos SHA en cada fila para detectar mezclas.
2. Medir cinco parejas por escenario y perfil, alternando el orden en el mismo dispositivo. Los casos de integración continua se ejecutan una vez y deben incluir los reintentos. Conservar los fallos. Cada perfil mantiene un `deviceId` seudónimo fijo. `web-4x` corresponde a CPU limitada en un equipo real. Los tiempos de navegador simulados no sirven de evidencia de presentación.
3. Un revisor distinto del autor de la mejora debe revisar los originales, las condiciones, la calibración y los resultados. En cada fila registrar `reviewer`, `deviceId`, `loss`, `corruption`, `severeHang` y `criticalRegression`. Estos cuatro indicadores son booleanos obligatorios. Conservar sólo datos de prueba sin cuentas ni documentos personales.
4. Guardar al lado de plan.json la carpeta `evidence/`. Nombrar cada archivo por su SHA-256, sin extensión, y consignar ese valor hexadecimal en `evidenceSha256`. Puede ser un archivo con varias trazas y su manifiesto. No reutilizar la misma evidencia entre repeticiones del mismo caso. El informe comprueba el contenido por hash en flujo, sin cargar vídeos enteros en memoria.
5. Completar los campos de cada evaluador según sus nombres y unidades en el código. Para la captura física indicar `physical: true` y `simulated: false`. En fluidez registrar la presentación del compositor a 120 Hz, los cuadros presentados, perdidos y dentro de presupuesto y las tareas largas. En latencia adjuntar al menos 100 pares por repetición y sus diferencias en ms en `inputToPresentMs`. Para energía medir 20 minutos por condición, documentar el margen absoluto en julios y contar los despertares periódicos propios. Para memoria usar las mismas unidades PSS en toda la pareja. Las listas de comprobación visual y funcional requieren revisión de cada criterio.

El hash comprueba integridad. La autenticidad de los dispositivos, la independencia de la revisión y la correspondencia de las observaciones con las trazas se verifican durante la revisión humana. No se deducen de un hash o una declaración de hardware. Si falta esa revisión, dejar la fila incompleta.

## Interpretación

Cada dimensión toma el peor porcentaje de conformidad entre sus combinaciones de caso y perfil. Un fallo en cinco repeticiones deja esa combinación en 80. Se exige 95 por área y 97 de media sin redondeo. Un dato ausente, un hash inválido o una clave repetida invalida la puntuación afectada. Una fila ajena a la matriz, un fallo de fluidez o un incidente crítico impiden aprobar. La validación del evaluador en CI no certifica la aplicación.
