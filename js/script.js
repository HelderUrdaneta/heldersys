
// --- Cargar datos de ejemplo en la tabla de inventario para pruebas ---
function cargarInventarioEjemplo() {
    const tbody = document.getElementById('tbody_inventario');
    if (!tbody) return;
    tbody.innerHTML = '';

    inventarioEjemplo.forEach(item => {
        const tr = document.createElement('tr');
        tr.setAttribute('data-preciousd', item.detal);
        tr.innerHTML = `
            <td>${item.codigo}</td>
            <td><img src="${item.img}" class="product-img" alt="${item.nombre}" style="max-width:48px;max-height:48px;"></td>
            <td>${item.nombre}</td>
            <td>${item.descripcion}</td>
            <td>${item.stock}</td>
            <td>$${item.detal.toFixed(2)}</td>
            <td>
                <button class="btn btn-sm btn-info btn-action" title="Ver Detalle" data-bs-toggle="modal" data-bs-target="#detalleProductoModal" onclick="mostrarDetalleProducto('${item.codigo}')"><i class="fas fa-eye"></i></button>
                <button class="btn btn-sm btn-primary btn-action" title="Editar" onclick="editarProducto('${item.codigo}')"><i class="fas fa-edit"></i></button>
                <button class="btn btn-sm btn-danger btn-action btn-eliminar-inv" title="Eliminar" data-codigo="${item.codigo}"><i class="fas fa-trash"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });

    // Asignar evento a los botones de eliminar
    tbody.querySelectorAll('.btn-eliminar-inv').forEach(btn => {
        btn.addEventListener('click', function() {
            const codigo = this.getAttribute('data-codigo');
            confirmarEliminarProducto(codigo);
        });
    });
}

// --- FUNCIÓN PARA CONFIRMAR Y ELIMINAR PRODUCTO/SERVICIO (solo demo visual) ---
function confirmarEliminarProducto(codigo) {
    const item = inventarioEjemplo.find(p => p.codigo === codigo);
    if (!item) return;

    Swal.fire({
        title: '¿Eliminar producto/servicio?',
        text: `¿Estás seguro que deseas eliminar "${item.nombre}"? Esta acción no se puede deshacer.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar',
        reverseButtons: true
    }).then((result) => {
        if (result.isConfirmed) {
            // Eliminar del array temporal
            const idx = inventarioEjemplo.findIndex(p => p.codigo === codigo);
            if (idx !== -1) {
                inventarioEjemplo.splice(idx, 1);
                cargarInventarioEjemplo();
                Swal.fire({
                    icon: 'success',
                    title: 'Eliminado',
                    text: `El producto/servicio "${item.nombre}" ha sido eliminado.`,
                    timer: 1800,
                    showConfirmButton: false
                });
            }
        }
    });
}

