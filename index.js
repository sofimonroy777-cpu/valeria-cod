const express = require("express");

const app = express();
app.use(express.json());

// ──────────────────────────────────────────
// CONFIGURACIÓN — pon tus credenciales aquí
// ──────────────────────────────────────────
const ANTHROPIC_API_KEY  = process.env.ANTHROPIC_API_KEY;   // tu clave de Claude
const WHATSAPP_TOKEN     = process.env.WHATSAPP_TOKEN;       // token de Meta
const WHATSAPP_PHONE_ID  = process.env.WHATSAPP_PHONE_ID;   // Phone Number ID de Meta

// ──────────────────────────────────────────
// WEBHOOK — Shopify llama aquí al crear pedido
// ──────────────────────────────────────────
app.post("/webhook", async (req, res) => {
  res.sendStatus(200); // responde rápido a Shopify

  const order = req.body;

  // Solo pedidos contra entrega (COD)
  if (order.payment_gateway !== "cash_on_delivery") return;

  const customer = order.billing_address?.first_name || "Cliente";
  const phone    = order.billing_address?.phone;
  const address  = `${order.billing_address?.address1}, ${order.billing_address?.city}`;
  const product  = order.line_items?.[0]?.name || "tu producto";
  const total    = order.total_price_set?.presentment_money?.amount;
  const currency = order.currency;
  const orderId  = order.name;

  if (!phone) return console.log("Sin número de teléfono");

  // 1️⃣ Generar mensaje con Valeria (Claude)
  const mensaje = await generarMensajeValeria({ customer, phone, address, product, total, currency, orderId });

  // 2️⃣ Enviar por WhatsApp
  await enviarWhatsApp(phone, mensaje);
});

// ──────────────────────────────────────────
// VALERIA — genera el mensaje con IA
// ──────────────────────────────────────────
async function generarMensajeValeria({ customer, address, product, total, currency, orderId }) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01"
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 300,
      system: `Eres Valeria, asistente virtual amigable y cálida de una tienda de dropshipping colombiana.
Tu tarea es escribir UN mensaje de WhatsApp corto para confirmar un pedido contra entrega.
El mensaje debe: saludar por nombre, mencionar el producto, confirmar la dirección y el total, y preguntar si confirma el pedido.
Usa español colombiano, tono cálido. Máximo 5 líneas. Sin asteriscos ni markdown.`,
      messages: [{
        role: "user",
        content: `Escribe el mensaje para:
Nombre: ${customer}
Pedido: ${orderId}
Producto: ${product}
Total: ${currency} ${total}
Dirección: ${address}`
      }]
    })
  });
  const data = await res.json();
  return data.content?.[0]?.text || `Hola ${customer}, te escribimos para confirmar tu pedido de ${product} por ${currency} ${total}. ¿Confirmas tu pedido?`;
}

// ──────────────────────────────────────────
// WHATSAPP — envía el mensaje al cliente
// ──────────────────────────────────────────
async function enviarWhatsApp(phone, mensaje) {
  // Limpia el número: quita espacios, guiones, +
  const numero = phone.replace(/[\s\-\+]/g, "");

  await fetch(`https://graph.facebook.com/v19.0/${WHATSAPP_PHONE_ID}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${WHATSAPP_TOKEN}`
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: numero,
      type: "text",
      text: { body: mensaje }
    })
  });

  console.log(`✅ Mensaje enviado a ${numero}`);
}

// ──────────────────────────────────────────
// INICIO
// ──────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🤖 Valeria corriendo en puerto ${PORT}`));
