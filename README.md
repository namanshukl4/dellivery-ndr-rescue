# Dellivery NDR Rescue

A single-process Node.js 24 pilot with a WhatsApp-style customer chat, multilingual conversation agent, durable TMS write-back and a live operations desk.

## Run locally

1. Install Node.js 24 or later.
2. Create a sandbox tenant with `POST /v1/sandbox/tenants` on the [TMS](https://d2fx6o52qv8n2b.cloudfront.net/). Set its key in `TMS_API_KEY`.
3. Run `npm start` and open [the desk](http://127.0.0.1:3000/).
4. Polling starts immediately. Select a shipment and use **Customer chat** to open its local customer channel. Use **Take over** to reply or apply a transport action.

No package installation is needed. The app uses built-in SQLite, which Node 24 marks experimental. In development only, an ignored `.sandbox-secret.json` containing the tenant response can supply the key.

## Configuration

| Variable | Purpose |
| --- | --- |
| `TMS_API_KEY` | Tenant bearer key for polling and webhook reconciliation |
| `PORT`, `HOST` | Listen address, defaults to 3000 and 127.0.0.1 |
| `DB_PATH` | SQLite path, defaults to `data/rescue.sqlite` |
| `NODE_ENV=production` | Requires an operations token |
| `OPS_TOKEN` | Bearer token for desk APIs |
| `WEBHOOK_SECRET` | Enables webhook endpoint with matching `X-Webhook-Secret` header |
| `ENABLE_EVAL=true` | Enables the two exact evaluation hooks |
| `BRAND_CONFIG_PATH` | Optional JSON brand configuration file |
| `CONTACT_COST_INR`, `WRITE_COST_INR` | Estimated unit costs, defaults to ₹1 and ₹2 |

Example brand configuration

```json
{
  "Wakefit": {
    "language": "hinglish",
    "languages": ["en", "hi", "hinglish", "ta"],
    "tone": "formal",
    "allowedActions": ["reattempt", "address_update", "prepaid", "rto"]
  }
}
```

Supported language codes are `en`, `hi`, `hinglish` and `ta`. The customer’s preferred language takes precedence over the brand default. The agent detects script and common Roman Hindi in replies.

## API and workflow

The app polls the TMS every five minutes, follows `next_page` and uses a per-key sliding rate gate capped at 28 requests/minute. Transient errors and 429 responses receive bounded backoff with Retry-After support. A write intent is stored before the request, and its stable key survives retries and restarts. Pending writes are retried by the maintenance job. Permanent rejections go to the desk.

The webhook route is `POST /api/webhooks/ndr` with `{"awb":"…"}`. It re-reads the NDR using the configured tenant. Polling remains active to cover dropped notifications.

The evaluation routes are available only with `ENABLE_EVAL=true`.

- `POST /api/eval/conversations` accepts `{"awb","tms_api_key"}` and returns `{"conversation_id","messages":[{"text"}]}`.
- `POST /api/eval/conversations/{id}/messages` accepts `{"text"}` and returns `{"messages":[{"text"}]}` after processing and any immediate write-back attempt.

The customer channel is a local web simulation. A production messaging provider would deliver the stored outbound messages and authenticate inbound callbacks. The local agent uses deterministic multilingual intent extraction and confirmation, with no external LLM calls.

## Verification

`npm test` runs unit and HTTP tests, including a lost successful write response, rate limiting, pagination, language handling, opt-out, takeover and reminders.

Download and extract the [pilot pack](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797841775583-dellivery_pack_v1.1.zip) into `pilot/`, then run `npm run eval`. An alternate JSONL path can be passed after `--`. The harness reports action and field accuracy on all 300 samples using a fixed Wednesday for date interpretation. It evaluates the local parser with syntactic pincode validation. Live serviceability is covered by the workflow.

`npm run smoke` creates and resolves one fresh sandbox shipment using the configured key, then reads its TMS status. It changes only that new sandbox shipment.

## Deployment

Run one instance with a persistent, access-controlled volume for `DB_PATH`. Set `NODE_ENV=production`, a strong `OPS_TOKEN`, `TMS_API_KEY`, and `HOST=0.0.0.0` behind TLS. Enable eval only on a dedicated test deployment. The included Dockerfile runs as a non-root user.

The database contains customer chat content, address proposals and tenant credentials. Restrict and encrypt the volume, manage backups and retention, and keep access tokens in a secret manager. Timeline entries contain only event labels and action names. No request bodies or customer PII are logged. Chat links are unguessable capability URLs and should be treated as confidential. Production delivery needs authenticated customer sessions, a real messaging adapter and a shared durable rate limiter if scaled beyond one process.

## Metrics

Rescue rate counts confirmed re-attempt, address or prepaid actions divided by contacted conversations. It is a leading indicator, not proof of delivery. Cost per rescue uses configured unit costs. Actual RTO and re-attempt success require later TMS delivery outcomes. See [discovery](docs/discovery.md) for pilot targets.
