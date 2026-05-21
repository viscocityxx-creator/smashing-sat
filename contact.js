const ownerEmail = "viscocityxx@gmail.com";
const contactForm = document.querySelector("#contactForm");
const contactStatus = document.querySelector("#contactStatus");

function apiAvailable() {
  return window.location.protocol === "http:" || window.location.protocol === "https:";
}

async function submitContact(data) {
  const response = await fetch("/api/contact", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
  });
  const result = await response.json().catch(() => ({}));

  if (!response.ok || result.ok === false) {
    throw new Error(result.error || "Message could not be sent.");
  }

  return result;
}

contactForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(contactForm);
  const data = Object.fromEntries(formData.entries());
  contactStatus.textContent = "Sending message...";

  try {
    if (apiAvailable()) {
      await submitContact(data);
      contactStatus.textContent = "Message received. We will reply by email.";
    } else {
      const subject = encodeURIComponent(`Smashing SAT contact: ${data.name}`);
      const body = encodeURIComponent(`Name: ${data.name}\nEmail: ${data.email}\n\n${data.message}`);
      window.location.href = `mailto:${ownerEmail}?subject=${subject}&body=${body}`;
      contactStatus.textContent = "Opening your email app.";
    }
    contactForm.reset();
  } catch (error) {
    contactStatus.textContent = error.message;
  }
});
