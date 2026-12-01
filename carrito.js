import { auth } from "./firebase-config.js";
import { crearCompra, reponerStock } from "./stock.js";
import { resolverImagen } from "./imagenes.js";

let carrito = [];

const leerCarrito = () => {
    try {
        const guardado = JSON.parse(localStorage.getItem("carrito") || "[]");
        return Array.isArray(guardado) ? guardado : [];
    } catch (error) {
        console.error("No se pudo leer el carrito guardado:", error);
        return [];
    }
};

const actualizarContadorCarrito = () => {
    const contador = document.getElementById("contadorcarrito");
    if (!contador) return;

    const cantidadTotal = carrito.reduce((total, producto) => total + Number(producto.cantidad || 0), 0);
    contador.textContent = cantidadTotal;
    contador.style.display = cantidadTotal > 0 ? "inline-flex" : "none";
};

const crearCelda = (contenido, etiqueta = "td") => {
    const celda = document.createElement(etiqueta);
    celda.textContent = contenido;
    return celda;
};

const cargar = () => {
    const lista = document.getElementById("lista");
    if (!lista) return;

    lista.replaceChildren();

    if (carrito.length === 0) {
        const fila = document.createElement("tr");
        const celda = crearCelda("Tu carrito está vacío.");
        celda.colSpan = 5;
        celda.className = "carrito-vacio";
        fila.appendChild(celda);
        lista.appendChild(fila);

        const botonFinalizar = document.getElementById("btn-finalizar-compra");
        if (botonFinalizar) {
            botonFinalizar.disabled = true;
            botonFinalizar.textContent = "Finalizar compra";
        }
        actualizarContadorCarrito();
        return;
    }

    let total = 0;
    carrito.forEach((producto, index) => {
        const precio = Number(producto.precio || 0);
        total += precio;

        const fila = document.createElement("tr");
        const celdaImagen = document.createElement("td");
        const imagen = document.createElement("img");
        imagen.src = resolverImagen(producto.imagen, producto.nombre);
        imagen.alt = String(producto.nombre || "Producto");
        imagen.className = "img-carrito";
        celdaImagen.appendChild(imagen);

        const botonEliminar = document.createElement("button");
        botonEliminar.className = "btn-eliminar";
        botonEliminar.dataset.index = index;
        botonEliminar.type = "button";
        botonEliminar.textContent = "X";

        const celdaAccion = document.createElement("td");
        celdaAccion.appendChild(botonEliminar);

        fila.append(
            celdaImagen,
            crearCelda(String(producto.cantidad || 0)),
            crearCelda(String(producto.nombre || "Producto")),
            crearCelda(`$ ${precio}`),
            celdaAccion
        );
        lista.appendChild(fila);
    });

    const totalFila = document.createElement("tr");
    totalFila.className = "fila-total";
    const totalEtiqueta = document.createElement("td");
    totalEtiqueta.colSpan = 3;
    const etiqueta = document.createElement("strong");
    etiqueta.textContent = "Total";
    totalEtiqueta.appendChild(etiqueta);

    const totalValor = document.createElement("td");
    const valor = document.createElement("strong");
    valor.textContent = `$ ${total}`;
    totalValor.appendChild(valor);
    totalFila.append(totalEtiqueta, totalValor, document.createElement("td"));
    lista.appendChild(totalFila);

    const botonFinalizar = document.getElementById("btn-finalizar-compra");
    if (botonFinalizar) {
        botonFinalizar.disabled = false;
        botonFinalizar.textContent = `Finalizar compra - $ ${total}`;
    }

    actualizarContadorCarrito();
};

const finalizarCompra = async boton => {
    if (carrito.length === 0) {
        alert("Tu carrito está vacío.");
        return;
    }

    await auth.authStateReady();
    const usuario = auth.currentUser;
    if (!usuario) {
        alert("Inicia sesión para confirmar y guardar tu compra.");
        window.location.href = "ingresar.html?next=carrito.html";
        return;
    }

    boton.disabled = true;
    try {
        const compra = await crearCompra(carrito, usuario);
        localStorage.removeItem("carrito");
        carrito = [];
        cargar();
        alert(`Pedido ${compra.id} guardado. Total: $ ${compra.total}. Estado: pendiente de pago.`);
    } catch (error) {
        console.error("No se pudo guardar la compra:", error);
        if (error.message === "PRODUCTO_NO_DISPONIBLE") {
            alert("Uno de los productos ya no está disponible. Tu carrito se conservó.");
        } else {
            alert("No se pudo guardar la compra. Tu carrito se conservó; inténtalo de nuevo.");
        }
        boton.disabled = false;
    }
};

document.addEventListener("click", async event => {
    if (!(event.target instanceof Element)) return;

    const botonEliminar = event.target.closest(".btn-eliminar");
    if (botonEliminar) {
        const index = Number(botonEliminar.dataset.index);
        const productoEliminado = carrito[index];
        if (!productoEliminado) return;

        await auth.authStateReady();
        if (!auth.currentUser) {
            alert("Inicia sesión para liberar el stock reservado.");
            window.location.href = "ingresar.html?next=carrito.html";
            return;
        }

        botonEliminar.disabled = true;
        try {
            const stockActualizado = await reponerStock(productoEliminado.id, productoEliminado.cantidad);
            try {
                const productos = JSON.parse(localStorage.getItem("productos") || "[]");
                if (Array.isArray(productos)) {
                    const productoLocal = productos.find(item => item.id === productoEliminado.id);
                    if (productoLocal) {
                        productoLocal.stock = stockActualizado;
                        localStorage.setItem("productos", JSON.stringify(productos));
                    }
                }
            } catch (error) {
                console.warn("No se pudo actualizar la copia local del stock:", error);
            }
        } catch (error) {
            console.error("No se pudo liberar el stock reservado:", error);
            alert("No se pudo devolver el producto al stock. El carrito se conservó.");
            botonEliminar.disabled = false;
            return;
        }

        carrito.splice(index, 1);
        localStorage.setItem("carrito", JSON.stringify(carrito));
        cargar();
        return;
    }

    const botonFinalizar = event.target.closest("#btn-finalizar-compra");
    if (botonFinalizar) {
        await finalizarCompra(botonFinalizar);
    }
});

window.addEventListener("storage", event => {
    if (event.key === "carrito") {
        carrito = leerCarrito();
        cargar();
    }
});

carrito = leerCarrito();
cargar();
