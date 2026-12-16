
const btnIniciarSesion = document.getElementById("btnIniciarSesion");
const perfilAqualover = document.getElementById("perfilAqualover");
const nombreCliente = document.getElementById("nombreCliente");
const btnPerfil = document.getElementById("btnPerfil");
const menuPerfil = document.getElementById("menuPerfil");
const btnCerrarSesion = document.getElementById("btnCerrarSesion");


// RECONOCER AL CLIENTE

async function cargarPerfil() {

    btnIniciarSesion.hidden = false;
    perfilAqualover.hidden = true;
    menuPerfil.hidden = true;
    btnPerfil.setAttribute("aria-expanded", "false");
    nombreCliente.textContent = "";

    try {

        const { data: { user }, error: errorUsuario } =
            await supabaseClient.auth.getUser();

        if (errorUsuario || !user) {
            return;
        }

        const { data: cliente, error } = await supabaseClient
            .from("clientes_vip")
            .select("id, nombre, apellido, activo")
            .eq("usuario_id", user.id)
            .eq("activo", true)
            .maybeSingle();

        if (error || !cliente) {
            return;
        }

        nombreCliente.textContent = cliente.nombre;

        btnIniciarSesion.hidden = true;
        perfilAqualover.hidden = false;

    } catch (error) {

        console.error("Error al cargar el perfil:", error);

    }

}


// ABRIR Y CERRAR MENÚ DEL PERFIL

btnPerfil.addEventListener("click", function () {

    menuPerfil.hidden = !menuPerfil.hidden;

    btnPerfil.setAttribute(
        "aria-expanded",
        String(!menuPerfil.hidden)
    );

});


// CERRAR MENÚ AL HACER CLIC AFUERA

document.addEventListener("click", function (event) {

    if (!perfilAqualover.contains(event.target)) {

        menuPerfil.hidden = true;
        btnPerfil.setAttribute("aria-expanded", "false");

    }

});


// CERRAR SESIÓN

btnCerrarSesion.addEventListener("click", async function () {

    btnCerrarSesion.disabled = true;

    try {

        const { error } = await supabaseClient.auth.signOut({
            scope: "local"
        });

        if (error) {
            throw error;
        }

        window.location.reload();

    } catch (error) {

        alert("No se pudo cerrar sesión. Inténtalo nuevamente.");

    } finally {

        btnCerrarSesion.disabled = false;

    }

});


// CARGAR PERFIL AL ENTRAR A LA PÁGINA

cargarPerfil();

// =================================
// SISTEMA DE CANJES AQUALOVER
// =================================

async function cargarBeneficios() {

    const tarjetas = document.querySelectorAll(
        ".tarjeta-beneficio[data-beneficio-id]"
    );

    let cliente = null;
    let canjes = [];
    let beneficios = [];
    let errorCarga = false;

    try {

        const { data: disponibles, error: errorBeneficios } =
            await supabaseClient
                .from("beneficios")
                .select("id")
                .eq("activo", true);

        if (errorBeneficios) throw errorBeneficios;

        beneficios = disponibles;

        const { data: { user } } =
            await supabaseClient.auth.getUser();

        if (user) {

            const { data, error } = await supabaseClient
                .from("clientes_vip")
                .select("id")
                .eq("usuario_id", user.id)
                .eq("activo", true)
                .maybeSingle();

            if (error) throw error;

            cliente = data;

            if (cliente) {

                const { data: historial, error: errorCanjes } =
                    await supabaseClient
                        .from("canjes")
                        .select("beneficio_id, fecha_canje")
                        .eq("cliente_id", cliente.id);

                if (errorCanjes) throw errorCanjes;

                canjes = historial;

            }

        }

    } catch (error) {

        console.error("Error al cargar beneficios:", error);
        errorCarga = true;

    }

    tarjetas.forEach(function (tarjeta) {

        const beneficioId = Number(tarjeta.dataset.beneficioId);
        const detalle = tarjeta.querySelector(".detalle-beneficio");

        detalle.querySelector(".btn-canjear")?.remove();
        detalle.querySelector(".fecha-canje")?.remove();

        tarjeta.classList.remove("utilizado");

        const boton = document.createElement("button");

        boton.type = "button";
        boton.className = "btn-canjear";

        const canje = canjes.find(
            item => Number(item.beneficio_id) === beneficioId
        );

        const disponible = beneficios.some(
            item => Number(item.id) === beneficioId
        );

        if (errorCarga) {

            boton.textContent = "No disponible temporalmente";
            boton.disabled = true;

        } else if (canje) {

            tarjeta.classList.add("utilizado");

            boton.textContent = "✓ Beneficio utilizado";
            boton.disabled = true;

        } else if (!disponible) {

            boton.textContent = "Beneficio no disponible";
            boton.disabled = true;

        } else if (!cliente) {

            boton.textContent = "Inicia sesión para canjear";

            boton.addEventListener("click", function () {

                window.location.href = "aqualover/login.html";

            });

        } else {

            boton.textContent = "Canjear beneficio";

            boton.addEventListener("click", function () {

                realizarCanje(beneficioId, boton);

            });

        }

        detalle.appendChild(boton);

        if (canje) {

            const fecha = document.createElement("p");

            fecha.className = "fecha-canje";

            fecha.textContent = "Canjeado el " +
                new Date(canje.fecha_canje)
                    .toLocaleDateString("es-MX");

            detalle.appendChild(fecha);

        }

    });

}


