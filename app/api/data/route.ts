import {
  db,
  token,
  hash,
  identity,
  reply,
  check,
  str,
  body,
  failure,
} from "../../../lib/db";
import { randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
const derive = promisify(scrypt);
import {
  seed,
  priorities,
  tags,
  type Data,
  type Member,
} from "../../../lib/model";
import type { PoolClient } from "pg";
let ready: Promise<unknown> | undefined;
function init() {
  return (ready ??= db
    .query(
      `
CREATE TABLE IF NOT EXISTS spaces(id uuid PRIMARY KEY,data jsonb NOT NULL,version int DEFAULT 1);
CREATE TABLE IF NOT EXISTS accounts(id uuid PRIMARY KEY,login text UNIQUE NOT NULL,secret text NOT NULL,session text UNIQUE);
CREATE TABLE IF NOT EXISTS members(id uuid PRIMARY KEY,space uuid REFERENCES spaces(id) ON DELETE CASCADE,account text NOT NULL,name text NOT NULL,role text NOT NULL,UNIQUE(space,account));
CREATE INDEX IF NOT EXISTS account_idx ON members(account);
CREATE TABLE IF NOT EXISTS invites(key text PRIMARY KEY,space uuid REFERENCES spaces(id) ON DELETE CASCADE,role text NOT NULL,expires timestamptz NOT NULL);`,
    )
    .catch((e) => {
      ready = undefined;
      throw e;
    }));
}
async function create(
  c: PoolClient,
  user: string,
  name: string,
  first = false,
) {
  const space = randomUUID(),
    id = randomUUID();
  const data = seed(name, id);
  if (!first)
    data.projects = [
      { id: "main", name: "First project", tasks: [], doc: "", docRev: 0 },
    ];
  await c.query("insert into spaces(id,data) values ($1,$2)", [space, data]);
  await c.query("insert into members values($1,$2,$3,'Alex','Owner')", [
    id,
    space,
    user,
  ]);
  return space;
}
async function handle(req: Request, write: boolean) {
  const b = write
    ? await body(req)
    : { action: "get", space: new URL(req.url).searchParams.get("space") };
  const session = await identity();
  await init();
  const c = await db.connect();
  try {
    await c.query("begin");
    const account = (
      await c.query("select id,login from accounts where session=$1", [session])
    ).rows[0];
    const user = account?.id || session;
    if (write && ["login", "register", "logout"].includes(b.action)) {
      if (b.action === "logout") {
        check(account);
        await c.query("update accounts set session=null where session=$1", [
          session,
        ]);
        await identity(true);
      } else {
        check(!account, "Sign out before switching accounts.");
        const login = str(b.login, 28, 3).toLowerCase();
        check(
          /^[a-z0-9_-]+$/.test(login),
          "Choose a username with letters, numbers, underscores or hyphens.",
        );
        const pwd = str(b.password, 100, 10);
        const existing = (
          await c.query("select id,secret from accounts where login=$1", [
            login,
          ])
        ).rows[0];
        const salt = existing?.secret.split(".")[0] || token();
        const digest = (await derive(pwd, salt, 64)) as Buffer;
        if (b.action === "register") {
          check(!existing, "That username is taken.");
          const id = randomUUID();
          await c.query("insert into accounts values ($1,$2,$3,$4)", [
            id,
            login,
            salt + "." + digest.toString("hex"),
            await identity(true),
          ]);
          await c.query(
            "update members set account=$1,name=$2 where account=$3",
            [id, login, session],
          );
        } else {
          check(
            existing &&
              timingSafeEqual(
                digest,
                Buffer.from(existing.secret.split(".")[1], "hex"),
              ),
            "Check your username and password.",
          );
          await c.query("update accounts set session=$1 where id=$2", [
            await identity(true),
            existing.id,
          ]);
        }
      }
      await c.query("commit");
      return reply({ reload: true });
    }
    if (!write && b.space && req.headers.has("X-Workspace-Version")) {
      const latest = await c.query(
        "select s.version from spaces s join members m on s.id=m.space where s.id=$1 and m.account=$2 and m.id=$3",
        [b.space, user, req.headers.get("X-Member")],
      );
      if (
        String(latest.rows[0]?.version) ===
          req.headers.get("X-Workspace-Version") &&
        latest.rowCount
      ) {
        await c.query("commit");
        return new Response(null, {
          status: 204,
          headers: { "Cache-Control": "private, no-store" },
        });
      }
    }
    const workspaces = async () =>
      (
        await c.query(
          "select s.id,s.data->>'name' name from spaces s join members m on m.space=s.id where m.account=$1 order by name",
          [user],
        )
      ).rows;
    let spaces = await workspaces(),
      id = b.space || spaces[0]?.id,
      invite = "";
    if (b.action === "join") {
      const code = hash(str(b.code, 64, 64));
      const link = (
        await c.query(
          "delete from invites where key=$1 and expires>now() returning space,role",
          [code],
        )
      ).rows[0];
      check(link, "Invitation expired or already used.");
      id = link.space;
      check(!spaces.some((x) => x.id === id), "Already in this workspace.");
      check(spaces.length < 12, "Workspace limit reached.");
      await c.query("insert into members values($1,$2,$3,$4,$5)", [
        randomUUID(),
        id,
        user,
        str(b.name, 30),
        link.role,
      ]);
      spaces = await workspaces();
    } else if (b.action === "workspace" || !id) {
      check(spaces.length < 12, "Workspace limit reached.");
      id = await create(
        c,
        user,
        b.action === "workspace" ? str(b.name, 36) : "Design studio",
        b.action !== "workspace",
      );
      spaces = await workspaces();
    }
    check(
      spaces.some((x) => x.id === id),
      "Workspace unavailable.",
    );
    const row = (
      await c.query(
        "select data,version from spaces where id=$1" +
          (write ? " for update" : ""),
        [id],
      )
    ).rows[0];
    const data: Data = row.data;
    const list = async () =>
      (
        await c.query(
          "select id,name,role from members where space=$1 order by name",
          [id],
        )
      ).rows as Member[];
    const me = (
      await c.query(
        "select id,name,role from members where space=$1 and account=$2",
        [id, user],
      )
    ).rows[0] as Member;
    check(me, "Access removed.");
    let message = "";
    if (write) {
      const owner = me.role === "Owner";
      if (b.action === "join") message = "joined the workspace";
      else if (b.action === "workspace") message = "created the workspace";
      else if (b.action === "profile") {
        me.name = str(b.name, 30);
        await c.query("update members set name=$1 where id=$2", [
          me.name,
          me.id,
        ]);
        message = "updated their name";
      } else if (b.action === "invite") {
        check(
          owner && ["Editor", "Viewer"].includes(b.role),
          "Owner access required.",
        );
        invite = token();
        await c.query(
          "delete from invites where space=$1 and (expires<now() or role=$2)",
          [id, b.role],
        );
        await c.query(
          "insert into invites values ($1,$2,$3,now()+interval '24 hours')",
          [hash(invite), id, b.role],
        );
        message = "created a " + b.role.toLowerCase() + " invite";
      } else if (b.action === "remove") {
        check(owner && b.member !== me.id);
        const result = await c.query(
          "delete from members where space=$1 and id=$2 and role!='Owner'",
          [id, b.member],
        );
        check(result.rowCount);
        for (const project of data.projects)
          for (const t of project.tasks) if (t.owner === b.member) t.owner = "";
        message = "removed a member";
      } else {
        check(me.role !== "Viewer", "Read-only access.");
        if (b.action === "project") {
          const name = str(b.name, 44);
          check(
            data.projects.length < 20 &&
              !data.projects.some((p) => p.name === name),
            "Choose a new name. Limit 20 projects.",
          );
          data.projects.push({
            id: randomUUID(),
            name,
            doc: "",
            docRev: 0,
            tasks: [],
          });
          message = "created " + name;
        } else {
          const p = data.projects.find((x) => x.id === b.project);
          check(p, "Project unavailable.");
          if (b.action === "doc") {
            check(
              b.revision === p.docRev,
              "Document changed. Reload before editing again.",
            );
            p.doc = str(b.doc, 20000, 0);
            p.docRev++;
            message = "edited the brief for " + p.name;
          } else {
            const t = p.tasks.find((x) => x.id === b.id);
            if (b.action === "comment") {
              check(t && t.comments.length < 80);
              t.comments.push({
                author: me.name,
                body: str(b.comment, 1000),
                at: new Date().toISOString(),
              });
              message = "commented on " + t.title;
            } else {
              check(
                !b.id || (t && b.revision === t.revision),
                "Task changed. Reopen it to see the latest version.",
              );
              if (b.action === "delete") {
                check(t);
                p.tasks = p.tasks.filter((x) => x.id !== t.id);
                message = "deleted " + t.title;
              } else {
                check(Number.isInteger(b.lane) && b.lane >= 0 && b.lane <= 3);
                if (b.action === "move") {
                  check(t);
                  t.lane = b.lane;
                  t.revision++;
                  message = "moved " + t.title;
                } else {
                  check(
                    b.action === "task" &&
                      priorities.includes(b.priority) &&
                      tags.includes(b.tag),
                  );
                  check(
                    b.owner === "" ||
                      (await list()).some((m) => m.id === b.owner),
                  );
                  check(
                    b.due === "" ||
                      (/^\d{4}-\d\d-\d\d$/.test(b.due) &&
                        Number.isFinite(Date.parse(b.due))),
                  );
                  const fields = {
                    title: str(b.title, 100),
                    notes: str(b.notes, 3000, 0),
                    priority: b.priority,
                    tag: b.tag,
                    due: b.due,
                    lane: b.lane,
                    owner: b.owner,
                  };
                  if (t) Object.assign(t, fields, { revision: t.revision + 1 });
                  else {
                    check(p.tasks.length < 150, "Task limit reached.");
                    p.tasks.push({
                      ...fields,
                      id: "FD-" + randomUUID().slice(0, 6).toUpperCase(),
                      comments: [],
                      revision: 0,
                    });
                  }
                  message = (t ? "edited " : "created ") + fields.title;
                }
              }
            }
          }
        }
      }
      data.activity = [
        { message: me.name + " " + message, at: new Date().toISOString() },
        ...data.activity,
      ].slice(0, 100);
      check(JSON.stringify(data).length < 500000, "Workspace full.");
      await c.query("update spaces set data=$1,version=version+1 where id=$2", [
        data,
        id,
      ]);
      row.version++;
    }
    const members = await list();
    await c.query("commit");
    return reply({
      login: account?.login,
      id,
      ...data,
      version: row.version,
      spaces,
      me,
      members,
      invite,
    });
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
export const GET = (req: Request) => handle(req, false).catch(failure);
export const POST = (req: Request) => handle(req, true).catch(failure);
