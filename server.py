from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import base64
import json
import os
import random
import smtplib
import sqlite3
import time
import urllib.error
import urllib.request
import uuid
from email.message import EmailMessage


BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = Path(os.environ.get("DATA_DIR", str(BASE_DIR)))
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DATA_DIR / "sat_tutor.db"
OWNER_EMAIL = "viscocityxx@gmail.com"
SITE_NAME = os.environ.get("SITE_NAME", "Smashing SAT")
SITE_URL = os.environ.get("SITE_URL", "https://www.smashingsat.com")
PAYPAL_LINK = "https://paypal.me/Viscox"
ADMIN_PASSWORD = os.environ.get("ADMIN_PASSWORD", "admin123")
SMTP_HOST = os.environ.get("SMTP_HOST", "")
SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
SMTP_USER = os.environ.get("SMTP_USER", "")
SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "")
SMTP_FROM = os.environ.get("SMTP_FROM", OWNER_EMAIL)
OPENAI_API_KEY = os.environ.get("OPENAI_API_KEY", "")
OPENAI_MODEL = os.environ.get("OPENAI_MODEL", "gpt-4.1-mini")
PAYPAL_CLIENT_ID = os.environ.get("PAYPAL_CLIENT_ID", "")
PAYPAL_CLIENT_SECRET = os.environ.get("PAYPAL_CLIENT_SECRET", "")
PAYPAL_ENV = os.environ.get("PAYPAL_ENV", "sandbox").lower()
PREMIUM_PRICE = os.environ.get("PREMIUM_PRICE", "25.00")
PREMIUM_CURRENCY = os.environ.get("PREMIUM_CURRENCY", "USD")
PAYSTACK_BUSINESS_ID = os.environ.get("PAYSTACK_BUSINESS_ID", "1851061")
PAYSTACK_PUBLIC_KEY = os.environ.get("PAYSTACK_PUBLIC_KEY", "")
PAYSTACK_SECRET_KEY = os.environ.get("PAYSTACK_SECRET_KEY", "")
PAYSTACK_CURRENCY = os.environ.get("PAYSTACK_CURRENCY", "NGN")
PAYSTACK_AMOUNT = os.environ.get("PAYSTACK_AMOUNT", "4000000")
PREMIUM_USD_PRICE = os.environ.get("PREMIUM_USD_PRICE", "25.00")
USD_TO_NGN_RATE = os.environ.get("USD_TO_NGN_RATE", "")


def configured(value):
    return bool(value and value.strip() and value.strip().lower() not in {"not_configured", "none", "null", "todo"})


def paypal_base_url():
    if PAYPAL_ENV == "live":
        return "https://api-m.paypal.com"
    return "https://api-m.sandbox.paypal.com"


def paystack_amount_subunit():
    if PAYSTACK_CURRENCY.upper() == "NGN" and configured(USD_TO_NGN_RATE):
        naira_amount = float(PREMIUM_USD_PRICE) * float(USD_TO_NGN_RATE)
        return int(round(naira_amount * 100))
    return int(PAYSTACK_AMOUNT)


def paystack_display_amount():
    return f"{paystack_amount_subunit() / 100:,.2f}"


def paystack_pricing_source():
    if PAYSTACK_CURRENCY.upper() == "NGN" and configured(USD_TO_NGN_RATE):
        return "usd_to_ngn_rate"
    return "fixed_paystack_amount"


def connect_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with connect_db() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS auth_sessions (
                session_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                otp TEXT NOT NULL,
                verified INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS tutoring_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT,
                email TEXT,
                auth_provider TEXT,
                subject TEXT,
                day TEXT,
                time TEXT,
                message TEXT,
                currency TEXT,
                payment_method TEXT,
                paypal_link TEXT,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS contact_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                message TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS premium_payments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                order_id TEXT NOT NULL,
                capture_id TEXT,
                payer_email TEXT,
                student_email TEXT,
                amount TEXT,
                currency TEXT,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )


def json_response(handler, status, payload):
    body = json.dumps(payload).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def read_json(handler):
    content_length = int(handler.headers.get("Content-Length", "0"))
    if content_length == 0:
        return {}
    raw = handler.rfile.read(content_length)
    return json.loads(raw.decode("utf-8"))