// --- FUNCIÓN PARA CONFIRMAR Y ELIMINAR CLIENTE (solo demo visual) ---
function confirmarEliminarCliente(codigo) {
    const item = clientesEjemplo.find(p => p.codigo === codigo);
    if (!item) return;

    Swal.fire({
        title: '¿Eliminar cliente?',
        text: `¿Estás seguro que deseas eliminar "${item.nombre}"? Esta acción no se puede deshacer.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar',
        reverseButtons: true
    }).then((result) => {
        if (result.isConfirmed) {
            // Eliminar del array temporal
            const idx = clientesEjemplo.findIndex(p => p.codigo === codigo);
            if (idx !== -1) {
                clientesEjemplo.splice(idx, 1);
                cargarClientesEjemplo();
                Swal.fire({
                    icon: 'success',
                    title: 'Eliminado',
                    text: `El cliente "${item.nombre}" ha sido eliminado.`,
                    timer: 1800,
                    showConfirmButton: false
                });
            }
        }
    });
}

// --- FUNCIÓN PARA MOSTRAR DETALLE DE CLIENTE EN MODAL ---
function mostrarDetalleCliente(codigo) {
    const item = clientesEjemplo.find(p => p.codigo === codigo);
    if (!item) return;
    document.getElementById('detalle_cliente_nombre').textContent = item.nombre || '';
    document.getElementById('detalle_cliente_cedula').textContent = item.codigo || '';
    document.getElementById('detalle_cliente_telefono').textContent = item.telefono || '';
    document.getElementById('detalle_cliente_correo').textContent = item.correo || '';
    document.getElementById('detalle_cliente_estado').textContent = item.estado || '';
    document.getElementById('detalle_cliente_direccion').textContent = item.direccion || '';
    const modal = new bootstrap.Modal(document.getElementById('detalleClienteModal'));
    modal.show();
}


// Cargar datos de ejemplo al iniciar
document.addEventListener('DOMContentLoaded', function() {
    inventarioEjemplo = inventarioEjemploOriginal.map(item => ({ ...item }));
    cargarInventarioEjemplo();
});
// --- MULTI-MONEDA: Tasas de cambio y lógica de precios ---
let tasaUsdBs = 40.00;
let tasaUsdCop = 4000;

function setValueIfExists(id, value) {
    const el = document.getElementById(id);
    if (el) el.value = value;
}

function setTextIfExists(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

function actualizarEtiquetasTasas() {
    setTextIfExists('header_tasa_bs', Number(tasaUsdBs).toFixed(2));
    setTextIfExists('header_tasa_cop', Number(tasaUsdCop).toFixed(0));
    setTextIfExists('rel_tasa_bs', Number(tasaUsdBs).toFixed(2));
    setTextIfExists('rel_tasa_cop', Number(tasaUsdCop).toFixed(0));
    setTextIfExists('cfg_rel_tasa_bs', Number(tasaUsdBs).toFixed(2));
    setTextIfExists('cfg_rel_tasa_cop', Number(tasaUsdCop).toFixed(0));
}

function actualizarHintMoneda(inputId, hintId) {
    const value = parseFloat(document.getElementById(inputId)?.value) || 0;
    const bs = (value * tasaUsdBs).toFixed(2);
    const cop = (value * tasaUsdCop).toFixed(0);
    setTextIfExists(hintId, `Equivalente: Bs. ${bs} | COP ${cop}`);
}

// Guardar y cargar tasas desde localStorage
function cargarTasas() {
    tasaUsdBs = parseFloat(localStorage.getItem('tasaUsdBs')) || 40.00;
    tasaUsdCop = parseFloat(localStorage.getItem('tasaUsdCop')) || 4000;
    setValueIfExists('tasa_usd_bs', tasaUsdBs);
    setValueIfExists('tasa_usd_cop', tasaUsdCop);
    setValueIfExists('cfg_tasa_usd_bs', tasaUsdBs);
    setValueIfExists('cfg_tasa_usd_cop', tasaUsdCop);
    // También refresca tasas en formularios de producto y servicio
    const prodBs = document.getElementById('tasa_usd_bs_producto');
    const prodCop = document.getElementById('tasa_usd_cop_producto');
    if (prodBs) prodBs.value = tasaUsdBs;
    if (prodCop) prodCop.value = tasaUsdCop;
    const servBs = document.getElementById('tasa_usd_bs_servicio');
    const servCop = document.getElementById('tasa_usd_cop_servicio');
    if (servBs) servBs.value = tasaUsdBs;
    if (servCop) servCop.value = tasaUsdCop;
    actualizarEtiquetasTasas();
}
function guardarTasas() {
    localStorage.setItem('tasaUsdBs', tasaUsdBs);
    localStorage.setItem('tasaUsdCop', tasaUsdCop);
}

// Actualizar tasas desde el panel
document.addEventListener('DOMContentLoaded', function() {
    cargarTasas();

    function aplicarActualizacionTasas(origen = 'inventario') {
        if (origen === 'config') {
            tasaUsdBs = parseFloat(document.getElementById('cfg_tasa_usd_bs')?.value) || 0;
            tasaUsdCop = parseFloat(document.getElementById('cfg_tasa_usd_cop')?.value) || 0;
        } else {
            tasaUsdBs = parseFloat(document.getElementById('tasa_usd_bs')?.value) || 0;
            tasaUsdCop = parseFloat(document.getElementById('tasa_usd_cop')?.value) || 0;
        }
        guardarTasas();
        cargarTasas();
        refrescarPreciosInventario();
        refrescarPreciosFormularios();
        Swal.fire({ icon: 'success', title: 'Tasas actualizadas', timer: 1200, showConfirmButton: false });
    }

    document.getElementById('actualizar_tasas')?.addEventListener('click', function() {
        aplicarActualizacionTasas('inventario');
    });

    document.getElementById('actualizar_tasas_global')?.addEventListener('click', function() {
        aplicarActualizacionTasas('config');
    });
});

// --- Lógica para refrescar precios en inventario (tabla dinámica) ---
function refrescarPreciosInventario() {
    const tbody = document.getElementById('tbody_inventario');
    if (!tbody) return;
    // Suponiendo que cada fila tiene dataset con precioUsd
    Array.from(tbody.querySelectorAll('tr')).forEach(tr => {
        const precioUsd = parseFloat(tr.dataset.preciousd) || 0;
        const tdBs = tr.querySelector('.precio-bs');
        const tdCop = tr.querySelector('.precio-cop');
        if (tdBs) tdBs.textContent = (precioUsd * tasaUsdBs).toLocaleString('es-VE', { style: 'currency', currency: 'VES', minimumFractionDigits: 2 });
        if (tdCop) tdCop.textContent = (precioUsd * tasaUsdCop).toLocaleString('es-CO', { style: 'currency', currency: 'COP', minimumFractionDigits: 2 });
    });
}

// --- Lógica para mostrar precios multi-moneda en formularios de producto y servicio ---
function refrescarPreciosFormularios() {
    // PRODUCTO
    const precioUsd = parseFloat(document.getElementById('precio_producto')?.value) || 0;
    document.getElementById('precio_producto_bs')?.setAttribute('value', (precioUsd * tasaUsdBs).toFixed(2));
    document.getElementById('precio_producto_cop')?.setAttribute('value', (precioUsd * tasaUsdCop).toFixed(2));
    // Detal, Mayor, Mayor-Mayor (si existen)
    const detal = parseFloat(document.getElementById('precio_detal_producto')?.value) || 0;
    const mayor = parseFloat(document.getElementById('precio_mayor_producto')?.value) || 0;
    const mayormayor = parseFloat(document.getElementById('precio_mayor_mayor_producto')?.value) || 0;
    document.getElementById('precio_detal_producto_bs')?.setAttribute('value', (detal * tasaUsdBs).toFixed(2));
    document.getElementById('precio_mayor_producto_bs')?.setAttribute('value', (mayor * tasaUsdBs).toFixed(2));
    document.getElementById('precio_mayor_mayor_producto_bs')?.setAttribute('value', (mayormayor * tasaUsdBs).toFixed(2));
    document.getElementById('precio_detal_producto_cop')?.setAttribute('value', (detal * tasaUsdCop).toFixed(2));
    document.getElementById('precio_mayor_producto_cop')?.setAttribute('value', (mayor * tasaUsdCop).toFixed(2));
    document.getElementById('precio_mayor_mayor_producto_cop')?.setAttribute('value', (mayormayor * tasaUsdCop).toFixed(2));
    // SERVICIO
    const detalS = parseFloat(document.getElementById('precio_detal_servicio')?.value) || 0;
    const mayorS = parseFloat(document.getElementById('precio_mayor_servicio')?.value) || 0;
    const mayormayorS = parseFloat(document.getElementById('precio_mayor_mayor_servicio')?.value) || 0;
    document.getElementById('precio_detal_servicio_bs')?.setAttribute('value', (detalS * tasaUsdBs).toFixed(2));
    document.getElementById('precio_mayor_servicio_bs')?.setAttribute('value', (mayorS * tasaUsdBs).toFixed(2));
    document.getElementById('precio_mayor_mayor_servicio_bs')?.setAttribute('value', (mayormayorS * tasaUsdBs).toFixed(2));
    document.getElementById('precio_detal_servicio_cop')?.setAttribute('value', (detalS * tasaUsdCop).toFixed(2));
    document.getElementById('precio_mayor_servicio_cop')?.setAttribute('value', (mayorS * tasaUsdCop).toFixed(2));
    document.getElementById('precio_mayor_mayor_servicio_cop')?.setAttribute('value', (mayormayorS * tasaUsdCop).toFixed(2));

    // Factura de compra
    const fcCompra = parseFloat(document.getElementById('fc_precio_compra_producto')?.value) || 0;
    const fcDetal = parseFloat(document.getElementById('fc_precio_detal_producto')?.value) || 0;
    const fcMayor = parseFloat(document.getElementById('fc_precio_mayor_producto')?.value) || 0;
    const fcMMayor = parseFloat(document.getElementById('fc_precio_mmayor_producto')?.value) || 0;

    setTextIfExists('hint_fc_precio_compra_producto', `Equivalente: Bs. ${(fcCompra * tasaUsdBs).toFixed(2)} | COP ${(fcCompra * tasaUsdCop).toFixed(0)}`);
    setTextIfExists('hint_fc_precio_detal_producto', `Equivalente: Bs. ${(fcDetal * tasaUsdBs).toFixed(2)} | COP ${(fcDetal * tasaUsdCop).toFixed(0)}`);
    setTextIfExists('hint_fc_precio_mayor_producto', `Equivalente: Bs. ${(fcMayor * tasaUsdBs).toFixed(2)} | COP ${(fcMayor * tasaUsdCop).toFixed(0)}`);
    setTextIfExists('hint_fc_precio_mmayor_producto', `Equivalente: Bs. ${(fcMMayor * tasaUsdBs).toFixed(2)} | COP ${(fcMMayor * tasaUsdCop).toFixed(0)}`);

    // Nota / Factura venta
    actualizarHintMoneda('precio_unitario_nota', 'hint_precio_unitario_nota');
    actualizarHintMoneda('precio_unitario_factura', 'hint_precio_unitario_factura');

    // Producto y servicio
    actualizarHintMoneda('precio_detal_producto', 'hint_precio_detal_producto');
    actualizarHintMoneda('precio_mayor_producto', 'hint_precio_mayor_producto');
    actualizarHintMoneda('precio_mayor_mayor_producto', 'hint_precio_mayor_mayor_producto');
    actualizarHintMoneda('precio_detal_servicio', 'hint_precio_detal_servicio');
    actualizarHintMoneda('precio_mayor_servicio', 'hint_precio_mayor_servicio');
    actualizarHintMoneda('precio_mayor_mayor_servicio', 'hint_precio_mayor_mayor_servicio');
}

// Eventos para actualizar precios en tiempo real
document.addEventListener('input', function(e) {
  if ([
    'precio_producto', 'precio_detal_producto', 'precio_mayor_producto', 'precio_mayor_mayor_producto',
        'precio_detal_servicio', 'precio_mayor_servicio', 'precio_mayor_mayor_servicio',
        'fc_precio_compra_producto', 'fc_precio_detal_producto', 'fc_precio_mayor_producto', 'fc_precio_mmayor_producto',
        'precio_unitario_nota', 'precio_unitario_factura'
  ].includes(e.target.id)) {
    refrescarPreciosFormularios();
  }
});

// Al cargar, refrescar precios en formularios
document.addEventListener('DOMContentLoaded', refrescarPreciosFormularios);

// --- NAVEGACIÓN CENTRALIZADA ENTRE PÁGINAS PRINCIPALES ---
function showPage(pageId) {
  // Oculta todas las páginas
  document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
  // Muestra la página seleccionada
  const page = document.getElementById(pageId + '-page');
  if (page) page.style.display = '';
}

// Asigna eventos a los enlaces del menú lateral
// document.addEventListener('DOMContentLoaded', function() {
//   document.querySelectorAll('[data-page]').forEach(link => {
//     link.addEventListener('click', function(e) {
//       const page = this.getAttribute('data-page');
//       if (page) {
//         showPage(page);
//         // Quitar clase activa de todos los menús
//         document.querySelectorAll('.sidebar-menu li').forEach(li => li.classList.remove('active'));
//         // Agregar clase activa al menú actual
//         if (this.parentElement) this.parentElement.classList.add('active');
//       }
//     });
//   });
//   // Mostrar dashboard por defecto al cargar
//   showPage('dashboard');
// });
// --- CLIENTES EN MEMORIA Y LÓGICA DE FIRMANTES ---
// Array original de clientes (simulación)
let clientesEjemploOriginal = [
  {
    codigo: 'V-12345678',
    nombre: 'Juan Pérez',
    telefono: '+58 412-1234567',
    correo: 'juan@ejemplo.com',
    estado: 'Casado',
    direccion: 'El Cruce, Calle 1, Casa S/N'
  },
  {
    codigo: 'E-87654321',
    nombre: 'María González',
    telefono: '+58 414-7654321',
    correo: 'maria@ejemplo.com',
    estado: 'Soltera',
    direccion: 'Maracaibo, Calle 2, Casa 3'
  },
  {
    codigo: 'J-29876543',
    nombre: 'Empresa ABC, C.A.',
    telefono: '+58 212-5555555',
    correo: 'contacto@empresaabc.com',
    estado: 'N/A',
    direccion: 'Caracas, Av. Libertador, Edif. ABC, Piso 5'
  }
];

const proveedores = [
    { id: "1", nombre: "Distribuidora ABC", productos: ["Papel Bond", "Tijeras", "Bolígrafos"] },
    { id: "2", nombre: "Importadora XYZ", productos: ["Calculadoras", "Lápices", "Marcadores"] },
    { id: "3", nombre: "Papelería Mayorista", productos: ["Cuadernos", "Carpetas", "Pegamento"] }
];

const proveedoresFacturaCompra = [
    { rif: 'J-12345678-1', nombre: 'Distribuidora ABC', telefono: '0414-0000001', direccion: 'Centro' },
    { rif: 'J-12345678-2', nombre: 'Importadora XYZ', telefono: '0414-0000002', direccion: 'Zona Industrial' },
    { rif: 'J-12345678-3', nombre: 'Papelería Mayorista', telefono: '0414-0000003', direccion: 'Av. Principal' }
];

function renderDatosProveedorFacturaCompra(proveedor) {
    const box = document.getElementById('datos_proveedor');
    if (!box) return;
    if (!proveedor) {
        box.innerHTML = '<div class="alert alert-warning mb-0">Proveedor no encontrado. Puedes agregarlo con el botón <strong>+</strong>.</div>';
        return;
    }
    box.innerHTML = `
        <div class="alert alert-success mb-0">
            <strong>${proveedor.nombre}</strong><br>
            RIF: ${proveedor.rif}<br>
            Teléfono: ${proveedor.telefono || '-'}<br>
            Dirección: ${proveedor.direccion || '-'}
        </div>
    `;
}

document.getElementById('buscar_proveedor')?.addEventListener('click', function() {
    const rif = document.getElementById('rif_proveedor')?.value.trim().toUpperCase();
    if (!rif) {
        Swal.fire('RIF requerido', 'Ingrese el RIF del proveedor para buscar.', 'warning');
        return;
    }
    const proveedor = proveedoresFacturaCompra.find(p => p.rif.toUpperCase() === rif);
    renderDatosProveedorFacturaCompra(proveedor);
});

document.getElementById('guardar_proveedor')?.addEventListener('click', function() {
    const rif = document.getElementById('proveedor_rif')?.value.trim().toUpperCase();
    const nombre = document.getElementById('proveedor_nombre')?.value.trim();
    const telefono = document.getElementById('proveedor_telefono')?.value.trim();
    const direccion = document.getElementById('proveedor_direccion')?.value.trim();

    if (!rif || !nombre) {
        Swal.fire('Faltan datos', 'RIF y Nombre son obligatorios.', 'warning');
        return;
    }

    if (proveedoresFacturaCompra.some(p => p.rif.toUpperCase() === rif)) {
        Swal.fire('Duplicado', 'Ya existe un proveedor con ese RIF.', 'error');
        return;
    }

    const nuevoProveedor = { rif, nombre, telefono, direccion };
    proveedoresFacturaCompra.push(nuevoProveedor);
    document.getElementById('rif_proveedor').value = rif;
    renderDatosProveedorFacturaCompra(nuevoProveedor);

    const modal = bootstrap.Modal.getInstance(document.getElementById('proveedorModal'));
    if (modal) modal.hide();
    document.getElementById('form_proveedor')?.reset();

    Swal.fire({ icon: 'success', title: 'Proveedor agregado', timer: 1300, showConfirmButton: false });
});

// Array temporal para productos del pedido
let productosPedido = [];

// Autocompletar productos al escribir en el input
document.getElementById('producto_pedido').addEventListener('input', function() {
    const input = this.value.toLowerCase();
    const datalist = document.getElementById('datalist_productos_pedido');
    datalist.innerHTML = '';
    if (input.length > 0) {
        inventarioEjemplo.forEach(prod => {
            if (prod.nombre.toLowerCase().includes(input)) {
                const option = document.createElement('option');
                option.value = prod.nombre;
                datalist.appendChild(option);
            }
        });
    }
});

// Agregar producto al pedido
document.getElementById('agregar_producto_pedido').addEventListener('click', function() {
    const nombre = document.getElementById('producto_pedido').value.trim();
    const cantidad = parseInt(document.getElementById('cantidad_pedido').value) || 1;
    const observaciones = document.getElementById('observaciones_pedido').value.trim();

    if (!nombre) {
        Swal.fire('Faltan datos', 'Debes ingresar el nombre del producto.', 'warning');
        return;
    }

    const productoExistente = inventarioEjemplo.find(p => p.nombre.toLowerCase() === nombre.toLowerCase());
    const idxEdit = this.getAttribute('data-edit-idx');

    if (idxEdit !== null && idxEdit !== '') {
        // Editar producto existente
        productosPedido[idxEdit] = {
            nombre: nombre,
            cantidad: cantidad,
            observaciones: observaciones,
            codigo: productoExistente ? productoExistente.codigo : null,
            esNuevo: !productoExistente
        };
        this.removeAttribute('data-edit-idx');
    } else {
        // Agregar nuevo producto
        productosPedido.push({
            nombre: nombre,
            cantidad: cantidad,
            observaciones: observaciones,
            codigo: productoExistente ? productoExistente.codigo : null,
            esNuevo: !productoExistente
        });
    }

    cargarTablaProductosPedido();
    document.getElementById('producto_pedido').value = '';
    document.getElementById('cantidad_pedido').value = 1;
    document.getElementById('observaciones_pedido').value = '';
});

// Cargar productos en la tabla del pedido
function cargarTablaProductosPedido() {
    const tbody = document.getElementById('tbody_productos_pedido');
    tbody.innerHTML = '';
    productosPedido.forEach((p, idx) => {
        tbody.innerHTML += `
            <tr>
                <td>${p.nombre}${p.esNuevo ? ' <span class="badge bg-warning text-dark">Nuevo</span>' : ''}</td>
                <td>${p.cantidad}</td>
                <td>${p.observaciones}</td>
                <td>
                    <button type="button" class="btn btn-sm btn-info" onclick="verDetalleProductoPedido(${idx})"><i class="fas fa-eye"></i></button>
                    <button type="button" class="btn btn-sm btn-warning" onclick="editarProductoPedido(${idx})"><i class="fas fa-edit"></i></button>
                    <button type="button" class="btn btn-sm btn-danger" onclick="eliminarProductoPedido(${idx})"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `;
    });
}

// Ver detalle producto (usa el modal de inventario)
window.verDetalleProductoPedido = function(idx) {
    const p = productosPedido[idx];
    if (p.esNuevo) {
        // Producto nuevo: solo muestra nombre y mensaje
        document.getElementById('detalle_nombre').textContent = p.nombre;
        document.getElementById('detalle_descripcion').textContent = 'Producto nuevo, aún no registrado en inventario.';
        document.getElementById('detalle_codigo').textContent = '-';
        document.getElementById('detalle_stock').textContent = '-';
        document.getElementById('detalle_proveedor').textContent = '-';
        document.getElementById('detalle_categoria').textContent = '-';
        document.getElementById('detalle_barras').textContent = '-';
        document.getElementById('detalle_observaciones').textContent = p.observaciones || '-';
        document.getElementById('detalle_img').src = '';
        // Precios en 0
        ['detalle_precio_detal_usd','detalle_precio_detal_bs','detalle_precio_detal_cop',
         'detalle_precio_mayor_usd','detalle_precio_mayor_bs','detalle_precio_mayor_cop',
         'detalle_precio_mmayor_usd','detalle_precio_mmayor_bs','detalle_precio_mmayor_cop'
        ].forEach(id => document.getElementById(id).textContent = '$0.00');
        // Mostrar el modal
        const modal = new bootstrap.Modal(document.getElementById('detalleProductoModal'));
        modal.show();
    } else if (p.codigo) {
        // Producto existente: llama a la función de inventario
        mostrarDetalleProducto(p.codigo);
    } else {
        // Si no hay código, muestra mensaje de error
        Swal.fire('Error', 'No se encontró información del producto.', 'warning');
    }
    // Mostrar el modal
    const modal = new bootstrap.Modal(document.getElementById('detalleProductoModal'));
    modal.show();
};

window.editarProductoPedido = function(idx) {
    const p = productosPedido[idx];
    // Rellenar los campos del formulario con los datos del producto seleccionado
    document.getElementById('producto_pedido').value = p.nombre;
    document.getElementById('cantidad_pedido').value = p.cantidad;
    document.getElementById('observaciones_pedido').value = p.observaciones || '';
    // Guardar el índice en un atributo temporal
    document.getElementById('agregar_producto_pedido').setAttribute('data-edit-idx', idx);
};


window.eliminarProductoPedido = function(idx) {
    const p = productosPedido[idx];
    Swal.fire({
        title: '¿Eliminar producto del pedido?',
        text: `¿Estás seguro que deseas eliminar "${p.nombre}" del pedido?`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar',
        reverseButtons: true
    }).then((result) => {
        if (result.isConfirmed) {
            productosPedido.splice(idx, 1);
            cargarTablaProductosPedido();
            Swal.fire({
                icon: 'success',
                title: 'Eliminado',
                text: `El producto "${p.nombre}" ha sido eliminado del pedido.`,
                timer: 1500,
                showConfirmButton: false
            });
        }
    });
};

// Array temporal para productos agregados a la factura de compra
let productosFacturaCompra = [];

// Autogenerar código de producto según departamento
function generarCodigoProducto(departamento) {
    // Busca el último código usado en la lista temporal
    let maxNum = 0;
    productosFacturaCompra.forEach(p => {
        if (p.codigo.startsWith(departamento)) {
            const num = parseInt(p.codigo.slice(1), 10);
            if (num > maxNum) maxNum = num;
        }
    });
    // Suma 1 al último número encontrado
    const nuevoNum = (maxNum + 1).toString().padStart(3, '0');
    return departamento + nuevoNum;
}

// Actualiza el campo de código automáticamente al cambiar el departamento
document.getElementById('fc_departamento_producto').addEventListener('change', function() {
    const codigo = generarCodigoProducto(this.value);
    document.getElementById('fc_codigo_producto').value = codigo;
});

// Al hacer click en "Agregar Producto"
document.getElementById('agregar_producto_factura_compra').addEventListener('click', function() {
    const departamento = document.getElementById('fc_departamento_producto').value;
    let codigo = document.getElementById('fc_codigo_producto').value;
    if (!codigo) {
        codigo = generarCodigoProducto(departamento);
        document.getElementById('fc_codigo_producto').value = codigo;
    }
    const nombre = document.getElementById('fc_nombre_producto').value;
    const cantidad = parseFloat(document.getElementById('fc_cantidad_producto').value);
    const precioCompra = parseFloat(document.getElementById('fc_precio_compra_producto').value);
    const impuestoCompra = document.getElementById('fc_exento_compra_producto').checked
        ? 'Exento'
        : parseFloat(document.getElementById('fc_impuesto_compra_producto').value) || 0;
    const precioDetal = parseFloat(document.getElementById('fc_precio_detal_producto').value);
    const precioMayor = parseFloat(document.getElementById('fc_precio_mayor_producto').value) || 0;
    const precioMmayor = parseFloat(document.getElementById('fc_precio_mmayor_producto').value) || 0;
    const codigoBarras = document.getElementById('fc_codigo_barras_producto').value.trim();
    const impuestoVenta = parseFloat(document.getElementById('fc_impuesto_venta_producto').value) || 0;

    if (!departamento || !nombre || !cantidad || !precioCompra || !precioDetal) {
        Swal.fire('Faltan datos', 'Completa todos los campos obligatorios.', 'warning');
        return;
    }

    // Si es exento, agrega (E) al nombre
    let nombreFinal = nombre;
    if (impuestoCompra === 'Exento' && !nombre.endsWith('(E)')) {
        nombreFinal += ' (E)';
    }

    productosFacturaCompra.push({
        codigo,
        nombre: nombreFinal,
        cantidad,
        precioCompra,
        impuestoCompra,
        precioDetal,
        precioMayor,
        precioMmayor,
        codigoBarras,
        impuestoVenta
    });


    cargarTablaProductosFacturaCompra();
    limpiarCamposProducto();
});

// Cargar productos en la tabla
function cargarTablaProductosFacturaCompra() {
    const tbody = document.getElementById('tbody_productos_factura_compra');
    tbody.innerHTML = '';
    productosFacturaCompra.forEach((p, idx) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${p.codigo}</td>
            <td>${p.nombre}</td>
            <td>${p.cantidad}</td>
            <td>$${p.precioCompra.toFixed(2)}</td>
            <td>${p.impuestoCompra === 'Exento' ? 'Exento' : p.impuestoCompra + '%'}</td>
            <td>$${p.precioDetal.toFixed(2)}</td>
            <td>$${p.precioMayor.toFixed(2)}</td>
            <td>$${p.precioMmayor.toFixed(2)}</td>
            <td>${p.codigoBarras || '-'}</td>
            <td>${p.impuestoVenta}%</td>
            <td>
                <button class="btn btn-sm btn-danger" onclick="eliminarProductoFacturaCompra(${idx})"><i class="fas fa-trash"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// Limpiar campos del formulario de producto
function limpiarCamposProducto() {
    document.getElementById('fc_nombre_producto').value = '';
    document.getElementById('fc_cantidad_producto').value = '';
    document.getElementById('fc_precio_compra_producto').value = '';
    document.getElementById('fc_impuesto_compra_producto').value = '';
    document.getElementById('fc_exento_compra_producto').checked = false;
    document.getElementById('fc_precio_detal_producto').value = '';
    document.getElementById('fc_precio_mayor_producto').value = '';
    document.getElementById('fc_precio_mmayor_producto').value = '';
    document.getElementById('fc_codigo_barras_producto').value = '';
    document.getElementById('fc_impuesto_venta_producto').value = '';
    // Regenerar código para el siguiente producto
    const departamento = document.getElementById('fc_departamento_producto').value;
    document.getElementById('fc_codigo_producto').value = generarCodigoProducto(departamento);
}

// Eliminar producto de la factura
function eliminarProductoFacturaCompra(idx) {
    productosFacturaCompra.splice(idx, 1);
    cargarTablaProductosFacturaCompra();
}

// Inicializar código al cargar la página
document.addEventListener('DOMContentLoaded', function() {
    const departamento = document.getElementById('fc_departamento_producto').value;
    document.getElementById('fc_codigo_producto').value = generarCodigoProducto(departamento);
});


// Array temporal para edición/eliminación
let clientesEjemplo = [];

// Al recargar la página, inicializar el array temporal con el original
document.addEventListener('DOMContentLoaded', function() {
  clientesEjemplo = clientesEjemploOriginal.map(item => ({ ...item }));
  cargarClientesEjemplo();
});

// Función para cargar clientes en la tabla
function cargarClientesEjemplo() {
  const tbody = document.getElementById('tbody_clientes');
  if (!tbody) return;
  tbody.innerHTML = '';
  clientesEjemplo.forEach(item => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${item.codigo}</td>
      <td>${item.nombre}</td>
      <td>${item.telefono}</td>
      <td>${item.correo}</td>
      <td>
        <button class="btn btn-sm btn-info btn-action" title="Ver Detalle" data-bs-toggle="modal" data-bs-target="#detalleClienteModal" onclick="mostrarDetalleCliente('${item.codigo}')"><i class="fas fa-eye"></i></button>
        <button class="btn btn-sm btn-primary btn-action" title="Editar" onclick="editarCliente('${item.codigo}')"><i class="fas fa-edit"></i></button>
        <button class="btn btn-sm btn-danger btn-action btn-eliminar-cliente" title="Eliminar" data-codigo="${item.codigo}"><i class="fas fa-trash"></i></button>
      </td>
    `;
    tbody.appendChild(tr);
  });
  // Asignar evento a los botones de eliminar
  tbody.querySelectorAll('.btn-eliminar-cliente').forEach(btn => {
    btn.addEventListener('click', function() {
      const codigo = this.getAttribute('data-codigo');
      confirmarEliminarCliente(codigo);
    });
  });
}

let productosNotaEntrega = [];

