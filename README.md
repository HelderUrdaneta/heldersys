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
