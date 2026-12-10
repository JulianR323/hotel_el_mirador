const API_URL = "https://hotel-el-mirador.onrender.com/reservas";
const HABITACIONES_URL = API_URL.replace(/\/reservas$/, "/habitaciones");
const CONSUMOS_URL = API_URL.replace(/\/reservas$/, "/consumos-habitacion");
const ESTADISTICAS_URL = API_URL.replace(/\/reservas$/, "/estadisticas");
const API_ALIADO_URL = "https://proyecto-nube-grupo-9.onrender.com/paquetes";
const ADMIN_PASSWORD = "admin2026";

let habitaciones = [];
let reservas = [];
let filtroActual = "todas";
let modoGestion = false;
let habitacionEditandoId = null;
let reservaEditandoId = null;
let habitacionSeleccionadaId = null;

const panelAdmin = document.getElementById("panel-admin");
const btnModoAdmin = document.getElementById("btn-modo-admin");
const btnCerrarAdmin = document.getElementById("btn-cerrar-admin");
const formHabitacion = document.getElementById("form-habitacion");
const formReserva = document.getElementById("form-reserva");
const formReservaCliente = document.getElementById("form-reserva-cliente");
const formConsumo = document.getElementById("form-consumo");
const dialogReserva = document.getElementById("dialog-reserva");
const contenedorHabitaciones = document.getElementById("contenedor-habitaciones");
const contenedorReservasAdmin = document.getElementById("contenedor-reservas-admin");
const contadorHabitaciones = document.getElementById("contador-habitaciones");
const loadingSpinner = document.getElementById("loading-spinner");
const errorMessage = document.getElementById("error-message");
const filtros = document.querySelectorAll(".filter-link");

document.addEventListener("DOMContentLoaded", async () => {
    await cargarHabitaciones();
    cargarServiciosAliados();

    document.getElementById("btn-recargar-aliados")
        ?.addEventListener("click", cargarServiciosAliados);
});

btnModoAdmin.addEventListener("click", async () => {
    if (modoGestion) {
        cerrarModoGestion();
        return;
    }

    const clave = window.prompt("Ingresa la clave de administración:");
    if (clave !== ADMIN_PASSWORD) {
        window.alert("Clave incorrecta.");
        return;
    }

    modoGestion = true;
    panelAdmin.classList.remove("hidden");
    btnModoAdmin.textContent = "Modo Gestión activo";
    btnModoAdmin.classList.add("gestion-activa");
    renderizarHabitaciones();
    await cargarDatosAdmin();
});

btnCerrarAdmin.addEventListener("click", cerrarModoGestion);
formHabitacion.addEventListener("submit", guardarHabitacion);
formReserva.addEventListener("submit", guardarReserva);
formReservaCliente.addEventListener("submit", crearReservaCliente);
formConsumo.addEventListener("submit", crearConsumo);
formReservaCliente.elements.namedItem("noches").addEventListener("input", actualizarPrecioReservaCliente);
formReserva.elements.namedItem("noches").addEventListener("input", actualizarPrecioReservaAdmin);
formReserva.elements.namedItem("numero_habitacion").addEventListener("change", actualizarPrecioReservaAdmin);
formConsumo.elements.namedItem("reserva_id").addEventListener("change", actualizarNumeroHabitacionConsumo);
document.getElementById("btn-cancelar-reserva-cliente").addEventListener("click", () => {
    dialogReserva.close();
    formReservaCliente.reset();
    document.getElementById("mensaje-reserva-cliente").textContent = "";
    formReservaCliente.querySelector('button[type="submit"]').disabled = false;
});

document.getElementById("btn-cancelar-habitacion").addEventListener("click", () => {
    limpiarFormularioHabitacion();
});
document.getElementById("btn-cancelar-reserva").addEventListener("click", () => {
    limpiarFormularioReserva();
});

