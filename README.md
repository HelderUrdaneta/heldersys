# Helder Suministros y Soluciones — Prototipo Técnico

## Descripción general

Este repositorio contiene el prototipo funcional del sistema web **Helder Suministros y Soluciones**, orientado a operaciones comerciales, inventario, ventas, clientes, constancias, configuración administrativa y productividad.

El estado actual del proyecto corresponde a un **frontend prototipo de alta fidelidad**, desarrollado principalmente como una aplicación monolítica en HTML, CSS y JavaScript del lado del cliente, sin backend ni base de datos conectada todavía.

## Objetivo del prototipo

Validar y refinar:

- flujo de navegación entre módulos,
- estructura de formularios,
- experiencia de usuario,
- reglas operativas básicas,
- integridad del DOM,
- necesidades de persistencia y futura normalización de datos.

## Estado actual del proyecto

### Implementado en el prototipo

- Navegación lateral por módulos y submódulos.
- Dashboard principal con atajos personalizables.
- Gestión visual de usuarios.
- Gestión visual de clientes.
- Registro de productos y servicios.
- Registro de factura de compra con múltiples ítems.
- Nota de entrega / presupuesto.
- Generación visual de factura.
- Consulta de documentos.
- Cuentas por cobrar.
- Generación de constancias:
  - consejo comunal,
  - comerciales,
  - personales.
- Configuración de constancias.
- Configuración global de monedas y tasas.
- Gestor de tareas tipo Kanban.
- Módulo visual de finanzas.

### Implementado recientemente

- Corrección de integridad de formularios (`id` duplicados y `label for` inválidos).
- Null-safety en varios listeners y referencias DOM críticas.
- Lógica de reimpresión de documentos de ventas.
- Registro rápido de proveedor desde factura de compra.
- Soporte para código de barras en factura de compra.
- Estandarización de precios visibles en **USD** con ayudas visuales en **Bs.** y **COP**.
- Configuración persistente de tasas con `localStorage`.
- Dashboard con **atajos personalizables por usuario**.

### No implementado todavía

- Backend real.
- API.
- Persistencia en base de datos relacional.
- autenticación segura real,
- hash de contraseñas real,
- control de permisos desde servidor,
- generación PDF final en producción,
- exportación real a Excel/PDF,
- auditoría persistente,
- sincronización multiusuario.

## Estructura del repositorio

```text
heldersys2/
├── README.md
├── Requerimientos.txt
├── Errores.txt
├── index.html
├── style.css
├── js/
│   └── script.js
├── images/
├── frontend/
│   ├── README.md
│   ├── package.json
│   ├── public/
│   └── src/
│       ├── App.js
│       ├── App.css
│       ├── index.js
│       ├── index.css
│       ├── components/
│       └── pages/
```

## Arquitectura actual

## Frontend principal

La aplicación operativa actual vive en estos archivos:

- `index.html`: contiene la estructura principal del prototipo y la mayoría de páginas/módulos.
- `style.css`: contiene estilos globales del sistema.
- `js/script.js`: contiene la lógica de navegación, eventos, datos simulados y utilidades.

Se trata de una arquitectura **monolítica orientada a prototipo**, donde múltiples vistas conviven en un único documento HTML y se muestran/ocultan dinámicamente mediante JavaScript.

## Frontend React paralelo

La carpeta `frontend/` contiene una estructura inicial de proyecto React, con componentes y páginas, pero en el estado actual del repositorio:

- `frontend/package.json` está vacío,
- `frontend/README.md` está vacío,
- no representa todavía la aplicación principal usada por el prototipo en producción local.

Por tanto, el **frontend activo real** es el basado en `index.html` + `style.css` + `js/script.js`.

## Tecnologías y dependencias

### Base del prototipo

- HTML5
- CSS3
- JavaScript vanilla

### Librerías cargadas por CDN

- **Bootstrap 5.3.0**
- **Font Awesome 6.4.0**
- **SweetAlert2 11.7.32**

## Patrón de funcionamiento de UI

La navegación se basa en elementos con atributo `data-page`, por ejemplo:

- `dashboard`
- `factura_compra`
- `registrar_producto`
- `servicio`
- `inventario`
- `pedido_proveedor`
- `nota_entrega`
- `factura`
- `consulta_documentos`
- `cuentas_cobrar`
- `clientes`
- `constancia_comunal`
- `constancia_comercial`
- `constancia_personal`
- `configuracion_constancias`
- `tareas`
- `datos_negocio`
- `usuarios`
- `monedas`
- `reportes`
- `finanzas`