// Autocompletar productos al escribir en el input de nota
document.getElementById('producto_nota').addEventListener('input', function() {
    const input = this.value.toLowerCase();
    const datalist = document.getElementById('datalist_productos_nota');
    datalist.innerHTML = '';
    if (input.length > 0) {
        inventarioEjemplo.forEach(prod => {
            if (prod.nombre.toLowerCase().includes(input)) {
                const option = document.createElement('option');
                option.value = prod.nombre;
                datalist.appendChild(option);
            }
        });
    }
});

// Agregar producto a la nota de entrega/presupuesto
document.getElementById('agregar_producto_nota').addEventListener('click', function() {
    const nombre = document.getElementById('producto_nota').value.trim();
    const cantidad = parseInt(document.getElementById('cantidad_nota').value) || 1;
    const precioUnitario = parseFloat(document.getElementById('precio_unitario_nota').value) || 0;
    const iva = parseFloat(document.getElementById('iva_nota').value) || 0;

    if (!nombre || cantidad < 1 || precioUnitario <= 0) {
        Swal.fire('Faltan datos', 'Completa todos los campos obligatorios.', 'warning');
        return;
    }

    // Buscar si el producto existe en inventario
    const productoExistente = inventarioEjemplo.find(p => p.nombre.toLowerCase() === nombre.toLowerCase());

    productosNotaEntrega.push({
        nombre: nombre,
        cantidad: cantidad,
        precioUnitario: precioUnitario,
        iva: iva,
        codigo: productoExistente ? productoExistente.codigo : null,
        esNuevo: !productoExistente
    });

    cargarTablaProductosNotaEntrega();
    document.getElementById('producto_nota').value = '';
    document.getElementById('cantidad_nota').value = 1;
    document.getElementById('precio_unitario_nota').value = '';
    document.getElementById('iva_nota').value = 16;
});

// Cargar productos en la tabla de la nota
function cargarTablaProductosNotaEntrega() {
    const tbody = document.getElementById('tbody_productos_nota');
    tbody.innerHTML = '';
    productosNotaEntrega.forEach((p, idx) => {
        const subtotal = p.cantidad * p.precioUnitario;
        const ivaMonto = subtotal * (p.iva / 100);
        tbody.innerHTML += `
            <tr>
                <td>${p.nombre}${p.esNuevo ? ' <span class="badge bg-warning text-dark">Nuevo</span>' : ''}</td>
                <td>${p.cantidad}</td>
                <td>USD ${p.precioUnitario.toFixed(2)}</td>
                <td>${p.iva}%</td>
                <td>USD ${(subtotal + ivaMonto).toFixed(2)}</td>
                <td>
                    <button type="button" class="btn btn-sm btn-danger" onclick="eliminarProductoNotaEntrega(${idx})"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `;
    });
}

// Eliminar producto de la nota con advertencia
window.eliminarProductoNotaEntrega = function(idx) {
    const p = productosNotaEntrega[idx];
    Swal.fire({
        title: '¿Eliminar producto?',
        text: `¿Estás seguro que deseas eliminar "${p.nombre}"?`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar',
        reverseButtons: true
    }).then((result) => {
        if (result.isConfirmed) {
            productosNotaEntrega.splice(idx, 1);
            cargarTablaProductosNotaEntrega();
        }
    });
};

// document.querySelectorAll('[data-page]').forEach(link => {
//     link.addEventListener('click', function() {
//         const page = this.getAttribute('data-page');
//         document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
//         const target = document.getElementById(page + '-page');
//         if (target) target.style.display = 'block';
//     });
// });

// Al cargar, puedes ocultar todas las páginas menos el dashboard
document.addEventListener('DOMContentLoaded', function() {
    document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
    const dashboard = document.getElementById('dashboard-page');
    if (dashboard) dashboard.style.display = 'block';
});
// --- Búsqueda dinámica y agregado de productos a la factura ---

// Array temporal para productos agregados a la factura
let productosFacturaVenta = [];

document.getElementById('agregar_producto_factura_venta').addEventListener('click', function() {
    const nombre = document.getElementById('producto_factura').value.trim();
    const cantidad = parseInt(document.getElementById('cantidad_factura').value) || 1;
    const precioUnitario = parseFloat(document.getElementById('precio_unitario_factura').value) || 0;
    const iva = parseFloat(document.getElementById('iva_factura').value) || 0;

    if (!nombre || cantidad < 1 || precioUnitario <= 0) {
        Swal.fire('Faltan datos', 'Completa todos los campos obligatorios.', 'warning');
        return;
    }

    // Buscar si el producto existe en inventario
    const productoExistente = inventarioEjemplo.find(p => p.nombre.toLowerCase() === nombre.toLowerCase());

    productosFacturaVenta.push({
        nombre: nombre,
        cantidad: cantidad,
        precioUnitario: precioUnitario,
        iva: iva,
        codigo: productoExistente ? productoExistente.codigo : null,
        esNuevo: !productoExistente
    });

    cargarTablaProductosFacturaVenta();
    document.getElementById('producto_factura').value = '';
    document.getElementById('cantidad_factura').value = 1;
    document.getElementById('precio_unitario_factura').value = '';
    document.getElementById('iva_factura').value = 16;
});

function cargarTablaProductosFacturaVenta() {
    const tbody = document.getElementById('tbody_productos_factura_venta');
    tbody.innerHTML = '';
    productosFacturaVenta.forEach((p, idx) => {
        const subtotal = p.cantidad * p.precioUnitario;
        const ivaMonto = subtotal * (p.iva / 100);
        tbody.innerHTML += `
            <tr>
                <td>${p.nombre}${p.esNuevo ? ' <span class="badge bg-warning text-dark">Nuevo</span>' : ''}</td>
                <td>${p.cantidad}</td>
                <td>USD ${p.precioUnitario.toFixed(2)}</td>
                <td>${p.iva}%</td>
                <td>USD ${(subtotal + ivaMonto).toFixed(2)}</td>
                <td>
                    <button type="button" class="btn btn-sm btn-danger" onclick="eliminarProductoFacturaVenta(${idx})"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `;
    });
}

// Autocompletar productos al escribir en el input de factura
document.getElementById('producto_factura').addEventListener('input', function() {
    const input = this.value.toLowerCase();
    const datalist = document.getElementById('datalist_productos_factura');
    datalist.innerHTML = '';
    if (input.length > 0) {
        inventarioEjemplo.forEach(prod => {
            if (prod.nombre.toLowerCase().includes(input)) {
                const option = document.createElement('option');
                option.value = prod.nombre;
                datalist.appendChild(option);
            }
        });
    }
});
// Eliminar producto de la factura con advertencia
window.eliminarProductoFacturaVenta = function(idx) {
    const p = productosFacturaVenta[idx];
    Swal.fire({
        title: '¿Eliminar producto de la factura?',
        text: `¿Estás seguro que deseas eliminar "${p.nombre}"?`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar',
        reverseButtons: true
    }).then((result) => {
        if (result.isConfirmed) {
            productosFacturaVenta.splice(idx, 1);
            cargarTablaProductosFacturaVenta();
        }
    });
};



function editarCliente(codigo) {
    const item = clientesEjemplo.find(p => p.codigo === codigo);
    if (!item) return;

    // Rellenar los campos del modal de edición
    document.getElementById('edit_cliente_tipo').value = item.codigo.split('-')[0] || '';
    document.getElementById('edit_cliente_cedula').value = item.codigo.split('-')[1] || '';
    document.getElementById('edit_cliente_nombre').value = item.nombre || '';
    document.getElementById('edit_cliente_telefono').value = item.telefono || '';
    document.getElementById('edit_cliente_correo').value = item.correo || '';
    document.getElementById('edit_cliente_estado').value = item.estado || '';
    document.getElementById('edit_cliente_direccion').value = item.direccion || '';
    document.getElementById('edit_cliente_notas').value = item.notas || '';

    // Guardar el código original en un atributo oculto para identificar al guardar
    document.getElementById('formEditarCliente').setAttribute('data-codigo', item.codigo);

    // Mostrar el modal
    const modal = new bootstrap.Modal(document.getElementById('editarClienteModal'));
    modal.show();
}

document.getElementById('formEditarCliente').addEventListener('submit', function(e) {
    e.preventDefault();

    // Obtener el código original del cliente (puedes guardar esto como atributo data-codigo en el form al abrir el modal)
    const codigoOriginal = this.getAttribute('data-codigo');

    // Obtener los valores editados
    const tipo = document.getElementById('edit_cliente_tipo').value;
    const cedula = document.getElementById('edit_cliente_cedula').value;
    const nombre = document.getElementById('edit_cliente_nombre').value;
    const telefono = document.getElementById('edit_cliente_telefono').value;
    const correo = document.getElementById('edit_cliente_correo').value;
    const estado = document.getElementById('edit_cliente_estado').value;
    const direccion = document.getElementById('edit_cliente_direccion').value;
    const notas = document.getElementById('edit_cliente_notas').value;

    // Buscar el cliente en el array temporal y actualizar sus datos
    const idx = clientesEjemplo.findIndex(c => c.codigo === codigoOriginal);
    if (idx !== -1) {
        clientesEjemplo[idx] = {
            ...clientesEjemplo[idx],
            codigo: tipo + '-' + cedula,
            nombre,
            telefono,
            correo,
            estado,
            direccion,
            notas
        };
    }

    // Recargar la tabla de clientes
    if (typeof cargarClientesEjemplo === 'function') cargarClientesEjemplo();

    // Cerrar el modal
    const modal = bootstrap.Modal.getInstance(document.getElementById('editarClienteModal'));
    if (modal) modal.hide();

    // Opcional: mostrar mensaje de éxito
    Swal.fire({
        icon: 'success',
        title: 'Cliente actualizado',
        showConfirmButton: false,
        timer: 1200
    });
});

// IDs de selects de firmantes (comercio y consejo comunal)
const selectsFirmantes = [
  'firmante1_comercio', 'firmante2_comercio',
  'firmante1_consejo', 'firmante2_consejo', 'firmante3_consejo', 'firmante4_consejo', 'firmante5_consejo'
];

function obtenerClientesFirmantes() {
    const base = Array.isArray(clientesEjemplo) ? clientesEjemplo : [];
    return base.map((c, idx) => ({
        id: idx + 1,
        nombre: c.nombre || '',
        cedula: c.codigo || '',
        telefono: c.telefono || '',
        cargo: c.cargo || ''
    }));
}

// Poblar todos los selects de firmantes
function poblarSelectsFirmantes(filtrar = {}) {
    const clientesFirmantes = obtenerClientesFirmantes();
  selectsFirmantes.forEach(id => {
    const select = document.getElementById(id);
    if (!select) return;
    // Limpiar
    select.innerHTML = '<option value="">Seleccione un cliente</option>';
        let lista = clientesFirmantes;
    // Filtrar si corresponde
    if (filtrar[id]) {
      const { cedula, nombre } = filtrar[id];
            lista = clientesFirmantes.filter(c =>
        (!cedula || c.cedula.toLowerCase().includes(cedula.toLowerCase())) &&
        (!nombre || c.nombre.toLowerCase().includes(nombre.toLowerCase()))
      );
    }
    lista.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c.id;
      opt.textContent = `${c.nombre} (${c.cedula})`;
      select.appendChild(opt);
    });
  });
}

// Al seleccionar un cliente, rellenar los campos de cédula, cargo y teléfono
function asignarDatosFirmante(selectId, cargoId, cedulaId, telefonoId) {
  const select = document.getElementById(selectId);
    if (!select) return;
  select.addEventListener('change', function() {
        const clientesFirmantes = obtenerClientesFirmantes();
        const cliente = clientesFirmantes.find(c => String(c.id) === String(this.value));
        setValueIfExists(cargoId, cliente ? cliente.cargo : '');
        setValueIfExists(cedulaId, cliente ? cliente.cedula : '');
        setValueIfExists(telefonoId, cliente ? cliente.telefono : '');
  });
}

// Buscar clientes por cédula/nombre en inputs de firmantes
function configurarBuscadoresFirmantes() {
  const config = [
    // Comercio
    { cedula: 'buscar_cedula_firmante1_comercio', nombre: 'buscar_nombre_firmante1_comercio', select: 'firmante1_comercio' },
    { cedula: 'buscar_cedula_firmante2_comercio', nombre: 'buscar_nombre_firmante2_comercio', select: 'firmante2_comercio' },
    // Consejo Comunal
    { cedula: 'buscar_cedula_firmante1_consejo', nombre: 'buscar_nombre_firmante1_consejo', select: 'firmante1_consejo' },
    { cedula: 'buscar_cedula_firmante2_consejo', nombre: 'buscar_nombre_firmante2_consejo', select: 'firmante2_consejo' },
    { cedula: 'buscar_cedula_firmante3_consejo', nombre: 'buscar_nombre_firmante3_consejo', select: 'firmante3_consejo' },
    { cedula: 'buscar_cedula_firmante4_consejo', nombre: 'buscar_nombre_firmante4_consejo', select: 'firmante4_consejo' },
    { cedula: 'buscar_cedula_firmante5_consejo', nombre: 'buscar_nombre_firmante5_consejo', select: 'firmante5_consejo' }
  ];
  config.forEach(({ cedula, nombre, select }) => {
    const cedulaInput = document.getElementById(cedula);
    const nombreInput = document.getElementById(nombre);
    if (!cedulaInput || !nombreInput) return;
    const filtrarYActualizar = () => {
      const filtro = {};
      filtro[select] = { cedula: cedulaInput.value, nombre: nombreInput.value };
      poblarSelectsFirmantes(filtro);
    };
    cedulaInput.addEventListener('input', filtrarYActualizar);
    nombreInput.addEventListener('input', filtrarYActualizar);
    // Botón buscar
    const btnBuscar = document.getElementById('btn_buscar_' + select);
    if (btnBuscar) btnBuscar.addEventListener('click', filtrarYActualizar);
  });
}

// Botones para agregar nuevo cliente desde el modal
function configurarBotonesNuevoCliente() {
  const config = [
    'btn_nuevo_firmante1_comercio', 'btn_nuevo_firmante2_comercio',
    'btn_nuevo_firmante1_consejo', 'btn_nuevo_firmante2_consejo',
    'btn_nuevo_firmante3_consejo', 'btn_nuevo_firmante4_consejo', 'btn_nuevo_firmante5_consejo'
  ];
  config.forEach(id => {
    const btn = document.getElementById(id);
    if (btn) btn.addEventListener('click', () => {
      // Limpiar el modal de cliente si es necesario
      // document.getElementById('form_cliente').reset();
    });
  });
}

// Guardar nuevo cliente desde el modal y actualizar selects
function agregarCliente(nombre, cedula, telefono, cargo) {
    const codigo = cedula || `TEMP-${Date.now()}`;
    clientesEjemplo.push({
        codigo,
        nombre: nombre || '',
        telefono: telefono || '',
        correo: '',
        estado: '',
        direccion: '',
        notas: '',
        cargo: cargo || ''
    });
  poblarSelectsFirmantes();
}

