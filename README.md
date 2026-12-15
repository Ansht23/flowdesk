# Flowdesk

[![CI](https://github.com/Ansht23/flowdesk/actions/workflows/ci.yml/badge.svg)](https://github.com/Ansht23/flowdesk/actions/workflows/ci.yml) · [Changelog](CHANGELOG.md) · [Roadmap](https://github.com/Ansht23/flowdesk/milestones)

[Open Flowdesk](https://flowdesk-ansht23.vercel.app) · Next.js · TypeScript · PostgreSQL on Neon

A shared project workspace that opens with an editable sample launch plan. Try the board without signing up, or create a demo account to reopen your projects elsewhere.

![Flowdesk board](preview.jpg)

## Take a tour

1. Drag a task from Backlog to In progress, or change its status from the list.
2. Set a due date and open Calendar. Write a brief and check completion in Reports.
3. Choose Invite and create an editor link. Open it in a separate browser profile and add a comment. The first window refreshes while active.
4. Repeat with a viewer link to see read-only access. The workspace owner can remove members under People.

## Design decisions

- Spaces hold versioned project state in JSONB. Membership, account and invitation records live in separate tables. A transaction locks the workspace for edits. Revision checks reject stale task and document updates.
- Owners manage membership. Editors can create projects, change tasks and collaborate on briefs. Viewers can read project data and edit their own display name.
- Links expire in 24 hours and are consumed on first successful use. Issuing a new link invalidates the previous one for that role. Share links privately.
- Guest access follows an HTTP-only browser session. Registration migrates that guest's memberships. Passwords use salted scrypt hashes. Accounts have one active session and no reset flow.
- Active shared workspaces refresh every six seconds using polling. Refresh is manual after five idle minutes. Project briefs are plain text. Workspaces are capped at 20 projects and 150 tasks per project with the latest 100 activity entries retained.
- This portfolio demo omits billing, attachments, automated email, account recovery and enterprise controls.

## Deadline filters for open work

Select **Due today** and narrow the result by assignee. Switch to **Next 7 days** for upcoming work or **No date** to find open tasks missing a deadline.

## Architecture

```mermaid
flowchart TD
  A[Project views] --> B[Next.js /api/data]
  B --> C[Check membership and role]
  C --> D[Lock workspace and check revisions on edit]
  D --> E[(Neon PostgreSQL)]
  E --> F[Workspace snapshot]
  F --> G[Search and task filters]
  G --> A
```

The workspace is already in the browser. Applying the [deadline predicate](lib/model.ts) alongside the other filters avoids a database round trip each time someone changes a selection. This works within the project size limits. A large, paginated board would need filtering before pagination on the server.

Deadlines use UTC calendar dates. Today and the next seven days are disjoint so a task cannot appear in both groups. The shared cutoff keeps results consistent across teammates, though the UTC day may differ from a user's local day.

## Verification

[GitHub Actions](https://github.com/Ansht23/flowdesk/actions/workflows/ci.yml) builds the application on Node.js 24, starts the production server and runs the tests against a fresh PostgreSQL 17 service. Checks run on pull requests, pushes to main and every Sunday. The workflow uses no production credentials.

## Run it locally

Use Node.js 24 or newer, npm and a dedicated empty PostgreSQL database. Set DATABASE_URL in an untracked .env.local file. For Neon, use the pooled connection string. The API creates its tables when it first connects. Never share the database URL or commit it to Git.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. In a second terminal, run `npm test` against the running app. Tests create isolated sample records. Set BASE_URL to test a different deployment. For a production build use `npm run build` and `npm start`.

## Deploy

Use Vercel's Next.js preset, configure DATABASE_URL as a sensitive server environment variable and keep the function region near the database. No paid services or API keys are required beyond hosting and PostgreSQL. Use sample data only.
