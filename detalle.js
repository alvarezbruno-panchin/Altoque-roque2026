import { auth } from "./firebase-config.js";
import { resolverImagen } from "./imagenes.js";
import { descontarStock } from "./stock.js";

const leerProductoSeleccionado = () => {
    try {
        return JSON.parse(localStorage.getItem("producto") || "null");
    } catch (error) {
        console.error("No se pudo leer el producto seleccionado:", error);
        return null;
    }
};

const leerProductosGuardados = () => {
    try {
        const productos = JSON.parse(localStorage.getItem("productos") || "[]");
        return Array.isArray(productos) ? productos : [];
    } catch (error) {
        console.error("No se pudieron leer los productos guardados:", error);
        return [];
    }
};

const leerCarrito = () => {
    try {
        const carrito = JSON.parse(localStorage.getItem("carrito") || "[]");
        return Array.isArray(carrito) ? carrito : [];
    } catch (error) {
        console.error("No se pudo leer el carrito guardado:", error);
        return [];
    }
};

let productojson = leerProductoSeleccionado();
let contar = 0;

const actualizarContadorCarrito = () => {
    const carrito = leerCarrito();
    const contador = document.getElementById("contadorcarrito");
    if (!contador) return;

    const cantidadTotal = carrito.reduce((total, item) => total + Number(item.cantidad || 0), 0);
    contador.textContent = cantidadTotal;
    contador.style.display = cantidadTotal > 0 ? "inline-flex" : "none";
};

const crearElemento = (etiqueta, texto, id) => {
    const elemento = document.createElement(etiqueta);
    if (id) elemento.id = id;
    elemento.textContent = texto;
    return elemento;
};

const cargar = () => {
    const contenedor = document.getElementById("boxproductos");
    contenedor.replaceChildren();

    const botonVolver = document.createElement("a");
    botonVolver.href = "index.html";
    botonVolver.className = "btn-seguir btn-volver";
    botonVolver.textContent = "Volver al inicio";
    contenedor.appendChild(botonVolver);

    if (!productojson) {
        contenedor.appendChild(crearElemento("p", "No hay producto seleccionado."));
        return;
    }

    const tarjeta = document.createElement("section");
    tarjeta.id = "boxproducto";
    tarjeta.appendChild(crearElemento("h2", String(productojson.nombre || "Producto"), "nombre"));

    const imagen = document.createElement("img");
    imagen.src = resolverImagen(productojson.imagen, productojson.nombre);
    imagen.alt = String(productojson.nombre || "Producto");
    imagen.width = 200;
    tarjeta.appendChild(imagen);
    tarjeta.appendChild(crearElemento("p", String(productojson.descripcion || ""), "detalle"));
    tarjeta.appendChild(crearElemento("h3", `$ ${productojson.precio ?? 0}`, "precio"));
    tarjeta.appendChild(crearElemento("p", `Stock disponible: ${productojson.stock ?? 0}`, "stock"));

    const controles = document.createElement("div");
    controles.id = "boxcontador";
    const botonRestar = document.createElement("button");
    botonRestar.id = "btnrestar";
    botonRestar.type = "button";
    botonRestar.textContent = "-";
    const cantidad = crearElemento("p", "0");
    cantidad.id = "contador";
    const botonSumar = document.createElement("button");
    botonSumar.id = "btnsumar";
    botonSumar.type = "button";
    botonSumar.textContent = "+";
    controles.append(botonRestar, cantidad, botonSumar);
    tarjeta.appendChild(controles);

    const botonAgregar = document.createElement("button");
    botonAgregar.id = "btnagregar";
    botonAgregar.type = "button";
    botonAgregar.textContent = "Agregar al carrito";
    tarjeta.appendChild(botonAgregar);
    contenedor.appendChild(tarjeta);

    botonRestar.addEventListener("click", () => {
        if (contar > 0) {
            contar -= 1;
            cantidad.textContent = contar;
        }
    });

    botonSumar.addEventListener("click", () => {
        const stockDisponible = Number(productojson.stock || 0);
        if (contar < stockDisponible) {
            contar += 1;
            cantidad.textContent = contar;
        } else {
            alert("No hay más unidades disponibles.");
        }
    });

    try {
        const pendiente = JSON.parse(localStorage.getItem("cantidadPendiente") || "null");
        if (pendiente?.productoId === productojson.id && Number.isInteger(pendiente.cantidad)) {
            contar = Math.min(Math.max(pendiente.cantidad, 0), Number(productojson.stock || 0));
            cantidad.textContent = contar;
        }
        localStorage.removeItem("cantidadPendiente");
    } catch (error) {
        console.error("No se pudo restaurar la cantidad seleccionada:", error);
    }

    botonAgregar.addEventListener("click", async () => {
        if (contar === 0) {
            alert("Ingrese la cantidad de productos.");
            return;
        }

        await auth.authStateReady();
        if (!auth.currentUser) {
            localStorage.setItem("cantidadPendiente", JSON.stringify({
                productoId: productojson.id,
                cantidad: contar
            }));
            alert("Inicia sesión para reservar productos.");
            window.location.href = "ingresar.html?next=detalle.html";
            return;
        }

        const productosGuardados = leerProductosGuardados();
        if (!productosGuardados.some(item => item.id === productojson.id)) {
            alert("Este producto ya no está disponible.");
            return;
        }

        botonAgregar.disabled = true;
        try {
            const stockRestante = await descontarStock(productojson.id, contar);
            const carrito = leerCarrito();
            const productoExistente = carrito.find(item => item.id === productojson.id);

            if (productoExistente) {
                productoExistente.cantidad = Number(productoExistente.cantidad) + contar;
                productoExistente.precio = Number(productojson.precio || 0) * productoExistente.cantidad;
            } else {
                carrito.push({
                    id: productojson.id,
                    imagen: productojson.imagen,
                    nombre: productojson.nombre,
                    cantidad: contar,
                    precio: Number(productojson.precio || 0) * contar
                });
            }

            const productoEnStock = productosGuardados.find(item => item.id === productojson.id);
            productoEnStock.stock = stockRestante;
            productojson.stock = stockRestante;
            localStorage.setItem("productos", JSON.stringify(productosGuardados));
            localStorage.setItem("producto", JSON.stringify(productojson));
            localStorage.setItem("carrito", JSON.stringify(carrito));
            actualizarContadorCarrito();
            window.location.href = "carrito.html";
        } catch (error) {
            console.error("No se pudo reservar el stock:", error);
            if (error.message === "STOCK_INSUFICIENTE") {
                alert(`Solo quedan ${error.stockDisponible} unidades disponibles.`);
            } else {
                alert("No se pudo reservar el stock. Comprueba tu conexión e inténtalo de nuevo.");
            }
            botonAgregar.disabled = false;
        }
    });
};

window.addEventListener("storage", event => {
    if (event.key === "carrito") actualizarContadorCarrito();
});

const productosGuardados = leerProductosGuardados();
const productoActualizado = productosGuardados.find(item => item.id === productojson?.id);
if (productoActualizado) {
    productojson.stock = productoActualizado.stock;
    localStorage.setItem("producto", JSON.stringify(productojson));
}

actualizarContadorCarrito();
cargar();
