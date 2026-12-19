# CadOn

**English** · [Türkçe](README.tr.md)

**A live 3D workspace for your team's Onshape robot.** Everyone on the team sees the latest CAD in
the browser, without an Onshape account, and leaves notes, questions and suggestions right on the
parts.

[Website](https://getcadon.com) · [Live demo](https://getcadon.com/demo) (no account needed) ·
[Changelog](https://getcadon.com/changelog)

![The CadOn viewer with the parts tree open and a selected pulley shown on its own in 3D](public/screens/tools-v10.jpg)

Built for student robotics teams (FRC and others). Free, and it works with a free Onshape account.

## Why

On most teams only a few people open the CAD. Design feedback ends up as screenshots in a group
chat, and nobody is sure which part or which version everyone is talking about. CadOn puts the
current robot on every teammate's screen and ties each comment to the exact part.

## Features

- **Live 3D model.** Paste an Onshape assembly link and API keys once. CadOn exports the model and
  updates it by itself when the CAD changes, through Onshape webhooks.
- **Notes pinned to parts.** Click a part to leave a note, question or suggestion on it, with
  threaded replies, @mentions, filters (Open, Mine, @Me) and resolve.
- **CAD-style viewer.** Searchable parts tree, select, hide, isolate, section planes on X/Y/Z,
  distance measuring, edge lines, standard views, orthographic camera and keyboard shortcuts.
- **Moving joints.** Revolute, slider and cylindrical mates are read from Onshape, so arms and
  elevators move in the browser. The team can name joints and set their limits.
- **Field mode.** Put the robot at true size on the 2026 FRC field and drag it or drive it with
  the arrow keys. It stays inside the field walls.
- **Timeline and activity.** Recent Onshape edits, a version timeline, who is viewing now and who
  last changed the CAD.
- **Communities.** Group several projects (robot, mechanisms, offseason) under one team page,
  joined with an invite code.
- **Read-only and safe.** CadOn never edits your CAD. Onshape keys are encrypted on the server and
  never shown to members.

![A robot driving on the competition field](public/screens/field-drive-poster.jpg)

## How it works

```
Onshape ──(webhook: change / version / export finished)──▶ /api/onshape/webhook
   ▲                                                              │
   │  glTF export (asynchronous)                                  ▼
   └────────────────── server (Vercel) ──▶ model storage (.glb) + snapshots table
                                                  │
                     browsers ◀── Supabase Realtime (new model, notes) ──┘
```

1. When something changes in Onshape, Onshape notifies the site through a **webhook**.
2. The server exports the assembly as glTF, stores the file (Cloudflare R2 or Supabase Storage)
   and records a snapshot. Everyone with the project open gets the new model right away.
3. Notes, presence and new models reach browsers through Supabase Realtime.

### Staying inside the free Onshape API quota

Free and student Onshape accounts get **2,500 API calls a year** per key. Webhook notifications
are free, but each export costs about 3 calls. So automatic updates run at most once every
`AUTO_SYNC_MIN_MINUTES` (default 1440, once a day). Creating a **version** in Onshape or pressing
**Update now** on the site updates right away. The settings dialog shows how many calls have been
used. Only the latest few models per assembly are kept, so storage stays small. If CadOn is
published on the Onshape App Store (OAuth), the call limit goes away.

## Tech stack

Next.js 16 · React 19 · TypeScript · Supabase (Postgres, Auth, Realtime, Storage) ·
three.js / react-three-fiber · Onshape REST API · Cloudflare R2 · Vercel · Vitest

## Project structure

| Path | What it does |
| --- | --- |
| `supabase/schema.sql` | Database, row-level security rules, RPCs, storage |
| `src/lib/onshape/` | Onshape API request signing and URL parsing |
| `src/lib/sync.ts` | Starting and finishing glTF exports, quota rules |
| `src/lib/kinematics.ts` | Moving parts along revolute and slider joints |
| `src/lib/field-physics.ts` | Keeping the robot inside the field walls |
| `src/lib/model-store.ts` | Model files in Cloudflare R2 or Supabase Storage |
| `src/app/api/onshape/webhook` | Onshape notifications |
| `src/app/api/teams/[teamId]/` | Linking Onshape, syncing, joints, sharing |
| `src/components/workspace/` | 3D viewer, notes, timeline, field scene |

## Run it yourself

You don't need this to use CadOn: sign up at [getcadon.com](https://getcadon.com). These steps are
for hosting your own copy.

### 1. Supabase
1. Create a free project at [supabase.com](https://supabase.com).
2. Paste all of `supabase/schema.sql` into the **SQL Editor** and run it. This sets up the tables,
   security rules, the `models` storage bucket and Realtime.
3. Copy the `URL`, `anon` and `service_role` keys from **Project Settings → API**.
4. Optional: turn off "Confirm email" under **Authentication → Providers → Email** so members can
   sign in without confirming their address.

### 2. Vercel
1. Import this GitHub repository at [vercel.com](https://vercel.com). Next.js is detected
   automatically.
2. In Supabase, connect the project to Vercel under **Organization → Integrations → Vercel**. It
   writes the Supabase keys into Vercel and keeps them up to date.
3. Optional: `ENCRYPTION_KEY` (derived from the service role key if empty), `APP_URL` (Vercel's
   production address if empty) and the `R2_*` variables for Cloudflare R2. See `.env.example`.
4. Every push to `main` deploys a new version.

### 3. Onshape
1. In Onshape, create an API key under **My account → Developer → API keys** (OAuth2 Read and
   Write are enough). The secret is shown only once.
2. Sign up on your site and create a project.
3. In the project's **Onshape settings**, paste the robot's assembly tab URL
   (`https://cad.onshape.com/documents/…/w/…/e/…`) and the keys.
4. Teammates sign up and join with the project's **invite code**.

## Development

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev                  # http://localhost:3000
npm test                     # unit tests
```

Onshape webhooks can't reach a local machine (they need public HTTPS). The **Update now** button
and the page's fallback check work locally. For live notifications, deploy to Vercel or set
`APP_URL` to a tunnel address (ngrok or similar).
