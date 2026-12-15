"use client";
import { useState, useEffect, useRef } from "react";
import {
  LayoutDashboard,
  CheckCheck,
  Users,
  Activity,
  Columns3,
  List,
  CalendarDays,
  FileText,
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Menu,
  X,
  Clock,
  Trash2,
  BarChart3,
  SlidersHorizontal,
  Sun,
  Moon,
} from "lucide-react";
import {
  lanes,
  deadlines,
  matchesDeadline,
  priorities,
  tags,
  day,
  type Task,
  type Workspace,
  type Project,
} from "../lib/model";
const views = ["Board", "List", "Calendar", "Brief", "Reports"];
const icons = [Columns3, List, CalendarDays, FileText, BarChart3];
const blank: Task = {
  id: "",
  title: "",
  notes: "",
  owner: "",
  due: "",
  tag: tags[0],
  lane: 0,
  comments: [],
  priority: "Medium",
  revision: 0,
};
const format = (value: string) =>
  new Date(value + "T12:00:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
const fields = (f: HTMLFormElement) => Object.fromEntries(new FormData(f));
function Modal({
  children,
  close,
}: {
  children: React.ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <button className="close" onClick={close} aria-label="Close">
        <X />
      </button>
      {children}
    </dialog>
  );
}
export default function Desk() {
  const [s, set] = useState<Workspace>(),
    [pid, project] = useState(""),
    [view, show] = useState("Board"),
    [modal, open] = useState(""),
    [task, edit] = useState<Task>(blank),
    [q, search] = useState(""),
    [priority, filter] = useState(""),
    [deadline, setDeadline] = useState("All dates"),
    [alert, note] = useState(""),
    [busy, wait] = useState(false),
    [invite, link] = useState(""),
    [join, code] = useState(""),
    [mobile, menu] = useState(false),
    [dark, theme] = useState(false),
    [month, monthSet] = useState(0),
    [command, queryCommand] = useState(""),
    [error, problem] = useState("");
  const lock = useRef(false),
    seq = useRef(0);
  async function request(
    action = "",
    args: Record<string, unknown> = {},
    space = s?.id || "",
    silent = false,
  ) {
    if (lock.current) return;
    const n = ++seq.current;
    if (!silent) {
      lock.current = true;
      wait(true);
      problem("");
    }
    try {
      const r = await fetch(
        "/api/data" + (space ? "?space=" + encodeURIComponent(space) : ""),
        action
          ? {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-App": "flowdesk",
              },
              body: JSON.stringify({ project: pid, space, ...args, action }),
            }
          : silent && s
            ? {
                headers: {
                  "X-Workspace-Version": String(s.version),
                  "X-Member": s.me.id,
                },
              }
            : {},
      );
      if (r.status === 204) return;
      const data = await r.json();
      if (n !== seq.current) return;
      if (!r.ok) throw Error(data.error);
      if (data.reload) {
        if (action === "logout")
          for (const key of Object.keys(sessionStorage))
            if (key.startsWith("brief:")) sessionStorage.removeItem(key);
        localStorage.removeItem("desk");
        location.replace("/");
        return;
      }
      if (
        !silent ||
        data.version !== s?.version ||
        data.members.length !== s?.members.length
      )
        set(data);
      if (!pid || s?.id !== data.id || action === "project") {
        project(
          data.projects[action === "project" ? data.projects.length - 1 : 0].id,
        );
        localStorage.setItem("desk", data.id);
        show("Board");
        search("");
        filter("");
      }
      if (data.invite) link(location.origin + "/#invite=" + data.invite);
      if (action === "join") {
        history.replaceState(null, "", "/");
        code("");
      }
      if (action && !["invite", "comment", "remove"].includes(action)) open("");
      return data;
    } catch (e) {
      if (n === seq.current)
        problem(e instanceof Error ? e.message : "Unable to load.");
    } finally {
      if (!silent) {
        lock.current = false;
        wait(false);
      }
    }
  }
  useEffect(() => {
    const invite = location.hash.split("invite=")[1];
    if (invite) {
      code(invite);
      open("Join workspace");
    }
    theme(localStorage.getItem("theme") === "dark");
    request("", {}, localStorage.getItem("desk") || "");
  }, []);
  useEffect(() => {
    if (!s || (s.members.length === 1 && s.me.role !== "Owner")) return;
    const t = setInterval(
      () => {
        if (!document.hidden && Date.now() - recent.current < 300000)
          request("", {}, s.id, true);
      },
      s.members.length > 1 ? 6000 : 30000,
    );
    return () => clearInterval(t);
  }, [s, pid]);
  const recent = useRef(Date.now());
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!s || modal || busy || join) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        queryCommand("");
        open("Commands");
      } else if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !(e.target as HTMLElement)?.closest(
          "textarea,input,select,[contenteditable]",
        ) &&
        e.key === "n" &&
        s.me.role !== "Viewer"
      ) {
        e.preventDefault();
        edit(blank);
        open("Task");
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [s, modal, busy, join]);
  if (!s)
    return (
      <div className="loading">
        <img src="/icon.svg" alt="" />
        {error ? (
          <>
            <p>{error}</p>
            <button
              onClick={() => {
                localStorage.removeItem("desk");
                location.reload();
              }}
            >
              Reopen workspace
            </button>
          </>
        ) : (
          <div className="loadingBoard" role="status">
            Opening Flowdesk…
            <div />
            <div />
            <div />
          </div>
        )}
      </div>
    );
  const p = s.projects.find((x) => x.id === pid) ?? s.projects[0],
    can = s.me.role !== "Viewer",
    owner = s.me.role === "Owner";
  const selected = p.tasks.find((t) => t.id === task.id);
  const mine = view === "My tasks";
  const today = day();
  const tasks = p.tasks.filter(
    (t) =>
      (!mine || t.owner === s.me.id) &&
      matchesDeadline(t, deadline, today) &&
      (!priority || priority === t.priority) &&
      (t.title + " " + t.notes + " " + t.tag + " " + t.id)
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const progress = p.tasks.filter((t) => t.lane === 3).length;
  const close = () => {
    if (join) {
      code("");
      history.replaceState(null, "", "/");
    }
    open("");
    problem("");
    link("");
  };
  const change = (v: string) => {
    show(v);
    menu(false);
    search("");
    filter("");
    setDeadline("All dates");
  };
  const popup = (v: string) => {
    problem("");
    open(v);
    menu(false);
  };
  const inspect = (t: Task) => {
    edit(t);
    popup("Task");
  };
  const move = (t: Task, lane: number) =>
    request("move", { id: t.id, lane, revision: t.revision });
  const user = (id: string) =>
    s.members.find((m) => m.id === id)?.name || "Unassigned";
  const avatar = (id: string) => (
    <span className={"avatar " + (!id ? "unassigned" : "")} title={user(id)}>
      {id ? user(id).slice(0, 2).toUpperCase() : "–"}
    </span>
  );
  const card = (t: Task) => (
    <article
      key={t.id}
      draggable={can}
      onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
    >
      <button className="card" onClick={() => inspect(t)}>
        {!!t.cover && (
          <div className={"art art" + t.cover}>
            <i />
            <i />
            <i />
          </div>
        )}
        <div className="between">
          <span className={"tag t" + tags.indexOf(t.tag)}>{t.tag}</span>
          <small>{t.id}</small>
        </div>
        <strong>{t.title}</strong>
        <div className="foot">
          <span
            className={"bars b" + t.priority}
            title={t.priority + " priority"}
          >
            ▂▄▆
          </span>
          {t.due && (
            <span className={t.due < day() && t.lane !== 3 ? "late" : ""}>
              <Clock />
              {format(t.due)}
            </span>
          )}
          {t.comments.length > 0 && (
            <span>
              <MessageSquare />
              {t.comments.length}
            </span>
          )}
          {avatar(t.owner)}
        </div>
      </button>
    </article>
  );
  const now = new Date(),
    start = new Date(now.getFullYear(), now.getMonth() + month, 1);
  const stamp = (d: number) =>
    [
      start.getFullYear(),
      String(start.getMonth() + 1).padStart(2, "0"),
      String(d).padStart(2, "0"),
    ].join("-");
  const side = [
    ["My tasks", CheckCheck],
    ["Activity", Activity],
    ["People", Users],
  ] as const;
  return (
    <div
      className={"app " + (dark ? "night " : "") + (mobile ? "open" : "")}
      onPointerDown={() => (recent.current = Date.now())}
      onKeyDown={() => (recent.current = Date.now())}
    >
      <aside>
        <div className="logo">
          <img src="/icon.svg" alt="" />
          Flowdesk
          <button className="mobile" onClick={() => menu(false)}>
            <X />
          </button>
        </div>
        <select
          aria-label="Workspace"
          value={s.id}
          onChange={(e) => {
            if (e.target.value === "new") popup("New workspace");
            else {
              request("", {}, e.target.value);
              menu(false);
            }
          }}
        >
          {s.spaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
          <option value="new">+ New workspace</option>
        </select>
        <small>Workspace</small>
        {side.map(([name, Icon]) => (
          <button
            key={name}
            className={view === name ? "on" : ""}
            onClick={() => change(name)}
          >
            <Icon />
            {name}
          </button>
        ))}
        <small className="between">
          Projects{" "}
          {can && (
            <button
              aria-label="New project"
              onClick={() => popup("New project")}
            >
              <Plus />
            </button>
          )}
        </small>
        {s.projects.map((x, i) => (
          <button
            key={x.id}
            onClick={() => {
              project(x.id);
              change("Board");
            }}
            className={x === p && views.includes(view) ? "on" : ""}
          >
            <i className={"square s" + (i % 4)} />
            {x.name}
          </button>
        ))}
        <div className="bottom">
          {s.login ? (
            <button onClick={() => request("logout")}>
              Sign out · {s.login}
            </button>
          ) : (
            <button onClick={() => popup("Save workspace")}>
              Create account / Sign in
            </button>
          )}
          <button
            onClick={() => {
              theme(!dark);
              localStorage.setItem("theme", dark ? "light" : "dark");
            }}
          >
            {dark ? <Sun /> : <Moon />}
            {dark ? "Light" : "Dark"} mode
          </button>
          <button onClick={() => popup("Edit profile")}>
            {avatar(s.me.id)}
            {s.me.name} · {s.me.role}
          </button>
        </div>
      </aside>
      <main>
        <header>
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => menu(!mobile)}
          >
            <Menu />
          </button>
          <LayoutDashboard />
          {s.name}
          <ChevronRight />
          {p.name}
          <button
            className="commands"
            title="Commands (Ctrl or ⌘ K)"
            aria-label="Commands"
            onClick={() => {
              queryCommand("");
              popup("Commands");
            }}
          >
            <Search />
          </button>
          <button className="sync" onClick={() => request()}>
            {busy ? "Saving…" : "Refresh"}
          </button>
        </header>
        <section>
          <div className="between title">
            <h1>{views.includes(view) ? p.name : view}</h1>
            <div className="row">
              {s.members.slice(0, 3).map((m) => (
                <button key={m.id} onClick={() => change("People")}>
                  {avatar(m.id)}
                </button>
              ))}
              {owner && (
                <button
                  className="outline"
                  onClick={() => popup("Invite people")}
                >
                  <Users />
                  Invite
                </button>
              )}
              {can && (
                <button className="primary" onClick={() => inspect(blank)}>
                  <Plus />
                  New task
                </button>
              )}
            </div>
          </div>
          {views.includes(view) && (
            <nav>
              {views.map((v, i) => {
                const Icon = icons[i];
                return (
                  <button
                    className={view === v ? "active" : ""}
                    onClick={() => change(v)}
                    key={v}
                  >
                    <Icon />
                    {v}
                  </button>
                );
              })}
            </nav>
          )}
          {error && !modal && <p role="alert">{error}</p>}
          {["Board", "List", "Calendar", "My tasks"].includes(view) && (
            <div className="between controls">
              <label>
                <Search />
                <input
                  placeholder="Search tasks"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <label>
                <SlidersHorizontal />
                <select
                  aria-label="Priority filter"
                  value={priority}
                  onChange={(e) => filter(e.target.value)}
                >
                  <option value="">All priorities</option>
                  {priorities.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                <Clock />
                <select
                  aria-label="Deadline filter"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                >
                  {deadlines.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <small>
                {tasks.length} tasks
                {deadline !== "All dates" && " · Open only (UTC)"}
              </small>
            </div>
          )}
          {view === "Board" && (
            <div className="board">
              {lanes.map((lane, i) => (
                <div
                  className="lane"
                  key={lane}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const t = p.tasks.find(
                      (x) => x.id === e.dataTransfer.getData("text/plain"),
                    );
                    if (t && can && i !== t.lane) move(t, i);
                  }}
                >
                  <div className="laneTitle">
                    <i className={"dot s" + i} />
                    {lane}
                    <small>{tasks.filter((t) => t.lane === i).length}</small>
                    {can && (
                      <button
                        aria-label={"Add to " + lane}
                        onClick={() => inspect({ ...blank, lane: i })}
                      >
                        <Plus />
                      </button>
                    )}
                  </div>
                  {tasks.filter((t) => t.lane === i).map(card)}
                  {can && (
                    <button
                      className="add"
                      onClick={() => inspect({ ...blank, lane: i })}
                    >
                      <Plus /> Add task
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {(mine || view === "List") && (
            <>
              {mine && <p>Assigned to you in {p.name}</p>}
              {tasks.length === 0 && <p>No matching tasks.</p>}
              {tasks.map((t) => (
                <div className="listing" key={t.id}>
                  <button onClick={() => inspect(t)}>
                    {avatar(t.owner)}
                    {t.title}
                  </button>
                  <small>{t.due}</small>
                  <select
                    disabled={!can || busy}
                    aria-label={"Status " + t.title}
                    value={t.lane}
                    onChange={(e) => move(t, +e.target.value)}
                  >
                    {lanes.map((l, i) => (
                      <option value={i} key={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </>
          )}
          {view === "Calendar" && (
            <>
              <div className="row">
                <button
                  aria-label="Previous month"
                  onClick={() => monthSet(month - 1)}
                >
                  <ChevronLeft />
                </button>
                <h2>
                  {start.toLocaleDateString("en-US", {
                    month: "long",
                    year: "numeric",
                  })}
                </h2>
                <button
                  aria-label="Next month"
                  onClick={() => monthSet(month + 1)}
                >
                  <ChevronRight />
                </button>
              </div>
              <div className="scroll">
                <div className="calendar">
                  {"Sun Mon Tue Wed Thu Fri Sat".split(" ").map((d) => (
                    <small key={d}>{d}</small>
                  ))}
                  {Array.from(
                    {
                      length: new Date(
                        start.getFullYear(),
                        start.getMonth() + 1,
                        0,
                      ).getDate(),
                    },
                    (_, i) => (
                      <div
                        key={i}
                        style={
                          i === 0 ? { gridColumnStart: start.getDay() + 1 } : {}
                        }
                      >
                        <button
                          disabled={!can}
                          onClick={() =>
                            inspect({ ...blank, due: stamp(i + 1) })
                          }
                        >
                          {i + 1}
                        </button>
                        {tasks
                          .filter((t) => t.due === stamp(i + 1))
                          .map((t) => (
                            <button
                              className={"tag t" + tags.indexOf(t.tag)}
                              key={t.id}
                              onClick={() => inspect(t)}
                            >
                              {t.title}
                            </button>
                          ))}
                      </div>
                    ),
                  )}
                </div>
              </div>
              <p>{tasks.filter((t) => !t.due).length} tasks without a date</p>
            </>
          )}
          {view === "Reports" && (
            <>
              <div className="metrics">
                {[
                  ["Total tasks", p.tasks.length],
                  ["Completed", progress],
                  [
                    "Completion",
                    Math.round((progress * 100) / (p.tasks.length || 1)) + "%",
                  ],
                  [
                    "Overdue",
                    p.tasks.filter(
                      (t) => t.due && t.due < day() && t.lane !== 3,
                    ).length,
                  ],
                ].map(([k, v]) => (
                  <div key={k}>
                    {k}
                    <h1>{v}</h1>
                  </div>
                ))}
              </div>
              <h2>Work by stage</h2>
              {lanes.map((l, i) => {
                let n = p.tasks.filter((t) => t.lane === i).length;
                return (
                  <div key={l} className="listing">
                    {l}
                    <progress max={p.tasks.length || 1} value={n} />
                    {n}
                  </div>
                );
              })}
            </>
          )}
          {view === "Brief" && (
            <Brief
              key={s.me.id + s.id + p.id}
              storageKey={"brief:" + s.me.id + ":" + s.id + ":" + p.id}
              p={p}
              can={can && !busy}
              save={async (doc, revision) =>
                !!(await request("doc", { doc, revision }))
              }
            />
          )}
          {view === "People" && (
            <>
              <p>
                Members can work across all projects in {s.name}. Guest access
                is tied to this browser. Use sample information only.
              </p>
              {s.members.map((m) => (
                <div className="listing" key={m.id}>
                  {avatar(m.id)}
                  {m.name} · {m.role}
                  {owner && m.id !== s.me.id && (
                    <button
                      onClick={() =>
                        confirm("Remove this member?") &&
                        request("remove", { member: m.id })
                      }
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </>
          )}
          {view === "Activity" && (
            <>
              {!s.activity.length && <p>Workspace changes will appear here.</p>}
              {s.activity.map((a, i) => (
                <div key={i} className="listing">
                  {a.message}
                  <small>{new Date(a.at).toLocaleString()}</small>
                </div>
              ))}
            </>
          )}
        </section>
      </main>
      {modal && (
        <Modal close={close}>
          <h2>{modal === "Task" ? task.id || "New task" : modal}</h2>
          {modal === "Commands" ? (
            <div className="palette">
              <input
                aria-label="Find a view or task"
                placeholder="Find a view or task…"
                autoFocus
                value={command}
                onChange={(e) => queryCommand(e.target.value)}
              />
              <small>Ctrl / ⌘ K · Commands {can && " · N · New task"}</small>
              {[...views, "My tasks", "People", ...(can ? ["New task"] : [])]
                .filter((v) => v.toLowerCase().includes(command.toLowerCase()))
                .map((v) => (
                  <button
                    key={v}
                    onClick={() => {
                      close();
                      if (v === "New task") inspect(blank);
                      else change(v);
                    }}
                  >
                    {v}
                  </button>
                ))}
              {p.tasks
                .filter((t) =>
                  (t.id + " " + t.title)
                    .toLowerCase()
                    .includes(command.toLowerCase()),
                )
                .map((t) => (
                  <button key={t.id} onClick={() => inspect(t)}>
                    {t.id} · {t.title}
                  </button>
                ))}
            </div>
          ) : modal === "Save workspace" || modal === "Sign in" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                request(
                  modal === "Sign in" ? "login" : "register",
                  fields(e.currentTarget),
                );
              }}
            >
              <p>
                {modal === "Sign in"
                  ? "Sign in replaces this guest session."
                  : "Create a demo account to access your workspaces on another device."}{" "}
                Use a test password. One active session per account, no password
                reset.
              </p>
              <label>
                Username
                <input
                  name="login"
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={28}
                />
              </label>
              <label>
                Password · 10 characters minimum
                <input
                  name="password"
                  type="password"
                  autoComplete={
                    modal === "Sign in" ? "current-password" : "new-password"
                  }
                  minLength={10}
                  maxLength={100}
                  required
                />
              </label>
              <div className="row">
                <button disabled={busy} className="primary">
                  {modal === "Sign in" ? "Sign in" : "Create account"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    popup(modal === "Sign in" ? "Save workspace" : "Sign in")
                  }
                >
                  {modal === "Sign in" ? "Register" : "Sign in instead"}
                </button>
              </div>
            </form>
          ) : modal === "Task" ? (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = fields(e.currentTarget);
                  request("task", {
                    ...data,
                    lane: Number(data.lane),
                    id: task.id,
                    revision: task.revision,
                  });
                }}
              >
                <fieldset disabled={!can || busy}>
                  <label>
                    Task name
                    <input
                      name="title"
                      required
                      maxLength={100}
                      defaultValue={task.title}
                      placeholder="What needs to happen?"
                    />
                  </label>
                  <div className="pair">
                    <label>
                      Status
                      <select name="lane" defaultValue={task.lane}>
                        {lanes.map((l, i) => (
                          <option value={i} key={l}>
                            {l}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Assignee
                      <select name="owner" defaultValue={task.owner}>
                        <option value="">Unassigned</option>
                        {s.members.map((m) => (
                          <option value={m.id} key={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Label
                      <select name="tag" defaultValue={task.tag}>
                        {tags.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Priority
                      <select name="priority" defaultValue={task.priority}>
                        {priorities.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label>
                    Due date
                    <input name="due" type="date" defaultValue={task.due} />
                  </label>
                  <label>
                    Description
                    <textarea
                      name="notes"
                      maxLength={3000}
                      defaultValue={task.notes}
                    />
                  </label>
                  {can && (
                    <div className="between">
                      <button className="primary">
                        {task.id ? "Save changes" : "Create task"}
                      </button>
                      {task.id && (
                        <button
                          type="button"
                          aria-label="Delete task"
                          onClick={() =>
                            confirm("Delete task?") &&
                            request("delete", {
                              id: task.id,
                              revision: task.revision,
                            })
                          }
                        >
                          <Trash2 />
                        </button>
                      )}
                    </div>
                  )}
                </fieldset>
              </form>
              {selected && (
                <>
                  <h3>Comments</h3>
                  {selected.comments.map((c, i) => (
                    <p key={i}>
                      <b>{c.author}</b> {c.body}
                    </p>
                  ))}
                  {can && (
                    <form
                      className="row"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const f = e.currentTarget;
                        if (
                          await request("comment", {
                            ...fields(f),
                            id: task.id,
                          })
                        )
                          f.reset();
                      }}
                    >
                      <input
                        name="comment"
                        placeholder="Add a comment"
                        required
                        maxLength={1000}
                      />
                      <button disabled={busy}>Send</button>
                    </form>
                  )}
                </>
              )}
            </>
          ) : modal === "Invite people" ? (
            <>
              <p>
                One use, valid for 24 hours. Creating another link for this role
                replaces the previous one. Anyone with this link can join.
              </p>
              <div className="row">
                {["Editor", "Viewer"].map((role) => (
                  <button
                    key={role}
                    className="outline"
                    onClick={() => request("invite", { role })}
                  >
                    Create {role} link
                  </button>
                ))}
              </div>
              {invite && (
                <label>
                  Invitation URL
                  <input
                    readOnly
                    onFocus={(e) => e.target.select()}
                    value={invite}
                  />
                  <button
                    onClick={() =>
                      navigator.clipboard
                        .writeText(invite)
                        .then(() => note("Copied"))
                        .catch(() => note("Select the URL to copy"))
                    }
                  >
                    Copy link {alert}
                  </button>
                </label>
              )}
            </>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                request(
                  modal === "New project"
                    ? "project"
                    : modal === "New workspace"
                      ? "workspace"
                      : join
                        ? "join"
                        : "profile",
                  { ...fields(e.currentTarget), code: join },
                );
              }}
            >
              <label>
                Name
                <input
                  name="name"
                  maxLength={30}
                  required
                  defaultValue={modal === "Edit profile" ? s.me.name : ""}
                />
              </label>
              <button disabled={busy} className="primary">
                {join ? "Join" : "Save"}
              </button>
            </form>
          )}
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
    </div>
  );
}
function Brief({
  p,
  can,
  save,
  storageKey,
}: {
  p: Project;
  can: boolean;
  save: (doc: string, rev: number) => Promise<boolean>;
  storageKey: string;
}) {
  const [local, set] = useState<{ doc: string; rev: number } | null>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) || "null");
      if (
        saved &&
        typeof saved.doc === "string" &&
        Number.isInteger(saved.rev) &&
        saved.doc !== p.doc
      )
        return saved;
    } catch {}
    return null;
  });
  const [status, msg] = useState(local ? "Recovered draft in this tab" : "");
  const conflict = !!local && local.rev !== p.docRev;
  function store(doc: string, rev: number) {
    const next = doc === p.doc ? null : { doc, rev };
    set(next);
    try {
      if (next) sessionStorage.setItem(storageKey, JSON.stringify(next));
      else sessionStorage.removeItem(storageKey);
      msg(next ? "Draft saved in this tab" : "");
    } catch {
      msg("Draft storage unavailable. Save before leaving.");
    }
  }
  return (
    <>
      <h2>Project brief</h2>
      <textarea
        aria-label="Project brief"
        className="doc"
        readOnly={!can}
        value={local?.doc ?? p.doc}
        onChange={(e) => store(e.target.value, local?.rev ?? p.docRev)}
        maxLength={20000}
      />
      {conflict && (
        <section className="conflict">
          <h3>Someone saved a newer version</h3>
          <p>
            Review the latest brief below. Copy any changes you want into your
            draft above.
          </p>
          <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            {p.doc}
          </pre>
          <button
            className="outline"
            disabled={!can}
            onClick={() => store(local.doc, p.docRev)}
          >
            Keep my draft for review
          </button>
        </section>
      )}
      <div className="row">
        <button
          className="primary"
          disabled={!local || !can || conflict}
          onClick={async () => {
            if (local && (await save(local.doc, local.rev))) {
              set(null);
              sessionStorage.removeItem(storageKey);
              msg("Saved to workspace");
            }
          }}
        >
          Save brief
        </button>
        {local && (
          <button
            className="outline"
            disabled={!can}
            onClick={() => {
              if (confirm("Discard this draft and show the saved brief?"))
                store(p.doc, p.docRev);
            }}
          >
            Discard draft
          </button>
        )}
        <span role="status">{status}</span>
      </div>
    </>
  );
}
