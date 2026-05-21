const demoPremiumUnlock = document.querySelector("#demoPremiumUnlock");
const premiumStatus = document.querySelector("#premiumStatus");
const paypalButtonContainer = document.querySelector("#paypalButtonContainer");
const alternativePaymentForm = document.querySelector("#alternativePaymentForm");
const alternativePaymentStatus = document.querySelector("#alternativePaymentStatus");
const paystackForm = document.querySelector("#paystackForm");
const paystackEmail = document.querySelector("#paystackEmail");
const paystackStatus = document.querySelector("#paystackStatus");

function signupState() {
  return JSON.parse(localStorage.getItem("satTutorSignup") || "{}");
}

async function apiRequest(path, options = {}) {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await response.json().catch(() => ({}));

  if (!response.ok || data.ok === false) {
    throw new Error(data.error || "Request failed.");
  }

  return data;
}

function loadPayPalSdk(clientId, currency) {
  return new Promise((resolve, reject) => {
    if (window.paypal) {
      resolve();
      return;
    }

    const script = document.createElement("script");
    script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=${encodeURIComponent(currency)}&intent=capture&enable-funding=card`;
    script.onload = resolve;
    script.onerror = () => reject(new Error("PayPal SDK could not load."));
    document.head.appendChild(script);
  });
}

async function setupPayPalCheckout() {
  if (window.location.protocol !== "http:" && window.location.protocol !== "https:") {
    premiumStatus.textContent = "Open this page through the backend server to use PayPal Checkout. The PayPal.me fallback can still be used.";
    return;
  }

  try {
    const config = await apiRequest("/api/paypal/config");
    if (!config.configured) {
      premiumStatus.textContent = "PayPal Checkout is not configured yet. Add PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET on the server.";
      return;
    }

    premiumStatus.textContent = `Premium price: ${config.currency} ${config.price}`;
    await loadPayPalSdk(config.clientId, config.currency);

    window.paypal.Buttons({
      style: {
        layout: "vertical",
        color: "gold",
        shape: "rect",
        label: "checkout",
      },
      async createOrder() {
        const user = signupState();
        const result = await apiRequest("/api/paypal/create-order", {
          method: "POST",
          body: JSON.stringify({ studentEmail: user.email || "" }),
        });
        return result.orderId;
      },
      async onApprove(data) {
        premiumStatus.textContent = "Confirming payment...";
        const result = await apiRequest("/api/paypal/capture-order", {
          method: "POST",
          body: JSON.stringify({ orderId: data.orderID }),
        });

        if (result.premium) {
          localStorage.setItem("satTutorPremium", "true");
          premiumStatus.textContent = "Payment confirmed. Premium is active on this browser.";
        }
      },
      onError(error) {
        premiumStatus.textContent = error.message || "PayPal checkout failed.";
      },
    }).render(paypalButtonContainer);
  } catch (error) {
    premiumStatus.textContent = error.message;
  }
}

demoPremiumUnlock.addEventListener("click", () => {
  localStorage.setItem("satTutorPremium", "true");
  premiumStatus.textContent = "Premium demo access is active on this browser.";
});

setupPayPalCheckout();

function prefillPaystackEmail() {
  const user = signupState();
  if (user.email && paystackEmail) {
    paystackEmail.value = user.email;
  }
}

paystackForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  paystackStatus.textContent = "Starting Paystack checkout...";

  if (window.location.protocol !== "http:" && window.location.protocol !== "https:") {
    paystackStatus.textContent = "Open this page through the backend server to use Paystack checkout.";
    return;
  }

  try {
    const config = await apiRequest("/api/paystack/config");
    if (!config.configured) {
      paystackStatus.textContent = "Paystack is not configured yet. Add PAYSTACK_PUBLIC_KEY and PAYSTACK_SECRET_KEY on the server.";
      return;
    }

    const result = await apiRequest("/api/paystack/initialize", {
      method: "POST",
      body: JSON.stringify({ email: paystackEmail.value }),
    });

    localStorage.setItem("satTutorPendingPaystackReference", result.reference);
    window.location.href = result.authorizationUrl;
  } catch (error) {
    paystackStatus.textContent = error.message;
  }
});

async function verifyPendingPaystackPayment() {
  const reference = localStorage.getItem("satTutorPendingPaystackReference");
  if (!reference || window.location.protocol !== "http:" && window.location.protocol !== "https:") {
    return;
  }

  try {
    paystackStatus.textContent = "Checking Paystack payment status...";
    const result = await apiRequest("/api/paystack/verify", {
      method: "POST",
      body: JSON.stringify({ reference }),
    });

    if (result.premium) {
      localStorage.setItem("satTutorPremium", "true");
      localStorage.removeItem("satTutorPendingPaystackReference");
      paystackStatus.textContent = "Paystack payment confirmed. Premium is active on this browser.";
    }
  } catch (error) {
    paystackStatus.textContent = "Paystack payment is not confirmed yet.";
  }
}

prefillPaystackEmail();
verifyPendingPaystackPayment();

alternativePaymentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(alternativePaymentForm);
  const data = Object.fromEntries(formData.entries());
  alternativePaymentStatus.textContent = "Sending request...";

  const message = [
    "Alternative premium payment request.",
    `Preferred payment method/currency: ${data.paymentPreference}`,
    "",
    data.message || "No extra message provided.",
  ].join("\n");

  try {
    if (window.location.protocol === "http:" || window.location.protocol === "https:") {
      await apiRequest("/api/contact", {
        method: "POST",
        body: JSON.stringify({
          name: data.name,
          email: data.email,
          message,
        }),
      });
      alternativePaymentStatus.textContent = "Request received. We will reply by email with payment options.";
    } else {
      const subject = encodeURIComponent(`Alternative SAT premium payment request: ${data.name}`);
      const body = encodeURIComponent(`Name: ${data.name}\nEmail: ${data.email}\n\n${message}`);
      window.location.href = `mailto:viscocityxx@gmail.com?subject=${subject}&body=${body}`;
      alternativePaymentStatus.textContent = "Opening your email app.";
    }
    alternativePaymentForm.reset();
  } catch (error) {
    alternativePaymentStatus.textContent = error.message;
  }
});