filtros.forEach(boton => {
    boton.addEventListener("click", () => {
        filtroActual = boton.dataset.filtro;
        filtros.forEach(item => item.classList.toggle("active", item === boton));
        renderizarHabitaciones();
    });
});

contenedorHabitaciones.addEventListener("click", event => {
    const boton = event.target.closest("button[data-accion]");
    if (!boton) return;

    const id = boton.dataset.id;
    if (boton.dataset.accion === "reservar-habitacion") {
        if (!modoGestion) abrirFormularioReserva(id);
        return;
    }
    if (!modoGestion) return;

    if (boton.dataset.accion === "editar-habitacion") {
        editarHabitacion(id);
    } else if (boton.dataset.accion === "eliminar-habitacion") {
        eliminarHabitacion(id);
    }
});

contenedorReservasAdmin.addEventListener("click", event => {
    const boton = event.target.closest("button[data-accion]");
    if (!boton || !modoGestion) return;

    const id = boton.dataset.id;
    if (boton.dataset.accion === "editar-reserva") {
        editarReserva(id);
    } else if (boton.dataset.accion === "eliminar-reserva") {
        eliminarReserva(id);
    } else if (boton.dataset.accion === "checkin") {
        cambiarEstadoCheckIn(id, boton.dataset.estado === "true");
    }
});

async function cargarHabitaciones() {
    mostrarCargando(true);
    ocultarError();

    try {
        const respuesta = await fetch(HABITACIONES_URL);
        if (!respuesta.ok) throw new Error(`Error al cargar habitaciones: HTTP ${respuesta.status}`);
        habitaciones = await respuesta.json();
        renderizarHabitaciones();
    } catch (error) {
        console.error(error);
        mostrarError("No se pudo cargar el catálogo de habitaciones.");
    } finally {
        mostrarCargando(false);
    }
}

async function cargarDatosAdmin() {
    if (!modoGestion) return;
    try {
        await Promise.all([cargarReservas(), cargarEstadisticas()]);
    } catch (error) {
        const estado = document.getElementById("estado-dashboard");
        estado.textContent = `No se pudieron cargar los datos de gestión: ${error.message}`;
        estado.classList.remove("hidden");
    }
}

async function cargarReservas() {
    const respuesta = await fetch(API_URL);
    if (!respuesta.ok) throw new Error(`Error al cargar reservas: HTTP ${respuesta.status}`);
    reservas = await respuesta.json();
    llenarSelectHabitaciones();
    llenarSelectReservas();
    renderizarReservasAdmin();
}

function llenarSelectHabitaciones(numeroActual = "") {
    const select = formReserva.elements.namedItem("numero_habitacion");
    select.replaceChildren(new Option("Selecciona una habitación disponible", ""));

    const disponibles = habitaciones.filter(
        habitacion => habitacion.disponible || habitacion.numero_habitacion === numeroActual
    );
    disponibles.forEach(habitacion => {
        select.add(new Option(
            `${habitacion.numero_habitacion} - ${habitacion.tipo} · ${formatearPrecio(habitacion.precio_noche)}/noche${habitacion.disponible ? "" : " (actual)"}`,
            habitacion.numero_habitacion
        ));
    });
    if (disponibles.length === 0) {
        select.replaceChildren(new Option("No hay habitaciones disponibles", ""));
    }
    if (numeroActual) select.value = numeroActual;
}

function llenarSelectReservas() {
    const select = formConsumo.elements.namedItem("reserva_id");
    select.replaceChildren(new Option("Selecciona una reserva", ""));
    reservas.forEach(reserva => {
        const id = reserva._id || reserva.id;
        select.add(new Option(
            `${reserva.huesped} - Habitación ${reserva.numero_habitacion}`,
            id
        ));
    });
    if (reservas.length === 0) {
        select.replaceChildren(new Option("No hay reservas registradas", ""));
    }
    actualizarNumeroHabitacionConsumo();
}