def public_request(row):
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "auth_provider": row["auth_provider"],
        "subject": row["subject"],
        "day": row["day"],
        "time": row["time"],
        "message": row["message"],
        "currency": row["currency"],
        "payment_method": row["payment_method"],
        "paypal_link": row["paypal_link"],
        "created_at": row["created_at"],
    }


def public_contact(row):
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "message": row["message"],
        "created_at": row["created_at"],
    }


def public_payment(row):
    return {
        "id": row["id"],
        "order_id": row["order_id"],
        "capture_id": row["capture_id"],
        "payer_email": row["payer_email"],
        "student_email": row["student_email"],
        "amount": row["amount"],
        "currency": row["currency"],
        "status": row["status"],
        "created_at": row["created_at"],
    }


def email_configured():
    return configured(SMTP_HOST) and configured(SMTP_USER) and configured(SMTP_PASSWORD)


def send_email(to_email, subject, body):
    if not email_configured():
        print(f"Email not configured. Would send to {to_email}: {subject}\n{body}")
        return False

    message = EmailMessage()
    message["From"] = SMTP_FROM
    message["To"] = to_email
    message["Subject"] = subject
    message.set_content(body)

    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=20) as smtp:
        smtp.starttls()
        smtp.login(SMTP_USER, SMTP_PASSWORD)
        smtp.send_message(message)
    return True


def extract_response_text(payload):
    if payload.get("output_text"):
        return payload["output_text"]

    chunks = []
    for item in payload.get("output", []):
        for content in item.get("content", []):
            if content.get("type") == "output_text":
                chunks.append(content.get("text", ""))
    return "\n".join(chunks).strip()


def openai_analysis(results):
    if not OPENAI_API_KEY:
        raise RuntimeError("OPENAI_API_KEY is not configured on the server.")

    prompt = {
        "task": "Analyze a student's timed SAT-style practice module results.",
        "requirements": [
            "Explain why the student likely earned this score.",
            "Identify the question types and skills the student missed.",
            "Detect likely careless rushing, pacing trouble, blanks, or typed-response weakness when supported by data.",
            "Give practical steps to improve.",
            "Recommend using premium one-on-one tutoring if the pattern shows skill gaps, pacing issues, careless errors, or repeated missed skills.",
            "Do not claim certainty about behavior; use phrases like 'may suggest' or 'likely'.",
        ],
        "results": results,
    }

    body = json.dumps(
        {
            "model": OPENAI_MODEL,
            "instructions": (
                "You are an encouraging SAT tutor. Give concise, specific, evidence-based analysis. "
                "Return HTML only using h3, p, ul, li, and strong tags. Do not use markdown."
            ),
            "input": json.dumps(prompt),
            "max_output_tokens": 900,
            "temperature": 0.4,
        }
    ).encode("utf-8")

    request = urllib.request.Request(
        "https://api.openai.com/v1/responses",
        data=body,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {OPENAI_API_KEY}",
        },
    )

    try:
        with urllib.request.urlopen(request, timeout=35) as response:
            payload = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        error_body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"OpenAI request failed: {error_body}") from exc

    text = extract_response_text(payload)
    if not text:
        raise RuntimeError("OpenAI returned an empty analysis.")
    return text


def paypal_request(path, method="GET", payload=None, access_token=None):
    if not configured(PAYPAL_CLIENT_ID) or not configured(PAYPAL_CLIENT_SECRET):
        raise RuntimeError("PayPal credentials are not configured on the server.")

    data = None
    headers = {
        "Content-Type": "application/json",
    }

    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"

    if payload is not None:
        data = json.dumps(payload).encode("utf-8")

    request = urllib.request.Request(
        f"{paypal_base_url()}{path}",
        data=data,
        method=method,
        headers=headers,
    )

    try:
        with urllib.request.urlopen(request, timeout=35) as response:
            raw = response.read().decode("utf-8")
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        error_body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"PayPal request failed: {error_body}") from exc


