export const lanes = ["Backlog", "In progress", "Review", "Done"];
export const deadlines = [
  "All dates",
  "Overdue",
  "Due today",
  "Next 7 days",
  "No date",
];
export function matchesDeadline(
  task: Pick<Task, "due" | "lane">,
  filter: string,
  today: string,
) {
  if (filter === "All dates") return true;
  if (task.lane === 3) return false;
  if (filter === "No date") return !task.due;
  if (!task.due) return false;
  if (filter === "Overdue") return task.due < today;
  if (filter === "Due today") return task.due === today;
  const distance = (Date.parse(task.due) - Date.parse(today)) / 86400000;
  return filter === "Next 7 days" && distance > 0 && distance <= 7;
}
export const tags = ["Design", "Engineering", "Research", "Marketing"];
export const priorities = ["Low", "Medium", "High"];
export type Comment = { author: string; body: string; at: string };
export type Task = {
  id: string;
  title: string;
  notes: string;
  tag: string;
  priority: string;
  due: string;
  lane: number;
  owner: string;
  comments: Comment[];
  cover?: number;
  revision: number;
};
export type Project = {
  id: string;
  name: string;
  tasks: Task[];
  doc: string;
  docRev: number;
};
export type Member = { id: string; name: string; role: string };
export type Data = {
  name: string;
  projects: Project[];
  activity: { at: string; message: string }[];
};
export type Workspace = Data & {
  login?: string;
  id: string;
  members: Member[];
  me: Member;
  spaces: { id: string; name: string }[];
  invite?: string;
  version: number;
};
export const day = (d = new Date()) => d.toISOString().slice(0, 10);
export function seed(name: string, member: string): Data {
  const tasks = [
    ["Interview early customers", 2, 2, 0, 3],
    ["Build the pricing calculator", 1, 1, 0, 6],
    ["Outline launch email", 3, 0, 0, 7],
    ["Design the new homepage", 0, 2, 1, 1],
    ["Connect the waitlist API", 1, 1, 1, 2],
    ["Check mobile navigation", 0, 1, 1, 4],
    ["Review brand concepts", 0, 1, 2, 2],
    ["Polish onboarding copy", 3, 0, 2, 3],
    ["Audit existing pages", 2, 0, 3, -1],
    ["Configure analytics", 1, 2, 3, 0],
  ] as const;
  return {
    name,
    projects: [
      {
        id: "launch",
        name: "Website launch",
        doc: "# Launch brief\n\nA faster, clearer home for the product.\n\nBefore launch\n• Review mobile layouts\n• Verify the waitlist flow\n• Confirm analytics events",
        docRev: 0,
        tasks: tasks.map(([title, t, p, lane, d], i) => ({
          id: "FD-" + (101 + i),
          title,
          tag: tags[t],
          priority: priorities[p],
          lane,
          owner: i % 3 === 1 ? "" : member,
          comments: [],
          notes: "",
          due: day(new Date(Date.now() + d * 86400000)),
          cover: i === 3 ? 1 : i === 6 ? 2 : 0,
          revision: 0,
        })),
      },
      { id: "ideas", name: "Product ideas", tasks: [], doc: "", docRev: 0 },
    ],
    activity: [],
  };
}
