/*
 * js/tablas.js
 *
 * Encapsula la lógica de tablas dinámicas (inventario, clientes, ventas demo).
 * Funcional: errores de render o datos faltantes suelen venir de la API o del
 * formato del JSON retornado (clave 'datos').
 */
const Tablas = (() => {
    const POR_PAGINA = 10;

    function escapar(valor) {
        if (valor === null || valor === undefined) return '';
        return String(valor)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function moneda(valor) {
        const numero = Number(valor);
        return Number.isFinite(numero) ? numero.toFixed(2) : '0.00';
    }

    /** El stock se guarda con decimales pero casi siempre son unidades enteras. */
    function cantidad(valor) {
        const numero = Number(valor);
        if (!Number.isFinite(numero)) return '0';
        return Number.isInteger(numero) ? String(numero) : numero.toFixed(3).replace(/0+$/, '');
    }

    /** Dibuja la paginación real a partir de los totales que devuelve el servidor. */
    function renderPaginacion(contenedorId, paginacion, alCambiar) {
        const contenedor = document.getElementById(contenedorId);
        if (!contenedor) return;

        contenedor.innerHTML = '';
        const { pagina, paginas } = paginacion;
        if (paginas <= 1) return;

        const item = (etiqueta, destino, { activo = false, desactivado = false } = {}) => {
            const li = document.createElement('li');
            li.className = `page-item${activo ? ' active' : ''}${desactivado ? ' disabled' : ''}`;
            const a = document.createElement('a');
            a.className = 'page-link';
            a.href = 'javascript:void(0)';
            a.textContent = etiqueta;
            if (!desactivado && !activo) a.addEventListener('click', () => alCambiar(destino));
            li.appendChild(a);
            contenedor.appendChild(li);
        };

        item('Anterior', pagina - 1, { desactivado: pagina <= 1 });

        const desde = Math.max(1, pagina - 2);
        const hasta = Math.min(paginas, desde + 4);
        for (let n = desde; n <= hasta; n++) {
            item(String(n), n, { activo: n === pagina });
        }

        item('Siguiente', pagina + 1, { desactivado: pagina >= paginas });
    }

    function filaVacia(columnas, mensaje) {
        return `<tr><td colspan="${columnas}" class="text-center text-muted py-4">${mensaje}</td></tr>`;
    }

    // ----------------------------- Clientes -----------------------------
    const clientes = {
        pagina: 1,
        termino: '',

        async cargar(pagina = 1) {
            const tbody = document.getElementById('tbody_clientes');
            if (!tbody) return;

            this.pagina = pagina;
            // Sólo mostrar el placeholder de carga si no hay filas ya mostradas,
            // así evitamos reemplazar el contenido existente y reducir el parpadeo.
            if (!tbody.querySelector('tr')) {
                tbody.innerHTML = filaVacia(5, 'Cargando...');
            }

            try {
                const consulta = new URLSearchParams({
                    pagina: String(pagina),
                    por_pagina: String(POR_PAGINA)
                });
                if (this.termino) consulta.set('buscar', this.termino);

                const respuesta = await Api.get(`/clientes?${consulta}`, { conMeta: true });
                const filas = respuesta.datos;

                // Las pantallas de detalle y edición leen los datos ya mostrados.
                clientesEjemplo = filas.map(c => ({
                    id: c.id,
                    codigo: c.documento,
                    nombre: c.nombre,
                    telefono: c.telefono || '',
                    correo: c.correo || '',
                    direccion: c.direccion || '',
                    estado: c.estado_civil || '',
                    genero: c.genero || '',
                    notas: c.notas || ''
                }));

                if (!filas.length) {
                    tbody.innerHTML = filaVacia(5, this.termino
                        ? 'No hay clientes que coincidan con la búsqueda.'
                        : 'Aún no hay clientes registrados.');
                } else {
                    // Actualización incremental para reducir parpadeo: mantenemos filas existentes
                    // y sólo añadimos/actualizamos/removemos lo necesario, respetando el orden.
                    const existing = new Map();
                    tbody.querySelectorAll('tr[data-documento]').forEach(tr => {
                        existing.set(tr.dataset.documento, tr);
                    });

                    const fragment = document.createDocumentFragment();

                    filas.forEach(c => {
                        const key = String(c.documento || '');
                        const nombreEsc = escapar(c.nombre);
                        const docEsc = escapar(c.documento);
                        const telEsc = escapar(c.telefono || '-');
                        const mailEsc = escapar(c.correo || '-');

                        const botones = `
                            <td>
                                <button class="btn btn-sm btn-info btn-action" title="Ver Detalle"
                                        data-bs-toggle="modal" data-bs-target="#detalleClienteModal"
                                        onclick="mostrarDetalleCliente('${docEsc}')"><i class="fas fa-eye"></i></button>
                                <button class="btn btn-sm btn-primary btn-action" title="Editar"
                                        onclick="editarCliente('${docEsc}')"><i class="fas fa-edit"></i></button>
                                <button class="btn btn-sm btn-danger btn-action" title="Eliminar"
                                        onclick="Tablas.clientes.eliminar(${Number(c.id)}, '${escapar(c.nombre)}')"><i class="fas fa-trash"></i></button>
                            </td>
                        `;

                        if (existing.has(key)) {
                            const tr = existing.get(key);
                            // Actualizar contenido si cambió
                            const newInner = `<td>${docEsc}</td><td>${nombreEsc}</td><td>${telEsc}</td><td>${mailEsc}</td>${botones}`;
                            if (tr.innerHTML !== newInner) tr.innerHTML = newInner;
                            fragment.appendChild(tr);
                            existing.delete(key);
                        } else {
                            const tr = document.createElement('tr');
                            tr.dataset.documento = key;
                            tr.innerHTML = `<td>${docEsc}</td><td>${nombreEsc}</td><td>${telEsc}</td><td>${mailEsc}</td>${botones}`;
                            fragment.appendChild(tr);
                        }
                    });

                    // Eliminar filas que ya no están en la página actual
                    existing.forEach((tr) => tr.remove());

                    // Vaciar el tbody y añadir en el orden correcto usando fragment
                    // (appendChild mueve nodos existentes sin recrearlos, reduciendo repintado)
                    // Conservamos una mínima transición visual evitando innerHTML completo.
                    // Primero limpiamos nodos sobrantes que no fueron movidos (si los hubo)
                    while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
                    tbody.appendChild(fragment);
                }

                renderPaginacion('paginacion_clientes', respuesta.paginacion, (p) => this.cargar(p));
            } catch (error) {
                tbody.innerHTML = filaVacia(5, `No se pudo cargar la lista: ${escapar(error.message)}`);
            }
        },

        eliminar(id, nombre) {
            Swal.fire({
                title: '¿Desactivar cliente?',
                html: `<strong>${escapar(nombre)}</strong><br>Su historial de facturas se conservará.`,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'Sí, desactivar',
                cancelButtonText: 'Cancelar',
                confirmButtonColor: '#dc3545'
            }).then(async (resultado) => {
                if (!resultado.isConfirmed) return;
                try {
                    await Api.delete(`/clientes/${id}`);
                    await this.cargar(this.pagina);
                    Swal.fire({ icon: 'success', title: 'Cliente desactivado', timer: 1500, showConfirmButton: false });
                } catch (error) {
                    Swal.fire('No se pudo desactivar', error.message, 'error');
                }
            });
        },

        conectarFiltros() {
            // Idempotente: evita añadir listeners duplicados si ya fueron conectados.
            const input = document.getElementById('buscar_cedula_cliente');
            if (!input) return;
            if (input.dataset.tablasClientesListener === '1') return;
            input.dataset.tablasClientesListener = '1';

            let timer = null;
            const aplicar = (valor) => {
                this.termino = (valor || '').trim();
                this.cargar(1);
            };

            input.addEventListener('input', () => {
                clearTimeout(timer);
                timer = setTimeout(() => aplicar(input.value), 300);
            });
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') { e.preventDefault(); aplicar(input.value); }
            });
        }
    };

    // ---------------------------- Inventario ----------------------------
    const inventario = {
        pagina: 1,
        solicitud: 0,
        filtrosConectados: false,

        filtros() {
            return {
                buscar: document.getElementById('buscar_inventario')?.value.trim() || '',
                departamento: document.getElementById('filtro_departamento_inventario')?.value || '',
                tipo: document.getElementById('filtro_tipo_inventario')?.value || ''
            };
        },

        async cargar(pagina = 1) {
            const tbody = document.getElementById('tbody_inventario');
            if (!tbody) return;

            const solicitud = ++this.solicitud;
            this.pagina = pagina;
            tbody.innerHTML = filaVacia(7, 'Cargando...');

            try {
                const { buscar, departamento, tipo } = this.filtros();
                const consulta = new URLSearchParams({
                    pagina: String(pagina),
                    por_pagina: String(POR_PAGINA)
                });
                if (buscar) consulta.set('buscar', buscar);
                if (departamento) consulta.set('departamento', departamento);
                if (tipo) consulta.set('tipo', tipo);

                const respuesta = await Api.get(`/articulos?${consulta}`, { conMeta: true });
                if (solicitud !== this.solicitud) return;
                const filas = respuesta.datos;

                inventarioEjemplo = filas.map(a => ({
                    id: a.id,
                    codigo: a.codigo,
                    nombre: a.nombre,
                    descripcion: a.descripcion || '',
                    stock: a.tipo === 'servicio' ? 'N/A' : Number(a.stock_actual),
                    detal: Number(a.precio_detal || 0),
                    mayor: Number(a.precio_mayor || 0),
                    mayormayor: Number(a.precio_mayor_mayor || 0),
                    categoria: a.departamento_nombre,
                    tipo: a.tipo,
                    img: a.imagen || ''
                }));

                if (!filas.length) {
                    tbody.innerHTML = filaVacia(7, 'No hay artículos que coincidan con los filtros.');
                } else {
                    tbody.innerHTML = filas.map(a => {
                        const esServicio = a.tipo === 'servicio';
                        const stock = esServicio
                            ? '<span class="text-muted">N/A</span>'
                            : (Number(a.en_alerta) === 1
                                ? `<span class="badge bg-danger" title="Stock en nivel crítico">${cantidad(a.stock_actual)}</span>`
                                : cantidad(a.stock_actual));

                        return `
                            <tr data-preciousd="${escapar(a.precio_detal || 0)}">
                                <td>${escapar(a.codigo)}</td>
                                <td>${a.imagen
                                    ? `<img src="${escapar(resolvePublicUrl(a.imagen))}" alt="${escapar(a.nombre)}" style="width:48px;height:48px;object-fit:cover">`
                                    : `<i class="fas ${esServicio ? 'fa-concierge-bell' : 'fa-box'} text-secondary fa-lg"></i>`}</td>
                                <td>${escapar(a.nombre)}</td>
                                <td>${escapar(a.descripcion || '-')}</td>
                                <td>${stock}</td>
                                <td>$${moneda(a.precio_detal)}</td>
                                <td>
                                    <button class="btn btn-sm btn-info btn-action" title="Ver Detalle"
                                            data-bs-toggle="modal" data-bs-target="#detalleProductoModal"
                                            onclick="mostrarDetalleProducto('${escapar(a.codigo)}')"><i class="fas fa-eye"></i></button>
                                    <button class="btn btn-sm btn-primary btn-action" title="Editar"
                                            onclick="editarProducto('${escapar(a.codigo)}')"><i class="fas fa-edit"></i></button>
                                    <button class="btn btn-sm btn-danger btn-action" title="Eliminar"
                                            onclick="Tablas.inventario.eliminar(${Number(a.id)}, '${escapar(a.nombre)}')"><i class="fas fa-trash"></i></button>
                                </td>
                            </tr>
                        `;
                    }).join('');
                }

                renderPaginacion('paginacion_inventario', respuesta.paginacion, (p) => this.cargar(p));

                if (typeof refrescarPreciosInventario === 'function') refrescarPreciosInventario();
            } catch (error) {
                if (solicitud !== this.solicitud) return;
                tbody.innerHTML = filaVacia(7, `No se pudo cargar el inventario: ${escapar(error.message)}`);
            }
        },

        eliminar(id, nombre) {
            Swal.fire({
                title: '¿Desactivar artículo?',
                html: `<strong>${escapar(nombre)}</strong><br>Se conservará en los documentos ya emitidos.`,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'Sí, desactivar',
                cancelButtonText: 'Cancelar',
                confirmButtonColor: '#dc3545'
            }).then(async (resultado) => {
                if (!resultado.isConfirmed) return;
                try {
                    await Api.delete(`/articulos/${id}`);
                    await this.cargar(this.pagina);
                    Swal.fire({ icon: 'success', title: 'Artículo desactivado', timer: 1500, showConfirmButton: false });
                } catch (error) {
                    Swal.fire('No se pudo desactivar', error.message, 'error');
                }
            });
        },

        conectarFiltros() {
            if (this.filtrosConectados) return;
            this.filtrosConectados = true;
            let temporizador = null;
            document.getElementById('buscar_inventario')?.addEventListener('input', () => {
                clearTimeout(temporizador);
                temporizador = setTimeout(() => this.cargar(1), 300);
            });

            ['filtro_departamento_inventario', 'filtro_tipo_inventario'].forEach(id => {
                document.getElementById(id)?.addEventListener('change', () => this.cargar(1));
            });
        }
    };

    // ------------------------- Organizaciones -------------------------
    const organizaciones = {
        pagina: 1,
        termino: '',
        tipo: '',

        async cargar(pagina = 1) {
            const tbody = document.getElementById('tbody_organizaciones');
            if (!tbody) return;

            this.pagina = pagina;
            if (!tbody.querySelector('tr')) tbody.innerHTML = filaVacia(7, 'Cargando...');

            try {
                const consulta = new URLSearchParams({ pagina: String(pagina), por_pagina: String(POR_PAGINA) });
                if (this.termino) consulta.set('buscar', this.termino);
                if (this.tipo) consulta.set('tipo', this.tipo);

                const respuesta = await Api.get(`/organizaciones?${consulta}`, { conMeta: true });
                console.debug('Tablas.organizaciones.cargar', { consulta: consulta.toString(), respuesta });
                const filas = respuesta.datos;

                if (!filas.length) {
                    tbody.innerHTML = filaVacia(7, this.termino ? 'No hay coincidencias.' : 'Aún no hay registros.');
                } else {
                    tbody.innerHTML = filas.map(o => {
                        const tipo = escapar(o.tipo);
                        const doc = escapar(o.documento);
                        const nombre = escapar(o.nombre);
                        const tel = escapar(o.telefono || '-');
                        const correo = escapar(o.correo || '-');
                        const dir = escapar(o.direccion || '-');
                        const reg = encodeURIComponent(JSON.stringify(o));
                        return `
                            <tr data-id="${Number(o.id)}" data-registro="${reg}">
                                <td>${tipo}</td>
                                <td>${doc}</td>
                                <td>${nombre}</td>
                                <td>${tel}</td>
                                <td>${correo}</td>
                                <td>${dir}</td>
                                <td>
                                    <button class="btn btn-sm btn-info" title="Ver" onclick="mostrarDetalleOrganizacionByRow(this)"><i class="fas fa-eye"></i></button>
                                    <button class="btn btn-sm btn-primary" title="Editar" onclick="editarOrganizacionFromListByRow(this)"><i class="fas fa-edit"></i></button>
                                    <button class="btn btn-sm btn-danger" title="Eliminar" onclick="Tablas.organizaciones.eliminar(${Number(o.id)}, '${escapar(o.nombre)}')"><i class="fas fa-trash"></i></button>
                                </td>
                            </tr>
                        `;
                    }).join('');
                }

                renderPaginacion('paginacion_organizaciones', respuesta.paginacion, (p) => this.cargar(p));
            } catch (error) {
                tbody.innerHTML = filaVacia(7, `No se pudo cargar la lista: ${escapar(error.message)}`);
            }
        },

        async eliminar(id, nombre) {
            Swal.fire({
                title: '¿Desactivar registro?',
                html: `<strong>${escapar(nombre)}</strong><br>Esta acción es reversible solo desde DB.`,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: 'Sí, desactivar',
                cancelButtonText: 'Cancelar',
                confirmButtonColor: '#dc3545'
            }).then(async (r) => {
                if (!r.isConfirmed) return;
                try {
                    await Api.delete(`/organizaciones/${id}`);
                    await this.cargar(this.pagina);
                    Swal.fire({ icon: 'success', title: 'Registro desactivado', timer: 1400, showConfirmButton: false });
                } catch (err) {
                    Swal.fire('No se pudo desactivar', err.message, 'error');
                }
            });
        },

        conectarFiltros() {
            const input = document.getElementById('buscar_organizacion');
            const tipoSelect = document.getElementById('filtro_tipo_organizacion');
            if (!input || !tipoSelect) return;
            if (input.dataset.organizacionesListener === '1') return;
            input.dataset.organizacionesListener = '1';

            let timer = null;
            input.addEventListener('input', () => {
                clearTimeout(timer);
                timer = setTimeout(() => { this.termino = input.value.trim(); this.cargar(1); }, 300);
            });
            tipoSelect.addEventListener('change', () => { this.tipo = tipoSelect.value; this.cargar(1); });
            document.getElementById('btn_refrescar_organizaciones')?.addEventListener('click', () => this.cargar(1));
        }
    };

    let solicitudDepartamentos = null;
    function cargarDepartamentos() {
        if (solicitudDepartamentos) return solicitudDepartamentos;
        solicitudDepartamentos = (async () => {
            const campos = [
                { id: 'filtro_departamento_inventario', error: 'error_departamentos_inventario', inicial: 'Todos los departamentos', valor: d => d.letra },
                { id: 'departamento_servicio', error: 'error_departamentos_servicio', inicial: 'Seleccione', valor: d => String(d.id) }
            ];
            try {
                const catalogos = await Api.get('/catalogos');
                if (!Array.isArray(catalogos.departamentos) || !catalogos.departamentos.length) {
                    throw new Error('No hay departamentos activos.');
                }
                campos.forEach(({ id, error, inicial, valor }) => {
                    const select = document.getElementById(id);
                    if (!select) return;
                    const seleccionado = select.value;
                    select.replaceChildren(new Option(inicial, ''));
                    catalogos.departamentos.forEach(d => select.add(new Option(`${d.nombre} (${d.letra})`, valor(d))));
                    select.value = Array.from(select.options).some(opcion => opcion.value === seleccionado) ? seleccionado : '';
                    document.getElementById(error).hidden = true;
                });
            } catch (error) {
                campos.forEach(({ error: id }) => {
                    const aviso = document.getElementById(id);
                    if (aviso) aviso.hidden = false;
                });
                console.error('Catálogo de departamentos:', error.message);
            } finally {
                solicitudDepartamentos = null;
            }
        })();
        return solicitudDepartamentos;
    }

    async function iniciar() {
        clientes.conectarFiltros();
        inventario.conectarFiltros();
        await cargarDepartamentos();
        await Promise.all([clientes.cargar(1), inventario.cargar(1)]);
        // Iniciar cargador de organizaciones (consultar comercios/consejos)
        if (typeof organizaciones !== 'undefined' && organizaciones) {
            organizaciones.conectarFiltros();
            organizaciones.cargar(1).catch(() => {});
        }
    }

    return { clientes, inventario, organizaciones, iniciar, cargarDepartamentos, escapar };
})();