def paypal_access_token():
    if not configured(PAYPAL_CLIENT_ID) or not configured(PAYPAL_CLIENT_SECRET):
        raise RuntimeError("PayPal credentials are not configured on the server.")

    credentials = f"{PAYPAL_CLIENT_ID}:{PAYPAL_CLIENT_SECRET}".encode("utf-8")
    token = base64.b64encode(credentials).decode("ascii")
    body = b"grant_type=client_credentials"
    request = urllib.request.Request(
        f"{paypal_base_url()}/v1/oauth2/token",
        data=body,
        method="POST",
        headers={
            "Authorization": f"Basic {token}",
            "Content-Type": "application/x-www-form-urlencoded",
        },
    )

    try:
        with urllib.request.urlopen(request, timeout=35) as response:
            payload = json.loads(response.read().decode("utf-8"))
            return payload["access_token"]
    except urllib.error.HTTPError as exc:
        error_body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"PayPal auth failed: {error_body}") from exc


def paystack_request(path, method="GET", payload=None):
    if not configured(PAYSTACK_SECRET_KEY):
        raise RuntimeError("Paystack secret key is not configured on the server.")

    data = None
    if payload is not None:
      data = json.dumps(payload).encode("utf-8")

    request = urllib.request.Request(
        f"https://api.paystack.co{path}",
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {PAYSTACK_SECRET_KEY}",
            "Content-Type": "application/json",
        },
    )

    try:
        with urllib.request.urlopen(request, timeout=35) as response:
            raw = response.read().decode("utf-8")
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as exc:
        error_body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Paystack request failed: {error_body}") from exc


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        try:
            if self.path == "/api/auth/email/start":
                data = read_json(self)
                name = (data.get("name") or "").strip()
                email = (data.get("email") or "").strip().lower()

                if not name or not email:
                    json_response(self, 400, {"ok": False, "error": "Name and email are required."})
                    return

                session_id = str(uuid.uuid4())
                otp = str(random.randint(100000, 999999))

                with connect_db() as conn:
                    conn.execute(
                        """
                        INSERT INTO auth_sessions (session_id, name, email, otp, created_at)
                        VALUES (?, ?, ?, ?, ?)
                        """,
                        (session_id, name, email, otp, time.strftime("%Y-%m-%d %H:%M:%S")),
                    )

                email_sent = send_email(
                    email,
                    f"Your {SITE_NAME} verification code",
                    f"Your one-time passcode is {otp}.\n\nUse this code to continue signing in to {SITE_NAME}.\n\n{SITE_URL}",
                )
                print(f"OTP for {email}: {otp}")
                json_response(
                    self,
                    200,
                    {
                        "ok": True,
                        "sessionId": session_id,
                        "demoOtp": "" if email_sent else otp,
                        "emailSent": email_sent,
                    },
                )
                return

            if self.path == "/api/auth/email/verify":
                data = read_json(self)
                session_id = data.get("sessionId")
                otp = data.get("otp")

                with connect_db() as conn:
                    row = conn.execute(
                        "SELECT * FROM auth_sessions WHERE session_id = ?",
                        (session_id,),
                    ).fetchone()

                    if not row or row["otp"] != otp:
                        json_response(self, 400, {"ok": False, "error": "That passcode does not match."})
                        return

                    conn.execute("UPDATE auth_sessions SET verified = 1 WHERE session_id = ?", (session_id,))

                json_response(self, 200, {"ok": True})
                return

            if self.path == "/api/auth/provider":
                data = read_json(self)
                provider = data.get("provider") or "Provider"
                user_id = str(uuid.uuid4())[:8]
                json_response(
                    self,
                    200,
                    {
                        "ok": True,
                        "user": {
                            "authProvider": provider,
                            "verified": True,
                            "name": f"{provider} student",
                            "email": f"student-{user_id}@example.com",
                        },
                    },
                )
                return

            if self.path == "/api/requests":
                data = read_json(self)
                name = data.get("name")
                email = data.get("email")

                if not name or not email:
                    json_response(self, 400, {"ok": False, "error": "Student name and email are required."})
                    return

                with connect_db() as conn:
                    cursor = conn.execute(
                        """
                        INSERT INTO tutoring_requests (
                            name, email, auth_provider, subject, day, time, message,
                            currency, payment_method, paypal_link, created_at
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            name,
                            email,
                            data.get("authProvider"),
                            data.get("subject"),
                            data.get("day"),
                            data.get("time"),
                            data.get("message"),
                            data.get("currency"),
                            data.get("paymentMethod"),
                            PAYPAL_LINK,
                            time.strftime("%Y-%m-%d %H:%M:%S"),
                        ),
                    )

                json_response(self, 200, {"ok": True, "requestId": cursor.lastrowid, "ownerEmail": OWNER_EMAIL})
                return

            if self.path == "/api/ai-analysis":
                data = read_json(self)
                results = data.get("results")

                if not isinstance(results, list) or not results:
                    json_response(self, 400, {"ok": False, "error": "Test results are required."})
                    return

                compact_results = []
                for result in results[:40]:
                    question = result.get("question", {})
                    compact_results.append(
                        {
                            "id": question.get("id"),
                            "section": question.get("section"),
                            "difficulty": question.get("difficulty"),
                            "skill": question.get("skill"),
                            "format": question.get("format"),
                            "studentAnswer": result.get("studentAnswer"),
                            "correctAnswer": question.get("answer"),
                            "correct": result.get("correct"),
                            "answeredAtSecond": result.get("answeredAtSecond"),
                        }
                    )

                html = openai_analysis(compact_results)
                json_response(self, 200, {"ok": True, "analysisHtml": html, "model": OPENAI_MODEL})
                return

            if self.path == "/api/ai-chat":
                data = read_json(self)
                question = (data.get("question") or "").strip()
                context = data.get("context") or {}

                if not question:
                    json_response(self, 400, {"ok": False, "error": "Question is required."})
                    return

                if not OPENAI_API_KEY:
                    json_response(self, 500, {"ok": False, "error": "OPENAI_API_KEY is not configured on the server."})
                    return

                body = json.dumps(
                    {
                        "model": OPENAI_MODEL,
                        "instructions": (
                            "You are a concise SAT tutor. Answer the student's question using the score-report context. "
                            "Give practical, encouraging advice. Mention premium tutoring only when it naturally helps."
                        ),
                        "input": json.dumps({"student_question": question, "score_context": context}),
                        "max_output_tokens": 450,
                        "temperature": 0.4,
                    }
                ).encode("utf-8")

                request = urllib.request.Request(
                    "https://api.openai.com/v1/responses",
                    data=body,
                    method="POST",
                    headers={
                        "Content-Type": "application/json",
                        "Authorization": f"Bearer {OPENAI_API_KEY}",
                    },
                )

                try:
                    with urllib.request.urlopen(request, timeout=35) as response:
                        payload = json.loads(response.read().decode("utf-8"))
                except urllib.error.HTTPError as exc:
                    error_body = exc.read().decode("utf-8", errors="replace")
                    raise RuntimeError(f"OpenAI request failed: {error_body}") from exc

                json_response(self, 200, {"ok": True, "answer": extract_response_text(payload), "model": OPENAI_MODEL})
                return

            if self.path == "/api/contact":
                data = read_json(self)
                name = (data.get("name") or "").strip()
                email = (data.get("email") or "").strip().lower()
                message = (data.get("message") or "").strip()

                if not name or not email or not message:
                    json_response(self, 400, {"ok": False, "error": "Name, email, and message are required."})
                    return

                with connect_db() as conn:
                    conn.execute(
                        """
                        INSERT INTO contact_messages (name, email, message, created_at)
                        VALUES (?, ?, ?, ?)
                        """,
                        (name, email, message, time.strftime("%Y-%m-%d %H:%M:%S")),
                    )

                print(f"Contact message from {name} <{email}>: {message}")
                send_email(
                    OWNER_EMAIL,
                    f"New {SITE_NAME} contact message from {name}",
                    f"Name: {name}\nEmail: {email}\n\n{message}",
                )
                json_response(self, 200, {"ok": True, "ownerEmail": OWNER_EMAIL})
                return

            if self.path == "/api/paypal/create-order":
                data = read_json(self)
                student_email = (data.get("studentEmail") or "").strip().lower()
                access_token = paypal_access_token()
                order = paypal_request(
                    "/v2/checkout/orders",
                    method="POST",
                    access_token=access_token,
                    payload={
                        "intent": "CAPTURE",
                        "purchase_units": [
                            {
                                "description": "Smashing SAT Premium Access",
                                "amount": {
                                    "currency_code": PREMIUM_CURRENCY,
                                    "value": PREMIUM_PRICE,
                                },
                            }
                        ],
                    },
                )

                order_id = order.get("id")
                if not order_id:
                    json_response(self, 500, {"ok": False, "error": "PayPal did not return an order ID."})
                    return

                with connect_db() as conn:
                    conn.execute(
                        """
                        INSERT INTO premium_payments (
                            order_id, student_email, amount, currency, status, created_at
                        )
                        VALUES (?, ?, ?, ?, ?, ?)
                        """,
                        (
                            order_id,
                            student_email,
                            PREMIUM_PRICE,
                            PREMIUM_CURRENCY,
                            order.get("status", "CREATED"),
                            time.strftime("%Y-%m-%d %H:%M:%S"),
                        ),
                    )

                json_response(self, 200, {"ok": True, "orderId": order_id})
                return

            if self.path == "/api/paypal/capture-order":
                data = read_json(self)
                order_id = data.get("orderId")

                if not order_id:
                    json_response(self, 400, {"ok": False, "error": "PayPal order ID is required."})
                    return

                access_token = paypal_access_token()
                capture = paypal_request(
                    f"/v2/checkout/orders/{order_id}/capture",
                    method="POST",
                    access_token=access_token,
                    payload={},
                )

                status = capture.get("status", "")
                capture_id = None
                payer_email = (capture.get("payer") or {}).get("email_address")
                purchase_units = capture.get("purchase_units") or []
                if purchase_units:
                    captures = ((purchase_units[0].get("payments") or {}).get("captures") or [])
                    if captures:
                        capture_id = captures[0].get("id")
                        status = captures[0].get("status", status)

                if status != "COMPLETED":
                    json_response(self, 400, {"ok": False, "error": f"Payment was not completed. Status: {status}"})
                    return

                with connect_db() as conn:
                    conn.execute(
                        """
                        UPDATE premium_payments
                        SET capture_id = ?, payer_email = ?, status = ?
                        WHERE order_id = ?
                        """,
                        (capture_id, payer_email, status, order_id),
                    )

                json_response(self, 200, {"ok": True, "premium": True, "captureId": capture_id})
                return

            if self.path == "/api/paystack/initialize":
                data = read_json(self)
                email = (data.get("email") or "").strip().lower()

                if not email:
                    json_response(self, 400, {"ok": False, "error": "Email is required for Paystack checkout."})
                    return

                reference = f"sat-premium-{uuid.uuid4().hex[:18]}"
                amount = paystack_amount_subunit()
                payload = {
                    "email": email,
                    "amount": amount,
                    "currency": PAYSTACK_CURRENCY,
                    "reference": reference,
                    "channels": ["card", "bank", "bank_transfer", "ussd", "mobile_money"],
                    "metadata": {
                        "business_id": PAYSTACK_BUSINESS_ID,
                        "product": "Smashing SAT Premium",
                    },
                }
                result = paystack_request("/transaction/initialize", method="POST", payload=payload)
                data = result.get("data") or {}

                if not result.get("status") or not data.get("authorization_url"):
                    json_response(self, 500, {"ok": False, "error": result.get("message", "Paystack initialize failed.")})
                    return

                with connect_db() as conn:
                    conn.execute(
                        """
                        INSERT INTO premium_payments (
                            order_id, student_email, amount, currency, status, created_at
                        )
                        VALUES (?, ?, ?, ?, ?, ?)
                        """,
                        (
                            reference,
                            email,
                            str(amount),
                            PAYSTACK_CURRENCY,
                            "PAYSTACK_INITIALIZED",
                            time.strftime("%Y-%m-%d %H:%M:%S"),
                        ),
                    )

                json_response(
                    self,
                    200,
                    {
                        "ok": True,
                        "authorizationUrl": data["authorization_url"],
                        "reference": reference,
                        "accessCode": data.get("access_code"),
                    },
                )
                return

            if self.path == "/api/paystack/verify":
                data = read_json(self)
                reference = data.get("reference")

                if not reference:
                    json_response(self, 400, {"ok": False, "error": "Paystack reference is required."})
                    return

                result = paystack_request(f"/transaction/verify/{reference}")
                payment_data = result.get("data") or {}
                status = payment_data.get("status")

                if status != "success":
                    json_response(self, 400, {"ok": False, "error": f"Payment not successful. Status: {status}"})
                    return

                with connect_db() as conn:
                    conn.execute(
                        """
                        UPDATE premium_payments
                        SET capture_id = ?, payer_email = ?, status = ?
                        WHERE order_id = ?
                        """,
                        (
                            str(payment_data.get("id") or ""),
                            (payment_data.get("customer") or {}).get("email"),
                            "PAYSTACK_SUCCESS",
                            reference,
                        ),
                    )

                json_response(self, 200, {"ok": True, "premium": True, "reference": reference})
                return

            json_response(self, 404, {"ok": False, "error": "API route not found."})
        except Exception as exc:
            json_response(self, 500, {"ok": False, "error": str(exc)})

    def do_GET(self):
        if self.path == "/api/paypal/config":
            json_response(
                self,
                200,
                {
                    "ok": True,
                    "clientId": PAYPAL_CLIENT_ID,
                    "currency": PREMIUM_CURRENCY,
                    "price": PREMIUM_PRICE,
                    "environment": PAYPAL_ENV,
                    "configured": configured(PAYPAL_CLIENT_ID) and configured(PAYPAL_CLIENT_SECRET),
                },
            )
            return

        if self.path == "/api/paystack/config":
            amount = paystack_amount_subunit()
            json_response(
                self,
                200,
                {
                    "ok": True,
                    "businessId": PAYSTACK_BUSINESS_ID,
                    "publicKey": PAYSTACK_PUBLIC_KEY,
                    "currency": PAYSTACK_CURRENCY,
                    "amount": amount,
                    "displayAmount": paystack_display_amount(),
                    "premiumUsdPrice": PREMIUM_USD_PRICE,
                    "usdToNgnRate": USD_TO_NGN_RATE,
                    "pricingSource": paystack_pricing_source(),
                    "configured": configured(PAYSTACK_PUBLIC_KEY) and configured(PAYSTACK_SECRET_KEY),
                },
            )
            return

        if self.path == "/api/admin/requests":
            password = self.headers.get("X-Admin-Password", "")

            if password != ADMIN_PASSWORD:
                json_response(self, 401, {"ok": False, "error": "Admin password required."})
                return

            with connect_db() as conn:
                rows = conn.execute(
                    "SELECT * FROM tutoring_requests ORDER BY id DESC"
                ).fetchall()

            json_response(self, 200, {"ok": True, "requests": [public_request(row) for row in rows]})
            return

        if self.path == "/api/admin/contacts":
            password = self.headers.get("X-Admin-Password", "")

            if password != ADMIN_PASSWORD:
                json_response(self, 401, {"ok": False, "error": "Admin password required."})
                return

            with connect_db() as conn:
                rows = conn.execute(
                    "SELECT * FROM contact_messages ORDER BY id DESC"
                ).fetchall()

            json_response(self, 200, {"ok": True, "contacts": [public_contact(row) for row in rows]})
            return

        if self.path == "/api/admin/payments":
            password = self.headers.get("X-Admin-Password", "")

            if password != ADMIN_PASSWORD:
                json_response(self, 401, {"ok": False, "error": "Admin password required."})
                return

            with connect_db() as conn:
                rows = conn.execute(
                    "SELECT * FROM premium_payments ORDER BY id DESC"
                ).fetchall()

            json_response(self, 200, {"ok": True, "payments": [public_payment(row) for row in rows]})
            return

        if self.path == "/":
            self.path = "/index.html"

        return super().do_GET()


if __name__ == "__main__":
    init_db()
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer(("0.0.0.0", port), AppHandler)
    print(f"Smashing SAT running at http://localhost:{port}")
    print(f"Admin password: {ADMIN_PASSWORD}")
    server.serve_forever()