Cada vista se representa como un contenedor con id tipo:

- `dashboard-page`
- `inventario-page`
- `clientes-page`
- etc.

La función global de navegación en `js/script.js` se encarga de:

- ocultar todas las páginas,
- mostrar la página objetivo,
- actualizar el estado activo del menú,
- manejar submenús,
- cerrar sidebar en móvil.

## Gestión de datos en el prototipo

Actualmente, la información se mantiene principalmente en memoria mediante arreglos JavaScript.

### Arreglos relevantes identificados

- `inventarioEjemploOriginal`
- `clientesEjemploOriginal`
- `productosFacturaCompra`
- `productosFacturaVenta`
- `productosNotaEntrega`
- `productosPedido`
- `usuarios`
- `proveedores`
- `proveedoresFacturaCompra`

### Persistencia local utilizada

Se usa `localStorage` para guardar:

- `tasaUsdBs`
- `tasaUsdCop`
- preferencias de atajos del dashboard por usuario (`heldersys.shortcuts.v1`)

## Módulos funcionales del prototipo

### 1. Dashboard

Incluye:

- mensaje de bienvenida,
- resumen del día,
- actividades recientes,
- atajos personalizables.

Los atajos:

- se generan dinámicamente desde `roleShortcuts`,
- se filtran por rol,
- se guardan por usuario en `localStorage`,
- redirigen al módulo configurado mediante `data-page`.

### 2. Inventario

Submódulos detectados:

- registrar factura de compra,
- registrar producto,
- registrar servicio,
- consultar/modificar inventario,
- pedido a proveedor.

#### Reglas operativas visibles

- generación de código por departamento,
- carga de múltiples productos por factura de compra,
- manejo de impuesto de compra y venta,
- soporte de código de barras,
- diferentes precios de venta:
  - detal,
  - mayor,
  - mayor-mayor.

### 3. Ventas

Submódulos detectados:

- nota de entrega / presupuesto,
- factura,
- consulta de documentos,
- cuentas por cobrar.

#### Capacidades del prototipo

- agregar productos a documentos de venta,
- cálculo visual de subtotales e IVA,
- consulta de documentos por fecha y tipo,
- gestión visual de cuentas por cobrar,
- seguimiento de cobro.

### 4. Clientes

Incluye:

- listado de clientes,
- búsqueda por cédula y nombre,
- modal único para registrar cliente,
- edición y eliminación visual.

### 5. Constancias

Módulos identificados:

- `constancia_comunal`
- `constancia_comercial`
- `constancia_personal`
- `configuracion_constancias`

#### Capacidades del prototipo

- selección de tipo de constancia,
- campos dinámicos según tipo,
- carga de datos de cliente,
- configuración de comercios y consejos comunales,
- gestión de firmantes.

### 6. Configuración

Incluye:

- datos del negocio,
- gestión de usuarios,
- monedas y tasas,
- reportes,
- finanzas.

### 7. Productividad

Incluye un tablero Kanban para tareas con estados mínimos:

- pendiente,
- en progreso,
- completada.

## Roles y permisos simulados

En el prototipo se identifican roles como:

- `administrador`
- `vendedor`
- `cajero`
- `auditor`

### Observaciones

- El control de roles es visual y de interfaz.
- No existe validación de seguridad real en backend.
- Las contraseñas actuales en `js/script.js` son de demostración y no deben considerarse seguras.

## Multi-moneda

El prototipo usa una moneda base operativa en **USD** y genera equivalencias visuales en:

- **Bolívares (Bs.)**
- **Pesos colombianos (COP)**

### Variables principales

- `tasaUsdBs`
- `tasaUsdCop`

### Funciones relacionadas

- `cargarTasas()`
- `guardarTasas()`
- `actualizarEtiquetasTasas()`
- `refrescarPreciosFormularios()`
- `refrescarPreciosInventario()`
- `actualizarHintMoneda()`

## Patrones técnicos importantes

### Utilidades defensivas

Se usan helpers para reducir fallos por referencias DOM inexistentes:

- `setValueIfExists(id, value)`
- `setTextIfExists(id, value)`

### Navegación centralizada

La función `navigateToPage` administra el cambio entre módulos visibles.

### Render dinámico

Se renderizan dinámicamente varios bloques:

