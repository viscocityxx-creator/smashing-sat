# Smashing SAT Deployment Checklist

## 1. Create Accounts

- GitHub account
- Render account
- OpenAI platform account
- PayPal developer account, optional if using PayPal
- Paystack account, after business verification
- Domain registrar account for `www.smashingsat.com`

## 2. Push Project To GitHub

Create a new GitHub repository named:

```text
smashing-sat
```

Push this folder to that repository.

## 3. Deploy On Render

In Render:

1. Choose **New +**
2. Choose **Blueprint**
3. Connect the GitHub repository
4. Select this project
5. Render will read `render.yaml`
6. Add the secret environment variables below
7. Click deploy

## 4. Required Render Environment Variables

```text
SITE_NAME=Smashing SAT
SITE_URL=https://www.smashingsat.com
ADMIN_PASSWORD=choose-a-strong-password
DATA_DIR=/opt/render/project/src/data
OPENAI_API_KEY=your-openai-api-key
OPENAI_MODEL=gpt-4.1-mini
SMTP_HOST=your-smtp-host
SMTP_PORT=587
SMTP_USER=your-smtp-username
SMTP_PASSWORD=your-smtp-password
SMTP_FROM=viscocityxx@gmail.com
```

## 5. Payment Environment Variables

PayPal:

```text
PAYPAL_CLIENT_ID=your-paypal-client-id
PAYPAL_CLIENT_SECRET=your-paypal-client-secret
PAYPAL_ENV=live
PREMIUM_PRICE=25.00
PREMIUM_CURRENCY=USD
```

Paystack:

```text
PAYSTACK_BUSINESS_ID=1851061
PAYSTACK_PUBLIC_KEY=your-paystack-public-key
PAYSTACK_SECRET_KEY=your-paystack-secret-key
PAYSTACK_CURRENCY=NGN
PAYSTACK_AMOUNT=2500000
```

`PAYSTACK_AMOUNT=2500000` means ₦25,000.

## 6. Connect Domain

In Render:

1. Open the deployed web service
2. Go to **Settings**
3. Open **Custom Domains**
4. Add:

```text
www.smashingsat.com
```

5. Copy the DNS records Render gives you
6. Add those DNS records where you bought the domain
7. Wait for SSL to become active

## 7. Test Before Launch

Test these pages:

```text
/signin.html
/verify.html
/practice.html
/test.html
/premium.html
/contact.html
/admin.html
```

Test these flows:

- Email OTP
- Free practice bank
- Full adaptive SAT
- 3 free full adaptive SAT limit
- OpenAI AI analysis
- Contact form
- Admin dashboard
- PayPal checkout
- Paystack checkout
- Alternative payment request

## 8. Launch

Once all tests pass, share:

```text
https://www.smashingsat.com
```
