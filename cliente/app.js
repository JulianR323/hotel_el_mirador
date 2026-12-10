const API_URL = "https://hotel-el-mirador.onrender.com/reservas";

const CONSUMOS_URL = API_URL.replace(/\/reservas$/, "/consumos-habitacion");

const API_ALIADO_URL = "https://proyecto-nube-grupo-9.onrender.com/paquetes";


let todasLasReservas = [];
let filtroActual = "recepcion";

const seccionFormulario = document.getElementById("seccion-formulario");
const seccionLista = document.getElementById("seccion-lista");
const formReserva = document.getElementById("form-reserva");
const inputHuesped = document.getElementById("huesped");
const inputHabitacion = document.getElementById("numero_habitacion");
const inputNoches = document.getElementById("noches");
const inputImagenUrl = document.getElementById("imagen-url");
const previewContainer = document.getElementById("preview-container");
const imagenPreview = document.getElementById("imagen-preview");
const inputCheckIn = document.getElementById("check_in_listo");
const btnCancelar = document.getElementById("btn-cancelar");
const contenedorReservas = document.getElementById("contenedor-reservas");
const loadingSpinner = document.getElementById("loading-spinner");
const errorMessage = document.getElementById("error-message");
const contadorReservas = document.getElementById("contador-reservas");
const tituloLista = document.getElementById("titulo-lista");
const navLinks = document.querySelectorAll(".nav-link");

document.addEventListener("DOMContentLoaded", () => {
    obtenerReservas();
    cargarServiciosAliados();

    const btnRecargarAliados = document.getElementById("btn-recargar-aliados");
    if (btnRecargarAliados) {
        btnRecargarAliados.addEventListener("click", cargarServiciosAliados);
    }
});
formReserva.addEventListener("submit", crearReserva);
btnCancelar.addEventListener("click", () => cambiarVista("recepcion"));
contenedorReservas.addEventListener("submit", crearConsumo);

// Vista previa en tiempo real al escribir o pegar la URL de la imagen
inputImagenUrl.addEventListener("input", () => {
    const url = inputImagenUrl.value.trim();
    if (!url) {
        previewContainer.classList.add("hidden");
        imagenPreview.src = "";
        return;
    }
    imagenPreview.src = url;
});

imagenPreview.addEventListener("load", () => {
    previewContainer.classList.remove("hidden");
});

imagenPreview.addEventListener("error", () => {
    previewContainer.classList.add("hidden");
});

// Navegación y filtros en tiempo real en el Navbar
navLinks.forEach(link => {
    link.addEventListener("click", (e) => {
        if (!link.dataset.vista) return;
        e.preventDefault();
        cambiarVista(link.dataset.vista);
    });
});

function cambiarVista(vista) {
    navLinks.forEach(item => {
        item.classList.toggle("active", item.dataset.vista === vista);
    });

    if (vista === "nueva") {
        formReserva.reset();
        inputNoches.value = 1;
        previewContainer.classList.add("hidden");
        imagenPreview.src = "";
        seccionLista.classList.add("hidden");
        seccionFormulario.classList.remove("hidden");
        inputHuesped.focus();
    } else {
        filtroActual = vista;
        seccionFormulario.classList.add("hidden");
        seccionLista.classList.remove("hidden");
        renderizarReservas();
    }
}

async function obtenerReservas() {
    mostrarCargando(true);
    ocultarError();

    try {
        const respuesta = await fetch(API_URL);
        if (!respuesta.ok) {
            throw new Error(`Error en la petición: ${respuesta.status}`);
        }
        todasLasReservas = await respuesta.json();
        renderizarReservas();
    } catch (error) {
        console.error(error);
        mostrarError("No se pudo conectar con el servidor Backend.");
    } finally {
        mostrarCargando(false);
    }
}

async function crearReserva(e) {
    e.preventDefault();

    const nuevaReserva = {
        huesped: inputHuesped.value.trim(),
        numero_habitacion: inputHabitacion.value.trim(),
        noches: parseInt(inputNoches.value, 10),
        imagen_url: inputImagenUrl.value.trim(),
        check_in_listo: inputCheckIn.checked
    };

    try {
        const respuesta = await fetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(nuevaReserva)
        });

        if (!respuesta.ok) {
            const dataError = await respuesta.json();
            throw new Error(dataError.detail || "Error al guardar la reserva");
        }

        await obtenerReservas();
        cambiarVista("recepcion");
    } catch (error) {
        alert(error.message);
    }
}