// REALIZAR CANJE

async function realizarCanje(beneficioId, boton) {

    const confirmar = window.confirm(
        "¿Deseas utilizar este beneficio?\n\n" +
        "Una vez canjeado, no podrás volver a utilizarlo."
    );

    if (!confirmar) return;

    boton.disabled = true;
    boton.textContent = "Procesando canje...";

    try {

        const { data, error } = await supabaseClient.rpc(
            "canjear_beneficio",
            {
                p_beneficio_id: beneficioId
            }
        );

        if (error) throw error;

        if (data === true) {

            alert("¡Tu beneficio se ha canjeado correctamente!");

        } else {

            alert(
                "Este beneficio ya fue utilizado o no está disponible."
            );

        }

    } catch (error) {

        console.error("Error de canje:", error);

        alert(
            "No pudimos confirmar el canje. " +
            "Consulta el estado del beneficio antes de intentarlo nuevamente."
        );

    } finally {

        await cargarBeneficios();

    }

}


// CARGAR BENEFICIOS AL ENTRAR

cargarBeneficios();

// =====================================
// ACCESO AL PANEL ADMINISTRATIVO
// =====================================

async function verificarAccesoPanel() {

    const botonPanel = document.getElementById("btnPanelAdmin");

    if (!botonPanel) return;

    botonPanel.hidden = true;

    try {

        const { data, error } =
            await supabaseClient.auth.getUser();

        if (error || !data.user) return;

        const { data: admin, error: errorAdmin } =
            await supabaseClient
                .from("personal")
                .select("nombre, rol, activo")
                .eq("id", data.user.id)
                .eq("rol", "administrador")
                .eq("activo", true)
                .maybeSingle();

        if (errorAdmin) throw errorAdmin;

        if (!admin) return;

        botonPanel.hidden = false;

        const { data: cliente, error: errorCliente } =
            await supabaseClient
                .from("clientes_vip")
                .select("id")
                .eq("usuario_id", data.user.id)
                .eq("activo", true)
                .maybeSingle();

        if (errorCliente) throw errorCliente;

        // Esperar a que termine la carga del perfil original

        await cargarPerfil();

        document.getElementById("btnIniciarSesion").hidden = true;

        document.getElementById("perfilAqualover").hidden = false;

        document.getElementById("nombreCliente").textContent =
            admin.nombre;

        const estado = document.querySelector(".estado-membresia");

        if (estado) {

            estado.textContent = cliente
                ? "✓ Administración · Membresía activa"
                : "✓ Acceso administrativo";

        }

    } catch (error) {

        botonPanel.hidden = true;

        console.error("Error al verificar administración:", error);

    }

}

verificarAccesoPanel();
