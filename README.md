# Albatroz gigs

The gigs page and API behind https://gigs.albatroz.band. Upcoming gigs come first; past ones move to the archive by themselves at 06:00 Lisbon time the next morning.

## For agents

The full guide is served as plain text at `/api/v1/docs`. Give an agent that address and its own key:

> You can add and edit Albatroz gigs. Read https://gigs.albatroz.band/api/v1/docs first and follow it. Send your key in the `Authorization: Bearer` header. Save a gig as a draft if the date, venue or city is not confirmed.

## Run it

```bash
npm install
API_KEYS="me:$(openssl rand -hex 24)" npm start
```

`npm test` runs the tests. Needs Node 22 to 24.

## Settings

| Variable | Purpose | Production |
|---|---|---|
| `API_KEYS` | Who may change gigs: `name:key,name:key`. Keys need at least 24 characters. The name appears in the change log. | secret |
| `DATA_DIR` | Where gigs are stored | `/app/data` |
| `PUBLIC_URL` | Address used in links | `https://gigs.albatroz.band` |
| `PORT` | Set by cPanel | |

To revoke an agent, remove its entry from `API_KEYS` and redeploy. A restart alone does not reload the settings on cPanel.

## Data

Everything is in `DATA_DIR`, which is not in git:

- `gigs.json`: all gigs, including drafts and deleted ones
- `gigs.json.bak`: the version before the last change
- `changes.jsonl`: every change, with the agent's name and the gig before and after

`seed/gigs.json` is loaded only when there is no `gigs.json` yet. If `gigs.json` is damaged the app refuses to start instead of replacing it: copy `gigs.json.bak` over it.

Run one copy of the app only. Two copies would overwrite each other's changes.