// Inicialización al cargar la página
document.addEventListener('DOMContentLoaded', function() {
  poblarSelectsFirmantes();
  configurarBuscadoresFirmantes();
  configurarBotonesNuevoCliente();
  // Asignar eventos de autollenado para selects de firmantes
  asignarDatosFirmante('firmante1_comercio', 'cargo_firmante1_comercio', 'cedula_firmante1_comercio', 'telefono_firmante1_comercio');
  asignarDatosFirmante('firmante2_comercio', 'cargo_firmante2_comercio', 'cedula_firmante2_comercio', 'telefono_firmante2_comercio');
  asignarDatosFirmante('firmante1_consejo', 'cargo_firmante1_consejo', 'cedula_firmante1_consejo', 'telefono_firmante1_consejo');
  asignarDatosFirmante('firmante2_consejo', 'cargo_firmante2_consejo', 'cedula_firmante2_consejo', 'telefono_firmante2_consejo');
  asignarDatosFirmante('firmante3_consejo', 'cargo_firmante3_consejo', 'cedula_firmante3_consejo', 'telefono_firmante3_consejo');
  asignarDatosFirmante('firmante4_consejo', 'cargo_firmante4_consejo', 'cedula_firmante4_consejo', 'telefono_firmante4_consejo');
  asignarDatosFirmante('firmante5_consejo', 'cargo_firmante5_consejo', 'cedula_firmante5_consejo', 'telefono_firmante5_consejo');
});



    // Demo user accounts
    let usuarios = [
        {
            nombre_usuario: 'admin',
            hash_contrasena: 'Admin123',
            id_rol: 'administrador',
            nombre_completo: 'Administrador General',
            correo: 'admin@heldersys.com',
            telefono: '',
            estado: 'activo',
            observaciones: ''
        },
        {
            nombre_usuario: 'vendedor1',
            hash_contrasena: 'Vendedor123',
            id_rol: 'vendedor',
            nombre_completo: 'Juan Pérez',
            correo: 'juan@heldersys.com',
            telefono: '',
            estado: 'activo',
            observaciones: ''
        },
        {
            nombre_usuario: 'cajero1',
            hash_contrasena: 'Cajero123',
            id_rol: 'cajero',
            nombre_completo: 'Carlos Gómez',
            correo: 'cajero1@heldersys.com',
            telefono: '',
            estado: 'activo',
            observaciones: ''
        },
        {
            nombre_usuario: 'auditor1',
            hash_contrasena: 'Auditor123',
            id_rol: 'auditor',
            nombre_completo: 'María Auditoría',
            correo: 'auditor1@heldersys.com',
            telefono: '',
            estado: 'activo',
            observaciones: ''
        }
    ];

    // Shortcuts options for each role
    const roleShortcuts = {
        administrador: [
            { id: 'nueva-factura', icon: 'fa-solid fa-file-invoice-dollar', title: 'Nueva Factura', page: 'factura' },
            { id: 'consultar-inventario', icon: 'fa-solid fa-boxes-stacked', title: 'Consultar Inventario', page: 'inventario' },
            { id: 'registrar-producto', icon: 'fa-solid fa-box-open', title: 'Registrar Producto', page: 'registrar_producto' },
            { id: 'gestionar-clientes', icon: 'fa-solid fa-users', title: 'Gestionar Clientes', page: 'clientes' },
            { id: 'generar-constancia', icon: 'fa-solid fa-file-signature', title: 'Generar Constancia', page: 'constancia_comunal' },
            { id: 'reportes', icon: 'fa-solid fa-chart-line', title: 'Reportes', page: 'reportes' }
        ],
        cajero: [
            { id: 'nueva-factura', icon: 'fa-solid fa-file-invoice-dollar', title: 'Nueva Factura', page: 'factura' },
            { id: 'nota-entrega', icon: 'fa-solid fa-file-lines', title: 'Nota de Entrega', page: 'nota_entrega' },
            { id: 'registrar-cliente', icon: 'fa-solid fa-user-plus', title: 'Registrar Cliente', page: 'clientes' },
            { id: 'generar-constancia', icon: 'fa-solid fa-file-signature', title: 'Generar Constancia', page: 'constancia_comunal' }
        ],
        vendedor: [
            { id: 'nota-entrega', icon: 'fa-solid fa-file-lines', title: 'Nota de Entrega', page: 'nota_entrega' },
            { id: 'registrar-cliente', icon: 'fa-solid fa-user-plus', title: 'Registrar Cliente', page: 'clientes' },
            { id: 'generar-constancia', icon: 'fa-solid fa-file-signature', title: 'Generar Constancia', page: 'constancia_comunal' }
        ]
    };

    const SHORTCUTS_STORAGE_KEY = 'heldersys.shortcuts.v1';

    function getShortcutOwner() {
        const owner = usuarioActual?.nombre_usuario || window.usuarioActual?.nombre_usuario || 'invitado';
        return String(owner).toLowerCase();
    }

    function getShortcutPrefs() {
        try {
            const raw = localStorage.getItem(SHORTCUTS_STORAGE_KEY);
            return raw ? JSON.parse(raw) : {};
        } catch {
            return {};
        }
    }

    function saveShortcutPrefs(prefs) {
        localStorage.setItem(SHORTCUTS_STORAGE_KEY, JSON.stringify(prefs || {}));
    }

    function getRoleShortcutOptions() {
        const rol = usuarioActual?.id_rol || window.usuarioActual?.id_rol;
        return roleShortcuts[rol] || [];
    }

    function normalizeIconClass(iconClass) {
        if (!iconClass || typeof iconClass !== 'string') return 'fa-solid fa-bolt';
        return iconClass.replace(/\bfas\b/g, 'fa-solid');
    }

    function getSelectedShortcutIds() {
        const disponibles = getRoleShortcutOptions();
        const porDefecto = disponibles.map(s => s.id);
        const prefs = getShortcutPrefs();
        const owner = getShortcutOwner();
        const guardados = Array.isArray(prefs[owner]) ? prefs[owner] : porDefecto;
        const validos = guardados.filter(id => disponibles.some(s => s.id === id));
        return validos.length ? validos : porDefecto;
    }

    function setSelectedShortcutIds(ids) {
        const prefs = getShortcutPrefs();
        prefs[getShortcutOwner()] = ids;
        saveShortcutPrefs(prefs);
    }

    function renderShortcutOptionsModal() {
        const container = document.getElementById('shortcuts-options-container');
        if (!container) return;

        const disponibles = getRoleShortcutOptions();
        const selectedSet = new Set(getSelectedShortcutIds());

        container.innerHTML = '';
        disponibles.forEach(shortcut => {
            const item = document.createElement('label');
            item.className = 'shortcut-item d-flex align-items-center gap-2 p-2 border rounded';
            item.innerHTML = `
                <input type="checkbox" class="form-check-input shortcut-option-check" value="${shortcut.id}" ${selectedSet.has(shortcut.id) ? 'checked' : ''}>
                <i class="${shortcut.icon}"></i>
                <span>${shortcut.title}</span>
            `;
            container.appendChild(item);
        });
    }

    // Certificate dynamic fields
    const certificateFields = {
        residencia: `
            <div class="form-group mb-3">
                <label class="form-label required-field">Tiempo de Residencia</label>
                <div class="input-group">
                    <input type="number" class="form-control" min="1" value="1">
                    <select class="form-select">
                        <option value="años">Años</option>
                        <option value="meses">Meses</option>
                    </select>
                </div>
            </div>
            <div class="form-group mb-3">
                <label class="form-label required-field">Dirección de Residencia</label>
                <textarea class="form-control" rows="3"></textarea>
            </div>
        `,
        solteria: `
            <div class="form-group mb-3">
                <label class="form-label">Testigo 1</label>
                <input type="text" class="form-control" placeholder="Nombre del testigo">
            </div>
            <div class="form-group mb-3">
                <label class="form-label">Cédula del Testigo 1</label>
                <input type="text" class="form-control" placeholder="V-00000000">
            </div>
            <div class="form-group mb-3">
                <label class="form-label">Testigo 2</label>
                <input type="text" class="form-control" placeholder="Nombre del testigo">
            </div>
            <div class="form-group mb-3">
                <label class="form-label">Cédula del Testigo 2</label>
                <input type="text" class="form-control" placeholder="V-00000000">
            </div>
        `,
        concubinato: `
            <div class="form-group mb-3">
                <label class="form-label required-field">Nombre de la Pareja</label>
                <input type="text" class="form-control">
            </div>
            <div class="form-group mb-3">
                <label class="form-label required-field">Cédula de la Pareja</label>
                <input type="text" class="form-control" placeholder="V-00000000">
            </div>
            <div class="form-group mb-3">
                <label class="form-label required-field">Tiempo de Concubinato</label>
                <div class="input-group">
                    <input type="number" class="form-control" min="1" value="1">
                    <select class="form-select">
                        <option value="años">Años</option>
                        <option value="meses">Meses</option>
                    </select>
                </div>
            </div>
        `,
        aval: `
            <div class="form-group mb-3">
                <label class="form-label required-field">Propósito de la Carta Aval</label>
                <textarea class="form-control" rows="3"></textarea>
            </div>
            <div class="form-group mb-3">
                <label class="form-label">Institución Destino</label>
                <input type="text" class="form-control">
            </div>
            <div class="form-group mb-3">
                <label class="form-label">Observaciones Adicionales</label>
                <textarea class="form-control" rows="2"></textarea>
            </div>
        `,
        abierta: `
            <div class="form-group mb-3">
                <label class="form-label required-field">Contenido de la Constancia</label>
                <textarea class="form-control" rows="8" placeholder="Escriba el contenido completo de la constancia..."></textarea>
            </div>
        `
    };

let usuarioEditandoIdx = null;

// Eliminar usuario (con tooltip)
function eliminarUsuario(idx) {
    Swal.fire({
        title: '¿Seguro que desea eliminar este usuario?',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
    }).then((result) => {
        if (result.isConfirmed) {
            usuarios.splice(idx, 1);
            renderUsuarios();
            Swal.fire({
                icon: 'success',
                title: 'Usuario eliminado',
                timer: 1200,
                showConfirmButton: false
            });
        }
    });
}

// Editar usuario (carga datos en el formulario)
// --- Imagen de perfil usuario ---
document.getElementById('imagen_usuario').addEventListener('change', function(e) {
    const file = e.target.files[0];
    const preview = document.getElementById('preview_imagen_usuario');
    if (file) {
        const reader = new FileReader();
        reader.onload = function(evt) {
            preview.src = evt.target.result;
            preview.dataset.base64 = evt.target.result;
        };
        reader.readAsDataURL(file);
    } else {
        preview.src = "https://ui-avatars.com/api/?name=Usuario";
        preview.dataset.base64 = "";
    }
});

// --- Editar usuario ---
function editarUsuario(idx) {
    const u = usuarios[idx];
    usuarioEditandoIdx = idx;
    document.getElementById('usuario_nombre').value = u.nombre_usuario;
    document.getElementById('usuario_completo').value = u.nombre_completo;
    document.getElementById('usuario_email').value = u.correo;
    document.getElementById('usuario_telefono').value = u.telefono || '';
    document.getElementById('usuario_rol').value = u.id_rol === 'auditor' ? 'consulta' : u.id_rol;
    document.getElementById('usuario_estado').value = u.estado || 'activo';
    document.getElementById('usuario_observaciones').value = u.observaciones || '';
    document.getElementById('usuario_contrasena').value = u.hash_contrasena || '';
    document.getElementById('btn_guardar_usuario').textContent = 'Actualizar Usuario';
    document.getElementById('btn_cancelar_edicion_usuario').classList.remove('d-none');
    // Imagen de perfil
    const preview = document.getElementById('preview_imagen_usuario');
    preview.src = u.imagen_perfil || "https://ui-avatars.com/api/?name=" + encodeURIComponent(u.nombre_completo || u.nombre_usuario);
    preview.dataset.base64 = u.imagen_perfil || "";
}

// --- Cancelar edición ---
document.getElementById('btn_cancelar_edicion_usuario').addEventListener('click', function() {
    usuarioEditandoIdx = null;
    document.getElementById('form_usuario').reset();
    document.getElementById('btn_guardar_usuario').textContent = 'Guardar Usuario';
    this.classList.add('d-none');
    // Reset preview
    const preview = document.getElementById('preview_imagen_usuario');
    preview.src = "https://ui-avatars.com/api/?name=Usuario";
    preview.dataset.base64 = "";
});

// --- Guardar o actualizar usuario ---
document.getElementById('form_usuario').addEventListener('submit', function(e) {
    e.preventDefault();
    const nombre_usuario = document.getElementById('usuario_nombre').value.trim();
    const nombre_completo = document.getElementById('usuario_completo').value.trim();
    const correo = document.getElementById('usuario_email').value.trim();
    const telefono = document.getElementById('usuario_telefono')?.value.trim() || '';
    let id_rol = document.getElementById('usuario_rol').value;
    if (id_rol === 'consulta') id_rol = 'auditor';
    const estado = document.getElementById('usuario_estado').value;
    const observaciones = document.getElementById('usuario_observaciones')?.value.trim() || '';
    const hash_contrasena = document.getElementById('usuario_contrasena').value.trim();
    const imagen_perfil = document.getElementById('preview_imagen_usuario').dataset.base64 || "";

    if (!nombre_usuario || !nombre_completo || !correo || !id_rol || !hash_contrasena) {
        Swal.fire('Faltan datos', 'Completa todos los campos obligatorios.', 'warning');
        return;
    }

    const nuevoUsuario = {
        nombre_usuario,
        hash_contrasena,
        id_rol,
        nombre_completo,
        correo,
        telefono,
        estado,
        observaciones,
        imagen_perfil
    };

    if (usuarioEditandoIdx !== null) {
        usuarios[usuarioEditandoIdx] = nuevoUsuario;
        usuarioEditandoIdx = null;
        document.getElementById('btn_guardar_usuario').textContent = 'Guardar Usuario';
        document.getElementById('btn_cancelar_edicion_usuario').classList.add('d-none');
        Swal.fire({
            icon: 'success',
            title: 'Usuario actualizado',
            timer: 1200,
            showConfirmButton: false
        });
    } else {
        usuarios.push(nuevoUsuario);
        Swal.fire({
            icon: 'success',
            title: 'Usuario guardado',
            timer: 1200,
            showConfirmButton: false
        });
    }
    renderUsuarios();
    this.reset();
    // Reset preview
    const preview = document.getElementById('preview_imagen_usuario');
    preview.src = "https://ui-avatars.com/api/?name=Usuario";
    preview.dataset.base64 = "";
    document.getElementById('btn_cancelar_edicion_usuario').classList.add('d-none');
});

// --- Renderizar tabla de usuarios (agrega imagen de perfil) ---
function renderUsuarios() {
    const tbody = document.querySelector('#usuarios-page tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    usuarios.forEach((u, idx) => {
        let rolMostrar = '';
        switch (u.id_rol) {
            case 'administrador': rolMostrar = 'Administrador'; break;
            case 'cajero': rolMostrar = 'Cajero'; break;
            case 'vendedor': rolMostrar = 'Vendedor'; break;
            case 'auditor': rolMostrar = 'Consulta/Auditor'; break;
            default: rolMostrar = u.id_rol;
        }
        const imgSrc = u.imagen_perfil || "https://ui-avatars.com/api/?name=" + encodeURIComponent(u.nombre_completo || u.nombre_usuario);
        tbody.innerHTML += `
            <tr>
                <td>
                    <img src="${imgSrc}" alt="perfil" style="width:32px;height:32px;border-radius:50%;object-fit:cover;margin-right:6px;">
                    ${u.nombre_usuario}
                </td>
                <td>${u.nombre_completo}</td>
                <td>${u.correo}</td>
                <td>${rolMostrar}</td>
                <td>${u.estado || ''}</td>
                <td>
                    <button class="btn btn-sm btn-outline-primary" title="Editar usuario" onclick="editarUsuario(${idx})" data-bs-toggle="tooltip" data-bs-placement="top">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-sm btn-outline-danger" title="Eliminar usuario" onclick="eliminarUsuario(${idx})" data-bs-toggle="tooltip" data-bs-placement="top">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `;
    });
    // Inicializar tooltips Bootstrap
    const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
    tooltipTriggerList.forEach(function (tooltipTriggerEl) {
        new bootstrap.Tooltip(tooltipTriggerEl);
    });
}

// Cambiar texto del botón al limpiar el formulario
document.getElementById('form_usuario').addEventListener('reset', function() {
    usuarioEditandoIdx = null;
    document.getElementById('btn_guardar_usuario').textContent = 'Guardar Usuario';
});

