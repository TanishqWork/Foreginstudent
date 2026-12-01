from datetime import date

from depth.services.human_review_emails import owner_email, student_email


def order(**details):
    return {
        "order_id": "4f9a2c71-0000-4000-8000-000000000000",
        "account_email": "amara@example.com",
        "details": {
            "full_name": "Amara Osei", "target_program": "MPH, Johns Hopkins", "application_deadline": "2027-01-15",
            **details,
        },
        "payment": {"amount_cents": 24900, "paid_at": "2026-11-30T14:22:00+00:00", "checkout_session_id": "cs_test_1"},
    }


def test_student_email_is_warm_branded_and_complete():
    mail = student_email(order(), frontend_url="https://app.example.test/", reply_address="reviews@example.com")
    assert mail.subject == "You're all set, Amara. Dr Banda will be in touch"
    for text in ("Thank you, Amara. Dr Banda will be in touch.", "15 January 2027", "$249.00 USD", "4F9A2C71",
                 "https://app.example.test/dashboard/human-review"):
        assert text in mail.text
    html = mail.html
    assert html.startswith("<!doctype html>") and 'lang="en"' in html
    assert "statement studio" in html and "Dr Banda will be in touch." in html
    assert 'href="https://app.example.test/dashboard/human-review"' in html
    assert "mailto:reviews@example.com" in html
    assert html.count("<img ") == 1
    assert 'src="https://statementstudio.vercel.app/assets/open-margin-blue-cropped.png"' in html
    assert "<script" not in html.lower()


def test_owner_email_shows_details_countdown_and_reply_link():
    mail = owner_email(order(), today=date(2026, 11, 30))
    assert mail.subject == "New paid review: Amara Osei · MPH, Johns Hopkins"
    assert "Deadline: 15 January 2027 (46 days away)" in mail.text
    assert "Stripe Checkout Session: cs_test_1" in mail.text
    assert "46 days away" in mail.html and "30 Nov 2026, 14:22 UTC" in mail.html
    assert 'href="mailto:amara@example.com?subject=Your%20Statement%20Studio%20human%20review"' in mail.html
    assert "Reply to Amara" in mail.html


def test_countdown_wording_at_the_edges():
    assert "Due today" in owner_email(order(application_deadline="2026-11-30"), today=date(2026, 11, 30)).html
    assert "1 day away" in owner_email(order(application_deadline="2026-12-01"), today=date(2026, 11, 30)).html
    assert "Deadline has passed" in owner_email(order(application_deadline="2026-11-01"), today=date(2026, 11, 30)).html


def test_student_supplied_text_is_escaped_in_html():
    hostile = '<script>alert(1)</script><a href="https://evil.test">x</a>'
    data = order(full_name=hostile, target_program='"><img src=x onerror=alert(1)>')
    for mail in (owner_email(data, today=date(2026, 11, 30)),
                 student_email(data, frontend_url="https://app.example.test", reply_address="reviews@example.com")):
        assert "<script>" not in mail.html and '<img src=x' not in mail.html
        assert mail.html.count("<img ") == 1 and 'href="https://evil.test"' not in mail.html
        assert "&lt;script&gt;" in mail.html


def test_long_values_are_clipped_in_subjects():
    data = order(full_name="A" * 200, target_program="B" * 200)
    assert len(owner_email(data, today=date(2026, 11, 30)).subject) <= 140
    assert len(student_email(data, frontend_url="https://x.test", reply_address="r@x.test").subject) < 90
