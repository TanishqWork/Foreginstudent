"""The two human review emails, each as (subject, plain text, HTML).

The HTML follows the site's look (canvas, navy, indigo accent, Georgia headings, the lowercase
wordmark) using tables and inline styles, which is what mail clients render reliably. It has no
trackers or shortened links and only one image, the hosted logo, and a full plain-text alternative, which keeps spam scores low.
Every student-supplied value is HTML-escaped; the subject is a header, which EmailMessage guards.
"""
from dataclasses import dataclass
from datetime import date, datetime
from html import escape
from typing import Any
from urllib.parse import quote

SANS = "system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
SERIF = "Georgia,'Times New Roman',serif"
MONO = "ui-monospace,Menlo,Consolas,monospace"
INK, NAVY, ACCENT, SLATE, MUTED = "#191a20", "#11131b", "#5758e8", "#565a68", "#5f6372"
CANVAS, SUBTLE, PARCHMENT, LINE = "#f6f5f1", "#fafafd", "#ebeafd", "rgba(17,19,27,0.08)"
POSITIVE, MINT, DANGER = "#197360", "#bfead9", "#87384d"
URGENT_DAYS = 30
# PNG, not the SVG: Gmail and Outlook do not display SVG images.
LOGO_URL = "https://statementstudio.vercel.app/assets/open-margin-blue-cropped.png"


@dataclass(frozen=True)
class Email:
    subject: str
    text: str
    html: str


def _money(cents: int | None) -> str:
    return f"${(cents or 0) / 100:,.2f} USD"


def reference(order_id: str) -> str:
    return order_id.replace("-", "")[:8].upper()


def _deadline(value: str) -> tuple[str, str, date | None]:
    """(long form, short form, parsed date) for an ISO date; unparseable input is shown as typed."""
    try:
        parsed = date.fromisoformat(value)
    except (TypeError, ValueError):
        return value or "", value or "", None
    return f"{parsed.day} {parsed:%B %Y}", f"{parsed.day} {parsed:%b %Y}", parsed


def _countdown(deadline: date | None, today: date) -> tuple[str, str]:
    if deadline is None:
        return "", MUTED
    days = (deadline - today).days
    if days < 0:
        return "Deadline has passed", DANGER
    label = "Due today" if days == 0 else "1 day away" if days == 1 else f"{days} days away"
    return label, DANGER if days <= URGENT_DAYS else POSITIVE


def _paid_at(value: str | None) -> str:
    try:
        moment = datetime.fromisoformat(value or "")
    except ValueError:
        return value or ""
    return f"{moment.day} {moment:%b %Y, %H:%M} UTC"


def _first_name(full_name: str) -> str:
    parts = full_name.split()
    return parts[0] if parts else "there"


def _clip(text: str, limit: int) -> str:
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


# ---- shared HTML pieces -------------------------------------------------------------------

def _rows(pairs: list[tuple[str, str]], *, pad: str) -> str:
    """Label/value rows. Values are already-escaped HTML."""
    out = []
    for index, (label, value) in enumerate(pairs):
        border = "" if index == 0 else f"border-top:1px solid {LINE};"
        out.append(
            f'<tr><td style="padding:{pad};{border}color:{MUTED};">{escape(label)}</td>'
            f'<td align="right" style="padding:{pad};{border}color:{INK};font-weight:600;">{value}</td></tr>'
        )
    return "".join(out)


def _button(href: str, label: str, background: str) -> str:
    return (
        f'<a href="{escape(href, quote=True)}" style="display:inline-block;background:{background};color:#ffffff;'
        f'text-decoration:none;font-family:{SANS};font-size:15px;font-weight:700;padding:14px 28px;'
        f'border-radius:14px;">{escape(label)}</a>'
    )


def _eyebrow(text: str, color: str = MUTED) -> str:
    return (f'<div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;'
            f'color:{color};">{escape(text)}</div>')


