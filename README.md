# Dellivery NDR Rescue

A multilingual delivery rescue pilot with a WhatsApp-style chat, TMS write-back and an operations desk.

## Architecture

```mermaid
flowchart LR
  TMS["Dellivery TMS"] -->|"Poll NDR feed / webhook"| App["Node.js orchestrator"]
  App --> Agent["Multilingual conversation agent"]
  Agent <-->|"Messages and confirmation"| Chat["Customer web chat"]
  Agent -->|"Validated action"| Outbox["SQLite write intent"]
  Outbox -->|"Idempotent write-back"| TMS
  App <--> DB["SQLite conversations and timeline"]
  Outbox <--> DB
  Desk["Ops console"] <--> App
```

The agent runs locally using multilingual intent extraction. TMS requests use rate limiting, retries and persistent idempotency keys. Pincodes are checked before address updates. STOP suppresses further contact. See [discovery](docs/discovery.md) for scope and measures.

## Run locally

Install Node.js 24, then run these PowerShell commands from the repository folder.

```powershell
$tenant = Invoke-RestMethod -Method Post -Uri "https://d2fx6o52qv8n2b.cloudfront.net/v1/sandbox/tenants" -ContentType "application/json" -Body '{"name":"Rescue Demo"}'
$env:TMS_API_KEY = $tenant.api_key
$env:ENABLE_EVAL = "true"
npm start
```

Open [localhost:3000](http://localhost:3000). Select a shipment and choose **Customer chat**. The initial poll can take a few minutes. Use **Take over** for operator replies and transport actions.

## Deploy on Render

The included [render.yaml](render.yaml) provisions a free Docker demo. Free services can sleep and lose SQLite data on redeploy or restart. For persistent storage, select `render-persistent.yaml` as the Blueprint path instead. That configuration uses a paid instance and disk.

1. Sign in at [Render](https://dashboard.render.com/).
2. Select **New → Blueprint**, connect this GitHub repository and choose `main`.
3. Enter a sandbox `TMS_API_KEY` when prompted. Create a tenant using the command above if needed. Render generates `OPS_TOKEN` for desk access.
4. Review the plan, then select **Deploy Blueprint**.
5. Open the service URL after deployment. Enter `OPS_TOKEN` when the desk prompts for it. Find it under the service’s **Environment** settings.

The Blueprint enables evaluation hooks for the sandbox demo. Set `ENABLE_EVAL=false` in the Blueprint before deploying a non-test instance. Keep all keys out of GitHub.

## Verification

```powershell
npm test
npm run eval
```

The eval command requires the [pilot pack](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797841775583-dellivery_pack_v1.1.zip) extracted into `pilot/`. `npm run smoke` creates and resolves one fresh sandbox shipment using `TMS_API_KEY`.

With `ENABLE_EVAL=true`, the test routes are

- `POST /api/eval/conversations` with `{"awb","tms_api_key"}`
- `POST /api/eval/conversations/{id}/messages` with `{"text"}`

The customer channel is a web simulation. Real WhatsApp delivery and authenticated customer sessions require a messaging provider integration. The SQLite volume contains private chat data and tenant credentials, so restrict access and manage backups.