// Asegúrate de que el botón tenga el id btn_guardar_usuario en tu HTML:
// 
    // Render inicial
    renderUsuarios();

    // Current user data
    let usuarioActual = null;
    let esPrimerLogin = false;

    // Document Ready
    document.addEventListener('DOMContentLoaded', () => {
        if (!usuarioActual && window.usuarioActual) {
            usuarioActual = window.usuarioActual;
        }

        // Login form submission
        const formLoginUsuario = document.getElementById('form-login-usuario');
        if (formLoginUsuario) formLoginUsuario.addEventListener('submit', handleLogin);

        // Logout button
        const logoutBtn = document.getElementById('cerrar_sesion') || document.getElementById('logout');
        if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);
// ...existing code...

        // Edit shortcuts button
        const editShortcutsBtn = document.getElementById('edit-shortcuts');
        if (editShortcutsBtn) {
            editShortcutsBtn.addEventListener('click', () => {
                renderShortcutOptionsModal();
                const shortcutsModal = new bootstrap.Modal(document.getElementById('editShortcutsModal'));
                shortcutsModal.show();
            });
        }

        const saveShortcutsBtn = document.getElementById('save-shortcuts-btn');
        if (saveShortcutsBtn) {
            saveShortcutsBtn.addEventListener('click', () => {
                const checks = document.querySelectorAll('.shortcut-option-check:checked');
                const selected = Array.from(checks).map(c => c.value);
                if (!selected.length) {
                    Swal.fire('Atención', 'Selecciona al menos un atajo.', 'warning');
                    return;
                }

                setSelectedShortcutIds(selected);
                loadShortcuts();

                const modalEl = document.getElementById('editShortcutsModal');
                const modal = bootstrap.Modal.getInstance(modalEl);
                if (modal) modal.hide();

                Swal.fire({ icon: 'success', title: 'Atajos actualizados', timer: 1200, showConfirmButton: false });
            });
        }

        // Certificate type selection
        const tipoConstanciaComunal = document.getElementById('tipo_constancia_comunal');
        if (tipoConstanciaComunal) tipoConstanciaComunal.addEventListener('change', updateCertificateFields);

        // Product form submission
        const formProducto = document.getElementById('form_producto') || document.getElementById('form-producto');
        if (formProducto) {
            formProducto.addEventListener('submit', handleProductSubmit);
        }

        // Save password button
        const guardarContrasenaBtn = document.getElementById('guardar-contrasena');
        if (guardarContrasenaBtn) guardarContrasenaBtn.addEventListener('click', saveNewPassword);

        // Password strength meter
        const nuevaContrasena = document.getElementById('nueva-contrasena');
        if (nuevaContrasena) {
            nuevaContrasena.addEventListener('input', updatePasswordStrength);
        }

        // Help button
        const helpButton = document.getElementById('help-button');
        if (helpButton) helpButton.addEventListener('click', showHelp);

        // Set Tooltips for all elements with data-bs-toggle="tooltip"
        initTooltips();

        // Si hay sesión automática (desarrollo), renderiza atajos al iniciar
        loadShortcuts();
    });

    // Handle login form submission
    function handleLogin(event) {
        event.preventDefault();
        
        const nombre_usuario = document.getElementById('nombre_usuario').value;
        const hash_contrasena = document.getElementById('contrasena').value;
        
        // Show loading
        showLoading();
        
        // Simulate API call
        setTimeout(() => {
            const usuario = usuarios.find(u => u.nombre_usuario.toLowerCase() === nombre_usuario.toLowerCase() && u.hash_contrasena === hash_contrasena);
            
            if (usuario) {
                usuarioActual = usuario;
                
                // Check if it's the Admin's first login
                if (usuario.nombre_usuario === 'Admin' && usuario.hash_contrasena === 'Admin123') {
                    esPrimerLogin = true;
                    hideLoading();
                    const resetModal = new bootstrap.Modal(document.getElementById('resetPasswordModal'));
                    resetModal.show();
                } else {
                    completeLogin();
                }
            } else {
                hideLoading();
                Swal.fire({
                    icon: 'error',
                    title: 'Error de Autenticación',
                    text: 'Usuario o contraseña incorrectos.',
                    confirmButtonText: 'Intentar de nuevo'
                });
            }
        }, 1000);
    }

    // Complete login after password change (if needed)
    function completeLogin() {
        // Update UI with user info
        setTextIfExists('nombre_completo', usuarioActual.nombre_completo);
        setTextIfExists('iniciales_usuario', usuarioActual.nombre_completo.charAt(0));
        setTextIfExists('bienvenida_usuario', usuarioActual.nombre_completo);
        
        // Show/hide role-specific menus
        if (usuarioActual.id_rol === 'administrador') {
            document.getElementById('menu-inventario')?.classList.remove('d-none');
            document.getElementById('menu-configuracion')?.classList.remove('d-none');
            document.getElementById('menu-cuentas_cobrar')?.classList.remove('d-none');
        }
        
        // Load user shortcuts
        loadShortcuts();
        
        // Switch from login to app view
        document.getElementById('login-screen')?.classList.add('d-none');
        document.getElementById('app-container')?.classList.remove('d-none');
        
        // Hide loading
        hideLoading();
        
        // Show welcome message
        Swal.fire({
            icon: 'success',
            title: '¡Bienvenido!',
            text: `Has iniciado sesión como ${usuarioActual.nombre_completo}`,
            timer: 2000,
            timerProgressBar: true,
            showConfirmButton: false
        });
    }

    // Handle logout
    function handleLogout() {
        Swal.fire({
            title: '¿Cerrar Sesión?',
            text: '¿Estás seguro que deseas salir del sistema?',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Sí, cerrar sesión',
            cancelButtonText: 'Cancelar'
        }).then((result) => {
            if (result.isConfirmed) {
                showLoading();
                
                setTimeout(() => {
                    usuarioActual = null;
                    document.getElementById('app-container')?.classList.add('d-none');
                    document.getElementById('login-screen')?.classList.remove('d-none');
                    setValueIfExists('nombre_usuario', '');
                    setValueIfExists('contrasena', '');
                    hideLoading();
                }, 1000);
            }
        });
    }


    // Navigate to page
    // --- Navegación global entre páginas ---
    function navigateToPage(e) {
    // Prevenir comportamiento por defecto si es un evento
    if (e && e.preventDefault) e.preventDefault();
    
    // Obtener la página objetivo
    const page = this.getAttribute('data-page');
    if (!page) return;
    
    // Debug: mostrar qué página se está intentando cargar
    console.log('Intentando navegar a:', page);
    
    // Ocultar todas las páginas
    document.querySelectorAll('.page').forEach(p => {
        p.style.display = 'none';
        p.classList.remove('active'); // Asegurar que ninguna tenga clase active
    });
    
    // Mostrar la página seleccionada
    const pageDiv = document.getElementById(page + '-page');
    if (pageDiv) {
        pageDiv.style.display = '';
        pageDiv.classList.add('active'); // Marcar como activa
        console.log('Página mostrada:', page);
        if (page === 'dashboard' && typeof loadShortcuts === 'function') {
            loadShortcuts();
        }
    } else {
        console.error('No se encontró la página:', page + '-page');
    }
    
    // Actualizar menú activo
    document.querySelectorAll('.sidebar-menu li').forEach(li => {
        li.classList.remove('active');
    });
    
    // Marcar el elemento del menú como activo
    let li = this.closest('li');
    if (li) {
        li.classList.add('active');
        console.log('Menú activado:', li);
    }
    
    // Manejar submenús
    const submenu = this.closest('.sidebar-submenu');
    if (submenu) {
        submenu.classList.add('show');
        const parentLi = submenu.closest('li.has-submenu');
        if (parentLi) parentLi.classList.add('active');
    }
    
    // Cerrar otros submenús
    document.querySelectorAll('.sidebar-submenu').forEach(ul => {
        if (ul !== submenu) ul.classList.remove('show');
    });
    
    // Cerrar sidebar en móvil
    if (window.innerWidth <= 991) {
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('sidebarOverlay');
        if (sidebar) sidebar.classList.remove('open');
        if (overlay) overlay.classList.remove('active');
    }
}

// Asignar eventos después de que el DOM esté completamente cargado
document.addEventListener('DOMContentLoaded', function() {
    console.log('DOM cargado - Configurando navegación');
    
    // Asignar evento a todos los enlaces de navegación
    const pageLinks = document.querySelectorAll('[data-page]');
    console.log('Encontrados', pageLinks.length, 'enlaces de navegación');
    
    pageLinks.forEach(link => {
        link.addEventListener('click', navigateToPage);
    });
    
    // Mostrar solo la página dashboard al inicio
    document.querySelectorAll('.page').forEach(p => {
        p.style.display = 'none';
        p.classList.remove('active');
    });
    
    const dashboardDiv = document.getElementById('dashboard-page');
    if (dashboardDiv) {
        dashboardDiv.style.display = '';
        dashboardDiv.classList.add('active');
        console.log('Dashboard mostrado');
    }
    
    // Marcar dashboard como activo en el menú
    const dashboardLink = document.querySelector('[data-page="dashboard"]');
    if (dashboardLink && dashboardLink.closest('li')) {
        dashboardLink.closest('li').classList.add('active');
        console.log('Menú dashboard activado');
    }

    // Asegurar carga de atajos en el dashboard inicial
    if (typeof loadShortcuts === 'function') {
        loadShortcuts();
    }
});

// Hacer la función accesible globalmente si es necesario
window.navigateToPage = navigateToPage;
    

    // Load user shortcuts
    function loadShortcuts() {
        const shortcutsContainer = document.getElementById('shortcuts-container');
        if (!shortcutsContainer) return;
        shortcutsContainer.innerHTML = '';

        // Sincronizar con sesión automática en index.html si aplica
        if (!usuarioActual && window.usuarioActual) {
            usuarioActual = window.usuarioActual;
        }
        
        // Get shortcuts for current user role
        if (!usuarioActual || !usuarioActual.id_rol) {
            // No hay usuario logueado, no cargar atajos
            shortcutsContainer.innerHTML = '<p class="text-muted mb-0">No hay sesión activa para mostrar atajos.</p>';
            return;
        }
        const disponibles = roleShortcuts[usuarioActual.id_rol] || [];
        const selectedIds = new Set(getSelectedShortcutIds());
        const shortcuts = disponibles.filter(s => selectedIds.has(s.id));

        if (!shortcuts.length) {
            shortcutsContainer.innerHTML = '<p class="text-muted mb-0">No hay atajos seleccionados.</p>';
            return;
        }
        
        // Add shortcut cards to container
        shortcuts.forEach(shortcut => {
            const iconClass = normalizeIconClass(shortcut.icon);
            const shortcutCard = document.createElement('div');
            shortcutCard.className = 'shortcut-card';
            shortcutCard.setAttribute('data-page', shortcut.page);
            shortcutCard.innerHTML = `
                <div class="shortcut-icon">
                    <i class="${iconClass}"></i>
                </div>
                <p class="shortcut-title">${shortcut.title}</p>
                <button class="btn btn-sm btn-outline-secondary btn-edit" title="Editar">
                    <i class="fas fa-cog"></i>
                </button>
            `;
            
            shortcutCard.addEventListener('click', navigateToPage);
            shortcutsContainer.appendChild(shortcutCard);
        });
    }

    // Update certificate fields based on selected type
    function updateCertificateFields() {
        const tipo_constancia = document.getElementById('tipo_constancia_comunal')?.value;
        const datos_constancia = document.getElementById('datos_constancia_comunal');
        if (!datos_constancia) return;
        
        if (tipo_constancia && certificateFields[tipo_constancia]) {
            datos_constancia.innerHTML = certificateFields[tipo_constancia];
        } else {
            datos_constancia.innerHTML = '<p class="text-muted">Seleccione un tipo de constancia para ver los campos correspondientes.</p>';
        }
    }

    // Handle product form submission
    function handleProductSubmit(event) {
        event.preventDefault();
        
        showLoading();
        
        setTimeout(() => {
            hideLoading();
            Swal.fire({
                icon: 'success',
                title: 'Producto Guardado',
                text: 'El producto se ha registrado correctamente.',
                confirmButtonText: 'Aceptar'
            }).then(() => {
                // Navigate back to inventory
                const inventoryPage = document.getElementById('inventario-page');
                document.querySelectorAll('.page').forEach(page => {
                    page.classList.remove('active');
                });
                inventoryPage.classList.add('active');
            });
        }, 1000);           
    }

    // Save new password
    function saveNewPassword() {
        const contrasena_actual = document.getElementById('contrasena-actual').value;
        const nueva_contrasena = document.getElementById('nueva-contrasena').value;
        const confirmar_contrasena = document.getElementById('confirmar-contrasena').value;
        
        // Validate inputs
        if (!contrasena_actual || !nueva_contrasena || !confirmar_contrasena) {
            Swal.fire({
                icon: 'error',
                title: 'Campos Incompletos',
                text: 'Por favor complete todos los campos.',
                confirmButtonText: 'Aceptar'
            });
            return;
        }
        
        // Check if current password is correct
        if (esPrimerLogin && contrasena_actual !== 'Admin123') {
            Swal.fire({
                icon: 'error',
                title: 'Contraseña Incorrecta',
                text: 'La contraseña actual no es correcta.',
                confirmButtonText: 'Aceptar'
            });
            return;
        }
        
        // Check if passwords match
        if (nueva_contrasena !== confirmar_contrasena) {
            Swal.fire({
                icon: 'error',
                title: 'Las Contraseñas No Coinciden',
                text: 'La nueva contraseña y la confirmación deben ser iguales.',
                confirmButtonText: 'Aceptar'
            });
            return;
        }
        
        // Check password strength
        if (nueva_contrasena.length < 8) {
            Swal.fire({
                icon: 'error',
                title: 'Contraseña Débil',
                text: 'La contraseña debe tener al menos 8 caracteres.',
                confirmButtonText: 'Aceptar'
            });
            return;
        }
        
        showLoading();
        
        // Simulate API call
        setTimeout(() => {
            // Update user password
            const userIndex = usuarios.findIndex(u => u.nombre_usuario === usuarioActual.nombre_usuario);
            usuarios[userIndex].hash_contrasena = nueva_contrasena;
            
            hideLoading();
            
            // Close modal
            const resetModal = bootstrap.Modal.getInstance(document.getElementById('resetPasswordModal'));
            resetModal.hide();
            
            Swal.fire({
                icon: 'success',
                title: 'Contraseña Actualizada',
                text: 'Su contraseña ha sido actualizada exitosamente.',
                confirmButtonText: 'Aceptar'
            }).then(() => {
                if (esPrimerLogin) {
                    esPrimerLogin = false;
                    completeLogin();
                }
            });
        }, 1000);
    }

    // Update password strength indicator
    function updatePasswordStrength() {
        const password = document.getElementById('nueva-contrasena').value;
        const strengthBar = document.getElementById('barra-fuerza-contrasena');
        
        let strength = 0;
        
        if (password.length > 6) strength += 25;
        if (password.length > 8) strength += 25;
        if (password.match(/[A-Z]/)) strength += 25;
        if (password.match(/[0-9]/)) strength += 25;
        
        strengthBar.style.width = `${strength}%`;
        
        if (strength < 50) {
            strengthBar.className = 'progress-bar bg-danger';
        } else if (strength < 75) {
            strengthBar.className = 'progress-bar bg-warning';
        } else {
            strengthBar.className = 'progress-bar bg-success';
        }
    }

    // Show help dialog
    function showHelp() {
        Swal.fire({
            title: 'Ayuda del Sistema',
            html: `
                <div class="text-start">
                    <h5>Navegación Rápida</h5>
                    <p>Usa los atajos del dashboard para acceder rápidamente a las funciones más utilizadas.</p>
                    
                    <h5>Menú Lateral</h5>
                    <p>El menú lateral contiene todas las funciones disponibles según tu rol de usuario.</p>
                    
                    <h5>Personalización</h5>
                    <p>Puedes personalizar tus atajos haciendo clic en "Editar Atajos".</p>
                </div>
            `,
            confirmButtonText: 'Entendido'
        });
    }

    // Initialize Bootstrap tooltips
    function initTooltips() {
        const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
        tooltipTriggerList.map(function (tooltipTriggerEl) {
            return new bootstrap.Tooltip(tooltipTriggerEl);
        });
    }

    // Show loading overlay
    function showLoading() {
        document.getElementById('loading-overlay').classList.remove('d-none');
    }

    // Hide loading overlay
    function hideLoading() {
        document.getElementById('loading-overlay').classList.add('d-none');
    }
/*
    // PDF Generator function for purchase orders
    document.getElementById('generate-pdf-order').addEventListener('click', async function() {
        try {
            showLoading();
            
            // Get order data
            const provider = document.getElementById('order-provider').options[document.getElementById('order-provider').selectedIndex].text;
            const orderDate = document.getElementById('order-date').value;
            
            // Get items from table
            const itemRows = document.querySelectorAll('#order-items tbody tr');
            const items = [];
            
            itemRows.forEach(row => {
                const code = row.querySelector('td:nth-child(1) input').value;
                const description = row.querySelector('td:nth-child(2) input').value;
                const qty = row.querySelector('td:nth-child(3) input').value;
                
                if (code && description && qty) {
                    items.push({
                        code: code,
                        description: description,
                        qty: parseInt(qty),
                        unitPrice: 0 // Price will be filled by supplier
                    });
                }
            });
            
            // Prepare data for PDF Loop
            const orderData = {
                template: "invoice",
                fields: {
                    invoiceNumber: "ORDER-" + new Date().getTime(),
                    date: orderDate || new Date().toISOString().split('T')[0],
                    customer: {
                        name: provider || "Proveedor no especificado",
                        address: "Dirección del proveedor"
                    },
                    items: items,
                    total: 0 // Total will be calculated by supplier
                },
                footer: "Realizado en Helder's",
                qrCodeUrl: "https://example.com/qr/ORD-" + new Date().getTime()
            };
            
            // Call the PDF Loop API
            const response = await fetch('https://magicloops.dev/api/loop/2f48bb3f-30a8-4df9-a2b4-e62b3ae2dc1c/run', {
                method: 'POST',
                body: JSON.stringify(orderData),
            });
            
            const responseData = await response.json();
            
            hideLoading();
            
            if (responseData.pdf) {
                // Open PDF in new tab or download it
                const pdfWindow = window.open();
                pdfWindow.document.write('<iframe width="100%" height="100%" src="data:application/pdf;base64,' + responseData.pdf + '"></iframe>');
            } else {
                Swal.fire({
                    icon: 'error',
                    title: 'Error',
                    text: 'No se pudo generar el PDF. Intente nuevamente.',
                });
            }
        } catch (error) {
            hideLoading();
            Swal.fire({
                icon: 'error',
                title: 'Error',
                text: 'Ocurrió un error al generar el PDF: ' + error.message,
            });
        }
    });*/

