# Temporal Connection Pool Replay Test

A minimal TypeScript demo that shows what happens to a simulated database connection pool when a Temporal worker crashes mid-workflow and another worker replays the history.

**Key questions answered:**

- Does replay re-execute activities (and open new connections)? **No** — replay uses cached results from the event history.
- Does the new worker get a fresh connection pool? **Yes** — the old pool dies with the old process.

## Project Structure

```
src/
├── connection-pool.ts   # Simulated pool with verbose logging (acquire, release, create)
├── activities.ts        # queryDatabase activity — acquires a connection, waits 1s, releases
├── workflows.ts         # Calls queryDatabase 3 times sequentially (query-1, query-2, query-3)
├── worker.ts            # Creates the pool, binds it to activities, supports --crash-after N
└── client.ts            # Starts the workflow and waits for the result
```

## Prerequisites

- Node.js 20+
- A running Temporal dev server

```bash
temporal server start-dev
```

## Setup

```bash
npm install
npm run build
```

## Demo 1: Normal Run (No Crash)

Start the worker and workflow in two separate terminals.

**Terminal 1 — Worker:**
```bash
npm run start:worker
```

**Terminal 2 — Start workflow:**
```bash
npm run start:workflow
```

### What you'll see

All 3 activities run on the same worker with the same pool:

```
🏊 [POOL CREATED] Pool ID: 920cd1f6 | PID: 75005

⚡ [ACTIVITY] Executing "query-1" | PID: 75005
   📤 [POOL 920cd1f6] ACQUIRE connection f97df2d0 | Active: 1 | Total created: 1
   📥 [POOL 920cd1f6] RELEASE connection f97df2d0 | Active: 0

⚡ [ACTIVITY] Executing "query-2" | PID: 75005
   📤 [POOL 920cd1f6] ACQUIRE connection 277b29f8 | Active: 1 | Total created: 2
   📥 [POOL 920cd1f6] RELEASE connection 277b29f8 | Active: 0

⚡ [ACTIVITY] Executing "query-3" | PID: 75005
   📤 [POOL 920cd1f6] ACQUIRE connection bc160ec5 | Active: 1 | Total created: 3
   📥 [POOL 920cd1f6] RELEASE connection bc160ec5 | Active: 0
```

One pool, one PID, three activities. Straightforward.

## Demo 2: Worker Crash + Replay

This is the interesting one. Start a worker that will crash after completing 2 activities.

**Terminal 1 — Worker with crash flag:**
```bash
npm run start:worker -- --crash-after 2
```

**Terminal 2 — Start workflow:**
```bash
npm run start:workflow
```

The worker completes query-1 and query-2, then calls `process.exit(1)`.

**Terminal 1 — Restart the worker (no crash flag):**
```bash
npm run start:worker
```

### What you'll see

**Worker 1 (PID 78640, Pool `98b3c3bf`)** — runs then crashes:

```
🏊 [POOL CREATED] Pool ID: 98b3c3bf | PID: 78640

⚡ [ACTIVITY] Executing "query-1" | PID: 78640
   📤 [POOL 98b3c3bf] ACQUIRE connection 35655408
   📥 [POOL 98b3c3bf] RELEASE connection 35655408
   📊 [CRASH TRACKER] Completions: 1/2

⚡ [ACTIVITY] Executing "query-2" | PID: 78640
   📤 [POOL 98b3c3bf] ACQUIRE connection 8a181b1b
   📥 [POOL 98b3c3bf] RELEASE connection 8a181b1b
   📊 [CRASH TRACKER] Completions: 2/2

💥 [CRASH] Simulating worker crash after 2 activities!
```

**Worker 2 (PID 79225, Pool `e7803a79`)** — picks up the workflow:

```
🏊 [POOL CREATED] Pool ID: e7803a79 | PID: 79225

⚡ [ACTIVITY] Executing "query-2" | PID: 79225
   📤 [POOL e7803a79] ACQUIRE connection 13b97b3c
   📥 [POOL e7803a79] RELEASE connection 13b97b3c

⚡ [ACTIVITY] Executing "query-3" | PID: 79225
   📤 [POOL e7803a79] ACQUIRE connection 24f5c3ee
   📥 [POOL e7803a79] RELEASE connection 24f5c3ee
```

### Breakdown

| Activity | Worker 1 | Worker 2 | Why |
|----------|----------|----------|-----|
| query-1 | Executed, result recorded | **Skipped (replay)** — result was in event history | Replay uses cached results, no pool activity |
| query-2 | Executed, but `process.exit(1)` killed the process before the result was reported to the server | **Re-executed** — server never received the completion | At-least-once delivery; the activity ran twice across workers |
| query-3 | Never reached | **Executed** — new work | First and only execution |

### Key Observations

1. **Replay does not re-execute activities.** query-1's result was in the event history, so Worker 2 skipped it entirely — no pool acquire, no pool release, no database hit.

2. **Each worker gets a fresh pool.** Pool `98b3c3bf` died with Worker 1. Pool `e7803a79` was created from scratch by Worker 2. No connection state carries over.

3. **Crash timing matters.** query-2 completed locally on Worker 1 but `process.exit(1)` killed the process before the SDK reported the result back to the Temporal server. So query-2 had to run again on Worker 2. This is why activities should be **idempotent**.

## Implications for Production

**Connection pools are process-local.** They live in memory and are not part of Temporal's durable state. When a worker dies, its connections are gone. When a new worker starts, it creates fresh connections. Replay never touches the pool.

**Scaling concern:** N workers with pool size P = up to N x P database connections. For example, 20 workers with a pool of 10 each = 200 connections, which can exceed database limits (PostgreSQL defaults to 100).

**Recommendation:** Use a connection proxy like **PgBouncer** (PostgreSQL) or **ProxySQL** (MySQL) between your workers and your database. This lets you scale workers independently from database connections:

```
Workers (N pools) --> PgBouncer --> Database (limited real connections)
```