// Funciones globales para interacción con la lista de organizaciones
async function mostrarDetalleOrganizacion(registro) {
    try {
        // Si nos pasaron la respuesta completa del API { exito,mensaje,datos } desempaquetar
        if (registro && typeof registro === 'object' && Object.prototype.hasOwnProperty.call(registro, 'datos')) {
            registro = registro.datos;
        }
        // Si nos pasan un objeto con id, preferimos recargar detalle desde API para evitar datos cacheados
        if (registro && typeof registro === 'object' && registro.id) {
            try {
                const fresh = await Api.get(`/organizaciones/${Number(registro.id)}`);
                if (fresh) registro = fresh;
            } catch (e) {
                console.warn('mostrarDetalleOrganizacion: no se pudo recargar detalle desde API, usando registro pasado', e);
            }
        }
        // Si se pasó un id en lugar del objeto, intentamos recuperarlo
        if (typeof registro === 'number' || typeof registro === 'string') {
            const id = Number(registro);
            Api.get(`/organizaciones/${id}`).then(data => mostrarDetalleOrganizacion(data)).catch(() => {
                Swal.fire({ title: 'Detalle', html: `ID: ${escapar(registro)}`, icon: 'info' });
            });
            return;
        }

        // Llenar modal con los campos esperados
        const modal = document.getElementById('modalOrganizacionDetalle');
        if (!modal) {
            // Fallback: usar alerta si el modal no existe
            Swal.fire({ title: registro.nombre || 'Detalle', html: `<pre>${escapar(JSON.stringify(registro, null, 2))}</pre>`, width: 600 });
            return;
        }

        document.getElementById('org_det_tipo').textContent = registro.tipo || '-';
        // Mostrar el documento tal como lo compone la persona (ej. C-22222222-2)
        document.getElementById('org_det_documento').textContent = registro.documento || '-';
        document.getElementById('org_det_nombre').textContent = registro.nombre || '-';
        document.getElementById('org_det_telefono').textContent = registro.telefono || '-';
        document.getElementById('org_det_correo').textContent = registro.correo || '-';
        document.getElementById('org_det_direccion').textContent = registro.direccion || '-';
        document.getElementById('org_det_parroquia').textContent = registro.parroquia || '-';
        document.getElementById('org_det_municipio').textContent = registro.municipio || '-';
        document.getElementById('org_det_estado').textContent = registro.estado || '-';
        document.getElementById('org_det_observaciones').textContent = registro.observaciones || '-';
        // Preferir el nombre de la persona representante si el backend lo incluye
        try {
            console.debug('mostrarDetalleOrganizacion: representante_persona en payload', registro.representante_persona);
            const repEl = document.getElementById('org_det_representante');
            let repText = '-';
            if (registro.representante_persona && registro.representante_persona.nombre) {
                repText = registro.representante_persona.nombre;
            } else if (registro.representante) {
                repText = registro.representante;
            }
            if (repEl) repEl.textContent = repText;
        } catch (e) {
            console.warn('Error al renderizar representante en detalle', e);
            try { document.getElementById('org_det_representante').textContent = registro.representante || '-'; } catch (er) {}
        }

        // Firmantes
        const contFirm = document.getElementById('org_det_firmantes');
        if (contFirm) {
            contFirm.innerHTML = '';
            if (Array.isArray(registro.firmantes) && registro.firmantes.length) {
                registro.firmantes.forEach(f => {
                    const div = document.createElement('div');
                    div.textContent = (f.nombre ? f.nombre + (f.cargo ? ' — ' + f.cargo : '') : (f.cargo || '-')) + (f.telefono ? ' (' + f.telefono + ')' : '');
                    contFirm.appendChild(div);
                });
            } else {
                contFirm.textContent = '-';
            }
        }

        // Logos (mostrar a lo sumo una miniatura por tipo y evitar duplicados rotos)
        const contLogos = document.getElementById('org_det_logos');
        if (contLogos) {
            contLogos.innerHTML = '';
            if (Array.isArray(registro.logos) && registro.logos.length) {
                // Deduplicar por ruta exacta y preferir una imagen por tipo (logo1, logo2, fondo)
                const wanted = { logo1: null, logo2: null, fondo: null };
                const extra = [];
                const seen = new Set();

                registro.logos.forEach(l => {
                    if (!l || !l.ruta) return;
                    if (seen.has(l.ruta)) return;
                    seen.add(l.ruta);
                    const tipo = (l.tipo === 'fondo') ? 'fondo' : (l.tipo === 'logo2' ? 'logo2' : (l.tipo === 'logo1' ? 'logo1' : null));
                    if (tipo && wanted[tipo] === null) {
                        wanted[tipo] = l.ruta;
                    } else {
                        extra.push(l.ruta);
                    }
                });

                // Fill empty slots with extra images (if any)
                ['logo1','logo2','fondo'].forEach(k => {
                    if (!wanted[k] && extra.length) wanted[k] = extra.shift();
                });

                // Render previews
                Object.keys(wanted).forEach(k => {
                    const ruta = wanted[k];
                    if (!ruta) return;
                    const img = document.createElement('img');
                    img.src = resolvePublicUrl(ruta);
                    img.alt = k;
                    img.title = ruta;
                    img.style.maxHeight = '40px';
                    img.style.maxWidth = '120px';
                    img.style.objectFit = 'contain';
                    img.style.marginRight = '6px';
                    img.onerror = function() {
                        console.warn('No se pudo cargar la imagen de detalle desde:', ruta, '=> intentada URL:', img.src);
                        img.src = 'images/logo.png';
                        img.style.opacity = '0.6';
                    };
                    contLogos.appendChild(img);
                });
            } else {
                contLogos.textContent = '-';
            }
        }
        document.getElementById('org_det_activo').textContent = (Number(registro.activo) === 1) ? 'Sí' : 'No';

        // Guardar registro en dataset para acciones posteriores
        modal.dataset.organizacionId = registro.id || '';
        modal.dataset.organizacionRegistro = JSON.stringify(registro);

        // Mostrar modal (Bootstrap)
        const bsModal = new bootstrap.Modal(modal);
        bsModal.show();
    } catch (err) {
        console.error('mostrarDetalleOrganizacion:', err);
        Swal.fire({ title: 'Error', text: 'No se pudo mostrar el detalle.', icon: 'error' });
    }
}