// --- Mostrar detalle de producto/servicio en modal ---
// Simulación de datos, reemplazar por fetch real de BD si aplica
let inventarioEjemploOriginal = [
  {
    codigo: 'SP001',
    nombre: 'Impresión B/N',
    descripcion: 'Servicio de impresión blanco y negro',
    stock: 'N/A',
    img: 'https://images.unsplash.com/photo-1654931800100-2ecf6eee7c64?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3NjkwMjR8MHwxfHNlYXJjaHwxNHx8cGFwYmVsaGF8ZW51fDB8fHx8MTc1MjQ0MDMxNXww&ixlib=rb-4.1.0&q=80&w=1080',
    detal: 0.10,
    mayor: 0.08,
    mayormayor: 0.07,
    proveedor: 'Servicios Rápidos C.A.',
    categoria: 'Servicios',
    barras: '000000000001',
    observaciones: 'Impresión láser calidad media.'
  },
  {
    codigo: 'P001',
    nombre: 'Bolígrafo Azul',
    descripcion: 'Bolígrafo tinta azul, punta fina',
    stock: 120,
    img: 'https://images.unsplash.com/photo-1515378791036-0648a3ef77b2?auto=format&fit=crop&w=400&q=80',
    detal: 0.50,
    mayor: 0.45,
    mayormayor: 0.40,
    proveedor: 'Papelería Express',
    categoria: 'Papelería',
    barras: '1234567890123',
    observaciones: 'Producto importado.'
  },
  {
    codigo: 'P002',
    nombre: 'Lápiz HB',
    descripcion: 'Lápiz grafito HB, madera natural',
    stock: 85,
    img: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=400&q=80',
    detal: 0.35,
    mayor: 0.30,
    mayormayor: 0.25,
    proveedor: 'Papelería Express',
    categoria: 'Papelería',
    barras: '9876543210987',
    observaciones: 'Ideal para escolares.'
  },
  {
    codigo: 'P003',
    nombre: 'Resma de Papel Carta',
    descripcion: 'Resma de 500 hojas tamaño carta',
    stock: 40,
    img: 'https://images.unsplash.com/photo-1464983953574-0892a716854b?auto=format&fit=crop&w=400&q=80',
    detal: 5.00,
    mayor: 4.80,
    mayormayor: 4.50,
    proveedor: 'Distribuidora Papelera',
    categoria: 'Papelería',
    barras: '1122334455667',
    observaciones: 'Papel blanco 75g.'
  },
  {
    codigo: 'SP002',
    nombre: 'Escaneo de Documentos',
    descripcion: 'Servicio de escaneo digital por página',
    stock: 'N/A',
    img: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=400&q=80',
    detal: 0.20,
    mayor: 0.18,
    mayormayor: 0.15,
    proveedor: 'Servicios Rápidos C.A.',
    categoria: 'Servicios',
    barras: '000000000002',
    observaciones: 'Entrega inmediata.'
  }
];
let inventarioEjemplo = [];
// Inicializar el array temporal al cargar la página
document.addEventListener('DOMContentLoaded', function() {
  inventarioEjemplo = inventarioEjemploOriginal.map(item => ({ ...item }));
});

// --- FUNCIÓN GLOBAL PARA EDITAR PRODUCTO DESDE INVENTARIO ---
function editarProducto(codigo) {
  // Buscar el producto/servicio por código
  const item = inventarioEjemplo.find(p => p.codigo === codigo);
  if (!item) return;
  // Mostrar el modal de edición
  const modal = new bootstrap.Modal(document.getElementById('editarProductoModal'));
  // Rellenar los campos del formulario del modal
  document.getElementById('edit_codigo_producto').value = item.codigo || '';
  document.getElementById('edit_nombre_producto').value = item.nombre || '';
  document.getElementById('edit_descripcion_producto').value = item.descripcion || '';
  document.getElementById('edit_stock_producto').value = item.stock !== 'N/A' ? item.stock : '';
  document.getElementById('edit_proveedor_producto').value = item.proveedor || '';
  document.getElementById('edit_categoria_producto').value = item.categoria || '';
  document.getElementById('edit_barras_producto').value = item.barras || '';
  document.getElementById('edit_precio_detal_producto').value = item.detal || '';
  document.getElementById('edit_precio_mayor_producto').value = item.mayor || '';
  document.getElementById('edit_precio_mmayor_producto').value = item.mayormayor || '';
  document.getElementById('edit_observaciones_producto').value = item.observaciones || '';
  // Imagen actual: mostrar preview y setear input oculto
  const imgPreview = document.getElementById('edit_img_preview');
  if (imgPreview) imgPreview.src = item.img || '';
  const imgInput = document.getElementById('edit_img_producto');
  if (imgInput) imgInput.value = '';
  // Guardar la url actual en un input oculto (para saber si no se cambia)
  const imgUrlInput = document.getElementById('edit_img_url_producto');
  if (imgUrlInput) imgUrlInput.value = item.img || '';
  // Mostrar el modal
  modal.show();
}

function mostrarDetalleProducto(codigo) {
  // Buscar producto/servicio por código
  const item = inventarioEjemplo.find(p => p.codigo === codigo);
  if (!item) return;
  document.getElementById('detalle_img').src = item.img || '';
  document.getElementById('detalle_nombre').textContent = item.nombre || '';
  document.getElementById('detalle_descripcion').textContent = item.descripcion || '';
  document.getElementById('detalle_codigo').textContent = item.codigo || '';
  document.getElementById('detalle_stock').textContent = item.stock || '';
  // Extras para demo (puedes mapear a tus datos reales)
  document.getElementById('detalle_proveedor').textContent = item.proveedor || '-';
  document.getElementById('detalle_categoria').textContent = item.categoria || '-';
  document.getElementById('detalle_barras').textContent = item.barras || '-';
  document.getElementById('detalle_observaciones').textContent = item.observaciones || '-';
  // Precios Detal
  document.getElementById('detalle_precio_detal_usd').textContent = `$${item.detal.toFixed(2)}`;
  document.getElementById('detalle_precio_detal_bs').textContent = `Bs. ${(item.detal * tasaUsdBs).toLocaleString('es-VE', {minimumFractionDigits:2})}`;
  document.getElementById('detalle_precio_detal_cop').textContent = `COP ${(item.detal * tasaUsdCop).toLocaleString('es-CO', {minimumFractionDigits:2})}`;
  // Precios Mayor
  document.getElementById('detalle_precio_mayor_usd').textContent = `$${item.mayor.toFixed(2)}`;
  document.getElementById('detalle_precio_mayor_bs').textContent = `Bs. ${(item.mayor * tasaUsdBs).toLocaleString('es-VE', {minimumFractionDigits:2})}`;
  document.getElementById('detalle_precio_mayor_cop').textContent = `COP ${(item.mayor * tasaUsdCop).toLocaleString('es-CO', {minimumFractionDigits:2})}`;
  // Precios Mayor-Mayor
  document.getElementById('detalle_precio_mmayor_usd').textContent = `$${item.mayormayor.toFixed(2)}`;
  document.getElementById('detalle_precio_mmayor_bs').textContent = `Bs. ${(item.mayormayor * tasaUsdBs).toLocaleString('es-VE', {minimumFractionDigits:2})}`;
  document.getElementById('detalle_precio_mmayor_cop').textContent = `COP ${(item.mayormayor * tasaUsdCop).toLocaleString('es-CO', {minimumFractionDigits:2})}`;
}

document.addEventListener('hidden.bs.modal', function () {
  // Elimina cualquier backdrop que quede visible
  document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
  // Elimina la clase 'modal-open' del body si existe
  document.body.classList.remove('modal-open');
});

document.getElementById('toggle_contrasena').addEventListener('click', function() {
    const input = document.getElementById('usuario_contrasena');
    const icon = document.getElementById('icono_ojo_contrasena');
    if (input.type === 'password') {
        input.type = 'text';
        icon.classList.remove('fa-eye');
        icon.classList.add('fa-eye-slash');
    } else {
        input.type = 'password';
        icon.classList.remove('fa-eye-slash');
        icon.classList.add('fa-eye');
    }
});



// --- Consulta de Documentos de Ventas ---

// Ejemplo de documentos generados (simulación)
let documentosVentas = [
    {
        tipo: "factura",
        numero: "F-0001",
        cliente: "Juan Pérez",
        usuario: "admin",
        fecha: "2025-07-31",
        hora: "10:15",
        tipo_pago: "credito",   
        monto: 120.00,
        detalle: [
            { producto: "Bolígrafo Azul", cantidad: 2, precio: 0.5 },
            { producto: "Resma de Papel Carta", cantidad: 1, precio: 5.0 }
        ]
    },
    {
        tipo: "nota_entrega",
        numero: "N-0020",
        cliente: "Empresa XYZ",
        usuario: "vendedor1",
        fecha: "2025-07-30",
        hora: "16:40",
        tipo_pago: "contado",  
        monto: 350.00,
        detalle: [
            { producto: "Lápiz HB", cantidad: 10, precio: 0.35 },
            { producto: "Escaneo de Documentos", cantidad: 5, precio: 0.2 }
        ]
    },
    {
        tipo: "presupuesto",
        numero: "P-0012",
        cliente: "María González",
        usuario: "cajero1",
        fecha: "2025-07-29",
        hora: "09:05",
        monto: 80.00,
        detalle: [
            { producto: "Impresión B/N", cantidad: 100, precio: 0.1 }
        ]
    }
];

// Renderizar documentos en la tabla
function renderDocumentosVentas(filtroDesde = null, filtroHasta = null, tipo = "") {
    const tbody = document.getElementById('tbody_documentos_ventas');
    if (!tbody) return;
    tbody.innerHTML = '';
    let docs = documentosVentas;
    if (filtroDesde || filtroHasta || tipo) {
        docs = documentosVentas.filter(d => {
            const cumpleFecha = (!filtroDesde || d.fecha >= filtroDesde) && (!filtroHasta || d.fecha <= filtroHasta);
            const cumpleTipo = !tipo || d.tipo === tipo;
            return cumpleFecha && cumpleTipo;
        });
    }
    docs.forEach((d, idx) => {
        let tipoMostrar = '';
        switch (d.tipo) {
            case 'factura': tipoMostrar = 'Factura'; break;
            case 'nota_entrega': tipoMostrar = 'Nota de Entrega'; break;
            case 'presupuesto': tipoMostrar = 'Presupuesto'; break;
            default: tipoMostrar = d.tipo;
        }
        tbody.innerHTML += `
            <tr>
                <td>${tipoMostrar}</td>
                <td>${d.numero}</td>
                <td>${d.cliente}</td>
                <td>${d.usuario}</td>
                <td>${d.fecha}</td>
                <td>${d.hora}</td>
                <td>$${d.monto.toFixed(2)}</td>
                <td>
                    <button class="btn btn-sm btn-outline-info" onclick="verDetalleDocumento(${idx})" title="Ver Detalle"><i class="fas fa-eye"></i></button>
                </td>
            </tr>
        `;
    });
}