- atajos del dashboard,
- tablas de clientes,
- productos de compra,
- productos de venta,
- productos de pedido,
- datos dinámicos de constancias,
- tablas de cuentas por cobrar,
- tareas del kanban.

### Retroalimentación al usuario

La interacción de confirmación, éxito, advertencia y error usa principalmente **SweetAlert2**.

## Hallazgos técnicos relevantes

### Fortalezas del prototipo

- Cobertura funcional amplia.
- Flujo operativo bien representado para validación de negocio.
- Navegación simple y rápida.
- Prototipo útil para extracción de entidades y reglas.
- Manejo razonable de formularios complejos.

### Deuda técnica actual

- Vista monolítica difícil de escalar.
- Lógica extensa en un solo archivo JavaScript.
- Ausencia de separación formal por capas.
- Persistencia temporal/in-memory.
- Dependencia fuerte del DOM global.
- Módulos parcialmente acoplados.
- Existe código demo/comentado que deberá limpiarse en fase productiva.

## Integridad del frontend

Durante la revisión del prototipo se validó y corrigió:

- unicidad de `id` en formularios,
- correspondencia correcta de `label for`,
- algunos listeners con referencias inseguras,
- conflictos por nombres legacy de elementos,
- consistencia de lógica para atajos del dashboard.

## Actualización de pedidos a proveedor

En una base de datos existente, después de crear las tablas de pedidos con
`database/migrations/20261224_pedidos_proveedor.sql`, aplique
`database/migrations/20261225_pedido_presentacion.sql` a la base configurada en
`api/config/config.php`. La migración agrega la presentación sin modificar los
pedidos anteriores; estos se muestran sin presentación especificada.

## Notas de entrega y presupuestos

En una base de datos existente, aplique `database/migrations/20261225_documentos_venta.sql`
antes de emitir estos documentos. La vista previa no los guarda; al pulsar Imprimir
se emiten y las notas descuentan inventario. Cancelar el diálogo de impresión no
anula la emisión. Un intento con resultado incierto puede reintentarse desde la
misma pestaña sin emitir otro documento; también se puede reimprimir el último.

La consulta de documentos de venta lee los registros persistidos y permite filtrar
por tipo y rango de fechas. Sus endpoints requieren el permiso `ventas.ver`:
`GET /documentos-venta` para el listado paginado y
`GET /documentos-venta/{id}` para el detalle, incluida la reimpresión.

## Facturas a crédito

En una base existente, aplique primero `database/migrations/20261225_documentos_venta.sql`
y luego `database/migrations/20261226_facturas_credito.sql`. El correlativo
existente de facturas no se reinicia. Para emitir, seleccione Crédito, un cliente,
artículos del catálogo y una caja, e indique el número de control y el vencimiento.
La emisión descuenta inventario y guarda la tasa USD/Bs usada para imprimir.
La tabla de productos muestra subtotal, IVA y total en USD antes de emitir.
Si el formulario no permite emitir, el mensaje indica los datos que faltan;
la consola del navegador registra las validaciones bajo `[Factura a crédito]`
sin incluir datos del cliente. Active el nivel Depuración/Verbose para ver
también la validación completa y el inicio del envío.

Desde Consultar Documentos se ve el estado de pago y el saldo. Los usuarios con
`ventas.cobrar` pueden registrar abonos en USD desde el detalle; al saldar la
cuenta, la factura pasa a pagada. Si una emisión o abono queda sin confirmación,
reintente la operación en la misma pestaña. La emisión de facturas de contado
sigue siendo un prototipo.

## Cobrar Factura

Aplique `database/migrations/20261226_seguimientos_cobro.sql` después de las
migraciones de facturas. Las migraciones son aditivas y se pueden reejecutar.
Las facturas a crédito aparecen automáticamente en Cobrar Factura, con filtros
por fecha de emisión, cliente/número y estado, además de paginación. Una cuenta
con saldo y vencimiento anterior a hoy se muestra vencida; las pagadas conservan
su historial.

`cxc.ver` permite consultar cuentas, detalle e historial. `cxc.gestionar` permite
registrar abonos en USD y seguimientos con fecha, observaciones y promesa de pago
opcional. Esta promesa no modifica el vencimiento original. No se marca una
factura pagada manualmente: se registra el pago y el saldo determina el estado.
Los abonos usan el mismo flujo de Consultar Documentos, sin duplicar pagos.
Si el resultado de un seguimiento es incierto, reintente en la misma pestaña
antes de registrar otro; el identificador de solicitud evita duplicados.