function editarOrganizacionFromList(id, registro) {
    // Abrir la pestaña de configuración y seleccionar la subpestaña correcta
    const tabId = registro.tipo === 'empresa' ? 'comercio-tab' : 'consejo-tab';
    const tabEl = document.getElementById(tabId);
    if (tabEl) tabEl.click();
    // Rellenar el formulario correspondiente
    // Aseguramos que buscar_* tenga dataset.organizacionId
    const buscarId = registro.tipo === 'empresa' ? 'buscar_comercio' : 'buscar_consejo';
    const buscarCampo = document.getElementById(buscarId);
    if (buscarCampo) {
        buscarCampo.dataset.organizacionId = registro.id;
    }

    // Añadimos logs para depuración paso a paso
    console.groupCollapsed('editarOrganizacionFromList');
    console.debug('entrada', { id, registro });
    console.debug('tab seleccionada', { tabId, tabExists: !!tabEl });
    console.debug('buscarCampo', { buscarId, exists: !!buscarCampo, dataset: buscarCampo ? { ...buscarCampo.dataset } : null });

    // Intentar obtener detalle completo vía búsqueda si hay campos faltantes
    (async () => {
        try {
            let detalle = registro;
            // Si no trae parroquia o correo, pedimos al endpoint de búsqueda para obtener más campos
            if (!registro.parroquia || !registro.correo) {
                const q = encodeURIComponent(registro.documento || registro.nombre || '');
                console.debug('Solicitando búsqueda para completar campos, q=', q);
                const resultados = await Api.get(`/buscar?tipo=organizacion&q=${q}`);
                console.debug('Resultados búsqueda organizaciones:', resultados && resultados.length ? resultados.length : 0, resultados);
                if (Array.isArray(resultados) && resultados.length) {
                    const buscado = resultados.find(r => Number(r.id) === Number(registro.id)) || resultados[0];
                    console.debug('Seleccionado de resultados:', buscado);
                    if (buscado) detalle = buscado;
                }
            }
            // Usar cargador que obtiene detalle completo y renderiza firmantes/logos
            const sufijo = registro.tipo === 'empresa' ? 'comercio' : 'consejo';
            const campoTelefono = registro.tipo === 'empresa' ? 'telefono1_comercio' : 'telefono_consejo';
            console.debug('Llamando a cargarYRellenarOrganizacion con detalle y sufijo:', { detalleId: detalle && detalle.id, sufijo, campoTelefono });
            cargarYRellenarOrganizacion(detalle, sufijo, campoTelefono);
        } catch (err) {
            console.warn('No se pudo obtener detalle completo de la organización:', err?.message || err);
            const sufijo = registro.tipo === 'empresa' ? 'comercio' : 'consejo';
            const campoTelefono = registro.tipo === 'empresa' ? 'telefono1_comercio' : 'telefono_consejo';
            console.debug('Llamando a cargarYRellenarOrganizacion con registro original debido a error');
            cargarYRellenarOrganizacion(registro, sufijo, campoTelefono);
        } finally {
            console.groupEnd();
        }
    })();
}

