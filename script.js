const ownerEmail = "viscocityxx@gmail.com";
const paypalLink = "https://paypal.me/Viscox";
const stateKey = "satTutorSignup";

function loadSignup() {
  return JSON.parse(localStorage.getItem(stateKey) || "{}");
}

function saveSignup(updates) {
  localStorage.setItem(stateKey, JSON.stringify({
    ...loadSignup(),
    ...updates,
  }));
}

function goTo(page) {
  window.location.href = page;
}

function apiAvailable() {
  return window.location.protocol === "http:" || window.location.protocol === "https:";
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

function createDemoOtp() {
  return String(Math.floor(100000 + Math.random() * 900000));
}

const emailStartForm = document.querySelector("#emailStartForm");
const authStatus = document.querySelector("#authStatus");

if (emailStartForm) {
  emailStartForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    authStatus.textContent = "Preparing verification code...";

    const formData = new FormData(emailStartForm);
    const name = formData.get("name");
    const email = formData.get("email");

    try {
      if (apiAvailable()) {
        const result = await apiRequest("/api/auth/email/start", {
          method: "POST",
          body: JSON.stringify({ name, email }),
        });

        saveSignup({
          name,
          email,
          authProvider: "Email",
          sessionId: result.sessionId,
          verified: false,
        });

        authStatus.textContent = result.emailSent
          ? "Verification code sent to your email."
          : `Demo OTP: ${result.demoOtp}. Add SMTP settings on the server to email this automatically.`;
      } else {
        const otp = createDemoOtp();
        saveSignup({ name, email, authProvider: "Email", otp, verified: false });
        authStatus.textContent = `Demo OTP: ${otp}. Run the backend for database storage.`;
      }

      window.setTimeout(() => goTo("verify.html"), 900);
    } catch (error) {
      authStatus.textContent = error.message;
    }
  });

  document.querySelectorAll("[data-provider]").forEach((button) => {
    button.addEventListener("click", async () => {
      const provider = button.dataset.provider;
      authStatus.textContent = `Continuing with ${provider}...`;

      try {
        if (apiAvailable()) {
          const result = await apiRequest("/api/auth/provider", {
            method: "POST",
            body: JSON.stringify({ provider }),
          });
          saveSignup(result.user);
        } else {
          saveSignup({
            authProvider: provider,
            verified: true,
            name: `${provider} student`,
            email: `student-${provider.toLowerCase()}@example.com`,
          });
        }

        goTo("practice.html");
      } catch (error) {
        authStatus.textContent = error.message;
      }
    });
  });
}

const verifyForm = document.querySelector("#verifyForm");
const verifyStatus = document.querySelector("#verifyStatus");
const verifyCopy = document.querySelector("#verifyCopy");

if (verifyForm) {
  const signup = loadSignup();

  if (!signup.email || (!signup.sessionId && !signup.otp)) {
    goTo("signin.html");
  } else {
    verifyCopy.textContent = `A passcode was prepared for ${signup.email}. In production, the backend will email this code to the student.`;
  }

  verifyForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    verifyStatus.textContent = "Checking passcode...";

    const code = new FormData(verifyForm).get("otp");

    try {
      if (apiAvailable()) {
        await apiRequest("/api/auth/email/verify", {
          method: "POST",
          body: JSON.stringify({ sessionId: loadSignup().sessionId, otp: code }),
        });
      } else if (code !== loadSignup().otp) {
        throw new Error("That passcode does not match. Please try again.");
      }

      saveSignup({ verified: true });
      goTo("practice.html");
    } catch (error) {
      verifyStatus.textContent = error.message;
    }
  });
}

const tutoringForm = document.querySelector("#tutoringForm");

if (tutoringForm) {
  if (!loadSignup().verified) {
    goTo("index.html");
  }

  tutoringForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const subject = new FormData(tutoringForm).get("subject");
    saveSignup({ subject });
    goTo("schedule.html");
  });
}

const scheduleForm = document.querySelector("#scheduleForm");