// Mostrar detalle del documento en modal
window.verDetalleDocumento = function(idx) {
    const d = documentosVentas[idx];
    if (!d) return;
    const btnReimprimir = document.getElementById('btn_reimprimir_documento');
    if (btnReimprimir) btnReimprimir.setAttribute('data-idx', String(idx));
    let tipoMostrar = '';
    switch (d.tipo) {
        case 'factura': tipoMostrar = 'Factura'; break;
        case 'nota_entrega': tipoMostrar = 'Nota de Entrega'; break;
        case 'presupuesto': tipoMostrar = 'Presupuesto'; break;
        default: tipoMostrar = d.tipo;
    }
    let detalleHtml = `
        <div class="mb-2"><strong>Tipo:</strong> ${tipoMostrar}</div>
        <div class="mb-2"><strong>Número:</strong> ${d.numero}</div>
        <div class="mb-2"><strong>Cliente:</strong> ${d.cliente}</div>
        <div class="mb-2"><strong>Usuario:</strong> ${d.usuario}</div>
        <div class="mb-2"><strong>Fecha:</strong> ${d.fecha} <strong>Hora:</strong> ${d.hora}</div>
        <div class="mb-2"><strong>Monto Total:</strong> $${d.monto.toFixed(2)}</div>
        <div class="mb-2"><strong>Detalle:</strong></div>
        <div class="table-responsive">
            <table class="table table-sm table-bordered">
                <thead>
                    <tr>
                        <th>Producto/Servicio</th>
                        <th>Cantidad</th>
                        <th>Precio Unitario</th>
                        <th>Subtotal</th>
                    </tr>
                </thead>
                <tbody>
                    ${d.detalle.map(item => `
                        <tr>
                            <td>${item.producto}</td>
                            <td>${item.cantidad}</td>
                            <td>$${item.precio.toFixed(2)}</td>
                            <td>$${(item.cantidad * item.precio).toFixed(2)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    `;
    document.getElementById('detalle_documento_body').innerHTML = detalleHtml;
    const modal = new bootstrap.Modal(document.getElementById('modalDetalleDocumento'));
    modal.show();
};

document.getElementById('btn_reimprimir_documento')?.addEventListener('click', function() {
    const idx = parseInt(this.getAttribute('data-idx') || '-1', 10);
    const d = documentosVentas[idx];
    if (!d) {
        Swal.fire('Sin documento', 'No hay documento seleccionado para reimprimir.', 'warning');
        return;
    }

    const detalleRows = (d.detalle || []).map(item => `
        <tr>
            <td>${item.producto}</td>
            <td>${item.cantidad}</td>
            <td>$${item.precio.toFixed(2)}</td>
            <td>$${(item.cantidad * item.precio).toFixed(2)}</td>
        </tr>
    `).join('');

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    printWindow.document.write(`
        <html>
        <head>
            <title>Reimpresión ${d.numero}</title>
            <style>
                body { font-family: Arial, sans-serif; padding: 20px; }
                table { width: 100%; border-collapse: collapse; margin-top: 10px; }
                th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
                th { background: #f2f2f2; }
            </style>
        </head>
        <body>
            <h2>Reimpresión de Documento</h2>
            <p><strong>Tipo:</strong> ${d.tipo}</p>
            <p><strong>Número:</strong> ${d.numero}</p>
            <p><strong>Cliente:</strong> ${d.cliente}</p>
            <p><strong>Fecha:</strong> ${d.fecha} ${d.hora || ''}</p>
            <p><strong>Total:</strong> $${d.monto.toFixed(2)} USD</p>
            <table>
                <thead><tr><th>Producto/Servicio</th><th>Cantidad</th><th>Precio Unitario</th><th>Subtotal</th></tr></thead>
                <tbody>${detalleRows}</tbody>
            </table>
        </body>
        </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
});

// Filtros
document.getElementById('filtro_documentos_form').addEventListener('submit', function(e) {
    e.preventDefault();
    const desde = document.getElementById('filtro_doc_desde').value;
    const hasta = document.getElementById('filtro_doc_hasta').value;
    const tipo = document.getElementById('filtro_doc_tipo').value;
    renderDocumentosVentas(desde, hasta, tipo);
});

// Inicializar al cargar
document.addEventListener('DOMContentLoaded', function() {
    renderDocumentosVentas();
});


// --- Kanban Gestor de Tareas Mejorado ---
let tareas = [
    {
        nombre: "Ejemplo de tarea",
        detalle: "Puedes editar este texto.",
        fecha_limite: "2025-08-01",
        asignados: ["admin"],
        estado: "pendiente",
        pausada: false,
        motivo_pausa: ""
    }
];
let tareaEditandoIdx = null;

// Estados y columnas Kanban
const estadosKanban = ["pendiente", "en_progreso", "completada"];
const nombresColumnas = {
    pendiente: "Pendiente",
    en_progreso: "En Progreso",
    completada: "Completada"
};

// Renderizar usuarios en select múltiple
function renderUsuariosTarea() {
    const select = document.getElementById('tarea_asignados');
    if (!select) return;
    select.innerHTML = '';
    usuarios.forEach(u => {
        const opt = document.createElement('option');
        opt.value = u.nombre_usuario;
        opt.textContent = u.nombre_completo + " (" + u.nombre_usuario + ")";
        select.appendChild(opt);
    });
}

// Renderizar tareas en el tablero Kanban
function renderTareasKanban() {
    estadosKanban.forEach(estado => {
        const cont = document.getElementById('kanban-' + estado);
        if (!cont) return;
        cont.innerHTML = '';

        // Filtra tareas por estado
        tareas.filter(t => t.estado === estado).forEach((t) => {
            // Borde naranja si está pausada
            const borde = t.pausada ? 'border border-3 border-warning' : '';
            // Botones de avance/retroceso usando id único
            let btnRetroceder = '', btnAvanzar = '';
            if (!t.pausada) {
                if (estado !== "pendiente") {
                    btnRetroceder = `<button class="btn btn-sm btn-outline-secondary me-1" onclick="moverTarea(${t.id},-1)" title="Retroceder"><i class="fas fa-arrow-left"></i></button>`;
                }
                if (estado !== "completada") {
                    btnAvanzar = `<button class="btn btn-sm btn-outline-success me-1" onclick="moverTarea(${t.id},1)" title="Avanzar"><i class="fas fa-arrow-right"></i></button>`;
                }
            }
            // Botón de pausa
            let btnPausa = '';
            if (!t.pausada) {
                btnPausa = `<button class="btn btn-sm btn-outline-warning me-1" onclick="pausarTarea(${t.id})" title="Pausar"><i class="fas fa-pause"></i></button>`;
            } else {
                btnPausa = `<button class="btn btn-sm btn-outline-info me-1" onclick="quitarPausaTarea(${t.id})" title="Quitar Pausa"><i class="fas fa-play"></i></button>`;
            }
            // Motivo de pausa
            let motivoPausa = '';
            if (t.pausada) {
                motivoPausa = `
                    <div class="mb-2">
                        <label class="form-label text-warning fw-bold">Motivo de Pausa:</label>
                        <textarea class="form-control form-control-sm" rows="2" onblur="guardarMotivoPausaPorId(${t.id}, this.value)">${t.motivo_pausa || ''}</textarea>
                    </div>
                `;
            }
            cont.innerHTML += `
                <div class="kanban-task card mb-2 ${borde}" draggable="true" data-id="${t.id}">
                    <div class="card-body">
                        <div class="kanban-task-title editable" contenteditable="true" data-id="${t.id}" data-field="nombre">${t.nombre}</div>
                        <div class="kanban-task-detail editable" contenteditable="true" data-id="${t.id}" data-field="detalle">${t.detalle}</div>
                        <div class="small text-muted mb-1">Fecha límite: <span class="editable" contenteditable="true" data-id="${t.id}" data-field="fecha_limite">${t.fecha_limite || '-'}</span></div>
                        <div class="mb-2">Asignados: ${t.asignados.map(u => `<span class="badge bg-info text-dark">${u}</span>`).join(' ')}</div>
                        ${motivoPausa}
                        <div class="d-flex">
                            ${btnRetroceder}
                            ${btnAvanzar}
                            ${btnPausa}
                            <button class="btn btn-sm btn-outline-secondary me-1" onclick="editarTareaPorId(${t.id})" title="Editar"><i class="fas fa-edit"></i></button>
                            <button class="btn btn-sm btn-outline-danger" onclick="eliminarTareaPorId(${t.id})" title="Eliminar"><i class="fas fa-trash"></i></button>
                        </div>
                    </div>
                </div>
            `;
        });
    });
    // Editables
    document.querySelectorAll('.kanban-task .editable').forEach(el => {
        el.addEventListener('blur', function() {
            const id = parseInt(this.dataset.id);
            const field = this.dataset.field;
            const idx = tareas.findIndex(t => t.id === id);
            if (idx !== -1 && field) {
                tareas[idx][field] = this.textContent.trim();
                renderTareasKanban();
            }
        });
    });
    document.querySelectorAll('.kanban-column-header.editable').forEach(el => {
        el.addEventListener('blur', function() {
            this.textContent = this.textContent.trim() || "Sin nombre";
        });
    });
}

// Funciones auxiliares para trabajar por id
window.moverTarea = function(id, dir) {
    const idx = tareas.findIndex(t => t.id === id);
    if (idx === -1 || tareas[idx].pausada) return;
    const actual = estadosKanban.indexOf(tareas[idx].estado);
    const nuevo = actual + dir;
    if (nuevo >= 0 && nuevo < estadosKanban.length) {
        tareas[idx].estado = estadosKanban[nuevo];
        renderTareasKanban();
    }
};
window.pausarTarea = function(id) {
    const idx = tareas.findIndex(t => t.id === id);
    if (idx === -1) return;
    tareas[idx].pausada = true;
    tareas[idx].motivo_pausa = "";
    renderTareasKanban();
};
window.quitarPausaTarea = function(id) {
    const idx = tareas.findIndex(t => t.id === id);
    if (idx === -1) return;
    tareas[idx].pausada = false;
    tareas[idx].motivo_pausa = "";
    renderTareasKanban();
};
window.guardarMotivoPausaPorId = function(id, valor) {
    const idx = tareas.findIndex(t => t.id === id);
    if (idx !== -1) tareas[idx].motivo_pausa = valor;
};
window.editarTareaPorId = function(id) {
    const idx = tareas.findIndex(t => t.id === id);
    if (idx !== -1) editarTarea(idx);
};
window.renderTareasKanban = renderTareasKanban;

// Función para mover tarea:
function moverTarea(id, dir) {
    const idx = tareas.findIndex(t => t.id === id);
    if (idx === -1 || tareas[idx].pausada) return;
    const actual = estadosKanban.indexOf(tareas[idx].estado);
    const nuevo = actual + dir;
    if (nuevo >= 0 && nuevo < estadosKanban.length) {
        tareas[idx].estado = estadosKanban[nuevo];
        renderTareasKanban();
    }
}
window.moverTarea = moverTarea;

// Pausar tarea
function pausarTarea(idx) {
    tareas[idx].pausada = true;
    tareas[idx].motivo_pausa = "";
    renderTareasKanban();
}
window.pausarTarea = pausarTarea;

// Quitar pausa
function quitarPausaTarea(idx) {
    tareas[idx].pausada = false;
    tareas[idx].motivo_pausa = "";
    renderTareasKanban();
}
window.quitarPausaTarea = quitarPausaTarea;

// Guardar motivo de pausa
function guardarMotivoPausa(idx, valor) {
    tareas[idx].motivo_pausa = valor;
}

// Abrir modal para nueva tarea
document.getElementById('btn_nueva_tarea').addEventListener('click', function() {
    tareaEditandoIdx = null;
    document.getElementById('form_tarea').reset();
    renderUsuariosTarea();
    document.getElementById('modalTareaLabel').textContent = "Nueva Tarea";
    const modal = new bootstrap.Modal(document.getElementById('modalTarea'));
    modal.show();
});

// Guardar tarea (nueva o editar)
document.getElementById('form_tarea').addEventListener('submit', function(e) {
    e.preventDefault();
    const nombre = document.getElementById('tarea_nombre').value.trim();
    const detalle = document.getElementById('tarea_detalle').value.trim();
    const fecha_limite = document.getElementById('tarea_fecha_limite').value;
    const asignados = Array.from(document.getElementById('tarea_asignados').selectedOptions).map(opt => opt.value);
    if (!nombre) {
        Swal.fire('Faltan datos', 'El nombre de la tarea es obligatorio.', 'warning');
        return;
    }
    const tarea = {
        id: Date.now(), // o usa un contador global
        nombre,
        detalle,
        fecha_limite,
        asignados,
        estado: "pendiente",
        pausada: false,
        motivo_pausa: ""
    };
    if (tareaEditandoIdx !== null) {
        tareas[tareaEditandoIdx] = { ...tarea, estado: tareas[tareaEditandoIdx].estado, pausada: tareas[tareaEditandoIdx].pausada, motivo_pausa: tareas[tareaEditandoIdx].motivo_pausa };
    } else {
        tareas.push(tarea);
    }
    renderTareasKanban();
    bootstrap.Modal.getInstance(document.getElementById('modalTarea')).hide();
});

// Editar tarea
function editarTarea(idx) {
    const t = tareas[idx];
    tareaEditandoIdx = idx;
    document.getElementById('tarea_nombre').value = t.nombre;
    document.getElementById('tarea_detalle').value = t.detalle;
    document.getElementById('tarea_fecha_limite').value = t.fecha_limite;
    renderUsuariosTarea();
    Array.from(document.getElementById('tarea_asignados').options).forEach(opt => {
        opt.selected = t.asignados.includes(opt.value);
    });
    document.getElementById('modalTareaLabel').textContent = "Editar Tarea";
    const modal = new bootstrap.Modal(document.getElementById('modalTarea'));
    modal.show();
}
window.editarTarea = editarTarea;

// Inicializar Kanban al cargar
document.addEventListener('DOMContentLoaded', function() {
    renderUsuariosTarea();
    renderTareasKanban();
});

window.eliminarTareaPorId = function(id) {
    const idx = tareas.findIndex(t => t.id === id);
    if (idx === -1) return;
    Swal.fire({
        title: '¿Eliminar tarea?',
        text: 'Esta acción no se puede deshacer.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
    }).then((result) => {
        if (result.isConfirmed) {
            tareas.splice(idx, 1);
            renderTareasKanban();
            Swal.fire({
                icon: 'success',
                title: 'Tarea eliminada',
                timer: 1200,
                showConfirmButton: false
            });
        }
    });
};

// --- Finanzas: Libro Diario y Mayor ---
let asientos = [];
let numeroAsiento = 1;

// Registrar asiento
document.getElementById('form_asiento').addEventListener('submit', function(e) {
    e.preventDefault();
    const fecha = document.getElementById('asiento_fecha').value;
    const tipo = document.getElementById('asiento_tipo').value;
    const descripcion = document.getElementById('asiento_descripcion').value.trim();
    const monto = parseFloat(document.getElementById('asiento_monto').value);
    if (!fecha || !tipo || !descripcion || isNaN(monto) || monto <= 0) {
        Swal.fire('Faltan datos', 'Completa todos los campos correctamente.', 'warning');
        return;
    }
    asientos.push({
        numero: numeroAsiento++,
        fecha,
        usuario: usuarioActual ? usuarioActual.nombre_usuario : 'admin',
        tipo,
        descripcion,
        monto
    });
    renderLibroDiario();
    renderLibroMayor();
    this.reset();
});

// Renderizar libro diario
function renderLibroDiario(filtroDesde = null, filtroHasta = null) {
    const tbody = document.getElementById('tbody_libro_diario');
    if (!tbody) return;
    tbody.innerHTML = '';
    let asientosFiltrados = asientos;
    if (filtroDesde || filtroHasta) {
        asientosFiltrados = asientos.filter(a => {
            return (!filtroDesde || a.fecha >= filtroDesde) && (!filtroHasta || a.fecha <= filtroHasta);
        });
    }
    asientosFiltrados.forEach(a => {
        tbody.innerHTML += `
            <tr>
                <td>${a.numero}</td>
                <td>${a.fecha}</td>
                <td>${a.usuario}</td>
                <td>${a.tipo}</td>
                <td>${a.descripcion}</td>
                <td>$${a.monto.toFixed(2)}</td>
                <td>
                    <button class="btn btn-sm btn-outline-primary me-1" onclick="editarAsiento(${a.numero})" title="Editar"><i class="fas fa-edit"></i></button>
                    <button class="btn btn-sm btn-outline-danger" onclick="eliminarAsiento(${a.numero})" title="Eliminar"><i class="fas fa-trash"></i></button>
                </td>
            </tr>
        `;
    });
}

// Renderizar libro mayor (resumen)
function renderLibroMayor(filtroDesde = null, filtroHasta = null) {
    let asientosFiltrados = asientos;
    if (filtroDesde || filtroHasta) {
        asientosFiltrados = asientos.filter(a => {
            return (!filtroDesde || a.fecha >= filtroDesde) && (!filtroHasta || a.fecha <= filtroHasta);
        });
    }
    const debitos = asientosFiltrados.filter(a => a.tipo === 'DEBITO').reduce((sum, a) => sum + a.monto, 0);
    const creditos = asientosFiltrados.filter(a => a.tipo === 'CREDITO').reduce((sum, a) => sum + a.monto, 0);
    const saldo = debitos - creditos;
    document.getElementById('mayor_debitos').textContent = `$${debitos.toFixed(2)}`;
    document.getElementById('mayor_creditos').textContent = `$${creditos.toFixed(2)}`;
    document.getElementById('mayor_saldo').textContent = `$${saldo.toFixed(2)}`;
}

// Filtros libro diario
document.getElementById('filtro_diario_form').addEventListener('submit', function(e) {
    e.preventDefault();
    const desde = document.getElementById('filtro_diario_desde').value;
    const hasta = document.getElementById('filtro_diario_hasta').value;
    renderLibroDiario(desde, hasta);
});

// Filtros libro mayor
document.getElementById('filtro_mayor_form').addEventListener('submit', function(e) {
    e.preventDefault();
    const desde = document.getElementById('filtro_mayor_desde').value;
    const hasta = document.getElementById('filtro_mayor_hasta').value;
    renderLibroMayor(desde, hasta);
});

// Exportar a PDF (demo visual)
document.getElementById('exportar_diario_pdf').addEventListener('click', function() {
    Swal.fire('Exportar PDF', 'Funcionalidad de exportar a PDF en desarrollo.', 'info');
});
document.getElementById('exportar_mayor_pdf').addEventListener('click', function() {
    Swal.fire('Exportar PDF', 'Funcionalidad de exportar a PDF en desarrollo.', 'info');
});

// Inicializar tablas al cargar
document.addEventListener('DOMContentLoaded', function() {
    renderLibroDiario();
    renderLibroMayor();
});


window.eliminarAsiento = function(numero) {
    Swal.fire({
        title: '¿Eliminar asiento?',
        text: 'Esta acción no se puede deshacer.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
    }).then((result) => {
        if (result.isConfirmed) {
            asientos = asientos.filter(a => a.numero !== numero);
            renderLibroDiario();
            renderLibroMayor();
            Swal.fire({
                icon: 'success',
                title: 'Asiento eliminado',
                timer: 1200,
                showConfirmButton: false
            });
        }
    });
};

window.editarAsiento = function(numero) {
    const asiento = asientos.find(a => a.numero === numero);
    if (!asiento) return;
    document.getElementById('editar_numero_asiento').value = asiento.numero;
    document.getElementById('editar_asiento_fecha').value = asiento.fecha;
    document.getElementById('editar_asiento_tipo').value = asiento.tipo;
    document.getElementById('editar_asiento_descripcion').value = asiento.descripcion;
    document.getElementById('editar_asiento_monto').value = asiento.monto;
    const modal = new bootstrap.Modal(document.getElementById('modalEditarAsiento'));
    modal.show();
};

document.getElementById('form_editar_asiento').addEventListener('submit', function(e) {
    e.preventDefault();
    const numero = parseInt(document.getElementById('editar_numero_asiento').value);
    const fecha = document.getElementById('editar_asiento_fecha').value;
    const tipo = document.getElementById('editar_asiento_tipo').value;
    const descripcion = document.getElementById('editar_asiento_descripcion').value.trim();
    const monto = parseFloat(document.getElementById('editar_asiento_monto').value);
    const idx = asientos.findIndex(a => a.numero === numero);
    if (idx !== -1) {
        asientos[idx].fecha = fecha;
        asientos[idx].tipo = tipo;
        asientos[idx].descripcion = descripcion;
        asientos[idx].monto = monto;
        renderLibroDiario();
        renderLibroMayor();
        bootstrap.Modal.getInstance(document.getElementById('modalEditarAsiento')).hide();
        Swal.fire({
            icon: 'success',
            title: 'Asiento actualizado',
            timer: 1200,
            showConfirmButton: false
        });
    }
});

// --- Cuentas por Cobrar (Cobrar Factura) ---

// Simulación de facturas a crédito o pendientes


let cuentasCobrar = [
    {
        tipo: "factura",
        numero: "F-0002",
        cliente: "Carlos López",
        usuario: "admin",
        fecha: "2025-07-30",
        monto: 200.00,
        estatus: "pendiente",
        seguimiento: [
            { fecha: "2025-07-31", observaciones: "Llamada, prometió pagar el viernes", nuevo_plazo: "2025-08-02" }
        ]
    },
    {
        tipo: "nota_entrega",
        numero: "N-0021",
        cliente: "Empresa ABC",
        usuario: "vendedor1",
        fecha: "2025-07-29",
        monto: 150.00,
        estatus: "pagada",
        seguimiento: [
            { fecha: "2025-07-30", observaciones: "Pagada en efectivo", nuevo_plazo: "" }
        ]
    }
];

// Renderizar tabla de cuentas por cobrar
function renderCuentasCobrar(filtroDesde = null, filtroHasta = null, estatus = "") {
    const tbody = document.getElementById('tbody_cuentas_cobrar');
    if (!tbody) return;
    tbody.innerHTML = '';
    let docs = cuentasCobrar;
    if (filtroDesde || filtroHasta || estatus) {
        docs = cuentasCobrar.filter(d => {
            const cumpleFecha = (!filtroDesde || d.fecha >= filtroDesde) && (!filtroHasta || d.fecha <= filtroHasta);
            const cumpleEstatus = !estatus || d.estatus === estatus;
            return cumpleFecha && cumpleEstatus;
        });
    }
    docs.forEach((d, idx) => {
        let tipoMostrar = '';
        switch (d.tipo) {
            case 'factura': tipoMostrar = 'Factura'; break;
            case 'nota_entrega': tipoMostrar = 'Nota de Entrega'; break;
            default: tipoMostrar = d.tipo;
        }
        let badge = d.estatus === 'pagada'
            ? '<span class="badge bg-success">Pagada</span>'
            : '<span class="badge bg-warning text-dark">Pendiente</span>';
        let seguimientoBtn = `<button class="btn btn-sm btn-outline-info" onclick="abrirSeguimientoCobro(${idx})" title="Ver/Agregar Seguimiento"><i class="fas fa-phone"></i></button>`;
        let acciones = '';
        if (d.estatus === 'pendiente') {
            acciones = `
                <button class="btn btn-sm btn-outline-success" onclick="marcarFacturaPagada(${idx})" title="Marcar como Pagada"><i class="fas fa-check"></i></button>
            `;
        }
        tbody.innerHTML += `
            <tr>
                <td>${tipoMostrar}</td>
                <td>${d.numero}</td>
                <td>${d.cliente}</td>
                <td>${d.usuario}</td>
                <td>${d.fecha}</td>
                <td>$${d.monto.toFixed(2)}</td>
                <td>${badge}</td>
                <td>${seguimientoBtn}</td>
                <td>${acciones}</td>
            </tr>
        `;
    });
}

// Abrir modal de seguimiento
window.abrirSeguimientoCobro = function(idx) {
    const doc = cuentasCobrar[idx];
    if (!doc) return;
    document.getElementById('seguimiento_idx').value = idx;
    document.getElementById('seguimiento_fecha').value = new Date().toISOString().slice(0,10);
    document.getElementById('seguimiento_observaciones').value = '';
    document.getElementById('seguimiento_nuevo_plazo').value = '';
    // Mostrar historial de seguimiento (puedes mejorar el diseño)
    let historial = '';
    if (doc.seguimiento && doc.seguimiento.length > 0) {
        historial = '<div class="mb-2"><strong>Historial de Seguimiento:</strong><ul>';
        doc.seguimiento.forEach(s => {
            historial += `<li>${s.fecha}: ${s.observaciones}${s.nuevo_plazo ? ' (Nuevo plazo: ' + s.nuevo_plazo + ')' : ''}</li>`;
        });
        historial += '</ul></div>';
    }
    document.getElementById('modalSeguimientoCobro').querySelector('.modal-body').insertAdjacentHTML('afterbegin', historial);
    const modal = new bootstrap.Modal(document.getElementById('modalSeguimientoCobro'));
    modal.show();
};

// Guardar seguimiento
document.getElementById('form_seguimiento_cobro').addEventListener('submit', function(e) {
    e.preventDefault();
    const idx = parseInt(document.getElementById('seguimiento_idx').value);
    const fecha = document.getElementById('seguimiento_fecha').value;
    const observaciones = document.getElementById('seguimiento_observaciones').value.trim();
    const nuevo_plazo = document.getElementById('seguimiento_nuevo_plazo').value;
    if (!fecha || !observaciones) {
        Swal.fire('Faltan datos', 'Completa la fecha y observaciones.', 'warning');
        return;
    }
    cuentasCobrar[idx].seguimiento = cuentasCobrar[idx].seguimiento || [];
    cuentasCobrar[idx].seguimiento.push({ fecha, observaciones, nuevo_plazo });
    renderCuentasCobrar();
    bootstrap.Modal.getInstance(document.getElementById('modalSeguimientoCobro')).hide();
});

// Marcar factura como pagada
window.marcarFacturaPagada = function(idx) {
    cuentasCobrar[idx].estatus = 'pagada';
    renderCuentasCobrar();
    Swal.fire({
        icon: 'success',
        title: 'Factura marcada como pagada',
        timer: 1200,
        showConfirmButton: false
    });
};

// Filtros
document.getElementById('filtro_cobros_form').addEventListener('submit', function(e) {
    e.preventDefault();
    const desde = document.getElementById('filtro_cobro_desde').value;
    const hasta = document.getElementById('filtro_cobro_hasta').value;
    const estatus = document.getElementById('filtro_cobro_estatus').value;
    renderCuentasCobrar(desde, hasta, estatus);
});

// Inicializar al cargar
document.addEventListener('DOMContentLoaded', function() {
    renderCuentasCobrar();
});

document.getElementById('btn_cargar_factura_pendiente').addEventListener('click', function() {
    renderBuscarFacturaCobro();
    const modal = new bootstrap.Modal(document.getElementById('modalBuscarFacturaCobro'));
    modal.show();
});

function renderBuscarFacturaCobro(desde = null, hasta = null) {
    const tbody = document.getElementById('tbody_buscar_factura_cobro');
    if (!tbody) return;
    tbody.innerHTML = '';
    // Solo facturas y notas de entrega que NO estén ya en cuentasCobrar
    let docs = documentosVentas.filter(d =>
        (d.tipo === 'factura' || d.tipo === 'nota_entrega') &&
        (!cuentasCobrar.some(c => c.numero === d.numero && c.tipo === d.tipo))
    );
    if (desde || hasta) {
        docs = docs.filter(d => (!desde || d.fecha >= desde) && (!hasta || d.fecha <= hasta));
    }
    docs.forEach((d, idx) => {
        let tipoMostrar = d.tipo === 'factura' ? 'Factura' : 'Nota de Entrega';
        tbody.innerHTML += `
            <tr>
                <td>${tipoMostrar}</td>
                <td>${d.numero}</td>
                <td>${d.cliente}</td>
                <td>${d.usuario}</td>
                <td>${d.fecha}</td>
                <td>$${d.monto.toFixed(2)}</td>
                <td>
                    <button class="btn btn-sm btn-success" onclick="agregarFacturaACobranza('${d.tipo}','${d.numero}')">Cargar</button>
                </td>
            </tr>
        `;
    });
}

document.getElementById('form_buscar_factura_cobro').addEventListener('submit', function(e) {
    e.preventDefault();
    const desde = document.getElementById('buscar_cobro_desde').value;
    const hasta = document.getElementById('buscar_cobro_hasta').value;
    renderBuscarFacturaCobro(desde, hasta);
});

window.agregarFacturaACobranza = function(tipo, numero) {
    const doc = documentosVentas.find(d => d.tipo === tipo && d.numero === numero);
    if (!doc) return;
    cuentasCobrar.push({
        tipo: doc.tipo,
        numero: doc.numero,
        cliente: doc.cliente,
        usuario: doc.usuario,
        fecha: doc.fecha,
        monto: doc.monto,
        estatus: "pendiente",
        seguimiento: []
    });
    renderCuentasCobrar();
    bootstrap.Modal.getInstance(document.getElementById('modalBuscarFacturaCobro')).hide();
    Swal.fire({
        icon: 'success',
        title: 'Factura/Nota cargada a cobranza',
        timer: 1200,
        showConfirmButton: false
    });
};

// Empresas comerciales de ejemplo
const empresasComerciales = [
    { nombre: "Empresa A", rif: "J-11111111-1", direccion: "Zona Industrial, Galpón 1", firmantes: "Carlos Mendoza" },
    { nombre: "Empresa B", rif: "J-22222222-2", direccion: "Av. Principal, Edif. B", firmantes: "Laura Salas" },
    { nombre: "Empresa C", rif: "J-33333333-3", direccion: "Calle 3, Local 5", firmantes: "Miguel Rojas" }
];

// Consejo comunal de ejemplo
const consejosComunales = [
    { nombre: "C.C. El Paraíso", rif: "J-12345678-9", direccion: "Av. Bolívar, El Paraíso", firmantes: "Juan Pérez, Ana Gómez" },
    { nombre: "C.C. La Esperanza", rif: "J-87654321-0", direccion: "Calle Sucre, La Esperanza", firmantes: "Pedro Ruiz, María Torres" },
    { nombre: "C.C. Buena Vista", rif: "J-11223344-5", direccion: "Sector Buena Vista", firmantes: "Luis Díaz, Carmen León" }
];

// Llenar datalist empresas
function llenarDatalistEmpresas() {
    const datalist = document.getElementById('datalist_empresas_comerciales');
    if (!datalist) return;
    datalist.innerHTML = '';
    empresasComerciales.forEach(e => {
        const opt = document.createElement('option');
        opt.value = e.nombre;
        datalist.appendChild(opt);
    });
}

// Llenar datalist consejos comunales
function llenarDatalistConsejos() {
    const datalist = document.getElementById('datalist_consejos_comunales');
    if (!datalist) return;
    datalist.innerHTML = '';
    consejosComunales.forEach(c => {
        const opt = document.createElement('option');
        opt.value = c.nombre;
        datalist.appendChild(opt);
    });
}

// Autocompletar datos empresa comercial
document.getElementById('nombre_empresa_datalist').addEventListener('change', function() {
    const nombre = this.value;
    const empresa = empresasComerciales.find(e => e.nombre === nombre);
    if (empresa) {
        document.getElementById('nombre_empresa_comercial').textContent = empresa.nombre;
        document.getElementById('rif_empresa_comercial').textContent = empresa.rif;
        document.getElementById('direccion_empresa_comercial').textContent = empresa.direccion;
        document.getElementById('firmantes_empresa_comercial').textContent = empresa.firmantes;
    }
});

// Autocompletar datos consejo comunal
document.getElementById('nombre_consejo_datalist').addEventListener('change', function() {
    const nombre = this.value;
    const consejo = consejosComunales.find(c => c.nombre === nombre);
    if (consejo) {
        document.getElementById('nombre_consejo_comunal').textContent = consejo.nombre;
        document.getElementById('rif_consejo_comunal').textContent = consejo.rif;
        document.getElementById('direccion_consejo_comunal').textContent = consejo.direccion;
        document.getElementById('firmantes_consejo_comunal').textContent = consejo.firmantes;
    }
});

// Inicializar datalists al cargar
document.addEventListener('DOMContentLoaded', function() {
    llenarDatalistEmpresas();
    llenarDatalistConsejos();
});

function filtrarClientesEjemplo() {
    const cedula = document.getElementById('buscar_cedula_cliente').value.trim().toLowerCase();
    const nombre = document.getElementById('buscar_nombre_cliente').value.trim().toLowerCase();
    let lista = clientesEjemplo;
    if (cedula) {
        lista = lista.filter(c => (c.codigo || '').toLowerCase().includes(cedula));
    }
    if (nombre) {
        lista = lista.filter(c => (c.nombre || '').toLowerCase().includes(nombre));
    }
    cargarClientesEjemplo(lista);
}

// Modifica cargarClientesEjemplo para aceptar una lista opcional:
function cargarClientesEjemplo(lista = clientesEjemplo) {
    const tbody = document.getElementById('tbody_clientes');
    if (!tbody) return;
    tbody.innerHTML = '';
    lista.forEach(item => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td>${item.codigo}</td>
            <td>${item.nombre}</td>
            <td>${item.telefono}</td>
            <td>${item.correo}</td>
            <td>
                <button class="btn btn-sm btn-info btn-action" title="Ver Detalle" data-bs-toggle="modal" data-bs-target="#detalleClienteModal" onclick="mostrarDetalleCliente('${item.codigo}')"><i class="fas fa-eye"></i></button>
                <button class="btn btn-sm btn-primary btn-action" title="Editar" onclick="editarCliente('${item.codigo}')"><i class="fas fa-edit"></i></button>
                <button class="btn btn-sm btn-danger btn-action btn-eliminar-cliente" title="Eliminar" data-codigo="${item.codigo}"><i class="fas fa-trash"></i></button>
            </td>
        `;
        tbody.appendChild(tr);
    });
    // Asignar evento a los botones de eliminar
    tbody.querySelectorAll('.btn-eliminar-cliente').forEach(btn => {
        btn.addEventListener('click', function() {
            const codigo = this.getAttribute('data-codigo');
            confirmarEliminarCliente(codigo);
        });
    });
}

document.getElementById('btn_buscar_cliente').addEventListener('click', filtrarClientesEjemplo);
document.getElementById('buscar_cedula_cliente').addEventListener('input', filtrarClientesEjemplo);
document.getElementById('buscar_nombre_cliente').addEventListener('input', filtrarClientesEjemplo);

// Supón que tienes un array global de clientes
window.clientesEjemplo = window.clientesEjemplo || [];

// Evento para guardar cliente desde el modal
const btnGuardarClienteModal = document.querySelector('#clientModal .btn.btn-primary');
if (btnGuardarClienteModal) btnGuardarClienteModal.addEventListener('click', function() {
    // Obtén los valores del formulario
    const tipo = document.getElementById('tipo_id_cliente').value;
    const cedula = document.getElementById('numero_id_cliente').value.trim();
    const nombre = document.getElementById('nombre_cliente').value.trim();
    const direccion = document.getElementById('direccion_cliente').value.trim();
    const telefono = document.getElementById('telefono_cliente').value.trim();
    const correo = document.getElementById('correo_cliente').value.trim();
    const estado = document.getElementById('estado_cliente').value;
    const notas = document.getElementById('notas_cliente').value.trim();

    // Validación básica
    if (!tipo || !cedula || !nombre) {
        Swal.fire('Faltan datos', 'Completa los campos obligatorios.', 'warning');
        return;
    }

    // Verifica si ya existe el cliente (por cédula/RIF)
    const codigo = tipo + '-' + cedula;
    if (clientesEjemplo.some(c => c.codigo === codigo)) {
        Swal.fire('Ya existe', 'El cliente con esa cédula/RIF ya está registrado.', 'error');
        return;
    }

    // Crea el objeto cliente
    const nuevoCliente = {
        codigo,
        nombre,
        telefono,
        correo,
        estado,
        direccion,
        notas
    };

    // Agrega al array y actualiza la tabla
    clientesEjemplo.push(nuevoCliente);
    if (typeof cargarClientesEjemplo === 'function') cargarClientesEjemplo();

    // Cierra el modal
    const modal = bootstrap.Modal.getInstance(document.getElementById('clientModal'));
    if (modal) modal.hide();

    // Limpia el formulario
    document.getElementById('cliente-form').reset();

    // Mensaje de éxito
    Swal.fire({
        icon: 'success',
        title: 'Cliente registrado',
        timer: 1200,
        showConfirmButton: false
    });
});

// Configurar el botón de alternar sidebar
document.addEventListener('DOMContentLoaded', function() {
    const sidebarToggle = document.getElementById('sidebarToggle');
    const sidebar = document.getElementById('sidebar');
    const sidebarOverlay = document.getElementById('sidebarOverlay');
    if (!sidebarToggle || !sidebar || !sidebarOverlay) return;

    // Toggle sidebar en móvil
    sidebarToggle.addEventListener('click', function() {
        if (window.innerWidth <= 767.98) {
            sidebar.classList.remove('d-none'); // <-- Quita d-none
            sidebar.classList.add('open');
            sidebarOverlay.classList.add('active');
            document.body.classList.add('sidebar-open');
        }
    });

    // Cerrar al hacer clic en overlay
    sidebarOverlay.addEventListener('click', function() {
        sidebar.classList.remove('open');
        sidebarOverlay.classList.remove('active');
        document.body.classList.remove('sidebar-open');
        if (window.innerWidth <= 767.98) {
            sidebar.classList.add('d-none'); // <-- Vuelve a poner d-none
        }
    });

    // Re-evaluar al cambiar tamaño de pantalla
    window.addEventListener('resize', function() {
        if (window.innerWidth > 767.98) {
            sidebar.classList.remove('open');
            sidebarOverlay.classList.remove('active');
            document.body.classList.remove('sidebar-open');
            sidebar.classList.remove('d-none');
        } else {
            sidebar.classList.add('d-none');
        }
    });
});