function renderizarHabitaciones() {
    const visibles = habitaciones.filter(habitacion => {
        if (filtroActual === "disponibles") return habitacion.disponible;
        if (filtroActual === "ocupadas") return !habitacion.disponible;
        return true;
    });

    contadorHabitaciones.textContent =
        `${visibles.length} habitación${visibles.length === 1 ? "" : "es"}`;
    contenedorHabitaciones.replaceChildren();

    if (visibles.length === 0) {
        const mensaje = document.createElement("p");
        mensaje.className = "mensaje-estado";
        mensaje.textContent = "No hay habitaciones en este filtro.";
        contenedorHabitaciones.appendChild(mensaje);
        return;
    }

    visibles.forEach(habitacion => {
        const tarjeta = document.createElement("article");
        const tieneTarifa = Number(habitacion.precio_noche) > 0;
        tarjeta.className = `reserva-item ${habitacion.disponible ? "habitacion-disponible" : "habitacion-ocupada"}`;
        tarjeta.innerHTML = `
            <img class="reserva-img" src="${escapeHTML(habitacion.imagen_url)}"
                 alt="${escapeHTML(habitacion.tipo)}"
                 onerror="this.onerror=null;this.src='https://via.placeholder.com/300x180?text=Sin+Imagen';">
            <div class="reserva-body">
                <div class="reserva-info">
                    <h3>Habitación ${escapeHTML(habitacion.numero_habitacion)} · ${escapeHTML(habitacion.tipo)}</h3>
                    <p>${escapeHTML(habitacion.descripcion)}</p>
                    <p class="room-price">${tieneTarifa ? `${formatearPrecio(habitacion.precio_noche)} por noche` : "Tarifa por definir"}</p>
                    <span class="estado">${habitacion.disponible ? "Disponible" : "Ocupada / Reservada"}</span>
                </div>
                ${modoGestion ? `
                    <div class="reserva-acciones">
                        <button class="btn btn-primary" data-accion="editar-habitacion" data-id="${escapeHTML(habitacion._id || habitacion.id)}">Editar</button>
                        <button class="btn btn-danger" data-accion="eliminar-habitacion" data-id="${escapeHTML(habitacion._id || habitacion.id)}">Eliminar</button>
                    </div>
                ` : habitacion.disponible && tieneTarifa ? `
                    <div class="reserva-acciones">
                        <button class="btn btn-primary" data-accion="reservar-habitacion" data-id="${escapeHTML(habitacion._id || habitacion.id)}">Reservar</button>
                    </div>
                ` : ""}
            </div>
        `;
        contenedorHabitaciones.appendChild(tarjeta);
    });
}

function abrirFormularioReserva(id) {
    const habitacion = habitaciones.find(item => (item._id || item.id) === id);
    if (!habitacion || !habitacion.disponible || Number(habitacion.precio_noche) <= 0) return;

    habitacionSeleccionadaId = id;
    formReservaCliente.reset();
    formReservaCliente.querySelector('button[type="submit"]').disabled = false;
    document.getElementById("habitacion-seleccionada").textContent =
        `Habitación ${habitacion.numero_habitacion} · ${habitacion.tipo}`;
    document.getElementById("mensaje-reserva-cliente").textContent = "";
    document.getElementById("precio-noche-reserva").textContent =
        `${formatearPrecio(habitacion.precio_noche)} por noche`;
    actualizarPrecioReservaCliente();
    dialogReserva.showModal();
}