Las rutas usan el ID del documento de venta:
`GET /cuentas-por-cobrar`, `GET /cuentas-por-cobrar/{id}`,
`POST /cuentas-por-cobrar/{id}/abonos` y
`GET/POST /cuentas-por-cobrar/{id}/seguimientos`.
Pruebas aisladas: `php tests/facturas_credito.php` y
`node tests/facturas_credito_frontend.js`.

## Modelos de cartas de consejos comunales

Los cuatro PDF de modelos en la raíz sirven de referencia para residencia,
soltería, concubinato y aval de bienhechurías/terreno. La impresión usa tamaño
carta, encabezado con los dos logos configurados, municipio, consejo y RIF,
«HACEMOS CONSTAR», cierre fechado y firmas con cédula, cargo y teléfono.
El logo de fondo se imprime centrado como marca de agua tenue. Los logos
antiguos sin posición se asignan en orden; las nuevas cargas conservan su
posición y sustituyen visualmente el logo anterior del mismo tipo.
Si una imagen no carga, se avisa antes de abrir la impresión.
Se conservan la referencia y el pie «Realizado en Helder's».
Los datos variables se destacan en negrita (identificación, nacionalidad,
dirección, antigüedad, fecha, pareja, medidas y linderos). El contenido
guardado sigue siendo texto plano. El bloque de firmas se alinea al fondo
de la carta por encima del pie, sin superponerlo al cuerpo; ambos permanecen
juntos si el contenido necesita otra página.
Con cuatro o cinco voceros se usa una fila de firmas más compacta para
conservar la alineación inferior y la legibilidad.

Los formularios solicitan nacionalidad, confirmación de mayoría de edad,
dirección y antigüedad. La localidad de expedición siempre es Casigua El Cubo
y no es editable. La dirección se carga desde el cliente seleccionado y se
puede corregir para la carta; se agrega al final «Casigua El Cubo, Parroquia
y Municipio Jesús María Semprum del Estado Zulia», sin duplicar ese cierre
si ya está incluido.
Soltería usa los datos de residencia, sin testigos adicionales, y exige que
el estado civil registrado no contradiga la declaración. Concubinato añade
identificación, nacionalidad y mayoría de edad de la pareja; su género para
redacción es opcional. Aval pide área en m², perímetro en m y cuatro linderos.
La constancia abierta conserva su texto libre.

Complete la ubicación y entre uno y cinco voceros del consejo en Configuración
de Constancias antes de emitir. No se copian personas ni medidas de los modelos.
La vista previa sigue siendo un borrador sin consumir correlativo; la generación
persiste el contenido con fecha local y referencia. Pruebas:
`node tests/constancias_comunales.js`.

## Consulta y edición de cartas generadas

Todas las categorías destacan los datos en negrita al imprimir, también después
de editar y al reimprimir cartas antiguas. En textos libres se destacan las
identidades conocidas, documentos, fechas, antigüedades y medidas; para datos
adicionales escritos manualmente use `**dato en negrita**`. Se escapa el HTML
y se conserva el texto guardado sin sustituirlo por una plantilla nueva.

En **Constancias → Consultar Cartas Generadas** se consultan todas las categorías
con filtros de tipo, referencia/cliente/cédula/emisor, fechas de emisión y estado,
con paginación. El detalle muestra el texto guardado y su versión.

- **Editar en formulario** recupera los campos en el formulario comunal, comercial
  o personal. **Guardar cambios** actualiza la misma carta, conservando su
  referencia, tipo, fecha de emisión y usuario emisor original. No consume un
  correlativo. Cada actualización queda en bitácora; una versión desactualizada
  se rechaza para evitar sobrescribir cambios de otro usuario.
- **Reimprimir** solo consulta el registro. Usa la fecha y referencia originales,
  el texto guardado y los datos de personas, emisor, logos y firmantes capturados.
  Si la plantilla cambia posteriormente, se conserva el texto original.
- **Nueva constancia / salir de edición** limpia la edición y permite emitir otra.
  Después de emitir una carta, el formulario permanece asociado a ella para
  evitar emitir otra por pulsar nuevamente el botón de guardar.
- Las cartas anteriores a esta mejora no guardaron sus campos. Se recupera su
  texto en el formulario correspondiente, sin intentar deducir los datos faltantes.
  Las personas y el emisor quedan bloqueados en ese modo; al guardar se captura
  la configuración utilizada. Hasta entonces la reimpresión usa la configuración
  actual del emisor. Las cartas anuladas se consultan pero no se editan ni imprimen.

