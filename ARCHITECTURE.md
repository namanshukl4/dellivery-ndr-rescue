# Dellivery NDR Rescue architecture

## System overview

```mermaid
flowchart LR
  TMS["Dellivery TMS sandbox"] -->|"Paginated NDR polling"| W["Workflow orchestrator"]
  TMS -->|"Authenticated webhook: AWB"| H["Webhook endpoint"]
  H -->|"Fetch NDR by AWB"| W
  W --> A["Local conversation agent"]
  A <-->|"Messages and confirmation"| C["WhatsApp-style web chat"]
  W <-->|"Conversation state and timeline"| DB[("SQLite")]
  W -->|"Validate pincode"| TMS
  W -->|"Persist write intent"| DB
  DB -->|"Pending intents"| R["Write and retry worker"]
  R -->|"Idempotency key"| TMS
  R -->|"Result and confirmation"| DB
  O["Operations console"] <-->|"Token-protected API"| W
```

The Node.js service serves the customer chat and operations console. SQLite holds the conversation state, messages, timeline and pending TMS writes. The TMS remains the source of shipment state. The web chat simulates the customer channel for this pilot.

## Request and conversation flow

1. The poller reads open NDR pages every five minutes. An optional webhook accepts an AWB with `X-Webhook-Secret` and fetches the NDR from the configured TMS. The store deduplicates by tenant and NDR ID.
2. The agent opens a reason-specific conversation. Local language detection and intent rules support English, Hindi, Hinglish and Tamil. The agent collects a delivery slot, corrected address and landmark, prepaid consent or a return decision.
3. The workflow checks six-digit pincodes against the TMS and asks the customer to confirm a proposed action. Invalid or incomplete information stays in the conversation. A confirmed action is stored as a write intent before the TMS call.
4. The worker applies the intent and records the result. A customer gets the final confirmation after the TMS accepts the write. A single reminder is added after 30 minutes of silence, with escalation to the desk after another 30 minutes.
5. Operators can filter conversations, inspect the timeline, take over and apply validated actions. STOP suppresses further contact for that customer and queues an opt-out write.

## Reliability and safety

- The TMS client uses a per-key sliding rate limit of 28 requests per minute, reserving capacity for foreground work during polling. It retries network failures, HTTP 429 and server errors with backoff and jitter, honoring `Retry-After` when present.
- Each write intent has a stable idempotency key. If a write succeeds but its response is lost, retries reuse that key. Pending intents are retried by the maintenance job, and permanent rejections are recorded for review. Durable recovery depends on retaining the SQLite database.
- The agent uses local rules and templates. Customer text is not sent to an external model. Timeline entries contain event labels and action names rather than message content. The database still contains conversation text and TMS credentials, so restrict access and protect storage.
- The agent does not promise refunds or discounts. The operations API requires a bearer token when `OPS_TOKEN` is set. Customer chat links use unguessable IDs and should be treated as private.

## Data model

| Table | Purpose and key relationships |
| --- | --- |
| `tenants` | Stores the TMS API key under a hash-derived tenant ID. |
| `conversations` | One row per tenant and NDR ID. Holds AWB, brand, reason, state, status, takeover and timestamps. The tenant and NDR pair is unique. |
| `messages` | Ordered customer, agent and operator messages linked to a conversation. |
| `timeline` | Timestamped event labels and action details linked to a conversation. |
| `intents` | Pending, completed or failed TMS writes with payload, retry time and stable idempotency key. A conversation and action pair is unique. |
| `optouts` | Tenant and hashed customer identifier used to suppress further contact. |

## Design trade-offs

- Local intent rules make the pilot predictable and keep customer text out of external model prompts. Unrecognized phrasing can require human takeover. Broader language coverage needs more evaluation.
- SQLite keeps state and write intents in one transaction without a separate service. The current rate gate and conversation locks are process-local, so a multi-instance deployment needs shared coordination and a shared durable store.
- Polling recovers missed webhooks at the cost of TMS requests. The rate gate reserves capacity for foreground requests, and the webhook path can reduce contact delay.
- A stable idempotency key prevents duplicate writes when a response is lost, provided the TMS honors that key. A lost local database also loses pending intents and conversation history.

## Metrics and boundaries

The console reports contacts, replies, confirmed rescue actions, resolution time and estimated cost per rescue. Potential freight avoided uses the brief's ₹150–₹200 per RTO and assumes each confirmed rescue action prevents a return. A scheduled re-attempt or pending prepaid change does not establish successful delivery. Actual savings and RTO reduction require final TMS outcomes and a comparable baseline.

The pilot includes sandbox TMS integration and a web chat. Production WhatsApp delivery, payment processing and courier dispatch are outside scope. Before production use, add durable storage, stronger operator identity and access controls, secret management, monitoring and channel delivery integration. Disable `ENABLE_EVAL` outside the evaluation environment.

## Configuration

`TMS_API_KEY` enables polling and webhook processing. `WEBHOOK_SECRET` enables authenticated webhooks. `OPS_TOKEN` protects the desk. `DB_PATH` selects the SQLite file. `BRAND_CONFIG_PATH` can point to JSON keyed by brand with `tone`, `languages` and `allowedActions` settings. `ENABLE_EVAL=true` enables the requested evaluation endpoints.