async function crearReservaCliente(event) {
    event.preventDefault();
    const mensaje = document.getElementById("mensaje-reserva-cliente");
    const habitacion = habitaciones.find(
        item => (item._id || item.id) === habitacionSeleccionadaId
    );
    if (!habitacion || !habitacion.disponible) {
        mensaje.textContent = "Esta habitación ya no está disponible. Actualiza el catálogo.";
        return;
    }

    const datos = {
        huesped: formReservaCliente.elements.namedItem("huesped").value.trim(),
        numero_habitacion: habitacion.numero_habitacion,
        noches: Number(formReservaCliente.elements.namedItem("noches").value),
        imagen_url: habitacion.imagen_url,
        check_in_listo: false
    };

    try {
        const respuesta = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(datos)
        });
        if (!respuesta.ok) throw new Error(await mensajeError(respuesta));

        const reservaCreada = await respuesta.json();
        mensaje.textContent =
            `Reserva confirmada. Total: ${formatearPrecio(reservaCreada.valor_total)}. Gracias por elegir el Hotel El Mirador.`;
        formReservaCliente.querySelector('button[type="submit"]').disabled = true;
        await cargarHabitaciones();
        if (modoGestion) await cargarDatosAdmin();
    } catch (error) {
        mensaje.textContent = error.message;
    }
}

function actualizarPrecioReservaCliente() {
    const habitacion = habitaciones.find(
        item => (item._id || item.id) === habitacionSeleccionadaId
    );
    if (!habitacion) return;

    const noches = Number(formReservaCliente.elements.namedItem("noches").value) || 0;
    const total = Number(habitacion.precio_noche) * noches;
    document.getElementById("precio-total-reserva").textContent =
        `Total por ${noches} noche(s): ${formatearPrecio(total)}`;
}

function actualizarPrecioReservaAdmin() {
    const numero = formReserva.elements.namedItem("numero_habitacion").value;
    const habitacion = habitaciones.find(item => item.numero_habitacion === numero);
    const noches = Number(formReserva.elements.namedItem("noches").value) || 0;
    const resumen = document.getElementById("precio-reserva-admin");
    if (!habitacion || Number(habitacion.precio_noche) <= 0) {
        resumen.textContent = "Selecciona una habitación con tarifa configurada.";
        return;
    }

    resumen.textContent =
        `${formatearPrecio(habitacion.precio_noche)} × ${noches} noche(s) = ${formatearPrecio(Number(habitacion.precio_noche) * noches)}`;
}

function actualizarNumeroHabitacionConsumo() {
    const reservaId = formConsumo.elements.namedItem("reserva_id").value;
    const reserva = reservas.find(item => (item._id || item.id) === reservaId);
    document.getElementById("consumo-numero-habitacion").value =
        reserva ? reserva.numero_habitacion : "";
}

function formatearPrecio(valor) {
    if (valor === null || valor === undefined || valor === "") return "Tarifa no definida";
    const precio = Number(valor);
    if (!Number.isFinite(precio)) return "Tarifa no definida";
    return new Intl.NumberFormat("es-CO", {
        style: "currency",
        currency: "COP",
        maximumFractionDigits: 2
    }).format(precio);
}

async function guardarHabitacion(event) {
    event.preventDefault();
    if (!modoGestion) return;

    const mensaje = formHabitacion.querySelector(".form-message");
    const datos = Object.fromEntries(new FormData(formHabitacion).entries());
    const url = habitacionEditandoId
        ? `${HABITACIONES_URL}/${habitacionEditandoId}`
        : HABITACIONES_URL;

    try {
        const respuesta = await fetch(url, {
            method: habitacionEditandoId ? "PUT" : "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(datos)
        });
        if (!respuesta.ok) throw new Error(await mensajeError(respuesta));

        limpiarFormularioHabitacion();
        mensaje.textContent = "Habitación guardada.";
        await cargarHabitaciones();
        await cargarEstadisticas();
        llenarSelectHabitaciones();
    } catch (error) {
        mensaje.textContent = error.message;
    }
}

function editarHabitacion(id) {
    if (!modoGestion) return;
    const habitacion = habitaciones.find(item => (item._id || item.id) === id);
    if (!habitacion) return;

    habitacionEditandoId = id;
    formHabitacion.elements.namedItem("numero_habitacion").value = habitacion.numero_habitacion;
    formHabitacion.elements.namedItem("tipo").value = habitacion.tipo;
    formHabitacion.elements.namedItem("descripcion").value = habitacion.descripcion;
    formHabitacion.elements.namedItem("precio_noche").value = habitacion.precio_noche || "";
    formHabitacion.elements.namedItem("imagen_url").value = habitacion.imagen_url;
    formHabitacion.elements.namedItem("numero_habitacion").readOnly = true;
    document.getElementById("titulo-form-habitacion").textContent = "Editar habitación";
    document.getElementById("btn-cancelar-habitacion").classList.remove("hidden");
    formHabitacion.scrollIntoView({ behavior: "smooth" });
}

