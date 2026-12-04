// IIFE para aislar referencias del DOM y estado de geolocalización fuera del ámbito global.
(() => {
    'use strict';

    // Umbral en metros sobre coords.accuracy (intervalo de confianza al 95%) para distinguir GPS de Wi-Fi/IP.
    const UMBRAL_PRECISION_GPS = 30;

    const ui = {
        btnSolicitar: document.getElementById('btn-solicitar-geo'),
        btnConfirmar: document.getElementById('btn-confirmar-geo'),
        btnOmitir: document.getElementById('btn-omitir-geo'),
        panelPrePermiso: document.getElementById('panel-prepermiso'),
        avisoCargando: document.getElementById('aviso-cargando'),
        avisoError: document.getElementById('aviso-error'),
        panelResultado: document.getElementById('panel-resultado'),
        badgePrecision: document.getElementById('badge-precision'),
        valLatitud: document.getElementById('val-latitud'),
        valLongitud: document.getElementById('val-longitud'),
        valPrecision: document.getElementById('val-precision'),
        valFecha: document.getElementById('val-fecha'),
        panelZonaManual: document.getElementById('panel-zona-manual'),
        guiaPermiso: document.getElementById('guia-permiso'),
        selectZona: document.getElementById('select-zona'),
        formReporte: document.getElementById('formulario-reporte'),
        campoDescripcion: document.getElementById('campo-descripcion')
    };

    // Caché en memoria de la última lectura válida para reutilizarla al enviar sin reconsultar el hardware.
    let ultimaLectura = null;

    // Se difiere el registro al evento load para no competir con la carga inicial de recursos críticos.
    function registrarServiceWorker() {
        if (!('serviceWorker' in navigator)) return;

        window.addEventListener('load', () => {
            navigator.serviceWorker.register('./sw.js')
                .then((registro) => {
                    console.log('[SW] Registrado con scope:', registro.scope);
                })
                .catch((error) => {
                    console.error('[SW] Error al registrar:', error);
                });
        });
    }

    function mostrarCargando(mensaje) {
        ui.avisoError.hidden = true;
        ui.panelResultado.hidden = true;
        ui.avisoCargando.textContent = mensaje;
        ui.avisoCargando.hidden = false;
    }

    function ocultarCargando() {
        ui.avisoCargando.hidden = true;
    }

    function mostrarError(mensaje) {
        ocultarCargando();
        ui.avisoError.textContent = mensaje;
        ui.avisoError.hidden = false;
    }

    // Plan B ante rechazo de permiso, timeout o entornos de escritorio sin receptor GNSS.
    function habilitarPlanB(mostrarGuiaPermiso) {
        ui.guiaPermiso.hidden = !mostrarGuiaPermiso;
        ui.panelZonaManual.hidden = false;
    }

    function actualizarIndicadorPrecision(precisionMetros) {
        const esGpsAlta = precisionMetros < UMBRAL_PRECISION_GPS;
        ui.badgePrecision.textContent = esGpsAlta
            ? 'Precisión GPS Alta'
            : 'Ubicación Aproximada (Wi-Fi / IP)';
        ui.badgePrecision.className = esGpsAlta
            ? 'etiqueta etiqueta--alta'
            : 'etiqueta etiqueta--aproximada';
    }

    function mostrarResultadoUbicacion(lectura) {
        ultimaLectura = lectura;
        ocultarCargando();
        ui.avisoError.hidden = true;
        ui.panelZonaManual.hidden = true;
        ui.panelPrePermiso.hidden = true;

        ui.valLatitud.textContent = lectura.latitud.toFixed(6);
        ui.valLongitud.textContent = lectura.longitud.toFixed(6);
        ui.valPrecision.textContent = `${lectura.precisionMetros} m`;
        ui.valFecha.textContent = new Date(lectura.timestamp).toLocaleString('es-MX');

        actualizarIndicadorPrecision(lectura.precisionMetros);
        ui.panelResultado.hidden = false;
    }

    function capturarUbicacion(opciones) {
        ui.panelPrePermiso.hidden = true;
        mostrarCargando('Obteniendo coordenadas...');

        return obtenerUbicacionActual(opciones)
            .then((lectura) => {
                mostrarResultadoUbicacion(lectura);
                return lectura;
            })
            .catch((error) => {
                console.warn('[Geo] Fallback activado:', error.message);
                mostrarError(error.message);
                habilitarPlanB(false);
                return null;
            });
    }

    // Reutiliza geo-helper con timeout acotado (7 s) para evitar bloqueos prolongados en redes sin Wi-Fi mapeado.
    function enviarReporteConUbicacion(datosFormulario) {
        mostrarCargando('Obteniendo coordenadas...');

        return obtenerUbicacionActual({ enableHighAccuracy: true, timeout: 7000 })
            .then((lectura) => {
                const payload = { ...datosFormulario, coordenadas: lectura };
                console.log('Reporte listo para enviar o encolar:', payload);
                mostrarResultadoUbicacion(lectura);
            })
            .catch((error) => {
                console.warn('[Geo] Fallback activado:', error.message);
                mostrarError(error.message);
                habilitarPlanB(false);
            });
    }

    // Lectura de bajo costo energético que admite caché del SO (maximumAge: 60 s) para filtros de proximidad.
    function buscarSucursalesCercanas() {
        return obtenerUbicacionActual({ enableHighAccuracy: false, maximumAge: 60000 })
            .then((lectura) => {
                console.log(`Filtrando sucursales cerca de ${lectura.latitud}, ${lectura.longitud}`);
                return lectura;
            });
    }

    // Se ejecuta únicamente por gesto directo del usuario; Safari en iOS ignora llamadas automáticas al cargar.
    ui.btnSolicitar.addEventListener('click', () => {
        ui.avisoError.hidden = true;
        ui.panelResultado.hidden = true;

        consultarEstadoPermisoGeo().then((estado) => {
            if (estado === 'granted') {
                capturarUbicacion();
            } else if (estado === 'prompt') {
                ui.panelPrePermiso.hidden = false;
            } else {
                habilitarPlanB(true);
            }
        });
    });

    ui.btnConfirmar.addEventListener('click', () => {
        capturarUbicacion();
    });

    ui.btnOmitir.addEventListener('click', () => {
        ui.panelPrePermiso.hidden = true;
        habilitarPlanB(false);
    });

    ui.selectZona.addEventListener('change', () => {
        if (ui.selectZona.value) {
            ui.avisoError.hidden = true;
        }
    });

    // Orden de resolución al enviar: lectura en memoria -> zona manual -> captura bajo demanda si ya hay permiso.
    ui.formReporte.addEventListener('submit', (evento) => {
        evento.preventDefault();

        const datosFormulario = {
            descripcion: ui.campoDescripcion.value.trim()
        };

        if (ultimaLectura) {
            console.log('Reporte listo para enviar o encolar:', {
                ...datosFormulario,
                coordenadas: ultimaLectura
            });
            return;
        }

        if (ui.selectZona.value) {
            console.log('Reporte con zona manual:', {
                ...datosFormulario,
                zonaManual: ui.selectZona.value
            });
            return;
        }

        consultarEstadoPermisoGeo().then((estado) => {
            if (estado === 'granted') {
                return enviarReporteConUbicacion(datosFormulario);
            }

            mostrarError('Adjunta tu ubicación o elige una zona antes de enviar el reporte.');
            habilitarPlanB(estado === 'denied');
            return null;
        });
    });

    registrarServiceWorker();
})();