if (scheduleForm) {
  if (!loadSignup().subject) {
    goTo("tutoring.html");
  }

  scheduleForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(scheduleForm);
    saveSignup({
      day: formData.get("day"),
      time: formData.get("time"),
      message: formData.get("message"),
    });
    goTo("payment.html");
  });
}

const paymentForm = document.querySelector("#paymentForm");
const paymentStatus = document.querySelector("#paymentStatus");

if (paymentForm) {
  if (!loadSignup().time) {
    goTo("schedule.html");
  }

  paymentForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    paymentStatus.textContent = "Saving request...";

    const formData = new FormData(paymentForm);
    const request = {
      ...loadSignup(),
      currency: formData.get("currency"),
      paymentMethod: formData.get("paymentMethod"),
      paypalLink,
    };

    try {
      if (apiAvailable()) {
        const result = await apiRequest("/api/requests", {
          method: "POST",
          body: JSON.stringify(request),
        });
        saveSignup({ ...request, requestId: result.requestId });
      } else {
        const requests = JSON.parse(localStorage.getItem("satTutorRequests") || "[]");
        requests.push({ ...request, createdAt: new Date().toISOString() });
        localStorage.setItem("satTutorRequests", JSON.stringify(requests));
        saveSignup(request);
      }

      paymentStatus.textContent = "Request saved. Moving to confirmation.";
      window.setTimeout(() => goTo("complete.html"), 700);
    } catch (error) {
      paymentStatus.textContent = error.message;
    }
  });
}

const emailRequestLink = document.querySelector("#emailRequestLink");

if (emailRequestLink) {
  const request = loadSignup();
  const subject = encodeURIComponent(`New SAT tutoring signup: ${request.name || "Student"}`);
  const body = encodeURIComponent(
    `A student submitted a tutoring request.\n\n` +
    `Name: ${request.name || "Not provided"}\n` +
    `Email: ${request.email || "Not provided"}\n` +
    `Auth provider: ${request.authProvider || "Not provided"}\n` +
    `Tutoring option: ${request.subject || "Not provided"}\n` +
    `Preferred day: ${request.day || "Not provided"}\n` +
    `Preferred time: ${request.time || "Not provided"}\n` +
    `Currency: ${request.currency || "Not provided"}\n` +
    `Payment method: ${request.paymentMethod || "PayPal"}\n` +
    `Message: ${request.message || "No message provided"}\n\n` +
    `PayPal link: ${paypalLink}`
  );

  emailRequestLink.href = `mailto:${ownerEmail}?subject=${subject}&body=${body}`;
}

const adminLoginForm = document.querySelector("#adminLoginForm");
const adminPasswordInput = document.querySelector("#adminPassword");
const adminStatus = document.querySelector("#adminStatus");
const requestList = document.querySelector("#requestList");
const refreshRequests = document.querySelector("#refreshRequests");
const clearRequests = document.querySelector("#clearRequests");
const adminTabs = document.querySelectorAll("[data-admin-view]");

let activeAdminView = "requests";

function adminPassword() {
  return localStorage.getItem("satTutorAdminPassword") || "";
}

function renderRequestCards(requests) {
  if (!requests.length) {
    requestList.innerHTML = '<div class="empty-state">No student requests have been saved yet.</div>';
    return;
  }

  requestList.innerHTML = requests.map((request) => `
    <article class="request-card">
      <h2>${request.name || "Student"}</h2>
      <div class="request-meta">
        <span><strong>Email:</strong> ${request.email || "Not provided"}</span>
        <span><strong>Subject:</strong> ${request.subject || "Not provided"}</span>
        <span><strong>Day:</strong> ${request.day || "Not provided"}</span>
        <span><strong>Time:</strong> ${request.time || "Not provided"}</span>
        <span><strong>Currency:</strong> ${request.currency || "Not provided"}</span>
        <span><strong>Payment:</strong> ${request.payment_method || request.paymentMethod || "PayPal"}</span>
      </div>
      <p>${request.message || "No message provided."}</p>
    </article>
  `).join("");
}

