# Smashing SAT

This project has a small hosted-backend-ready Python server.

## Run locally

```powershell
python server.py
```

Open:

```text
http://localhost:8000
```

Admin dashboard:

```text
http://localhost:8000/admin.html
```

Default admin password:

```text
admin123
```

For a public Render deployment, set the `ADMIN_PASSWORD` environment variable in Render. If you deploy with `render.yaml`, Render can generate this value for you.

## Deploy to Render

1. Put this folder in a GitHub repository.
2. Go to Render and choose **New +** then **Blueprint** if using `render.yaml`, or **Web Service** for manual setup.
3. Connect the GitHub repo.
4. Use these settings if deploying manually:

```text
Runtime: Python
Build command: python --version
Start command: python server.py
Plan: Free
```

5. Add environment variables:

```text
ADMIN_PASSWORD=choose-a-strong-password
DATA_DIR=/opt/render/project/src/data
SITE_NAME=Smashing SAT
SITE_URL=https://www.smashingsat.com
OPENAI_API_KEY=your-openai-api-key
OPENAI_MODEL=gpt-4.1-mini
PAYPAL_CLIENT_ID=your-paypal-client-id
PAYPAL_CLIENT_SECRET=your-paypal-client-secret
PAYPAL_ENV=sandbox
PREMIUM_PRICE=25.00
PREMIUM_CURRENCY=USD
PAYSTACK_BUSINESS_ID=1851061
PAYSTACK_PUBLIC_KEY=your-paystack-public-key
PAYSTACK_SECRET_KEY=your-paystack-secret-key
PAYSTACK_CURRENCY=NGN
PAYSTACK_AMOUNT=25000
SMTP_HOST=your-smtp-host
SMTP_PORT=587
SMTP_USER=your-smtp-username
SMTP_PASSWORD=your-smtp-password
SMTP_FROM=viscocityxx@gmail.com
```

Your public Render URL will look like:

```text
https://viscox-sat-tutor.onrender.com
```

Render chooses the exact URL after deployment.

After deployment, add `www.smashingsat.com` as a custom domain in Render, then update your domain DNS using the records Render provides.

## What the backend does

- Serves the website pages
- Creates email OTP sessions
- Verifies OTP codes
- Saves tutoring requests into `sat_tutor.db`
- Lets the admin dashboard read saved student signups
- Serves the free SAT-style practice bank from `generated/question_bank.json`

## Question bank files

```text
generated/SAT_Question_Bank.pdf
generated/SAT_Answer_Key.pdf
generated/question_bank.json
practice.html
test.html
```

The bank contains 3,000 English questions and 3,000 Math questions. Each section has 1,000 easy, 1,000 medium, and 1,000 hard questions.

`practice.html` is for quick drills. `test.html` is the timed digital-style testing interface with a timer, question navigation, saved answers, adaptive module 2 routing, and a score report. Short single modules, including 10-question tests, also receive AI analysis and a study plan.

The timed score report uses `assets/einstein-analysis.webp` as the Einstein-inspired AI analysis portrait.

Students must sign up or log in before they can access `practice.html` or `test.html`.

## What still needs real service setup

- Real email sending for OTP codes, such as Gmail SMTP, SendGrid, Resend, or Mailgun
- Real Google login OAuth credentials
- Real Apple login credentials
- Persistent production storage. Render free web services use an ephemeral filesystem, so SQLite is only good for testing unless you add persistent storage or use a hosted database.
- OpenAI API billing must be enabled on your OpenAI account for live AI score analysis.
- Students can ask 3 free AI tutor questions after a score report before premium is required.
- Full adaptive SAT access is limited to 3 free completed attempts per browser unless premium is active.
- PayPal Checkout is wired with create-order and capture-order backend routes. The button is configured to allow eligible debit/credit card funding through PayPal. For production, set `PAYPAL_ENV=live` and use live PayPal REST app credentials.
- Paystack Checkout is wired with initialize and verify backend routes. Your Paystack business ID is stored as `1851061`, but you still need your Paystack public and secret keys from the Paystack dashboard.
- Students who cannot use PayPal can submit an alternative payment request from `premium.html`; those requests go through the contact endpoint.

PayPal link:

```text
https://paypal.me/Viscox
```

Owner email:

```text
viscocityxx@gmail.com
```
