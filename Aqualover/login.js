
const loginForm = document.getElementById("loginForm");
const mensaje = document.getElementById("mensaje");

loginForm.addEventListener("submit", async (e) => {

    e.preventDefault();

    const correo = document.getElementById("correo").value.trim();
    const password = document.getElementById("password").value;
    const boton = loginForm.querySelector('button[type="submit"]');

    if (boton) boton.disabled = true;

    mensaje.textContent = "Verificando acceso...";

    try {

        const { data, error } =
            await supabaseClient.auth.signInWithPassword({
                email: correo,
                password: password
            });

        if (error) {
            mensaje.textContent = "Correo o contraseña incorrectos.";
            return;
        }

        const usuario = data.user;

        // Verificar si es administrador

        const { data: personal, error: errorPersonal } =
            await supabaseClient
                .from("personal")
                .select("nombre, rol, activo")
                .eq("id", usuario.id)
                .eq("activo", true)
                .maybeSingle();

        if (errorPersonal) throw errorPersonal;

        if (personal && personal.rol === "administrador") {

            mensaje.textContent = "¡Bienvenida, " + personal.nombre + "!";

            window.location.href = "../Beneficios%20Aqualover.html";

            return;
        }

        // Verificar si es cliente VIP

        const { data: cliente, error: errorCliente } =
            await supabaseClient
                .from("clientes_vip")
                .select("nombre, activo")
                .eq("usuario_id", usuario.id)
                .eq("activo", true)
                .maybeSingle();

        if (errorCliente) throw errorCliente;

        if (!cliente) {

            await supabaseClient.auth.signOut({
                scope: "local"
            });

            mensaje.textContent =
                "No tienes una membresía activa.";

            return;
        }

        mensaje.textContent = "¡Bienvenido, " + cliente.nombre + "!";

        window.location.href = "../Beneficios%20Aqualover.html";

    } catch (error) {

        console.error(error);

        await supabaseClient.auth.signOut({
            scope: "local"
        });

        mensaje.textContent =
            "No pudimos verificar tu acceso.";

    } finally {

        if (boton) boton.disabled = false;

    }

});
