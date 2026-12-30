// Paste into your GoldenHoursfamilyResturant checkout submit handler on GitHub Pages
async function sendOrderToGoldenHourKitchen(order) {
  const response = await fetch("https://golden-hour-admin-487878084466.asia-south1.run.app/api/orders/website", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      externalOrderId: String(order.id || "web-" + Date.now()),
      channel: order.channel || "website",
      customerName: String(order.customerName || "Website Guest"),
      phone: String(order.phone || ""),
      email: String(order.email || ""),
      deliveryAddress: String(order.deliveryAddress || ""),
      notes: String(order.notes || ""),
      items: (order.items || []).map((item) => ({
        name: String(item.name),
        quantity: Number(item.qty || item.quantity || 1),
        unitPriceCents: Math.round(Number(item.price || 0) * 100),
        station: item.station || "curry",
        modifiers: String(item.modifiers || ""),
      })),
    }),
  });
  return response.json();
}