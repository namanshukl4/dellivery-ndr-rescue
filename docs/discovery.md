# Dellivery NDR rescue discovery

## Users and current process

Ritu Malhotra owns last-mile outcomes. Fatima’s 40-person Gurugram desk calls customers from a spreadsheet after an NDR. The desk reaches roughly 35%, often after the courier has marked a return. Karan’s TMS owns shipment state and the courier’s next run. Customers need a short conversation in English, Hinglish, Hindi or Tamil. Brands bear ₹150–200 in two-way freight for each RTO.

The brief reports 18% first-attempt COD failure. The separate pilot-brand RTO baseline is 31%. Establish the denominator and cohort before comparing these figures.

## Pilot workflow

1. Poll open NDR pages and accept authenticated webhook notifications. Deduplicate by tenant and NDR ID.
2. Start a reason-specific chat. Collect a slot, corrected address and landmark, or consent to prepaid. Verify pincodes through the TMS. Confirm the proposed change before writing.
3. Persist the write intent and reuse its idempotency key on retries. The TMS sends payment links for prepaid changes. A confirmed refusal becomes RTO. STOP suppresses further contact and queues opt-out.
4. Send one reminder after 30 minutes without a reply. Escalate after another 30 minutes. The desk can take over, reply and apply a confirmed action.

## Measures

For the four-week pilot, target RTO below 24% of pilot shipments, re-attempt success above 70% of completed re-attempts, and median NDR resolution under two hours. Aim to contact every eligible NDR within 30 minutes of failure. Measure contact latency from attempted_at, excluding opted-out customers and reporting exclusions.

The console reports contacted, resolved, confirmed rescue actions, their share of contacts, median time from contact to confirmed write, and estimated cost per rescue. A confirmed action is a leading indicator. Join final TMS delivery and RTO outcomes to measure actual rescue and re-attempt success. Compare against a matched baseline by brand and reason. Finance should validate contact and write unit costs.

The impact panel also reports the share of timestamped NDRs contacted within 30 minutes, customer reply rate and language mix. Potential freight avoided applies the brief's ₹150–200 range to confirmed rescue actions. This is a scenario estimate that assumes each action prevents an RTO. It does not measure realized savings. Prepaid requests may still await payment.

## Scope and risks

The five-day build covers the sandbox, local WhatsApp-style channel, desk console and audit trail. Production WhatsApp delivery, courier dispatch, payment processing and voice calls remain outside the pilot. No refunds, discounts or free-delivery promises are permitted.

The TMS has a 30-request/minute/key limit, flaky responses and unreliable webhooks. Polling and durable idempotent writes reduce missed events and duplicate bookings. An ambiguous write can remain pending until the TMS recovers. Incorrect language detection and incomplete addresses go to the desk. Protect the local database and restrict access to customer chats. Never send customer details to an external model.
