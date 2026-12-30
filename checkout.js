/**
 * golden-hour-checkout.js
 * Drop-in Firebase checkout handler for Golden Hour Family Restaurant (GitHub Pages).
 * Commit this file to your site repo and include it with:
 *   <script type="module" src="./golden-hour-checkout.js"></script>
 */
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getFirestore,
  doc,
  setDoc,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const firebaseConfig = {
  "apiKey": "AIzaSyBI0FRcSwZmJIp8_-zGTRRd-JgsKxmZSLg",
  "authDomain": "resounding-chimera-j4flp.firebaseapp.com",
  "projectId": "resounding-chimera-j4flp",
  "storageBucket": "resounding-chimera-j4flp.firebasestorage.app",
  "messagingSenderId": "487878084466",
  "appId": "1:487878084466:web:a40454ebff760429cfbfeb"
};
const FIRESTORE_DATABASE_ID = "ai-studio-66431bac-ed98-43fd-ba3a-5a3237ed73d9";

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const db = getFirestore(app, FIRESTORE_DATABASE_ID);

const ALLOWED_CHANNELS = new Set(["website", "pickup", "delivery"]);
const ALLOWED_STATIONS = new Set(["grill", "curry", "tandoor", "bakery", "cold", "bar"]);

function makeOrderRef(rawId) {
  const cleaned = String(rawId || "")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 64);
  if (cleaned) return cleaned;
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return ("WEB-" + Date.now().toString(36).toUpperCase() + "-" + rand).slice(0, 64);
}

function clamp(value, maxLen) {
  return String(value || "").trim().slice(0, maxLen);
}

function toCents(item) {
  if (Number.isFinite(Number(item.unitPriceCents))) {
    return Math.max(0, Math.min(500000, Math.round(Number(item.unitPriceCents))));
  }
  return Math.max(0, Math.min(500000, Math.round(Number(item.price || 0) * 100)));
}

/**
 * Validates and saves a checkout order directly into Firestore /websiteOrders.
 * Customers can create new pending, unpaid orders only; reads are staff/admin only.
 */
export async function submitGoldenHourOrder(order) {
  if (!order || typeof order !== "object") {
    throw new Error("Order details are missing.");
  }

  const customerName = clamp(order.customerName || order.name, 80);
  if (!customerName) {
    throw new Error("Please enter your name before placing the order.");
  }

  const rawItems = Array.isArray(order.items) ? order.items : [];
  const items = rawItems.slice(0, 30).map((item) => ({
    name: clamp(item.name || item.title || "Menu Item", 80) || "Menu Item",
    quantity: Math.max(1, Math.min(100, Math.round(Number(item.quantity ?? item.qty ?? 1)))),
    unitPriceCents: toCents(item),
    station: ALLOWED_STATIONS.has(item.station) ? item.station : "curry",
    modifiers: clamp(item.modifiers || item.notes || "", 200),
  }));

  if (!items.length) {
    throw new Error("Your cart is empty. Please add at least one item.");
  }

  const orderRef = makeOrderRef(order.id || order.orderRef);
  const channel = ALLOWED_CHANNELS.has(order.channel) ? order.channel : "website";
  const itemCount = Math.min(100, items.reduce((sum, i) => sum + i.quantity, 0));
  const subtotalCents = Math.min(
    10000000,
    items.reduce((sum, i) => sum + i.quantity * i.unitPriceCents, 0)
  );
  const itemsSummary =
    clamp(items.map((i) => i.quantity + "x " + i.name).join(", "), 300) || "Website Order";

  const payload = {
    orderRef,
    source: "website",
    channel,
    status: "pending",
    paymentStatus: "unpaid",
    customerName,
    phone: clamp(order.phone, 32),
    email: clamp(order.email, 120),
    deliveryAddress: clamp(order.deliveryAddress || order.address, 240),
    notes: clamp(order.notes, 300),
    itemsSummary,
    itemCount,
    subtotalCents,
    items,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, "websiteOrders", orderRef), payload);
    return { ok: true, orderRef, itemCount, subtotalCents };
  } catch (err) {
    if (err && err.code === "permission-denied") {
      throw new Error("Could not submit order. Please double-check your details or use a new order ID.");
    }
    throw new Error((err && err.message) || "Failed to send order. Please try again.");
  }
}

/**
 * Optional helper to bind an HTML checkout <form> with double-submit protection.
 * Expected input names: customerName (or name), phone, email, deliveryAddress (or address),
 * notes, channel (optional: "website" | "pickup" | "delivery").
 */
export function attachGoldenHourCheckoutForm(formSelector, getCartItems, callbacks = {}) {
  const form =
    typeof formSelector === "string" ? document.querySelector(formSelector) : formSelector;
  if (!form) {
    console.warn("[GoldenHour] Checkout form not found:", formSelector);
    return;
  }

  let submitting = false;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitting) return;

    const submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');
    const originalLabel = submitBtn ? submitBtn.textContent : "";
    submitting = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Placing Order...";
    }

    try {
      const formData = new FormData(form);
      const cartItems = typeof getCartItems === "function" ? getCartItems() : [];
      const result = await submitGoldenHourOrder({
        customerName: formData.get("customerName") || formData.get("name") || "",
        phone: formData.get("phone") || "",
        email: formData.get("email") || "",
        deliveryAddress: formData.get("deliveryAddress") || formData.get("address") || "",
        notes: formData.get("notes") || "",
        channel: formData.get("channel") || "website",
        items: cartItems,
      });

      form.reset();
      if (typeof callbacks.onSuccess === "function") callbacks.onSuccess(result);
    } catch (err) {
      if (typeof callbacks.onError === "function") {
        callbacks.onError(err);
      } else {
        console.error("[GoldenHour] Checkout failed:", err);
      }
    } finally {
      submitting = false;
      if (submitBtn) {
        submitBtn.disabled = false;
        if (originalLabel) submitBtn.textContent = originalLabel;
      }
    }
  });
}

// Expose globally for classic scripts and inline checkout handlers
window.saveGoldenHourOrder = submitGoldenHourOrder;
window.GoldenHourCheckout = {
  submitOrder: submitGoldenHourOrder,
  attachForm: attachGoldenHourCheckoutForm,
};