async function renderRequests() {
  if (!requestList) {
    return;
  }

  try {
    if (apiAvailable()) {
      const result = await apiRequest("/api/admin/requests", {
        headers: {
          "X-Admin-Password": adminPassword(),
        },
      });
      renderRequestCards(result.requests);
    } else {
      const requests = JSON.parse(localStorage.getItem("satTutorRequests") || "[]").reverse();
      renderRequestCards(requests);
    }
  } catch (error) {
    requestList.innerHTML = '<div class="empty-state">Enter the admin password to view backend signups.</div>';
    if (adminStatus) {
      adminStatus.textContent = error.message;
    }
  }
}

function renderContactCards(contacts) {
  if (!contacts.length) {
    requestList.innerHTML = '<div class="empty-state">No contact messages yet.</div>';
    return;
  }

  requestList.innerHTML = contacts.map((contact) => `
    <article class="request-card">
      <h2>${contact.name || "Contact"}</h2>
      <div class="request-meta">
        <span><strong>Email:</strong> ${contact.email || "Not provided"}</span>
        <span><strong>Received:</strong> ${contact.created_at || "Not provided"}</span>
      </div>
      <p>${contact.message || "No message provided."}</p>
    </article>
  `).join("");
}

function renderPaymentCards(payments) {
  if (!payments.length) {
    requestList.innerHTML = '<div class="empty-state">No premium payments recorded yet.</div>';
    return;
  }

  requestList.innerHTML = payments.map((payment) => `
    <article class="request-card">
      <h2>${payment.status || "Payment"}</h2>
      <div class="request-meta">
        <span><strong>Student:</strong> ${payment.student_email || payment.payer_email || "Not provided"}</span>
        <span><strong>Amount:</strong> ${payment.currency || ""} ${payment.amount || "Not provided"}</span>
        <span><strong>Order:</strong> ${payment.order_id || "Not provided"}</span>
        <span><strong>Capture:</strong> ${payment.capture_id || "Not provided"}</span>
        <span><strong>Date:</strong> ${payment.created_at || "Not provided"}</span>
      </div>
    </article>
  `).join("");
}

async function renderContacts() {
  try {
    const result = await apiRequest("/api/admin/contacts", {
      headers: { "X-Admin-Password": adminPassword() },
    });
    renderContactCards(result.contacts);
  } catch (error) {
    requestList.innerHTML = '<div class="empty-state">Enter the admin password to view contact messages.</div>';
    if (adminStatus) adminStatus.textContent = error.message;
  }
}

async function renderPayments() {
  try {
    const result = await apiRequest("/api/admin/payments", {
      headers: { "X-Admin-Password": adminPassword() },
    });
    renderPaymentCards(result.payments);
  } catch (error) {
    requestList.innerHTML = '<div class="empty-state">Enter the admin password to view premium payments.</div>';
    if (adminStatus) adminStatus.textContent = error.message;
  }
}

function renderAdminView() {
  if (activeAdminView === "contacts") {
    renderContacts();
    return;
  }
  if (activeAdminView === "payments") {
    renderPayments();
    return;
  }
  renderRequests();
}

if (adminLoginForm) {
  adminLoginForm.addEventListener("submit", (event) => {
    event.preventDefault();
    localStorage.setItem("satTutorAdminPassword", adminPasswordInput.value);
    adminStatus.textContent = "Admin password saved for this browser.";
    renderAdminView();
  });
}

if (requestList) {
  renderAdminView();
}

if (refreshRequests) {
  refreshRequests.addEventListener("click", renderAdminView);
}

if (clearRequests) {
  clearRequests.addEventListener("click", () => {
    localStorage.removeItem("satTutorRequests");
    renderAdminView();
  });
}

adminTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    activeAdminView = tab.dataset.adminView;
    adminTabs.forEach((item) => item.classList.toggle("active", item === tab));
    renderAdminView();
  });
});
