
// =====================================
// AQUALOVER BUSINESS
// PANEL ADMINISTRATIVO
// =====================================

const $ = id => document.getElementById(id);

let administrador = null;

let clientes = [];
let canjes = [];
let beneficios = [];
let sucursales = [];
let personal = [];

let graficas = {};


// =====================================
// FUNCIONES GENERALES
// =====================================

function iconos() {
    if (window.lucide) {
        window.lucide.createIcons();
    }
}

function escapar(valor) {

    return String(valor ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

}

function nombreCompleto(cliente) {

    if (!cliente) return "Cliente no disponible";

    return [
        cliente.nombre,
        cliente.apellido
    ].filter(Boolean).join(" ");

}

function fechaBonita(fecha, incluirHora = false) {

    if (!fecha) return "—";

    const opciones = {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "America/Mexico_City"
    };

    if (incluirHora) {
        opciones.hour = "2-digit";
        opciones.minute = "2-digit";
    }

    return new Date(fecha).toLocaleString(
        "es-MX",
        opciones
    );

}

function nombreSucursal(id) {

    return sucursales.find(
        s => String(s.id) === String(id)
    )?.nombre || "Sin asignar";

}

function buscarClientePorId(id) {

    return clientes.find(
        c => String(c.id) === String(id)
    );

}

function buscarBeneficioPorId(id) {

    return beneficios.find(
        b => String(b.id) === String(id)
    );

}

function estadoActivo(activo) {

    return activo
        ? '<span class="estado activo">Activo</span>'
        : '<span class="estado inactivo">Inactivo</span>';

}

function sinDatos(columnas, mensaje = "No hay registros disponibles") {

    return `
        <tr>
            <td colspan="${columnas}" class="sin-datos">
                ${escapar(mensaje)}
            </td>
        </tr>
    `;

}


// =====================================
// SEGURIDAD Y ACCESO
// =====================================

async function verificarAdministrador() {

    const { data, error } =
        await supabaseClient.auth.getUser();

    if (error || !data.user) {
        return null;
    }

    const { data: registro, error: errorPersonal } =
        await supabaseClient
            .from("personal")
            .select("id, nombre, rol, activo")
            .eq("id", data.user.id)
            .eq("rol", "administrador")
            .eq("activo", true)
            .maybeSingle();

    if (errorPersonal) {
        throw errorPersonal;
    }

    return registro;

}

function mostrarAcceso(mensaje = "") {
    
    limpiarMiPerfil();

    administrador = null;

    clientes = [];
    canjes = [];
    beneficios = [];
    sucursales = [];
    personal = [];

    Object.values(graficas).forEach(grafica => {
        grafica.destroy();
    });

    graficas = {};

    [
        "tablaClientes",
        "tablaCanjes",
        "tablaPersonal",
        "ultimosCanjes",
        "listaAliados",
        "listaSucursales"
    ].forEach(id => {
        $(id).innerHTML = "";
    });

    [
        "totalClientes",
        "totalCanjes",
        "totalAliados",
        "totalSucursales"
    ].forEach(id => {
        $(id).textContent = "—";
    });

    if ($("modalCliente").open) {
        $("modalCliente").close();
    }

    $("panel").hidden = true;
    $("acceso").hidden = false;

    $("formAcceso").reset();
    $("formCliente").reset();

    $("mensajeAcceso").textContent = mensaje;

}

async function iniciarPanel() {

    administrador = await verificarAdministrador();

    if (!administrador) {

        mostrarAcceso(
            "Inicia sesión con una cuenta administrativa autorizada."
        );

        return;

    }

    $("nombreAdmin").textContent =
        administrador.nombre;

    $("saludo").textContent =
        "¡Bienvenida a Aqualover!";

    $("acceso").hidden = true;
    $("panel").hidden = false;

    cambiarSeccion("dashboard");

    await cargarDatos();

if (administrador) {
    await cargarMiPerfil();
}

iconos();

}

$("formAcceso").addEventListener("submit", async event => {

    event.preventDefault();

    const boton = event.target.querySelector(
        'button[type="submit"]'
    );

    boton.disabled = true;
    boton.textContent = "Verificando acceso...";

    $("mensajeAcceso").textContent = "";

    try {

        const correo = $("correoAdmin").value.trim();

        const password = $("passwordAdmin").value;

        const { error } =
            await supabaseClient.auth.signInWithPassword({
                email: correo,
                password: password
            });

        if (error) {

    console.error("Error de autenticación:", error);

    mostrarAcceso(
        "Error: " + error.message
    );

    return;

}

        await iniciarPanel();

        if (!administrador) {

            await supabaseClient.auth.signOut({
                scope: "local"
            });

            mostrarAcceso(
                "Esta cuenta no tiene acceso administrativo."
            );

        }

    } catch (error) {

        console.error("Error de acceso:", error);

        mostrarAcceso(
            "No pudimos verificar tus permisos."
        );

    } finally {

        boton.disabled = false;
        boton.textContent = "Iniciar sesión";

    }

});

$("cerrarSesion").addEventListener("click", async () => {

    try {

        const { error } =
            await supabaseClient.auth.signOut({
                scope: "local"
            });

        if (error) throw error;

        mostrarAcceso();

    } catch (error) {

        console.error(error);

        $("estadoPanel").textContent =
            "No se pudo cerrar la sesión. Intenta nuevamente.";

    }

});

supabaseClient.auth.onAuthStateChange((evento) => {

    if (evento === "SIGNED_OUT") {
        mostrarAcceso();
    }

});


// =====================================
// NAVEGACIÓN
// =====================================

const titulos = {
    dashboard: "Resumen general",
    clientes: "Clientes VIP",
    canjes: "Historial de canjes",
    aliados: "Aliados comerciales",
    estadisticas: "Estadísticas",
    sucursales: "Sucursales",
    personal: "Personal autorizado"
};

function cambiarSeccion(id) {

    if (!Object.hasOwn(titulos, id)) return;

    document.querySelectorAll(".seccion")
        .forEach(seccion => {

            seccion.hidden = seccion.id !== id;

        });

    document.querySelectorAll("[data-seccion]")
        .forEach(boton => {

            boton.classList.toggle(
                "activo",
                boton.dataset.seccion === id
            );

        });

    $("tituloPagina").textContent = titulos[id];

    $("sidebar").classList.remove("abierto");

    window.scrollTo(0, 0);

    requestAnimationFrame(() => {

        Object.values(graficas).forEach(grafica => {
            grafica.resize();
        });

    });

}

document.querySelectorAll("[data-seccion]")
    .forEach(boton => {

        boton.addEventListener("click", () => {

            cambiarSeccion(boton.dataset.seccion);

        });

    });

document.querySelectorAll("[data-ir]")
    .forEach(boton => {

        boton.addEventListener("click", () => {

            cambiarSeccion(boton.dataset.ir);

        });

    });

$("abrirMenu").addEventListener("click", () => {

    $("sidebar").classList.toggle("abierto");

});


// =====================================
// CONSULTAS A SUPABASE
// =====================================

// Recuperar registros por bloques para evitar
// el límite habitual de filas por consulta.

async function consultarTabla(tabla, columnas, orden = "id") {

    const registros = [];
    const bloque = 500;

    let inicio = 0;

    while (true) {

        const { data, error } =
            await supabaseClient
                .from(tabla)
                .select(columnas)
                .order(orden, { ascending: true })
                .range(inicio, inicio + bloque - 1);

        if (error) throw error;

        registros.push(...data);

        if (data.length < bloque) break;

        inicio += bloque;

    }

    return registros;

}

async function cargarDatos() {

    $("estadoPanel").textContent =
        "Cargando información...";

    try {

        const autorizado =
            await verificarAdministrador();

        if (!autorizado) {

            mostrarAcceso(
                "Tu acceso administrativo ya no está disponible."
            );

            return false;

        }

        const resultados = await Promise.all([

            consultarTabla(
                "clientes_vip",
                "id, nombre, apellido, correo, telefono, usuario_id, activo, fecha_alta, sucursal_id"
            ),

            consultarTabla(
                "canjes",
                "id, cliente_id, beneficio_id, fecha_canje"
            ),

            consultarTabla(
                "beneficios",
                "id, establecimiento, categoria, descripcion, activo"
            ),

            consultarTabla(
                "sucursales",
                "id, nombre, activo"
            ),

            consultarTabla(
                "personal",
                "id, nombre, nombre_usuario, rol, activo, sucursal_id"
            )

        ]);

        if (!administrador) return false;

        [
            clientes,
            canjes,
            beneficios,
            sucursales,
            personal
        ] = resultados;

        canjes.sort((a, b) =>

            new Date(b.fecha_canje) -
            new Date(a.fecha_canje)

        );

        actualizarIndicadores();

        mostrarClientes();
        mostrarCanjes();
        mostrarUltimosCanjes();
        mostrarAliados();
        mostrarSucursales();
        mostrarPersonal();

        cargarSelectSucursales();
        crearGraficas();

        $("estadoPanel").textContent = "";

        iconos();

        return true;

    } catch (error) {

        console.error("Error al cargar datos:", error);

        $("estadoPanel").textContent =
            "No pudimos cargar toda la información. " +
            "Revisa la conexión y los permisos de Supabase.";

        return false;

    }

}


// =====================================
// INDICADORES
// =====================================

function actualizarIndicadores() {

    $("totalClientes").textContent =
        clientes.filter(c => c.activo).length;

    $("totalCanjes").textContent =
        canjes.length;

    $("totalAliados").textContent =
        new Set(
            beneficios
                .filter(b => b.activo)
                .map(b => b.establecimiento)
        ).size;

    $("totalSucursales").textContent =
        sucursales.filter(s => s.activo).length;

}


// =====================================
// CLIENTES VIP
// =====================================

function mostrarClientes() {

    const busqueda =
        $("buscarCliente").value.trim().toLowerCase();

    const sucursal =
        $("filtroSucursal").value;

    const filtrados = clientes.filter(cliente => {

        const texto = [
            cliente.nombre,
            cliente.apellido,
            cliente.correo,
            cliente.telefono
        ].join(" ").toLowerCase();

        const coincideSucursal =
            !sucursal ||
            String(cliente.sucursal_id) === sucursal;

        return texto.includes(busqueda) &&
            coincideSucursal;

    });

    if (!filtrados.length) {

        $("tablaClientes").innerHTML =
            sinDatos(7, "No se encontraron clientes.");

        return;

    }

    $("tablaClientes").innerHTML =
        filtrados.map(cliente => `

            <tr>

                <td>
                    <strong>
                        ${escapar(nombreCompleto(cliente))}
                    </strong>
                </td>

                <td>${escapar(cliente.telefono || "—")}</td>

                <td>${escapar(cliente.correo || "—")}</td>

                <td>
                    ${escapar(nombreSucursal(cliente.sucursal_id))}
                </td>

                <td>
                    ${escapar(fechaBonita(cliente.fecha_alta))}
                </td>

                <td>
                    ${estadoActivo(cliente.activo)}
                </td>

                <td>
                    ${cliente.usuario_id
                        ? '<span class="estado activo">Vinculada</span>'
                        : '<span class="estado pendiente">Pendiente</span>'
                    }
                </td>

            </tr>

        `).join("");

}

$("buscarCliente").addEventListener(
    "input",
    mostrarClientes
);

$("filtroSucursal").addEventListener(
    "change",
    mostrarClientes
);


// =====================================
// HISTORIAL DE CANJES
// =====================================

function mostrarCanjes() {

    const busqueda =
        $("buscarCanje").value.trim().toLowerCase();

    const filtrados = canjes.filter(canje => {

        const cliente =
            buscarClientePorId(canje.cliente_id);

        const beneficio =
            buscarBeneficioPorId(canje.beneficio_id);

        const texto = [
            nombreCompleto(cliente),
            cliente?.telefono,
            beneficio?.establecimiento
        ].join(" ").toLowerCase();

        return texto.includes(busqueda);

    });

    if (!filtrados.length) {

        $("tablaCanjes").innerHTML =
            sinDatos(5, "No se encontraron canjes.");

        return;

    }

    $("tablaCanjes").innerHTML =
        filtrados.map(canje => {

            const cliente =
                buscarClientePorId(canje.cliente_id);

            const beneficio =
                buscarBeneficioPorId(canje.beneficio_id);

            return `

                <tr>

                    <td>
                        <strong>
                            ${escapar(nombreCompleto(cliente))}
                        </strong>
                    </td>

                    <td>
                        ${escapar(cliente?.telefono || "—")}
                    </td>

                    <td>
                        ${escapar(
                            beneficio?.establecimiento ||
                            "Beneficio no disponible"
                        )}
                    </td>

                    <td>
                        ${escapar(fechaBonita(canje.fecha_canje, true))}
                    </td>

                    <td>
                        <span class="estado activo">
                            Canjeado
                        </span>
                    </td>

                </tr>

            `;

        }).join("");

}

$("buscarCanje").addEventListener(
    "input",
    mostrarCanjes
);

function mostrarUltimosCanjes() {

    const recientes = canjes.slice(0, 5);

    if (!recientes.length) {

        $("ultimosCanjes").innerHTML =
            sinDatos(4, "Todavía no hay canjes registrados.");

        return;

    }

    $("ultimosCanjes").innerHTML =
        recientes.map(canje => {

            const cliente =
                buscarClientePorId(canje.cliente_id);

            const beneficio =
                buscarBeneficioPorId(canje.beneficio_id);

            return `

                <tr>

                    <td>
                        ${escapar(nombreCompleto(cliente))}
                    </td>

                    <td>
                        ${escapar(
                            beneficio?.establecimiento ||
                            "Beneficio no disponible"
                        )}
                    </td>

                    <td>
                        ${escapar(fechaBonita(canje.fecha_canje))}
                    </td>

                    <td>
                        <span class="estado activo">
                            Canjeado
                        </span>
                    </td>

                </tr>

            `;

        }).join("");

}


// =====================================
// ALIADOS COMERCIALES
// =====================================

function mostrarAliados() {

    $("listaAliados").innerHTML =
        beneficios.map(beneficio => {

            const cantidad = canjes.filter(

                c => String(c.beneficio_id) ===
                    String(beneficio.id)

            ).length;

            return `

                <article class="tarjeta-info">

                    <div class="indicador-icono">
                        <i data-lucide="handshake"></i>
                    </div>

                    ${estadoActivo(beneficio.activo)}

                    <h3>
                        ${escapar(beneficio.establecimiento)}
                    </h3>

                    <p>
                        ${escapar(beneficio.categoria || "")}
                    </p>

                    <div class="cantidad">
                        ${cantidad}
                    </div>

                    <p>Beneficios canjeados</p>

                </article>

            `;

        }).join("") ||
        '<p>No hay aliados disponibles.</p>';

}


// =====================================
// SUCURSALES
// =====================================

function mostrarSucursales() {

    $("listaSucursales").innerHTML =
        sucursales.map(sucursal => {

            const registros = clientes.filter(

                c => String(c.sucursal_id) ===
                    String(sucursal.id)

            );

            const idsClientes = new Set(
                registros.map(c => String(c.id))
            );

            const cantidadCanjes = canjes.filter(

                c => idsClientes.has(String(c.cliente_id))

            ).length;

            return `

                <article class="tarjeta-info">

                    <div class="indicador-icono">
                        <i data-lucide="store"></i>
                    </div>

                    ${estadoActivo(sucursal.activo)}

                    <h3>
                        ${escapar(sucursal.nombre)}
                    </h3>

                    <div class="cantidad">
                        ${registros.length}
                    </div>

                    <p>Clientes registrados</p>

                    <div class="cantidad">
                        ${cantidadCanjes}
                    </div>

                    <p>Canjes de sus clientes</p>

                </article>

            `;

        }).join("") ||
        '<p>No hay sucursales disponibles.</p>';

}

function cargarSelectSucursales() {

    const seleccionAnterior =
        $("filtroSucursal").value;

    const opciones = sucursales.map(s => `

        <option value="${escapar(s.id)}">
            ${escapar(s.nombre)}
        </option>

    `).join("");

    const opcionesActivas = sucursales
        .filter(s => s.activo)
        .map(s => `

            <option value="${escapar(s.id)}">
                ${escapar(s.nombre)}
            </option>

        `).join("");

    $("filtroSucursal").innerHTML =
        '<option value="">Todas las sucursales</option>' +
        opciones;

    $("filtroSucursal").value =
        seleccionAnterior;

    $("sucursalCliente").innerHTML =
        '<option value="">Selecciona una sucursal</option>' +
        opcionesActivas;

}


// =====================================
// PERSONAL
// =====================================

function mostrarPersonal() {

    if (!personal.length) {

        $("tablaPersonal").innerHTML =
            sinDatos(5);

        return;

    }

    $("tablaPersonal").innerHTML =
        personal.map(persona => `

            <tr>

                <td>
                    <strong>${escapar(persona.nombre)}</strong>
                </td>

                <td>
                    ${escapar(persona.nombre_usuario || "—")}
                </td>

                <td>
                    ${escapar(persona.rol)}
                </td>

                <td>
                    ${escapar(nombreSucursal(persona.sucursal_id))}
                </td>

                <td>
                    ${estadoActivo(persona.activo)}
                </td>

            </tr>

        `).join("");

}


// =====================================
// REGISTRAR CLIENTE VIP
// =====================================

document.querySelectorAll(".nuevo-cliente")
    .forEach(boton => {

        boton.addEventListener("click", () => {

            $("formCliente").reset();

            $("mensajeRegistro").textContent = "";

            $("modalCliente").showModal();

        });

    });

$("cerrarModal").addEventListener("click", () => {

    $("modalCliente").close();

});

$("formCliente").addEventListener("submit", async event => {

    event.preventDefault();

    const boton = event.target.querySelector(
        'button[type="submit"]'
    );

    boton.disabled = true;
    boton.textContent = "Registrando...";

    $("mensajeRegistro").textContent = "";

    try {

        const autorizado =
            await verificarAdministrador();

        if (!autorizado) {

            mostrarAcceso(
                "No tienes permisos para realizar el registro."
            );

            return;

        }

        const nombre =
            $("nombreCliente").value.trim();

        const apellido =
            $("apellidoCliente").value.trim();

        const correo =
            $("correoCliente").value.trim().toLowerCase();

        const telefono =
            $("telefonoCliente").value.trim();

        const sucursalId =
            $("sucursalCliente").value;

        if (!nombre || !apellido || !correo || !telefono) {

            $("mensajeRegistro").textContent =
                "Completa todos los campos.";

            return;

        }

        const digitos = telefono.replace(/\D/g, "");

        if (digitos.length < 10 || digitos.length > 15) {

            $("mensajeRegistro").textContent =
                "Ingresa un teléfono válido.";

            return;

        }

        const sucursalValida = sucursales.some(

            s => String(s.id) === sucursalId && s.activo

        );

        if (!sucursalValida) {

            $("mensajeRegistro").textContent =
                "Selecciona una sucursal activa.";

            return;

        }

        const existe = clientes.some(

            c => c.correo?.trim().toLowerCase() === correo

        );

        if (existe) {

            $("mensajeRegistro").textContent =
                "Este correo ya tiene una membresía registrada.";

            return;

        }

        const { error } =
            await supabaseClient
                .from("clientes_vip")
                .insert({

                    nombre: nombre,

                    apellido: apellido,

                    correo: correo,

                    telefono: telefono,

                    sucursal_id: Number(sucursalId),

                    registrado_por: autorizado.id,

                    usuario_id: null,

                    activo: true

                });

        if (error) throw error;

        $("modalCliente").close();

        $("formCliente").reset();

        cambiarSeccion("clientes");

        const actualizado = await cargarDatos();

        alert(

            actualizado

                ? "¡Cliente VIP registrado correctamente!"

                : "La membresía se registró, pero no pudimos actualizar el listado."

        );

    } catch (error) {

        console.error("Error al registrar cliente:", error);

        if (error.code === "23505") {

            $("mensajeRegistro").textContent =
                "Ya existe un registro con estos datos.";

        } else {

            $("mensajeRegistro").textContent =
                "No pudimos confirmar el registro. " +
                "Revisa el listado antes de volver a intentarlo.";

        }

    } finally {

        boton.disabled = false;

        boton.textContent = "Registrar membresía";

    }

});


// =====================================
// GRÁFICAS
// =====================================

function crearGrafica(id, configuracion) {

    if (!window.Chart) return;

    if (graficas[id]) {

        graficas[id].destroy();

    }

    graficas[id] = new Chart(
        $(id),
        configuracion
    );

}

function opcionesGrafica(horizontal = false) {

    return {

        responsive: true,

        maintainAspectRatio: false,

        indexAxis: horizontal ? "y" : "x",

        plugins: {

            legend: {
                display: false
            }

        },

        scales: {

            x: {

                beginAtZero: true,

                grid: {
                    display: horizontal
                },

                ticks: {
                    precision: 0
                }

            },

            y: {

                beginAtZero: true,

                grid: {
                    display: !horizontal
                },

                ticks: {
                    precision: 0
                }

            }

        }

    };

}

function mesClave(fecha) {

    if (!fecha) return "";

    const partes = new Intl.DateTimeFormat("en-US", {

        timeZone: "America/Mexico_City",

        year: "numeric",

        month: "2-digit"

    }).formatToParts(new Date(fecha));

    const anio = partes.find(
        p => p.type === "year"
    )?.value;

    const mes = partes.find(
        p => p.type === "month"
    )?.value;

    return `${anio}-${mes}`;

}

function ultimosSeisMeses() {

    const meses = [];

    const [anio, mes] =
        mesClave(new Date()).split("-").map(Number);

    for (let i = 5; i >= 0; i--) {

        const fecha = new Date(
            Date.UTC(anio, mes - 1 - i, 1)
        );

        meses.push({

            clave:
                fecha.getUTCFullYear() + "-" +
                String(fecha.getUTCMonth() + 1).padStart(2, "0"),

            nombre: fecha.toLocaleDateString("es-MX", {

                month: "short",

                year: "2-digit",

                timeZone: "UTC"

            })

        });

    }

    return meses;

}

function crearGraficas() {

    if (!window.Chart) {

        $("estadoPanel").textContent =
            "Los datos están disponibles, pero no se cargó la biblioteca de gráficas.";

        return;

    }

    Chart.defaults.font.family = "Poppins";

    Chart.defaults.color = "#829094";


    // CLIENTES POR SUCURSAL

    crearGrafica("graficaSucursales", {

        type: "bar",

        data: {

            labels: sucursales.map(s => s.nombre),

            datasets: [{

                data: sucursales.map(s =>

                    clientes.filter(c =>

                        String(c.sucursal_id) === String(s.id)

                    ).length

                ),

                backgroundColor: "#66bdb5",

                borderRadius: 7,

                maxBarThickness: 45

            }]

        },

        options: opcionesGrafica()

    });


    // BENEFICIOS MÁS UTILIZADOS

    const ranking = beneficios.map(b => ({

        nombre: b.establecimiento,

        cantidad: canjes.filter(c =>

            String(c.beneficio_id) === String(b.id)

        ).length

    })).sort((a, b) => b.cantidad - a.cantidad)
        .slice(0, 5);

    crearGrafica("graficaBeneficios", {

        type: "bar",

        data: {

            labels: ranking.map(b => b.nombre),

            datasets: [{

                data: ranking.map(b => b.cantidad),

                backgroundColor: "#3b686f",

                borderRadius: 6,

                maxBarThickness: 25

            }]

        },

        options: opcionesGrafica(true)

    });


    // REGISTROS POR MES

    const meses = ultimosSeisMeses();

    crearGrafica("graficaRegistros", {

        type: "line",

        data: {

            labels: meses.map(m => m.nombre),

            datasets: [{

                data: meses.map(m =>

                    clientes.filter(c =>

                        mesClave(c.fecha_alta) === m.clave

                    ).length

                ),

                borderColor: "#3b686f",

                backgroundColor: "rgba(59, 104, 111, 0.10)",

                fill: true,

                tension: 0.35,

                pointRadius: 4

            }]

        },

        options: opcionesGrafica()

    });


    // CANJES POR MES

    crearGrafica("graficaCanjes", {

        type: "line",

        data: {

            labels: meses.map(m => m.nombre),

            datasets: [{

                data: meses.map(m =>

                    canjes.filter(c =>

                        mesClave(c.fecha_canje) === m.clave

                    ).length

                ),

                borderColor: "#00b5a5",

                backgroundColor: "rgba(0, 181, 165, 0.12)",

                fill: true,

                tension: 0.35,

                pointRadius: 4

            }]

        },

        options: opcionesGrafica()

    });

}


// =====================================
// INICIAR APLICACIÓN
// =====================================

async function iniciarAplicacion() {

    iconos();

    try {

        await iniciarPanel();

    } catch (error) {

        console.error("Error inicial:", error);

        mostrarAcceso(
            "No pudimos conectar con el sistema administrativo."
        );

    }

}


 // =====================================
 // PERFIL PERSONAL AQUALOVER
 // =====================================

let miPerfil = null;
let correoPerfil = "";
let urlFotoPerfil = "";
let vistaTemporal = "";

function menuPerfil(abierto) {
    $("menuMiPerfil").hidden = !abierto;

    $("abrirPerfil").setAttribute(
        "aria-expanded",
        String(abierto)
    );
}

function limpiarMiPerfil() {

    miPerfil = null;
    correoPerfil = "";
    urlFotoPerfil = "";

    menuPerfil(false);

    if ($("modalMiPerfil").open) {
        $("modalMiPerfil").close();
    }

    $("formMiPerfil").reset();

    $("fotoPerfilCabecera").removeAttribute("src");
    $("fotoPerfilCabecera").hidden = true;
    $("iconoPerfilCabecera").hidden = false;

    $("vistaFotoPerfil").removeAttribute("src");
    $("vistaFotoPerfil").hidden = true;

    $("nombreMiPerfil").textContent = "Mi perfil";
    $("correoMiPerfil").textContent = "";
    $("sucursalMiPerfil").textContent = "—";
    $("puestoMiPerfil").textContent = "—";
    $("conexionMiPerfil").textContent = "Sin sesión";

    $("editarMiPerfil").disabled = true;
}


// =====================================
// CARGAR PERFIL DESDE SUPABASE
// =====================================

async function cargarMiPerfil() {

    const id = administrador?.id;

    if (!id) return;

    $("editarMiPerfil").disabled = true;

    $("conexionMiPerfil").textContent =
        "Verificando sesión...";

    try {

        const { data: auth, error: errorAuth } =
            await supabaseClient.auth.getUser();

        if (errorAuth || auth.user?.id !== id) {
            throw new Error("Sesión no disponible");
        }

        const { data, error } =
            await supabaseClient
                .from("personal")
                .select(`
                    id,
                    nombre,
                    apellidos,
                    telefono,
                    fecha_nacimiento,
                    foto_perfil,
                    puesto,
                    sucursal_id,
                    rol
                `)
                .eq("id", id)
                .eq("activo", true)
                .single();

        if (error) throw error;

        if (administrador?.id !== id) return;

        miPerfil = data;

        correoPerfil = auth.user.email || "";

        const nombre = [
            data.nombre,
            data.apellidos
        ].filter(Boolean).join(" ");

        $("nombreAdmin").textContent = nombre;

        $("nombreMiPerfil").textContent = nombre;

        $("correoMiPerfil").textContent =
            correoPerfil;

        $("sucursalMiPerfil").textContent =
            nombreSucursal(data.sucursal_id);

        $("puestoMiPerfil").textContent =
            data.puesto || "Sin asignar";

        $("rolMiPerfil").textContent =
            data.rol === "administrador"
                ? "Administrador"
                : data.rol;

        $("conexionMiPerfil").textContent =
            "Sesión verificada";

        urlFotoPerfil = "";

        if (data.foto_perfil?.startsWith(id + "/")) {

            const { data: foto } =
                await supabaseClient.storage
                    .from("fotos-perfil")
                    .createSignedUrl(
                        data.foto_perfil,
                        3600
                    );

            if (administrador?.id !== id) return;

            urlFotoPerfil = foto?.signedUrl || "";

        }

        const imagen = $("fotoPerfilCabecera");

        if (urlFotoPerfil) {

            imagen.src = urlFotoPerfil;

        } else {

            imagen.removeAttribute("src");

        }

        imagen.hidden = !urlFotoPerfil;

        $("iconoPerfilCabecera").hidden =
            Boolean(urlFotoPerfil);

        $("editarMiPerfil").disabled = false;

    } catch (error) {

        console.error("Error de perfil:", error);

        $("conexionMiPerfil").textContent =
            "No se pudo verificar el perfil";

    }

}


// =====================================
// MENÚ DESPLEGABLE
// =====================================

$("abrirPerfil").addEventListener("click", () => {

    const abrir = $("menuMiPerfil").hidden;

    menuPerfil(abrir);

    if (abrir && administrador) {
        cargarMiPerfil();
    }

});

document.addEventListener("click", event => {

    if (!event.target.closest(".perfil-contenedor")) {
        menuPerfil(false);
    }

});

document.addEventListener("keydown", event => {

    if (
        event.key === "Escape" &&
        !$("menuMiPerfil").hidden
    ) {

        menuPerfil(false);

        $("abrirPerfil").focus();

    }

});

$("cerrarSesionPerfil").addEventListener("click", () => {

    $("cerrarSesion").click();

});


// =====================================
// EDITAR MI PERFIL
// =====================================

$("editarMiPerfil").addEventListener("click", () => {

    if (!miPerfil) return;

    menuPerfil(false);

    $("miNombre").value =
        miPerfil.nombre || "";

    $("misApellidos").value =
        miPerfil.apellidos || "";

    $("miTelefono").value =
        miPerfil.telefono || "";

    $("miCumpleanos").value =
        miPerfil.fecha_nacimiento || "";

    $("miCorreo").value =
        correoPerfil;

    $("archivoFotoPerfil").value = "";

    $("mensajeMiPerfil").textContent = "";

    $("vistaFotoPerfil").hidden =
        !urlFotoPerfil;

    if (urlFotoPerfil) {

        $("vistaFotoPerfil").src =
            urlFotoPerfil;

    } else {

        $("vistaFotoPerfil").removeAttribute("src");

    }

    $("modalMiPerfil").showModal();

});

$("cerrarModalPerfil").addEventListener("click", () => {

    $("modalMiPerfil").close();

});

$("modalMiPerfil").addEventListener("close", () => {

    if (vistaTemporal) {

        URL.revokeObjectURL(vistaTemporal);

    }

    vistaTemporal = "";

});


// =====================================
// FOTOGRAFÍA DE PERFIL
// =====================================

function fotoValida(archivo) {

    const formatos = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    return formatos.includes(archivo.type) &&
        archivo.size <= 2097152 &&
        archivo.size > 0;

}

$("archivoFotoPerfil").addEventListener("change", () => {

    const archivo =
        $("archivoFotoPerfil").files[0];

    if (vistaTemporal) {

        URL.revokeObjectURL(vistaTemporal);

    }

    vistaTemporal = "";

    if (archivo && !fotoValida(archivo)) {

        $("mensajeMiPerfil").textContent =
            "Selecciona una imagen JPG, PNG o WebP de hasta 2 MB.";

        $("archivoFotoPerfil").value = "";

    } else if (archivo) {

        vistaTemporal =
            URL.createObjectURL(archivo);

        $("mensajeMiPerfil").textContent = "";

    }

    const origen =
        vistaTemporal || urlFotoPerfil;

    $("vistaFotoPerfil").hidden = !origen;

    if (origen) {

        $("vistaFotoPerfil").src = origen;

    } else {

        $("vistaFotoPerfil").removeAttribute("src");

    }

});


// =====================================
// GUARDAR CAMBIOS PERSONALES
// =====================================

$("formMiPerfil").addEventListener("submit", async event => {

    event.preventDefault();

    const boton = event.target.querySelector(
        'button[type="submit"]'
    );

    const id = administrador?.id;

    if (!id || miPerfil?.id !== id) return;

    boton.disabled = true;

    const textoOriginal = boton.textContent;

    boton.textContent = "Guardando cambios...";

    $("mensajeMiPerfil").textContent = "";

    let fotoSubida = null;

    let guardado = false;

    let actualizacionIntentada = false;

    const fotoAnterior = miPerfil.foto_perfil;

    try {

        const autorizado =
            await verificarAdministrador();

        if (autorizado?.id !== id) {

            throw new Error("Sesión no autorizada");

        }

        const cambios = {

            nombre:
                $("miNombre").value.trim(),

            apellidos:
                $("misApellidos").value.trim() || null,

            telefono:
                $("miTelefono").value.trim() || null,

            fecha_nacimiento:
                $("miCumpleanos").value || null

        };

        if (!cambios.nombre) {

            $("mensajeMiPerfil").textContent =
                "Escribe tu nombre.";

            return;

        }

        const archivo =
            $("archivoFotoPerfil").files[0];

        if (archivo) {

            if (!fotoValida(archivo)) {

                throw new Error("Fotografía no válida");

            }

            const extensiones = {

                "image/jpeg": "jpg",
                "image/png": "png",
                "image/webp": "webp"

            };

            const extension =
                extensiones[archivo.type];

            const ruta =
                id + "/" +
                crypto.randomUUID() +
                "." + extension;

            const { error: errorFoto } =
                await supabaseClient.storage
                    .from("fotos-perfil")
                    .upload(ruta, archivo, {

                        contentType: archivo.type,
                        upsert: false

                    });

            if (errorFoto) throw errorFoto;

            fotoSubida = ruta;

            cambios.foto_perfil = ruta;

        }

        actualizacionIntentada = true;

        const { error } =
            await supabaseClient
                .from("personal")
                .update(cambios)
                .eq("id", id)
                .eq("activo", true)
                .select("id")
                .single();

        if (error) throw error;

        guardado = true;

        if (
            fotoSubida &&
            fotoAnterior?.startsWith(id + "/")
        ) {

            await supabaseClient.storage
                .from("fotos-perfil")
                .remove([fotoAnterior]);

        }

        if (administrador?.id !== id) return;

        await cargarMiPerfil();

        await cargarDatos();

        if (administrador?.id !== id) return;

        $("modalMiPerfil").close();

        alert("¡Tu perfil se actualizó correctamente!");

    } catch (error) {

        console.error("Error al guardar perfil:", error);

        if (
            fotoSubida &&
            !guardado &&
            !actualizacionIntentada
        ) {

            await supabaseClient.storage
                .from("fotos-perfil")
                .remove([fotoSubida]);

        }

        if (administrador?.id !== id) return;

        $("mensajeMiPerfil").textContent =
            guardado
                ? "Cambios guardados. Vuelve a abrir tu perfil."
                : "No pudimos confirmar los cambios. Revisa tu perfil y la conexión.";

    } finally {

        boton.disabled = false;

        boton.textContent = textoOriginal;

    }

});


// =====================================
// ESTADO DE CONEXIÓN
// =====================================

window.addEventListener("offline", () => {

    $("conexionMiPerfil").textContent =
        "Sin conexión a internet";

});

window.addEventListener("online", () => {

    if (administrador) {

        cargarMiPerfil();

    }

});


// =====================================
// INICIAR SISTEMA
// =====================================

iniciarAplicacion();