Consultar y reimprimir requiere `constancias.ver`; editar requiere además
`constancias.emitir`. Se reutilizan los permisos existentes.

Aplicar solo la migración aditiva
`database/migrations/20261226_consulta_constancias.sql` sobre una instalación
existente. Añade campos de formulario/impresión, versión y fecha de actualización,
sin modificar referencias, contenidos ni correlativos históricos.
**No ejecutar `database/01_schema.sql` en la base de uso: es destructivo.**

Pruebas: `php tests/constancias.php`, `node tests/consulta_constancias.js` y
`node tests/constancias_comunales.js`. La prueba de formularios puede generar un
HTML temporal con `node tests/consulta_constancias.js --html <ruta>` para ejecutarlo
en Chrome headless con una API simulada; requiere la aplicación local disponible
para leer los formularios, pero no emite ni actualiza cartas reales.

## Gestión persistente de usuarios

**Configuración → Gestión de Usuarios** consulta, crea, edita, desactiva y reactiva cuentas
reales mediante la API; requiere `config.gestionar`. Los perfiles se cargan de la
tabla de roles. El botón **Actualizar** vuelve a consultar los registros.
Las contraseñas se almacenan con bcrypt: mínimo 8 caracteres, máximo 72 bytes.
Al editar, una contraseña vacía conserva la actual. Cambiar contraseña, perfil
o estado cierra las otras sesiones afectadas. Las respuestas y la bitácora no
incluyen contraseñas ni hashes.

Desactivar conserva la cuenta y su historial. No se puede desactivar ni quitar
el perfil de la propia cuenta Administrador; siempre se conserva al menos un
Administrador activo. La carga de fotos de perfil está deshabilitada hasta
disponer de almacenamiento persistente de imágenes.
En **Acciones**, los usuarios activos muestran **Desactivar** y los inactivos
**Activar**, ambos con confirmación. Reactivar conserva el perfil, la contraseña
y el historial; permite iniciar una nueva sesión sin recuperar las anteriores.
El cambio de estado queda en bitácora y **Editar** está disponible en ambos estados.
Rutas: `GET /usuarios/roles`, `GET/POST /usuarios`,
`PUT/DELETE /usuarios/{id}`, `POST /usuarios/{id}/activar`. Pruebas: `php tests/usuarios.php` (base aislada)
y `node tests/usuarios_frontend.js`.

## Configuración, consultas y finanzas

**Datos del Negocio** carga y guarda RIF, nombre, representante, dirección,
contacto, observaciones y logo mediante API y bitácora. El logo usa el almacenamiento
protegido de imágenes existente (JPEG, PNG, WebP o GIF, hasta 5 MB); no se sobrescriben
los archivos anteriores. **Monedas y Tasas** carga las tasas del servidor, no de
`localStorage`. Actualizar VES/COP crea nuevas vigencias con precisión de microsegundos,
conservando las tasas y snapshots utilizados al emitir documentos.

**Consultas y Reportes** ofrece documentos de ventas y cartas, ventas facturadas,
cobros recibidos, cartera, inventario actual, compras y resumen financiero por cuenta.
Incluye búsqueda, fechas, paginación, detalle de ventas/cartas según permisos,
CSV e impresión/PDF de la consulta completa (máximo 5000 registros; acote filtros
si los excede). Las tarjetas muestran facturación del día, mes y año actuales;
no confunden presupuestos, notas de entrega o cobros con ventas.
Los importes de documentos en USD no se vuelven a multiplicar por una tasa histórica.
La cartera muestra saldo actual de facturas emitidas en el rango, no saldo histórico;
inventario muestra existencias actuales y no admite fechas.

**Finanzas** trabaja en USD y partida doble:

- Facturas: Cuentas por Cobrar contra Ventas e IVA por Pagar.
- Costo de ventas: asiento separado contra Inventario, usando solo movimientos
  y costos guardados; no se estiman costos históricos faltantes.
- Compras: Inventario e IVA crédito fiscal contra Cuentas por Pagar.
  Registrar una compra no registra automáticamente un pago al proveedor.
- Cobros: Caja para efectivo; Banco para tarjeta, pago móvil o transferencia,
  contra Cuentas por Cobrar.
