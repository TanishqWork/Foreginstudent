import assert from 'node:assert/strict'
import test from 'node:test'
import { createHumanReviewCheckout, getHumanReviews, HumanReviewError } from '../src/features/human-review/api.ts'

const details = { full_name: 'Priya Sharma', target_program: 'MSc Data Science', application_deadline: '2027-01-15' }
const item = {
  request_id: '0b6f6a52-6a0e-4f3b-9d8a-2f5e7b0c1a11', reference: '7C1E9A02', status: 'paid', details, email: 'priya@example.com',
  amount_cents: 24900, currency: 'USD', submitted_at: '2026-11-26T14:01:00Z',
  paid_at: '2026-11-26T14:03:00Z', confirmation_sent_at: '2026-11-26T14:03:05Z',
}

test('human review list is read from the signed-in session', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/payments/human-review')
    assert.equal(options.credentials, 'include')
    assert.equal(options.cache, 'no-store')
    return Response.json({ price_cents: 24900, items: [item] })
  })
  assert.deepEqual(await getHumanReviews(), { price_cents: 24900, items: [item] })
})

test('human review list rejects malformed rows', async (t) => {
  for (const bad of [
    { ...item, status: 'pending' },
    { ...item, amount_cents: -1 },
    { ...item, submitted_at: 'yesterday' },
    { ...item, details: { ...details, application_deadline: '15/01/2027' } },
    { ...item, details: { ...details, application_deadline: null } },
    { ...item, email: null },
  ]) {
    t.mock.method(globalThis, 'fetch', async () => Response.json({ price_cents: 24900, items: [bad] }))
    await assert.rejects(getHumanReviews(), HumanReviewError)
    t.mock.restoreAll()
  }
})

test('checkout posts the request id and details and only accepts Stripe links', async (t) => {
  let sent
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, '/api/payments/human-review/checkout')
    assert.equal(options.method, 'POST')
    sent = JSON.parse(options.body)
    return Response.json({ url: 'https://checkout.stripe.com/c/pay/cs_test_1' })
  })
  assert.equal(await createHumanReviewCheckout('req-1', details), 'https://checkout.stripe.com/c/pay/cs_test_1')
  assert.deepEqual(sent, { request_id: 'req-1', details })

  t.mock.restoreAll()
  t.mock.method(globalThis, 'fetch', async () => Response.json({ url: 'https://evil.example/pay' }))
  await assert.rejects(createHumanReviewCheckout('req-1', details), /Checkout could not be opened/)
})

test('checkout explains paid and unavailable errors', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ detail: 'x' }, { status: 409 }))
  await assert.rejects(createHumanReviewCheckout('req-1', details), (error) => error.status === 409 && /already paid/.test(error.message))
  t.mock.restoreAll()
  t.mock.method(globalThis, 'fetch', async () => Response.json({ detail: 'x' }, { status: 503 }))
  await assert.rejects(createHumanReviewCheckout('req-1', details), /not available right now/)
})