async function cambiarEstadoCheckIn(id, estadoActual) {
    try {
        const respuesta = await fetch(`${API_URL}/${id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ check_in_listo: !estadoActual })
        });

        if (!respuesta.ok) {
            throw new Error("Error al actualizar el estado");
        }

        await obtenerReservas();
    } catch (error) {
        console.error(error);
        alert("No se pudo actualizar el estado de la reserva.");
    }
}

async function eliminarReserva(id) {
    if (!confirm("¿Seguro que deseas eliminar esta reserva?")) return;

    try {
        const respuesta = await fetch(`${API_URL}/${id}`, {
            method: "DELETE"
        });

        if (!respuesta.ok) {
            throw new Error("Error al eliminar la reserva");
        }

        await obtenerReservas();
    } catch (error) {
        console.error(error);
        alert("No se pudo eliminar la reserva.");
    }
}

function renderizarReservas() {
    let reservasFiltradas = todasLasReservas;

    if (filtroActual === "recepcion") {
        tituloLista.textContent = "Recepción (Todas las reservas)";
    } else if (filtroActual === "pendientes") {
        tituloLista.textContent = "Pendientes Check-in";
        reservasFiltradas = todasLasReservas.filter(r => !r.check_in_listo);
    } else if (filtroActual === "hospedados") {
        tituloLista.textContent = "Hospedados";
        reservasFiltradas = todasLasReservas.filter(r => r.check_in_listo);
    }

    contenedorReservas.innerHTML = "";
    contadorReservas.textContent = `${reservasFiltradas.length} reserva${reservasFiltradas.length !== 1 ? "s" : ""}`;

    if (reservasFiltradas.length === 0) {
        contenedorReservas.innerHTML = `<p class="mensaje-estado">No hay reservas en esta vista.</p>`;
        return;
    }

    reservasFiltradas.forEach(reserva => {
        const id = reserva._id || reserva.id;
        const div = document.createElement("div");
        div.className = `reserva-item ${reserva.check_in_listo ? "hospedado" : ""}`;

        div.innerHTML = `
            <img
                src="${escapeHTML(reserva.imagen_url || "")}"
                alt="${escapeHTML(reserva.huesped)}"
                class="reserva-img"
                onerror="this.onerror=null; this.src='https://via.placeholder.com/300x180?text=Sin+Imagen';"
            >
            <div class="reserva-body">
                <div class="reserva-info">
                    <h3>Habitación ${escapeHTML(reserva.numero_habitacion)} - ${escapeHTML(reserva.huesped)}</h3>
                    <p>Estadía: ${reserva.noches} ${reserva.noches === 1 ? "noche" : "noches"}</p>
                    <span class="estado">${reserva.check_in_listo ? "Hospedado" : "Pendiente Check-in"}</span>
                </div>
                <div class="reserva-acciones">
                    <button class="btn ${reserva.check_in_listo ? "btn-warning" : "btn-success"}" onclick="cambiarEstadoCheckIn('${id}', ${reserva.check_in_listo})">
                        ${reserva.check_in_listo ? "Pendiente" : "Check-in"}
                    </button>
                    <button class="btn btn-danger" onclick="eliminarReserva('${id}')">Eliminar</button>
                </div>
            </div>
            <details class="consumos-panel">
                <summary>Consumos de habitación</summary>
                <form class="consumo-form" data-reserva-id="${escapeHTML(id)}">
                    <label>
                        Servicio
                        <input name="servicio" type="text" required minlength="2" maxlength="100" placeholder="Ej. Minibar">
                    </label>
                    <label>
                        Valor
                        <input name="valor" type="number" required min="0" step="any" placeholder="Ej. 25000">
                    </label>
                    <button class="btn btn-primary" type="submit">Registrar consumo</button>
                    <p class="consumo-mensaje" role="status"></p>
                </form>
                <ul class="consumos-lista"></ul>
            </details>
        `;

        contenedorReservas.appendChild(div);
        const panelConsumos = div.querySelector(".consumos-panel");
        panelConsumos.addEventListener("toggle", () => {
            if (panelConsumos.open) {
                cargarConsumos(id, panelConsumos.querySelector(".consumos-lista"));
            }
        });
    });
}

async function crearConsumo(e) {
    if (!e.target.matches(".consumo-form")) return;
    e.preventDefault();

    const form = e.target;
    const mensaje = form.querySelector(".consumo-mensaje");
    mensaje.textContent = "";
    const valor = Number(form.elements.valor.value);
    if (!Number.isFinite(valor) || valor <= 0) {
        mensaje.textContent = "El valor debe ser mayor que 0.";
        return;
    }

    try {
        const respuesta = await fetch(CONSUMOS_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                reserva_id: form.dataset.reservaId,
                servicio: form.elements.servicio.value.trim(),
                valor
            })
        });

        const data = await respuesta.json();
        if (!respuesta.ok) {
            const detalle = Array.isArray(data.detail)
                ? data.detail.map(error => error.msg).join(", ")
                : data.detail;
            throw new Error(detalle || "No se pudo registrar el consumo.");
        }

        form.reset();
        mensaje.textContent = "Consumo registrado.";
        const lista = form.closest(".consumos-panel").querySelector(".consumos-lista");
        await cargarConsumos(form.dataset.reservaId, lista);
    } catch (error) {
        mensaje.textContent = error.message;
    }
}

async function cargarConsumos(reservaId, lista) {
    try {
        const respuesta = await fetch(`${API_URL}/${reservaId}/consumos`);
        if (!respuesta.ok) {
            throw new Error("No se pudieron cargar los consumos.");
        }

        const consumos = await respuesta.json();
        lista.innerHTML = "";
        if (consumos.length === 0) {
            const vacio = document.createElement("li");
            vacio.textContent = "Todavía no hay consumos registrados.";
            lista.appendChild(vacio);
            return;
        }

        consumos.forEach(consumo => {
            const item = document.createElement("li");
            item.textContent = `${consumo.servicio}: ${Number(consumo.valor).toLocaleString("es-CO")}`;
            lista.appendChild(item);
        });
    } catch (error) {
        lista.textContent = error.message;
    }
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

function escapeHTML(str) {
    return String(str).replace(/[&<>'"]/g, tag => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "'": "&#39;",
        '"': "&quot;"
    }[tag] || tag));
}
async function cargarServiciosAliados() {
    const contenedorAliados = document.getElementById("contenedor-aliados");
    const estadoAliados = document.getElementById("estado-aliados");

    if (!contenedorAliados || !estadoAliados) return;

    estadoAliados.style.display = "block";
    estadoAliados.textContent = "Consultando catálogo en vivo del servidor aliado...";
    contenedorAliados.innerHTML = "";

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

        const muestraAliados = datosExternos.slice(0, 4);

        muestraAliados.forEach((item) => {
            const titulo = item.destino || "Paquete Turístico";
            const duracion = item.duracion_dias ? `${item.duracion_dias} días` : "Disponible en red";
            const valor = item.precio_persona || "";
            const imagen = item.imagen_url || "https://via.placeholder.com/300x180?text=Servicio+Aliado";

            const tarjeta = document.createElement("article");
            tarjeta.className = "card tarjeta-aliada";
            tarjeta.innerHTML = `
                <span class="etiqueta-origen">Aliado Externo</span>
                <img src="${escapeHTML(imagen)}" alt="${escapeHTML(titulo)}" class="card-img"
                     onerror="this.onerror=null; this.src='https://via.placeholder.com/300x180?text=Sin+Imagen';">
                <div class="card-body">
                    <h3>${escapeHTML(titulo)}</h3>
                    <p><strong>Duración:</strong> ${escapeHTML(duracion)}</p>
                    ${valor ? `<p class="precio"><strong>Precio por persona:</strong> $${escapeHTML(valor)}</p>` : ""}
                </div>
            `;
            contenedorAliados.appendChild(tarjeta);
        });

    } catch (error) {
        console.error("Error de interoperabilidad con API aliada:", error);
        estadoAliados.style.display = "block";
        estadoAliados.innerHTML = `
            No fue posible cargar los servicios aliados en este momento
            (el servidor externo puede estar iniciando).
            <br><small>Detalle técnico: ${escapeHTML(error.message)}</small>
        `;
    }
}