// Botón Editar dentro del modal de detalle: reutiliza la función de edición
document.addEventListener('click', (e) => {
    const btn = e.target.closest && e.target.closest('#btn_editar_organizacion_modal');
    if (!btn) return;
    const modal = document.getElementById('modalOrganizacionDetalle');
    if (!modal) return;
    const registroJson = modal.dataset.organizacionRegistro;
    try {
        const registro = registroJson ? JSON.parse(registroJson) : { id: modal.dataset.organizacionId };
        // Cerrar modal y abrir el formulario de edición
        const bs = bootstrap.Modal.getInstance(modal);
        if (bs) bs.hide();
        editarOrganizacionFromList(Number(registro.id), registro);
    } catch (err) {
        console.error('Error al procesar edición desde modal:', err);
    }
});

// Helper: obtener el registro desde una fila (data-registro, codificado)
function _parseRegistroFromRow(row) {
    if (!row) return null;
    const enc = row.dataset.registro;
    if (!enc) return null;
    try {
        return JSON.parse(decodeURIComponent(enc));
    } catch (err) {
        console.error('Error parseando registro desde fila:', err);
        return null;
    }
}

function mostrarDetalleOrganizacionByRow(btn) {
    const tr = btn.closest('tr');
    const registro = _parseRegistroFromRow(tr) || (tr ? { id: tr.dataset.id } : null);
    if (registro) {
        // Forzar petición al endpoint detalle para obtener todos los campos (firmantes, logos, representante, direcciones)
        const id = Number(registro.id || tr.dataset.id);
        if (id) {
            Api.get(`/organizaciones/${id}`).then(data => mostrarDetalleOrganizacion(data)).catch(() => mostrarDetalleOrganizacion(registro));
        } else {
            mostrarDetalleOrganizacion(registro);
        }
    }
}

function editarOrganizacionFromListByRow(btn) {
    const tr = btn.closest('tr');
    const registro = _parseRegistroFromRow(tr) || (tr ? { id: tr.dataset.id } : null);
    if (registro) {
        const id = Number(registro.id || tr.dataset.id);
        if (id) {
            Api.get(`/organizaciones/${id}`).then(data => editarOrganizacionFromList(id, data)).catch(() => editarOrganizacionFromList(id, registro));
        } else {
            editarOrganizacionFromList(Number(registro.id), registro);
        }
    }
}