async function eliminarHabitacion(id) {
    if (!modoGestion || !window.confirm("¿Eliminar esta habitación del catálogo?")) return;
    try {
        const respuesta = await fetch(`${HABITACIONES_URL}/${id}`, { method: "DELETE" });
        if (!respuesta.ok) {
            window.alert(await mensajeError(respuesta));
            return;
        }
        await cargarHabitaciones();
        await cargarEstadisticas();
        llenarSelectHabitaciones();
    } catch (error) {
        window.alert(`No se pudo eliminar la habitación: ${error.message}`);
    }
}

function limpiarFormularioHabitacion() {
    habitacionEditandoId = null;
    formHabitacion.reset();
    formHabitacion.elements.namedItem("numero_habitacion").readOnly = false;
    document.getElementById("titulo-form-habitacion").textContent = "Agregar habitación al catálogo";
    document.getElementById("btn-cancelar-habitacion").classList.add("hidden");
}

async function guardarReserva(event) {
    event.preventDefault();
    if (!modoGestion || !reservaEditandoId) return;

    const mensaje = formReserva.querySelector(".form-message");
    const datos = {
        huesped: formReserva.elements.namedItem("huesped").value.trim(),
        numero_habitacion: formReserva.elements.namedItem("numero_habitacion").value,
        noches: Number(formReserva.elements.namedItem("noches").value),
        imagen_url: formReserva.elements.namedItem("imagen_url").value.trim(),
        check_in_listo: formReserva.elements.namedItem("check_in_listo").checked
    };
    const url = `${API_URL}/${reservaEditandoId}`;

    try {
        const respuesta = await fetch(url, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(datos)
        });
        if (!respuesta.ok) throw new Error(await mensajeError(respuesta));

        limpiarFormularioReserva();
        mensaje.textContent = "Reserva guardada.";
        await cargarHabitaciones();
        await cargarDatosAdmin();
    } catch (error) {
        mensaje.textContent = error.message;
    }
}

function editarReserva(id) {
    if (!modoGestion) return;
    const reserva = reservas.find(item => (item._id || item.id) === id);
    if (!reserva) return;

    reservaEditandoId = id;
    llenarSelectHabitaciones(reserva.numero_habitacion);
    formReserva.elements.namedItem("huesped").value = reserva.huesped;
    formReserva.elements.namedItem("numero_habitacion").value = reserva.numero_habitacion;
    formReserva.elements.namedItem("noches").value = reserva.noches;
    formReserva.elements.namedItem("imagen_url").value = reserva.imagen_url || "";
    formReserva.elements.namedItem("check_in_listo").checked = reserva.check_in_listo;
    document.getElementById("titulo-form-reserva").textContent = "Editar reserva";
    document.getElementById("btn-cancelar-reserva").classList.remove("hidden");
    formReserva.classList.remove("hidden");
    actualizarPrecioReservaAdmin();
    formReserva.scrollIntoView({ behavior: "smooth" });
}

function limpiarFormularioReserva() {
    reservaEditandoId = null;
    formReserva.reset();
    formReserva.elements.namedItem("noches").value = 1;
    document.getElementById("titulo-form-reserva").textContent = "Editar reserva";
    document.getElementById("btn-cancelar-reserva").classList.add("hidden");
    formReserva.classList.add("hidden");
    llenarSelectHabitaciones();
    actualizarPrecioReservaAdmin();
}