def _document(title: str, preheader: str, card: str, footer: str) -> str:
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>{escape(title)}</title>
</head>
<body style="margin:0;padding:0;background:{CANVAS};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:{CANVAS};">{escape(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{CANVAS};">
<tr><td align="center" style="padding:36px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;">
<tr><td align="center" style="padding:0 0 22px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td valign="middle" style="padding-right:10px;"><img src="{LOGO_URL}" width="36" height="36" alt="Statement Studio" style="display:block;border:0;outline:none;width:36px;height:36px;"></td><td valign="middle" style="font-family:{SANS};font-size:22px;font-weight:800;letter-spacing:-0.03em;color:{NAVY};">statement studio</td></tr></table></td></tr>
<tr><td style="background:#ffffff;border-radius:20px;overflow:hidden;">
{card}
</td></tr>
<tr><td align="center" style="padding:24px 16px 0;font-family:{SANS};font-size:12px;line-height:1.6;color:{MUTED};">{footer}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
"""


# ---- student acknowledgement --------------------------------------------------------------

_STEPS = (
    ("Dr Banda reads your details", "Your program and deadline help shape a review built around your goals."),
    ("You'll hear from us personally",
     "Dr Banda's team will email you at this address with next steps and how to share your statement."),
    ("Your detailed review", "Strategic, structural and line-level feedback, so your statement shows who you are."),
)


def student_email(data: dict[str, Any], *, frontend_url: str, reply_address: str) -> Email:
    details = data["details"]
    payment = data.get("payment") or {}
    name = details.get("full_name", "")
    first = _first_name(name)
    program = details.get("target_program", "")
    deadline_long, _, _ = _deadline(details.get("application_deadline", ""))
    amount = _money(payment.get("amount_cents"))
    ref = reference(data.get("order_id", ""))
    dashboard = f"{frontend_url.rstrip('/')}/dashboard/human-review"

    subject = f"You're all set, {_clip(first, 40)}. Dr Banda will be in touch"
    text = "\n".join([
        f"Thank you, {first}. Dr Banda will be in touch.",
        "",
        "Your human review is confirmed. You've taken a real step toward a stronger application,",
        "and we're excited to work on it with you.",
        "",
        "What happens next",
        *[f"{i}. {title}: {body}" for i, (title, body) in enumerate(_STEPS, 1)],
        "",
        "Your request",
        f"- Name: {name}",
        f"- Email: {data.get('account_email', '')}",
        f"- Program: {program}",
        f"- Deadline: {deadline_long}",
        f"- Paid: {amount}",
        f"- Reference: {ref}",
        "",
        f"View your request: {dashboard}",
        "",
        "Questions in the meantime? Just reply to this email. It comes straight to our review team.",
        "",
        "Statement Studio · Human review with Dr Banda Khalifa",
    ])

    steps = "".join(
        f'<tr><td width="44" valign="top" style="padding:0 0 18px;">'
        f'<div style="width:32px;height:32px;border-radius:999px;background:{PARCHMENT};color:{ACCENT};'
        f'font-weight:800;font-size:14px;line-height:32px;text-align:center;">{i}</div></td>'
        f'<td valign="top" style="padding:4px 0 18px;font-size:15px;line-height:1.6;color:{SLATE};">'
        f'<b style="color:{INK};">{escape(title)}</b><br>{escape(body)}</td></tr>'
        for i, (title, body) in enumerate(_STEPS, 1)
    )
    summary = _rows([
        ("Name", escape(name)),
        ("Program", escape(program)),
        ("Deadline", escape(deadline_long)),
        ("Paid", escape(amount)),
        ("Reference", f'<span style="font-family:{MONO};letter-spacing:0.04em;">{escape(ref)}</span>'),
    ], pad="9px 20px")
    card = f"""<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td align="center" style="background:{NAVY};padding:44px 36px 40px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="background:{MINT};border-radius:999px;padding:7px 16px;font-family:{SANS};font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:{POSITIVE};">&#10003;&nbsp; Payment received</td></tr></table>
<h1 style="margin:22px 0 12px;font-family:{SERIF};font-size:32px;line-height:1.2;font-weight:400;color:#ffffff;">Thank you, {escape(first)}.<br>Dr Banda will be in touch.</h1>
<p style="margin:0 auto;max-width:440px;font-family:{SANS};font-size:16px;line-height:1.65;color:#b8c0ff;">Your human review is confirmed. You've taken a real step toward a stronger application, and we're excited to work on it with you.</p>
</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-family:{SANS};">
<tr><td style="padding:36px 40px 8px;">
<p style="margin:0 0 18px;text-align:center;font-family:{SERIF};font-size:21px;color:{INK};">What happens next</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">{steps}</table>
</td></tr>
<tr><td style="padding:8px 40px 8px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:{SUBTLE};border:1px solid rgba(17,19,27,0.12);border-radius:16px;font-family:{SANS};font-size:14px;">
<tr><td colspan="2" align="center" style="padding:16px 20px 6px;">{_eyebrow("Your request")}</td></tr>
{summary}
<tr><td colspan="2" style="padding:0 0 8px;"></td></tr>
</table>
</td></tr>
<tr><td align="center" style="padding:28px 40px 12px;">{_button(dashboard, "View your request", ACCENT)}</td></tr>
<tr><td align="center" style="padding:6px 40px 36px;font-size:14px;line-height:1.6;color:{SLATE};">Questions in the meantime? Just reply to this email.<br>It comes straight to our review team.</td></tr>
</table>"""
    footer = (f'Statement Studio · Human review with Dr Banda Khalifa<br>'
              f'<a href="mailto:{escape(reply_address, quote=True)}" style="color:{ACCENT};text-decoration:none;">'
              f'{escape(reply_address)}</a>')
    preheader = f"Your human review is confirmed. Here is what happens next. Reference {ref}."
    return Email(subject, text, _document(subject, preheader, card, footer))


# ---- owner notification -------------------------------------------------------------------

def owner_email(data: dict[str, Any], *, today: date) -> Email:
    details = data["details"]
    payment = data.get("payment") or {}
    name = details.get("full_name", "")
    student = data.get("account_email", "")
    program = details.get("target_program", "")
    deadline_long, deadline_short, deadline = _deadline(details.get("application_deadline", ""))
    countdown, countdown_color = _countdown(deadline, today)
    amount = _money(payment.get("amount_cents"))
    paid_at = _paid_at(payment.get("paid_at"))
    ref = reference(data.get("order_id", ""))
    session = payment.get("checkout_session_id", "")
    reply_href = f"mailto:{student}?subject={quote('Your Statement Studio human review')}"

    subject = f"New paid review: {_clip(name, 60)} · {_clip(program, 60)}"
    text = "\n".join([
        "A new human review has been paid.",
        "",
        f"Name: {name}",
        f"Email: {student}",
        f"Program applying to: {program}",
        f"Deadline: {deadline_long}" + (f" ({countdown})" if countdown else ""),
        "",
        f"Amount: {amount}",
        f"Paid at: {paid_at}",
        f"Reference: {ref}",
        f"Stripe Checkout Session: {session}",
        "",
        "Reply to this email to contact the student.",
    ])

    details_rows = _rows([
        ("Full name", escape(name)),
        ("Email", f'<a href="{escape(reply_href, quote=True)}" style="color:{ACCENT};text-decoration:none;">'
                  f'{escape(student)}</a>'),
        ("Program", escape(program)),
        ("Deadline", escape(deadline_long)),
        ("Paid at", escape(paid_at)),
        ("Reference", f'<span style="font-family:{MONO};letter-spacing:0.04em;">{escape(ref)}</span>'),
    ], pad="10px 0")
    figure = (f'margin-top:6px;font-family:{SERIF};font-size:22px;color:{INK};')
    countdown_html = (f'<div style="margin-top:4px;font-size:13px;font-weight:600;color:{countdown_color};">'
                      f'{escape(countdown)}</div>' if countdown else "")
    card = f"""<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td align="center" style="background:{ACCENT};padding:38px 36px 34px;font-family:{SANS};">
<p style="margin:0 0 10px;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#dfe3ff;">New human review · Paid</p>
<h1 style="margin:0 0 8px;font-family:{SERIF};font-size:32px;line-height:1.2;font-weight:400;color:#ffffff;">{escape(name)}</h1>
<p style="margin:0;font-size:16px;color:{PARCHMENT};">{escape(program)}</p>
</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-family:{SANS};">
<tr>
<td width="50%" align="center" style="padding:26px 12px 22px;border-bottom:1px solid {LINE};border-right:1px solid {LINE};">{_eyebrow("Deadline")}<div style="{figure}">{escape(deadline_short)}</div>{countdown_html}</td>
<td width="50%" align="center" style="padding:26px 12px 22px;border-bottom:1px solid {LINE};">{_eyebrow("Amount")}<div style="{figure}">{escape(amount.removesuffix(" USD"))}</div><div style="margin-top:4px;font-size:13px;font-weight:600;color:{POSITIVE};">&#10003; Paid via Stripe</div></td>
</tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-family:{SANS};">
<tr><td style="padding:26px 40px 4px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="font-family:{SANS};font-size:14px;">
<tr><td colspan="2" align="center" style="padding:0 0 12px;">{_eyebrow("Student details")}</td></tr>
{details_rows}
</table>
</td></tr>
<tr><td align="center" style="padding:28px 40px 10px;">{_button(reply_href, f"Reply to {_clip(_first_name(name), 40)}", NAVY)}</td></tr>
<tr><td align="center" style="padding:6px 40px 32px;font-size:13px;line-height:1.6;color:{MUTED};">Replying to this email goes straight to the student.<br>Stripe session: <span style="font-family:{MONO};">{escape(session)}</span></td></tr>
</table>"""
    footer = "Sent by Statement Studio when a human review payment completes."
    preheader = f"{name} · {program} · deadline {deadline_short}"
    return Email(subject, text, _document(subject, preheader, card, footer))
