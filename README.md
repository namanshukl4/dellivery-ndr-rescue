# Dellivery NDR Rescue

A delivery recovery desk that handles failed-delivery conversations in English, Hindi, Hinglish and Tamil. Customers confirm a new slot, address correction, prepaid request or return, and the workflow records the outcome in the TMS.

**Live demo:** [Open Dellivery NDR Rescue](https://dellivery-ndr-rescue-ejzm.onrender.com)

Enter the OPS token supplied privately with the submission to access the desk.

## Run locally

Requires Node.js 24 or later.

```sh
npm start
```

Open `http://localhost:3000`. To poll the TMS, set `TMS_API_KEY` to a sandbox key before starting. Create a key with `POST https://d2fx6o52qv8n2b.cloudfront.net/v1/sandbox/tenants`. Set `OPS_TOKEN` to protect the desk and `ENABLE_EVAL=true` to enable the evaluation hooks. Keep keys out of Git.

## Verify

```sh
npm test
npm run eval:live
```

The live evaluation creates a separate sandbox tenant and test shipments, then checks the deployed hooks and TMS outcomes. Set `APP_URL` to test another deployment. The hooks are `POST /api/eval/conversations` and `POST /api/eval/conversations/{id}/messages`.

## Design and deployment

- [Architecture](ARCHITECTURE.md) explains the components, data flow, retries, safety and metrics.
- [Discovery](docs/discovery.md) covers the workflow, scope and pilot targets.
- `render.yaml` deploys the Docker service on Render. Configure `TMS_API_KEY` and `OPS_TOKEN` in the service environment. The free instance can sleep and its local database can reset on redeploy. `render-persistent.yaml` provides an optional paid persistent disk configuration.