async function cambiarEstadoCheckIn(id, estadoActual) {
    if (!modoGestion) return;
    try {
        const respuesta = await fetch(`${API_URL}/${id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ check_in_listo: !estadoActual })
        });
        if (!respuesta.ok) {
            window.alert(await mensajeError(respuesta));
            return;
        }
        await cargarDatosAdmin();
    } catch (error) {
        window.alert(`No se pudo actualizar el check-in: ${error.message}`);
    }
}

async function eliminarReserva(id) {
    if (!modoGestion || !window.confirm("¿Eliminar esta reserva? La habitación quedará disponible.")) return;
    try {
        const respuesta = await fetch(`${API_URL}/${id}`, { method: "DELETE" });
        if (!respuesta.ok) {
            window.alert(await mensajeError(respuesta));
            return;
        }
        await cargarHabitaciones();
        await cargarDatosAdmin();
    } catch (error) {
        window.alert(`No se pudo eliminar la reserva: ${error.message}`);
    }
}

function renderizarReservasAdmin() {
    contenedorReservasAdmin.replaceChildren();
    if (reservas.length === 0) {
        contenedorReservasAdmin.textContent = "No hay reservas registradas.";
        return;
    }

    reservas.forEach(reserva => {
        const id = reserva._id || reserva.id;
        const tarjeta = document.createElement("article");
        tarjeta.className = "reserva-admin-item";
        tarjeta.innerHTML = `
            <div>
                <strong>${escapeHTML(reserva.huesped)}</strong>
                <span>Habitación ${escapeHTML(reserva.numero_habitacion)} · ${reserva.noches} noche(s)</span>
                <span>Por noche: ${formatearPrecio(reserva.precio_noche)}</span>
                <span>Total: ${formatearPrecio(reserva.valor_total)}</span>
                <span>${reserva.check_in_listo ? "Hospedado" : "Pendiente de check-in"}</span>
            </div>
            <div class="reserva-admin-actions">
                <button class="btn btn-secondary" data-accion="checkin" data-id="${escapeHTML(id)}" data-estado="${reserva.check_in_listo}">
                    ${reserva.check_in_listo ? "Marcar pendiente" : "Registrar check-in"}
                </button>
                <button class="btn btn-primary" data-accion="editar-reserva" data-id="${escapeHTML(id)}">Editar</button>
                <button class="btn btn-danger" data-accion="eliminar-reserva" data-id="${escapeHTML(id)}">Eliminar</button>
            </div>
        `;
        contenedorReservasAdmin.appendChild(tarjeta);
    });
}

async function crearConsumo(event) {
    event.preventDefault();
    if (!modoGestion) return;

    const mensaje = formConsumo.querySelector(".form-message");
    const valor = Number(formConsumo.elements.namedItem("valor").value);
    if (!Number.isFinite(valor) || valor <= 0) {
        mensaje.textContent = "El valor debe ser mayor que cero.";
        return;
    }

    const datos = {
        reserva_id: formConsumo.elements.namedItem("reserva_id").value,
        servicio: formConsumo.elements.namedItem("servicio").value.trim(),
        valor
    };
    try {
        const respuesta = await fetch(CONSUMOS_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(datos)
        });
        if (!respuesta.ok) throw new Error(await mensajeError(respuesta));
        const consumoCreado = await respuesta.json();
        formConsumo.reset();
        actualizarNumeroHabitacionConsumo();
        mensaje.textContent =
            `Consumo de ${consumoCreado.numero_habitacion} registrado correctamente.`;
        await cargarEstadisticas();
    } catch (error) {
        mensaje.textContent = error.message;
    }
}

async function cargarEstadisticas() {
    if (!modoGestion) return;
    const estado = document.getElementById("estado-dashboard");
    try {
        const respuesta = await fetch(ESTADISTICAS_URL);
        if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
        const datos = await respuesta.json();
        document.getElementById("stat-habitaciones-disponibles").textContent = datos.habitaciones_disponibles;
        document.getElementById("stat-habitaciones-ocupadas").textContent = datos.habitaciones_ocupadas;
        document.getElementById("stat-reservas-pendientes").textContent = datos.reservas_pendientes;
        document.getElementById("stat-huespedes-hospedados").textContent = datos.huespedes_hospedados;
        document.getElementById("stat-consumos").textContent = datos.consumos_total;
        document.getElementById("stat-valor-consumos").textContent =
            `$${Number(datos.valor_consumos).toLocaleString("es-CO")}`;
        estado.classList.add("hidden");
    } catch (error) {
        estado.textContent = `No se pudieron cargar las estadísticas: ${error.message}`;
        estado.classList.remove("hidden");
    }
}

function cerrarModoGestion() {
    modoGestion = false;
    limpiarFormularioReserva();
    limpiarFormularioHabitacion();
    panelAdmin.classList.add("hidden");
    btnModoAdmin.textContent = "Modo Gestión / Admin";
    btnModoAdmin.classList.remove("gestion-activa");
    renderizarHabitaciones();
}

function mostrarCargando(mostrar) {
    loadingSpinner.classList.toggle("hidden", !mostrar);
}

function mostrarError(mensaje) {
    errorMessage.textContent = mensaje;
    errorMessage.classList.remove("hidden");
}

function ocultarError() {
    errorMessage.classList.add("hidden");
}

async function mensajeError(respuesta) {
    const datos = await respuesta.json();
    if (Array.isArray(datos.detail)) {
        return datos.detail.map(error => error.msg).join(", ");
    }
    return datos.detail || `Error HTTP ${respuesta.status}`;
}

function escapeHTML(valor) {
    return String(valor).replace(/[&<>'"]/g, caracter => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "'": "&#39;",
        '"': "&quot;"
    }[caracter]));
}

async function cargarServiciosAliados() {
    const contenedorAliados = document.getElementById("contenedor-aliados");
    const estadoAliados = document.getElementById("estado-aliados");
    if (!contenedorAliados || !estadoAliados) return;

    estadoAliados.style.display = "block";
    estadoAliados.textContent = "Consultando catálogo en vivo del servidor aliado...";
    contenedorAliados.replaceChildren();

    try {
        const respuesta = await fetch(API_ALIADO_URL);
        if (!respuesta.ok) {
            throw new Error(`El servidor aliado respondió con estado HTTP ${respuesta.status}`);
        }
        const datosExternos = await respuesta.json();
        if (!Array.isArray(datosExternos) || datosExternos.length === 0) {
            estadoAliados.textContent = "El servicio aliado está en línea, pero aún no tiene registros publicados.";
            return;
        }

        estadoAliados.style.display = "none";
        datosExternos.forEach(item => {
            const titulo = item.destino || "Paquete Turístico";
            const duracion = item.duracion_dias ? `${item.duracion_dias} días` : "Disponible en red";
            const valor = item.precio_persona || "";
            const imagen = item.imagen_url || "https://via.placeholder.com/300x180?text=Servicio+Aliado";
            const tarjeta = document.createElement("article");
            tarjeta.className = "card tarjeta-aliada";
            tarjeta.innerHTML = `
                <span class="etiqueta-origen">Aliado Externo</span>
                <img src="${escapeHTML(imagen)}" alt="${escapeHTML(titulo)}" class="card-img"
                     onerror="this.onerror=null;this.src='https://via.placeholder.com/300x180?text=Sin+Imagen';">
                <div class="card-body">
                    <h3>${escapeHTML(titulo)}</h3>
                    <p><strong>Duración:</strong> ${escapeHTML(duracion)}</p>
                    ${valor ? `<p><strong>Precio por persona:</strong> $${escapeHTML(valor)}</p>` : ""}
                </div>
            `;
            contenedorAliados.appendChild(tarjeta);
        });
    } catch (error) {
        console.error("Error de interoperabilidad con API aliada:", error);
        estadoAliados.style.display = "block";
        estadoAliados.textContent = `No fue posible cargar los servicios aliados: ${error.message}`;
    }
}
