import { db } from "./firebase-config.js";
import {
    collection,
    doc,
    runTransaction,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js";

const cambiarStock = async (productoId, cantidad, factor) => {
    const unidades = Number(cantidad);
    if (!Number.isInteger(unidades) || unidades <= 0) {
        throw new Error("La cantidad debe ser un número entero positivo.");
    }

    return runTransaction(db, async transaccion => {
        const referencia = doc(db, "productos", productoId);
        const documento = await transaccion.get(referencia);
        if (!documento.exists()) throw new Error("El producto ya no existe.");

        const stockActual = Number(documento.data().stock || 0);
        const nuevoStock = stockActual + factor * unidades;
        if (nuevoStock < 0) {
            const error = new Error("STOCK_INSUFICIENTE");
            error.stockDisponible = stockActual;
            throw error;
        }

        transaccion.update(referencia, { stock: nuevoStock });
        return nuevoStock;
    });
};

export const descontarStock = (productoId, cantidad) => cambiarStock(productoId, cantidad, -1);
export const reponerStock = (productoId, cantidad) => cambiarStock(productoId, cantidad, 1);

export const crearCompra = async (carrito, usuario) => {
    if (!usuario?.uid) throw new Error("AUTH_REQUIRED");
    if (!Array.isArray(carrito) || carrito.length === 0) throw new Error("CARRITO_VACIO");

    const cantidades = new Map();
    for (const producto of carrito) {
        const cantidad = Number(producto.cantidad);
        if (!producto.id || !Number.isInteger(cantidad) || cantidad <= 0) {
            throw new Error("CARRITO_INVALIDO");
        }
        cantidades.set(producto.id, (cantidades.get(producto.id) || 0) + cantidad);
    }

    const referencias = [...cantidades.keys()].map(id => doc(db, "productos", id));
    const referenciaCompra = doc(collection(db, "compras"));

    return runTransaction(db, async transaccion => {
        const documentos = await Promise.all(referencias.map(referencia => transaccion.get(referencia)));
        const items = [];
        let total = 0;

        documentos.forEach((documento, indice) => {
            if (!documento.exists()) throw new Error("PRODUCTO_NO_DISPONIBLE");

            const productoId = referencias[indice].id;
            const datos = documento.data();
            const cantidad = cantidades.get(productoId);
            const precioUnitario = Number(datos.precio);
            if (!Number.isFinite(precioUnitario) || precioUnitario < 0) {
                throw new Error("PRECIO_INVALIDO");
            }

            const subtotal = precioUnitario * cantidad;
            total += subtotal;
            items.push({
                productoId,
                nombre: String(datos.nombre || productoId),
                cantidad,
                precioUnitario,
                subtotal
            });
        });

        transaccion.set(referenciaCompra, {
            usuarioId: usuario.uid,
            email: usuario.email || "",
            items,
            total,
            estado: "pendiente",
            creadoEn: serverTimestamp()
        });

        return { id: referenciaCompra.id, total };
    });
};
