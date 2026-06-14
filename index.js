const express = require("express");
const app = express();
app.use(express.json());

const GROQ_API_KEY      = process.env.GROQ_API_KEY;
const WHATSAPP_TOKEN    = process.env.WHATSAPP_TOKEN;
const WHATSAPP_PHONE_ID = process.env.WHATSAPP_PHONE_ID;

app.post("/webhook", async (req, res) => {
  res.sendStatus(200);

  const order = req.body;

  if (order.payment_gateway !== "cash_on_delivery") return;

  const customer = order.billing_address?.first_name || "Cliente";
  const phone    = order.billing_address?.phone;
  const address  = `${order.billing_address?.address1}, ${order.billing_address?.city}`;
  const product  = order.line_items?.[0]?.name || "tu producto";
  const total    = order.total_price_set?.presentment_money?.amount;
  const currency = order.currency;
  const orderId  = order.name;

  if (!phone) return console.log("Sin número de teléfono");

  const mensaje = await generarMensajeValeria({ customer, address, product, total, currency, orderId });
  await enviarWhatsApp(phone, mensaje);
});

async function generarMensajeValeria({ customer, address, product, total, currency, orderId }) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${GROQ_API_KEY}`
    },
    body: JSON.stringify({
      model: "llama3-8b-8192",
      max_tokens: 300,
      messages: [
        {
          role: "system",
          content: `Eres Valeria, asistente virtual amigable y cálida de una tienda de dropshipping colombiana. Tu tarea es escribir UN mensaje de WhatsApp corto para confirmar un pedido contra entrega. El mensaje debe: saludar por nombre, mencionar el producto, confirmar la dirección y el total, y preguntar si confirma el pedido. Usa español colombiano, tono cálido. Máximo 5 líneas. Sin asteriscos ni markdown.`
        },
        {
          role: "user",
          content: `Escribe el mensaje para:\nNombre: ${customer}\nPedido: ${orderId}\nProducto: ${product}\nTotal: ${currency} ${total}\nDirección: ${address}`
        }
      ]
    })
  });
  const data = await res.json();
  return data.choices?.[0]?.message?.content || `Hola ${customer}, te escribimos para confirmar tu pedido de ${product} por ${currency} ${total}. ¿Confirmas tu pedido?`;
}

async function enviarWhatsApp(phone, mensaje) {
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

  console.log(`Mensaje enviado a ${numero}`);
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Valeria corriendo en puerto ${PORT}`));