- Las operaciones nuevas se contabilizan dentro de su misma transacción. Una falla
  contable impide confirmar la operación; reintentar no duplica asientos.
- **Sincronizar históricos** incorpora registros existentes en una transacción.
  Vincula asientos históricos compatibles sin cambiar sus líneas, registra costos
  por separado y rechaza conflictos; repetir la sincronización no duplica registros.
- Los manuales requieren dos o más líneas, cuentas activas e igualdad exacta
  entre Debe/Haber, con hasta dos decimales. Se pueden corregir con control de versión
  o anular con auditoría; no se borran físicamente. Los automáticos son de solo lectura.
- El diario incluye líneas, origen, autor y filtros; el mayor muestra saldo inicial,
  movimientos del rango y saldo final por cuenta (positivo deudor, negativo acreedor).
  Las aperturas y otros movimientos no representados por documentos deben registrarse
  manualmente: el saldo contable no se inventa a partir del stock actual.

Permisos: `config.gestionar`, `reportes.ver`, `finanzas.ver` y
`finanzas.gestionar`. Las rutas son `/configuracion/negocio`, `/tasas`,
`/reportes`, `/reportes/resumen`, `/finanzas/cuentas`, `/finanzas/diario`,
`/finanzas/mayor`, `/finanzas/asientos` y `/finanzas/sincronizar`.

En instalaciones existentes aplique únicamente
`database/migrations/20261227_configuracion_finanzas.sql` y luego sincronice como
Administrador. Es aditiva; conserva documentos, correlativos y asientos anteriores.
**No ejecute el esquema destructivo sobre la base en uso.**
Las instalaciones nuevas incluyen las columnas, cuentas y activación en esquema/seed.
Pruebas: `php tests/configuracion_finanzas.php`, `node tests/configuracion_frontend.js`
y `php tests/facturas_credito.php`; las pruebas PHP usan bases aisladas.

## Ejecución local

## Opción simple

Como prototipo estático, puede abrirse directamente con navegador desde `index.html`.

## Opción recomendada en este entorno

Usar XAMPP/Apache sirviendo el proyecto desde:

- `c:\xampp\htdocs\heldersys2`

Y abrir en navegador una ruta similar a:

- `http://localhost/heldersys2/`

## Archivos clave

- `index.html`: vista monolítica principal del sistema.
- `style.css`: estilos globales, layout, dashboard, sidebar, formularios y modal de atajos.
- `js/script.js`: lógica principal del prototipo.
- `Requerimientos.txt`: documento funcional/no funcional base del sistema.
- `Errores.txt`: registro auxiliar/manual si aplica.

## Recomendaciones para siguiente fase

### 1. Separar frontend por módulos

Migrar progresivamente desde la vista monolítica hacia una arquitectura modular por componentes/páginas.

### 2. Definir modelo relacional

A partir del prototipo, las entidades candidatas principales son:

- usuarios
- roles
- permisos
- clientes
- proveedores
- productos
- servicios
- compras
- compra_detalle
- ventas_documentos
- venta_detalle
- cuentas_cobrar
- seguimientos_cobro
- comercios
- consejos_comunales
- firmantes
- constancias
- tareas
- tasas_cambio
- cajas

### 3. Incorporar backend

Sugerido para siguiente fase:

- API REST,
- autenticación segura,
- persistencia relacional,
- auditoría,
- validación de permisos por servidor.

### 4. Mejorar trazabilidad

Agregar:

- logs de acciones,
- correlativos reales,
- estados transaccionales,
- validaciones de negocio centralizadas.

## Limitaciones conocidas

- Los datos no sobreviven a recarga salvo lo almacenado en `localStorage`.
- Los usuarios y contraseñas actuales son de demostración.
- Algunos módulos están más completos visualmente que funcionalmente.
- La carpeta `frontend/` no está lista como aplicación ejecutable independiente.

## Resumen ejecutivo técnico

Este repositorio representa un **prototipo funcional de frontend** útil para:

- validar procesos,
- alinear requerimientos con el negocio,
- detectar entidades del futuro modelo de datos,
- preparar la migración a una solución web con backend y base de datos.

La base operativa real hoy está en:

- `index.html`
- `style.css`
- `js/script.js`

La siguiente etapa natural del proyecto es:

1. estabilizar por completo la lógica frontend,
2. cerrar el mapa de datos,
3. normalizar tablas,
4. diseñar API y backend,
5. migrar gradualmente a una arquitectura mantenible.
