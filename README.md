# Dellivery NDR Rescue

A delivery recovery desk that handles failed-delivery conversations in English, Hindi, Hinglish and Tamil. Customers confirm a new slot, address correction, prepaid request or return, and the workflow records the outcome in the TMS.

**Live demo:** [Open Dellivery NDR Rescue](https://dellivery-ndr-rescue-ejzm.onrender.com)

Enter the OPS token supplied privately with the submission when prompted. No customer account or password is required. Select a shipment, open its customer chat and use **Take over** in the desk to test operator controls.

## Run locally

Requires Node.js 24 or later.

Copy [`.env.example`](.env.example) to `.env` and fill in `TMS_API_KEY` and `OPS_TOKEN`. Create a sandbox key with `POST https://d2fx6o52qv8n2b.cloudfront.net/v1/sandbox/tenants`. Keep `.env` private.

```sh
node --env-file=.env src/server.js
```

Open `http://localhost:3000`. Without a TMS key the desk has no feed to poll. Set `ENABLE_EVAL=true` in `.env` if you need the evaluation hooks locally. `npm start` also works when variables are already set in the shell.

## Verify

```sh
npm test
npm run eval:live
```

The live evaluation creates a separate sandbox tenant and test shipments, then checks the deployed hooks and TMS outcomes. Set `APP_URL` to test another deployment. The hooks are `POST /api/eval/conversations` and `POST /api/eval/conversations/{id}/messages`.

For the 300-conversation evaluation, place the supplied `sample_conversations.jsonl` in `pilot/` and run `npm run eval`. The pilot files are excluded from Git because they may contain customer data.

## Feature status

| Feature | Status |
| --- | --- |
| TMS polling, retries, idempotent writes | Implemented against sandbox |
| Multilingual chat, confirmation, STOP, reminders | Implemented in the web channel |
| Desk filters, takeover, timeline and metrics | Implemented |
| Brand tone, actions and languages | Configurable with `BRAND_CONFIG_PATH` |
| Production WhatsApp, payments and voice | Outside pilot scope |

## Design and deployment

- [Architecture](ARCHITECTURE.md) explains the components, data flow, retries, safety and metrics.
- [Discovery](docs/discovery.md) covers the workflow, scope and pilot targets.
- [AI usage log](docs/ai-usage.md) records assistance and verification.
- `render.yaml` deploys the Docker service on Render. Configure `TMS_API_KEY` and `OPS_TOKEN` in the service environment. The free instance can sleep and its local database can reset on redeploy. `render-persistent.yaml` provides an optional paid persistent disk configuration.
