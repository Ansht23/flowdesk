import { test } from "node:test";
import assert from "node:assert/strict";
const url = (process.env.BASE_URL || "http://localhost:3000") + "/api/data";
function visitor() {
  let cookie = "";
  return async (data, status = 200) => {
    const r = await fetch(url, {
      method: data ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        "x-app": "flowdesk",
        cookie,
      },
      body: data ? JSON.stringify(data) : undefined,
    });
    if (r.headers.get("set-cookie"))
      cookie = r.headers.get("set-cookie").split(";")[0];
    const result = await r.json();
    assert.equal(
      r.status,
      status,
      (data?.action || "home") + " " + (result.error || ""),
    );
    return result;
  };
}
test("People, roles, single-use invitations, task and document conflict checks", async () => {
  const owner = visitor(),
    editor = visitor(),
    viewer = visitor(),
    stranger = visitor();
  const home = await owner();
  const space = home.id,
    project = home.projects[0].id;
  const base = { space, project };
  const invite = async (role) =>
    (await owner({ space, action: "invite", role })).invite;
  const link = await invite("Editor");
  const first = await editor({ action: "join", code: link, name: "Taylor" });
  assert.equal(first.id, space);
  await stranger({ action: "join", code: link, name: "Casey" }, 400);
  await viewer({ action: "join", code: await invite("Viewer"), name: "Riley" });
  await viewer({ ...base, action: "doc", doc: "read-only", revision: 0 }, 400);
  await editor({ action: "invite", space, role: "Editor" }, 400);
  await stranger({ ...base, action: "project", name: "Other" }, 400);
  const created = await editor({
    ...base,
    action: "task",
    title: "QA review",
    owner: first.me.id,
    tag: "Design",
    priority: "High",
    due: "",
    notes: "QA",
    lane: 0,
  });
  const id = created.projects[0].tasks.at(-1).id;
  await owner({ ...base, action: "move", id, lane: 2, revision: 0 });
  await editor({ ...base, action: "move", id, lane: 3, revision: 0 }, 400);
  await editor({ ...base, action: "comment", id, comment: "Ready" });
  const data = await viewer({ ...base, action: "profile", name: "Alex" });
  assert.equal(data.projects[0].tasks.at(-1).comments[0].body, "Ready");
  await editor({ ...base, action: "doc", doc: "Signed off", revision: 0 });
  await owner(
    { ...base, action: "doc", doc: "Incorrect update", revision: 0 },
    400,
  );
  await owner({ ...base, action: "remove", member: first.me.id });
  await editor({ ...base, action: "comment", id, comment: "No access" }, 400);
});
test("An account preserves guest work across sign-in", async () => {
  const a = visitor(),
    b = visitor();
  const login = "sample_" + crypto.randomUUID().slice(0, 12),
    password = crypto.randomUUID();
  const space = (await a()).id;
  await a({ action: "register", login, password });
  assert.equal((await a()).id, space);
  await a({ action: "logout" });
  assert.notEqual((await a()).id, space);
  await b({ action: "login", login, password: "wrong-password" }, 400);
  await b({ action: "login", login, password });
  assert.equal((await b()).id, space);
  await b({ action: "logout" });
});

test("Only the current member and matching revision skip the payload", async () => {
  const first = await fetch(url),
    s = await first.json();
  const headers = {
    cookie: first.headers.get("set-cookie").split(";")[0],
    "X-Member": s.me.id,
    "X-Workspace-Version": String(s.version),
  };
  const endpoint = url + "?space=" + s.id;
  const same = await fetch(endpoint, { headers });
  assert.equal(same.status, 204);
  assert.equal(await same.text(), "");
  const old = await fetch(endpoint, {
    headers: { ...headers, "X-Workspace-Version": "0" },
  });
  assert.equal((await old.json()).id, s.id);
  const guest = await fetch(endpoint, { headers: { ...headers, cookie: "" } });
  assert.notEqual(guest.status, 204);
});
