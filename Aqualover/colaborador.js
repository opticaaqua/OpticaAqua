
const $ = (id) => document.getElementById(id);

let colaborador = null;
let sucursal = null;
let clientes = [];
let canjes = [];
let aliados = [];
let graficas = {};

// ==========================================
// FUNCIONES GENERALES
// ==========================================

function iconos() {
    if (window.lucide) {
        lucide.createIcons();
    }
}

function texto(valor) {
    return String(valor ?? "").replace(/[&<>"']/g, caracter => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[caracter]);
}

function fecha(valor) {
    if (!valor) return "—";

    return new Date(valor).toLocaleString("es-MX", {
        timeZone: "America/Mexico_City",
        dateStyle: "medium",
        timeStyle: "short"
    });
}

function nombreCompleto(persona) {
    return [
        persona.nombre,
        persona.apellido || persona.apellidos
    ].filter(Boolean).join(" ");
}

function mensaje(id, contenido, error = false) {
    $(id).textContent = contenido;
    $(id).className = error
        ? "mensaje-error"
        : "mensaje-exito";
}

function tablaVacia(columnas, contenido) {
    return `
        <tr>
            <td colspan="${columnas}" class="tabla-vacia">
                ${texto(contenido)}
            </td>
        </tr>
    `;
}

// ==========================================
// VERIFICACIÓN DE ACCESO
// ==========================================

async function verificarColaborador() {

    $("panel").hidden = true;
    $("acceso").hidden = false;

    const { data, error } =
        await supabaseClient.auth.getUser();

    if (error || !data.user) {
        $("mensajeAcceso").textContent =
            "Inicia sesión para acceder al panel.";
        return false;
    }

    const { data: personal, error: errorPersonal } =
        await supabaseClient
            .from("personal")
            .select("*")
            .eq("id", data.user.id)
            .eq("activo", true)
            .eq("rol", "colaborador")
            .maybeSingle();

    if (errorPersonal || !personal) {
        $("mensajeAcceso").textContent =
            "Tu cuenta no tiene acceso como colaborador.";
        return false;
    }

    if (personal.sucursal_id == null) {
        $("mensajeAcceso").textContent =
            "Todavía no tienes una sucursal asignada.";
        return false;
    }

    const { data: datosSucursal, error: errorSucursal } =
        await supabaseClient
            .from("sucursales")
            .select("id, nombre, activo")
            .eq("id", personal.sucursal_id)
            .eq("activo", true)
            .maybeSingle();

    if (errorSucursal || !datosSucursal) {
        $("mensajeAcceso").textContent =
            "No pudimos verificar tu sucursal.";
        return false;
    }

    colaborador = personal;
    sucursal = datosSucursal;

    return true;
}

// ==========================================
// NAVEGACIÓN
// ==========================================

const titulos = {
    dashboard: "Resumen general",
    clientes: "Clientes VIP",
    canjes: "Historial de canjes",
    estadisticas: "Mis estadísticas",
    perfil: "Mi perfil"
};

function cambiarSeccion(seccion) {

    if (!colaborador || !titulos[seccion]) return;

    document.querySelectorAll(".seccion")
        .forEach(elemento => {
            elemento.hidden = elemento.id !== seccion;
        });

    document.querySelectorAll("[data-seccion]")
        .forEach(boton => {
            boton.classList.toggle(
                "activo",
                boton.dataset.seccion === seccion
            );
        });

    $("tituloPagina").textContent = titulos[seccion];

    $("sidebar").classList.remove("abierto");

    if (seccion === "estadisticas") {
        cargarGraficas();
    }

    iconos();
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

$("abrirPerfil").addEventListener("click", () => {
    cambiarSeccion("perfil");
});

// ==========================================
// CARGAR INFORMACIÓN DE LA SUCURSAL
// ==========================================

async function consultarTodos(crearConsulta) {

    const resultado = [];
    const limite = 500;

    for (let inicio = 0; ; inicio += limite) {

        const { data, error } = await crearConsulta()
            .range(inicio, inicio + limite - 1);

        if (error) throw error;

        resultado.push(...data);

        if (data.length < limite) break;
    }

    return resultado;
}

async function cargarDatos() {

    if (!colaborador || !sucursal) return;

    const [datosClientes, datosCanjes, datosAliados] =
        await Promise.all([

            consultarTodos(() =>
                supabaseClient
                    .from("clientes_vip")
                    .select("*")
                    .eq("sucursal_id", sucursal.id)
                    .order("fecha_alta", { ascending: false })
                    .order("id")
            ),

            consultarTodos(() =>
                supabaseClient
                    .from("canjes")
                    .select("id, cliente_id, beneficio_id, fecha_canje, clientes_vip!inner(sucursal_id)")
                    .eq("clientes_vip.sucursal_id", sucursal.id)
                    .order("fecha_canje", { ascending: false })
                    .order("id")
            ),

            consultarTodos(() =>
                supabaseClient
                    .from("beneficios")
                    .select("id, establecimiento")
                    .order("id")
            )

        ]);

    clientes = datosClientes;
    canjes = datosCanjes;
    aliados = datosAliados;

    cargarIndicadores();
    mostrarClientes();
    mostrarCanjes();
    mostrarUltimosClientes();

    if (!$("estadisticas").hidden) {
        cargarGraficas();
    }
}

// ==========================================
// INDICADORES
// ==========================================

function diaLocal(valor) {

    if (!valor) return "";

    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Mexico_City",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(new Date(valor));
}

function cargarIndicadores() {

    const hoy = diaLocal(new Date());
    const mes = hoy.slice(0, 7);

    const misRegistros = clientes.filter(cliente =>
        cliente.registrado_por === colaborador.id
    );

    $("registrosHoy").textContent =
        misRegistros.filter(cliente =>
            diaLocal(cliente.fecha_alta) === hoy
        ).length;

    $("registrosMes").textContent =
        misRegistros.filter(cliente =>
            diaLocal(cliente.fecha_alta).slice(0, 7) === mes
        ).length;

    $("totalClientes").textContent = clientes.length;

    $("totalCanjes").textContent = canjes.length;
}

// ==========================================
// TABLA DE CLIENTES
// ==========================================

function mostrarClientes() {

    const busqueda =
        $("buscarCliente").value.toLowerCase().trim();

    const filtrados = clientes.filter(cliente => {

        const contenido = [
            nombreCompleto(cliente),
            cliente.correo,
            cliente.telefono
        ].join(" ").toLowerCase();

        return contenido.includes(busqueda);
    });

    $("tablaClientes").innerHTML = filtrados.length
        ? filtrados.map(cliente => `
            <tr>
                <td>${texto(nombreCompleto(cliente))}</td>
                <td>${texto(cliente.telefono || "—")}</td>
                <td>${texto(cliente.correo || "—")}</td>
                <td>${texto(fecha(cliente.fecha_alta))}</td>
                <td>${cliente.activo ? "Activa" : "Inactiva"}</td>
                <td>${cliente.usuario_id ? "Vinculada" : "Pendiente"}</td>
            </tr>
        `).join("")
        : tablaVacia(6, "No se encontraron clientes.");
}

$("buscarCliente").addEventListener(
    "input",
    mostrarClientes
);

function mostrarUltimosClientes() {

    const recientes = clientes.slice(0, 5);

    $("ultimosClientes").innerHTML = recientes.length
        ? recientes.map(cliente => `
            <tr>
                <td>${texto(nombreCompleto(cliente))}</td>
                <td>${texto(fecha(cliente.fecha_alta))}</td>
                <td>${cliente.activo ? "Activa" : "Inactiva"}</td>
            </tr>
        `).join("")
        : tablaVacia(3, "Todavía no hay registros.");
}

// ==========================================
// HISTORIAL DE CANJES
// ==========================================

function mostrarCanjes() {

    const busqueda =
        $("buscarCanje").value.toLowerCase().trim();

    const registros = canjes.map(canje => {

        const cliente = clientes.find(
            elemento => elemento.id === canje.cliente_id
        );

        const aliado = aliados.find(
            elemento => elemento.id === canje.beneficio_id
        );

        return {
            nombre: cliente
                ? nombreCompleto(cliente)
                : "Cliente",
            establecimiento: aliado?.establecimiento
                || "Beneficio",
            fecha: canje.fecha_canje
        };

    }).filter(canje =>
        `${canje.nombre} ${canje.establecimiento}`
            .toLowerCase()
            .includes(busqueda)
    );

    $("tablaCanjes").innerHTML = registros.length
        ? registros.map(canje => `
            <tr>
                <td>${texto(canje.nombre)}</td>
                <td>${texto(canje.establecimiento)}</td>
                <td>${texto(fecha(canje.fecha))}</td>
                <td>Canjeado</td>
            </tr>
        `).join("")
        : tablaVacia(4, "No se encontraron canjes.");
}

$("buscarCanje").addEventListener(
    "input",
    mostrarCanjes
);

// ==========================================
// REGISTRAR CLIENTES VIP
// ==========================================

document.querySelectorAll(".nuevo-cliente")
    .forEach(boton => {

        boton.addEventListener("click", () => {

            if (!colaborador || !sucursal) return;

            $("formCliente").reset();

            $("sucursalCliente").value = sucursal.nombre;

            mensaje("mensajeRegistro", "");

            $("modalCliente").showModal();
        });
    });

$("cerrarModal").addEventListener("click", () => {
    $("modalCliente").close();
});

$("formCliente").addEventListener("submit", async evento => {

    evento.preventDefault();

    if (!colaborador || !sucursal) return;

    const boton = evento.target.querySelector(
        'button[type="submit"]'
    );

    boton.disabled = true;

    mensaje("mensajeRegistro", "Registrando membresía...");

    try {

        const nuevoCliente = {
            nombre: $("nombreCliente").value.trim(),
            apellido: $("apellidoCliente").value.trim(),
            telefono: $("telefonoCliente").value.trim(),
            correo: $("correoCliente").value.trim().toLowerCase(),
            sucursal_id: sucursal.id,
            registrado_por: colaborador.id,
            usuario_id: null,
            activo: true
        };

        if (
            !nuevoCliente.nombre ||
            !nuevoCliente.apellido ||
            !nuevoCliente.telefono ||
            !nuevoCliente.correo
        ) {
            throw new Error("Completa todos los campos.");
        }

        const { error } = await supabaseClient
            .from("clientes_vip")
            .insert(nuevoCliente);

        if (error) {

            if (error.code === "23505") {
                throw new Error(
                    "Ya existe un registro con esos datos."
                );
            }

            console.error(error);

            throw new Error(
                "No se pudo registrar la membresía."
            );
        }

        $("formCliente").reset();
        $("modalCliente").close();

        mensaje("estadoPanel", "Cliente registrado correctamente.");

        try {
            await cargarDatos();
        } catch (error) {
            console.error(error);
            mensaje(
                "estadoPanel",
                "Cliente registrado. Recarga para actualizar los datos."
            );
        }

    } catch (error) {

        mensaje("mensajeRegistro", error.message, true);

    } finally {

        boton.disabled = false;
    }
});

// ==========================================
// PERFIL DEL COLABORADOR
// ==========================================

async function cargarPerfil() {

    $("nombreColaborador").textContent =
        colaborador.nombre;

    $("puestoColaborador").textContent =
        colaborador.puesto || "Colaborador";

    $("nombreSucursal").textContent = sucursal.nombre;

    $("saludo").textContent =
        `¡Hola, ${colaborador.nombre}!`;

    $("miNombre").value = colaborador.nombre || "";
    $("misApellidos").value = colaborador.apellidos || "";
    $("miTelefono").value = colaborador.telefono || "";

    $("miCumpleanos").value =
        colaborador.fecha_nacimiento || "";

    $("miUsuario").value =
        colaborador.nombre_usuario || "Sin asignar";

    $("miSucursal").value = sucursal.nombre;

    $("miPuesto").value =
        colaborador.puesto || "Sin asignar";

    $("fotoPerfilCabecera").hidden = true;
    $("vistaFotoPerfil").hidden = true;

    const icono = $("iconoPerfilCabecera");
    if (icono) icono.hidden = false;

    if (
        colaborador.foto_perfil &&
        colaborador.foto_perfil.startsWith(
            colaborador.id + "/"
        )
    ) {

        const { data, error } = await supabaseClient
            .storage
            .from("fotos-perfil")
            .createSignedUrl(colaborador.foto_perfil, 3600);

        if (!error && data?.signedUrl) {

            $("fotoPerfilCabecera").src = data.signedUrl;
            $("vistaFotoPerfil").src = data.signedUrl;

            $("fotoPerfilCabecera").hidden = false;
            $("vistaFotoPerfil").hidden = false;

            if (icono) icono.hidden = true;
        }
    }
}

$("formMiPerfil").addEventListener("submit", async evento => {

    evento.preventDefault();

    if (!colaborador) return;

    const boton = evento.target.querySelector(
        'button[type="submit"]'
    );

    boton.disabled = true;

    let nuevaFoto = null;
    let perfilGuardado = false;

    mensaje("mensajeMiPerfil", "Guardando cambios...");

    try {

        const cambios = {
            nombre: $("miNombre").value.trim(),
            apellidos: $("misApellidos").value.trim(),
            telefono: $("miTelefono").value.trim(),
            fecha_nacimiento: $("miCumpleanos").value || null
        };

        if (!cambios.nombre) {
            throw new Error("Escribe tu nombre.");
        }

        const archivo = $("archivoFotoPerfil").files[0];

        const fotoAnterior = colaborador.foto_perfil;

        if (archivo) {

            const extensiones = {
                "image/jpeg": "jpg",
                "image/png": "png",
                "image/webp": "webp"
            };

            if (!extensiones[archivo.type]) {
                throw new Error("Selecciona una imagen JPG, PNG o WebP.");
            }

            if (archivo.size > 2 * 1024 * 1024) {
                throw new Error("La fotografía supera los 2 MB.");
            }

            nuevaFoto =
                `${colaborador.id}/${crypto.randomUUID()}.${extensiones[archivo.type]}`;

            const { error } = await supabaseClient
                .storage
                .from("fotos-perfil")
                .upload(nuevaFoto, archivo, {
                    contentType: archivo.type,
                    upsert: false
                });

            if (error) {
                nuevaFoto = null;
                throw error;
            }

            cambios.foto_perfil = nuevaFoto;
        }

        const { data, error } = await supabaseClient
            .from("personal")
            .update(cambios)
            .eq("id", colaborador.id)
            .eq("activo", true)
            .select()
            .single();

        if (error) throw error;

        perfilGuardado = true;
        colaborador = data;

        if (
            nuevaFoto &&
            fotoAnterior &&
            fotoAnterior.startsWith(colaborador.id + "/")
        ) {

            await supabaseClient.storage
                .from("fotos-perfil")
                .remove([fotoAnterior]);
        }

        $("archivoFotoPerfil").value = "";

        await cargarPerfil();

        mensaje("mensajeMiPerfil", "Perfil actualizado correctamente.");

    } catch (error) {

        if (nuevaFoto && !perfilGuardado) {
            await supabaseClient.storage
                .from("fotos-perfil")
                .remove([nuevaFoto]);
        }

        console.error(error);

        mensaje(
            "mensajeMiPerfil",
            perfilGuardado
                ? "Perfil guardado. Recarga para actualizar la vista."
                : "No se pudieron guardar los cambios. " +
                    (error.message || ""),
            !perfilGuardado
        );

    } finally {

        boton.disabled = false;
    }
});

// ==========================================
// ESTADÍSTICAS
// ==========================================

function cargarGraficas() {

    if (!window.Chart || !colaborador) return;

    const meses = [];
    const etiquetas = [];

    const actual = diaLocal(new Date()).split("-");

    for (let i = 5; i >= 0; i--) {

        const mes = new Date(Date.UTC(
            Number(actual[0]),
            Number(actual[1]) - 1 - i,
            1
        ));

        meses.push(mes.toISOString().slice(0, 7));

        etiquetas.push(mes.toLocaleDateString("es-MX", {
            month: "short",
            year: "2-digit",
            timeZone: "UTC"
        }));
    }

    const registros = meses.map(mes =>
        clientes.filter(cliente =>
            cliente.registrado_por === colaborador.id &&
            diaLocal(cliente.fecha_alta).slice(0, 7) === mes
        ).length
    );

    const beneficios = meses.map(mes =>
        canjes.filter(canje =>
            diaLocal(canje.fecha_canje).slice(0, 7) === mes
        ).length
    );

    crearGrafica("graficaRegistros", etiquetas, registros);
    crearGrafica("graficaCanjes", etiquetas, beneficios);
}

function crearGrafica(id, etiquetas, valores) {

    if (graficas[id]) {
        graficas[id].destroy();
    }

    graficas[id] = new Chart($(id), {
        type: "bar",
        data: {
            labels: etiquetas,
            datasets: [{
                data: valores,
                backgroundColor: "#3b686f",
                borderRadius: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        precision: 0
                    }
                }
            }
        }
    });
}

// ==========================================
// CERRAR SESIÓN
// ==========================================

$("cerrarSesion").addEventListener("click", async () => {

    const { error } = await supabaseClient.auth.signOut({
        scope: "local"
    });

    if (error) {
        mensaje("estadoPanel", "No se pudo cerrar sesión.", true);
        return;
    }

    window.location.href = "../Beneficios%20Aqualover.html";
});

// ==========================================
// INICIAR APLICACIÓN
// ==========================================

async function iniciarAplicacion() {

    iconos();

    try {

        const autorizado = await verificarColaborador();

        if (!autorizado) return;

        await cargarPerfil();
        await cargarDatos();

        $("acceso").hidden = true;
        $("panel").hidden = false;

        cambiarSeccion("dashboard");

        iconos();

    } catch (error) {

        console.error(error);

        $("panel").hidden = true;
        $("acceso").hidden = false;

        $("mensajeAcceso").textContent =
            "No pudimos cargar tu panel. Intenta nuevamente.";
    }
}

supabaseClient.auth.onAuthStateChange((evento) => {

    if (evento === "SIGNED_OUT") {

        colaborador = null;
        sucursal = null;
        clientes = [];
        canjes = [];

        $("panel").hidden = true;
        $("acceso").hidden = false;

        $("mensajeAcceso").textContent =
            "Tu sesión ha terminado.";
    }
});

iniciarAplicacion();
