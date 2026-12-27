# Dellivery NDR Rescue

[Open Dellivery NDR Rescue](https://dellivery-ndr-rescue-ejzm.onrender.com)

I built this workflow to help the delivery desk resolve failed delivery attempts through a customer chat and record confirmed changes in the TMS.

## Access

Open the live product and enter the operations token when prompted. The token is configured as `OPS_TOKEN` while submitting the project on INDIAAI OPEN website.

## Architecture

```mermaid
flowchart LR
  TMS["Dellivery TMS"] -->|"NDR feed / webhook"| App["Node.js orchestrator"]
  App --> Conversation["Conversation service"]
  Conversation <-->|"Messages and confirmation"| Chat["Customer web chat"]
  Conversation -->|"Validated action"| Outbox["SQLite write intent"]
  Outbox -->|"Idempotent write-back"| TMS
  App <--> DB["SQLite conversations and timeline"]
  Outbox <--> DB
  Desk["Operations console"] <--> App
```

The workflow supports delivery re-attempts, address corrections, prepaid requests and confirmed returns. Pincodes are checked before address updates, and STOP prevents further contact. The desk can take over a conversation and review its timeline.
