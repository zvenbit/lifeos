"use client";

import { FormEvent, useEffect, useMemo, useRef, useState, useSyncExternalStore, type Dispatch, type SetStateAction } from "react";

type PageId =
  | "dashboard"
  | "projects" | "meetings" | "work-log"
  | "new-task" | "task-list"
  | "daily-life" | "health" | "social" | "hobbies"
  | "skill-list"
  | "investments"
  | "bills"
  | "import" | "categories" | "knowledge-graph" | "knowledge-base";
type Task = { id: number; title: string; project: string; done: boolean; priority?: "高" | "中" | "低"; status?: "收集箱" | "下一步行动" | "等待他人" | "将来/也许"; due?: string; tags?: string[]; attachments?: string[] };
type Habit = { id: number; name: string; streak: number; done: boolean };
type Note = { id: number; title: string; tag: string; date: string };
type Routine = { id: number; name: string; time: string; category: string; done: boolean };
type ComposerRecord = { id: number; action: string; title: string; details: string; createdAt: string };

const navGroups: Array<{ id: string; label: string; icon: string; page?: PageId; children?: Array<{ id: PageId; label: string }> }> = [
  { id: "dashboard", label: "仪表盘", icon: "⌂", page: "dashboard" },
  { id: "work", label: "工作管理", icon: "▣", children: [
    { id: "projects", label: "项目跟踪" }, { id: "meetings", label: "会议纪要" }, { id: "work-log", label: "工作日志" },
  ] },
  { id: "tasks", label: "任务管理", icon: "✓", children: [
    { id: "new-task", label: "新建任务" }, { id: "task-list", label: "任务列表" },
  ] },
  { id: "life", label: "生活管理", icon: "○", children: [
    { id: "daily-life", label: "生活日常" }, { id: "health", label: "健康追踪" }, { id: "social", label: "社交管理" }, { id: "hobbies", label: "兴趣爱好" },
  ] },
  { id: "skills", label: "Skill 管理", icon: "✦", children: [{ id: "skill-list", label: "skill列表" }] },
  { id: "investment", label: "投资管理", icon: "↗", children: [{ id: "investments", label: "投资列表" }] },
  { id: "finance", label: "财务管理", icon: "¥", children: [{ id: "bills", label: "账单列表" }] },
  { id: "knowledge", label: "知识库", icon: "◇", children: [
    { id: "import", label: "文件导入" }, { id: "categories", label: "分类管理" }, { id: "knowledge-graph", label: "知识图谱" }, { id: "knowledge-base", label: "知识库" },
  ] },
];

const pageLabels = Object.fromEntries(navGroups.flatMap((group) => group.page ? [[group.page, group.label]] : (group.children ?? []).map((item) => [item.id, item.label]))) as Record<PageId, string>;
const commandItems = navGroups.flatMap((group) => group.page ? [{ id: group.page, label: group.label, icon: group.icon }] : (group.children ?? []).map((item) => ({ ...item, icon: group.icon })));

const pageRecordActions: Partial<Record<PageId, string[]>> = {
  projects: ["添加项目资源"], meetings: ["新建会议"], "work-log": ["保存工作日志"],
  investments: ["记录投资交易"], bills: ["记录账单", "导入账单 CSV"],
  import: ["导入知识文件"], categories: ["新建知识分类", "编辑读书笔记模板", "编辑技术文档模板", "编辑灵感模板"], "knowledge-graph": ["处理知识连接"],
  "knowledge-base": ["连接第三方知识库"], health: ["记录健康指标", "连接健康数据"],
  social: ["添加联系人"], hobbies: ["添加兴趣内容"], "skill-list": ["新建 Skill", "运行复盘 Skill"],
};

const initialTasks: Task[] = [
  { id: 1, title: "完成 LifeOS 项目骨架", project: "LifeOS", done: false, priority: "高", status: "下一步行动", due: "今天", tags: ["产品"] },
  { id: 2, title: "整理本周核心目标", project: "个人成长", done: false, priority: "中", status: "收集箱", due: "本周五", tags: ["复盘"] },
  { id: 3, title: "复盘六月资产配置", project: "财富管理", done: true, priority: "中", status: "下一步行动", due: "已完成", tags: ["财务"] },
];

const initialHabits: Habit[] = [
  { id: 1, name: "晨间阅读", streak: 12, done: true },
  { id: 2, name: "运动 30 分钟", streak: 6, done: false },
  { id: 3, name: "每日复盘", streak: 21, done: false },
];

const initialRoutines: Routine[] = [
  { id: 1, name: "晨间拉伸", time: "07:30", category: "健康", done: true },
  { id: 2, name: "整理房间", time: "08:00", category: "生活", done: false },
];

const notes: Note[] = [
  { id: 1, title: "如何构建真正可持续的个人系统", tag: "系统思考", date: "今天" },
  { id: 2, title: "本地优先软件的设计原则", tag: "技术", date: "昨天" },
  { id: 3, title: "季度复盘：哪些选择值得重复", tag: "复盘", date: "7 月 11 日" },
];

const subscribeToDate = () => () => {};
const getServerDateLabel = () => "今天";
const getClientDateLabel = () => new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "long",
  day: "numeric",
  weekday: "long",
}).format(new Date());

function useStoredState<T>(key: string, fallback: T) {
  const [value, setValue] = useState<T>(fallback);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(key);
      if (saved) {
        const parsed = JSON.parse(saved) as T;
        queueMicrotask(() => setValue(parsed));
      }
    } catch {
      window.localStorage.removeItem(key);
    } finally {
      setReady(true);
    }
  }, [key]);

  useEffect(() => {
    if (!ready) return;
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { console.error(`Unable to persist ${key}`); }
  }, [key, ready, value]);

  useEffect(() => {
    const synchronize = (event: StorageEvent) => {
      if (event.key !== key || event.newValue === null) return;
      try { setValue(JSON.parse(event.newValue) as T); } catch { /* Ignore invalid writes from another tab. */ }
    };
    window.addEventListener("storage", synchronize);
    return () => window.removeEventListener("storage", synchronize);
  }, [key]);

  return [value, setValue] as const;
}

export function LifeDashboard() {
  const [active, setActive] = useState<PageId>("dashboard");
  const [tasks, setTasks] = useStoredState<Task[]>("lifeos.tasks", initialTasks);
  const [habits, setHabits] = useStoredState<Habit[]>("lifeos.habits", initialHabits);
  const [taskDraft, setTaskDraft] = useState("");
  const [focus, setFocus] = useStoredState("lifeos.focus", "把 LifeOS 从想法变成每天真正使用的系统");
  const [editingFocus, setEditingFocus] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState("");
  const [composer, setComposer] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [records, setRecords] = useStoredState<ComposerRecord[]>("lifeos.composer-records", []);
  const todayLabel = useSyncExternalStore(subscribeToDate, getClientDateLabel, getServerDateLabel);
  const restoreInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((value) => !value);
      }
      if (event.key === "Escape") setCommandOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const completed = useMemo(() => tasks.filter((task) => task.done).length, [tasks]);
  const habitDone = useMemo(() => habits.filter((habit) => habit.done).length, [habits]);

  function addTask(event: FormEvent) {
    event.preventDefault();
    const title = taskDraft.trim();
    if (!title) return;
    const tags = title.match(/#[^\s#!]+/g)?.map((tag) => tag.slice(1)) ?? [];
    const priority = title.includes("!高优") ? "高" : title.includes("!低优") ? "低" : "中";
    const due = title.includes("今天") ? "今天" : title.includes("明天") ? "明天" : title.includes("周五") ? "本周五" : "未设置";
    const cleanTitle = title.replace(/#[^\s#!]+|!(高优|低优)/g, "").trim();
    setTasks([{ id: Date.now(), title: cleanTitle, project: "收集箱", done: false, priority, status: "收集箱", due, tags }, ...tasks]);
    setTaskDraft("");
  }

  function toggleTask(id: number) {
    setTasks(tasks.map((task) => (task.id === id ? { ...task, done: !task.done } : task)));
  }

  function toggleHabit(id: number) {
    setHabits(habits.map((habit) => (habit.id === id ? { ...habit, done: !habit.done } : habit)));
  }

  function navigate(page: PageId) {
    setActive(page);
    setCommandOpen(false);
    setCommandQuery("");
  }

  const title = pageLabels[active] ?? "仪表盘";

  function handleWorkspaceClick(event: React.MouseEvent<HTMLElement>) {
    const target = (event.target as HTMLElement).closest<HTMLElement>("[data-action]");
    const action = target?.dataset.action;
    if (!action) return;
    if (action === "运行复盘 Skill") {
      const pending = tasks.filter((task) => !task.done);
      setRecords((items) => [{
        id: Date.now(),
        action,
        title: "晚间复盘提纲",
        details: pending.length > 0 ? `剩余 ${pending.length} 项：${pending.slice(0, 3).map((task) => task.title).join("、")}` : "今天的任务已全部完成，可以记录收获与明日重点。",
        createdAt: new Date().toISOString(),
      }, ...items]);
      setToast("复盘提纲已生成");
      window.setTimeout(() => setToast(""), 2600);
      return;
    }
    setComposer(action);
  }

  function saveComposer(action: string, entryTitle: string, details: string) {
    setRecords([{ id: Date.now(), action, title: entryTitle, details, createdAt: new Date().toISOString() }, ...records]);
    setComposer(null);
    setToast(`${action}已保存`);
    window.setTimeout(() => setToast(""), 2600);
  }

  function removeRecord(id: number) {
    setRecords((items) => items.filter((record) => record.id !== id));
  }

  function exportData() {
    const data = Object.fromEntries(Object.keys(window.localStorage).filter((key) => key.startsWith("lifeos.")).map((key) => [key, JSON.parse(window.localStorage.getItem(key) ?? "null")]));
    const blob = new Blob([JSON.stringify({ schemaVersion: 1, exportedAt: new Date().toISOString(), data }, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `lifeos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    setToast("数据已导出");
  }

  async function restoreData(file: File) {
    try {
      const backup = JSON.parse(await file.text()) as { schemaVersion?: number; data?: Record<string, unknown> };
      if (backup.schemaVersion !== 1 || !backup.data || Object.keys(backup.data).some((key) => !key.startsWith("lifeos."))) throw new Error("invalid_backup");
      Object.entries(backup.data).forEach(([key, value]) => window.localStorage.setItem(key, JSON.stringify(value)));
      window.location.reload();
    } catch {
      setToast("恢复失败：备份文件无效");
      window.setTimeout(() => setToast(""), 3000);
    }
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark">L</span><span>LifeOS</span></div>
        <p className="eyebrow sidebar-label">你的个人操作系统</p>
        <nav aria-label="主导航" className="nav-groups">
          {navGroups.map((group) => {
            const groupActive = group.page === active || group.children?.some((item) => item.id === active);
            return <div className={`nav-group ${groupActive ? "group-active" : ""}`} key={group.id}>
              <button className={`nav-item ${group.page === active ? "active" : ""}`} onClick={() => navigate(group.page ?? group.children![0].id)}>
                <span className="nav-icon">{group.icon}</span><span>{group.label}</span>
              </button>
              {group.children && <div className="subnav">{group.children.map((item) => <button key={item.id} className={active === item.id ? "active" : ""} onClick={() => navigate(item.id)}>{item.label}</button>)}</div>}
            </div>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-pill"><span className="status-dot" />本地优先 · 数据已保存</div>
          <button className="command-button" onClick={() => setCommandOpen(true)}><span>快速导航</span><kbd>⌘ K</kbd></button>
        </div>
      </aside>

      <section className="workspace" onClick={handleWorkspaceClick}>
        <header className="topbar">
          <div><p className="eyebrow">{todayLabel}</p><h1>{title}</h1></div>
          <div className="top-actions"><button className="utility-button" onClick={exportData}>导出</button><input ref={restoreInput} type="file" accept="application/json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void restoreData(file); event.target.value = ""; }} /><button className="utility-button" onClick={() => restoreInput.current?.click()}>恢复</button><button className="icon-button" aria-label="通知" onClick={() => setToast("暂无新通知")}>◌<span className="notification" /></button><div className="avatar">L</div></div>
        </header>

        {active === "dashboard" && (
          <div className="dashboard-grid">
            <section className="focus-card span-8">
              <div className="section-heading"><div><p className="eyebrow accent">TODAY · FOCUS</p><h2>今天，只做好这一件事</h2></div><button className="text-button" onClick={() => setEditingFocus(!editingFocus)}>编辑</button></div>
              {editingFocus ? (
                <form onSubmit={(event) => { event.preventDefault(); setEditingFocus(false); }}><input className="focus-input" value={focus} onChange={(event) => setFocus(event.target.value)} autoFocus /></form>
              ) : <p className="focus-text">{focus}</p>}
              <div className="focus-footer"><span className="focus-number">01</span><span>今日核心目标</span><div className="line" /></div>
            </section>

            <section className="day-card span-4">
              <div className="day-score"><span>今日状态</span><strong>82</strong></div>
              <div className="score-track"><span style={{ width: "82%" }} /></div>
              <div className="score-grid"><div><small>精力</small><b>良好</b></div><div><small>节奏</small><b>稳定</b></div><div><small>专注</small><b>深入</b></div></div>
            </section>

            <section className="metric-card span-3"><span className="metric-icon action">✓</span><p>行动完成</p><strong>{completed}<small> / {tasks.length}</small></strong><span className="trend positive">↑ 本周 +12%</span></section>
            <section className="metric-card span-3"><span className="metric-icon wealth">¥</span><p>本月结余</p><strong>¥8,420</strong><span className="trend positive">↑ 较上月 +8%</span></section>
            <section className="metric-card span-3"><span className="metric-icon knowledge">◇</span><p>知识沉淀</p><strong>24<small> 篇</small></strong><span className="trend">本月新增 6 篇</span></section>
            <section className="metric-card span-3"><span className="metric-icon life">○</span><p>习惯达成</p><strong>{habitDone}<small> / {habits.length}</small></strong><span className="trend positive">连续保持 12 天</span></section>

            <section className="quick-strip span-12">
              <div><p className="eyebrow">快捷入口</p><h3>随手记录，立即进入系统</h3></div>
              <button onClick={() => navigate("new-task")}>＋ 新建任务</button><button onClick={() => navigate("bills")}>¥ 记一笔账</button><button onClick={() => navigate("work-log")}>▤ 写工作日志</button><button onClick={() => navigate("import")}>⇧ 导入资料</button>
            </section>

            <section className="reminder-panel span-12">
              <div className="section-heading"><div><p className="eyebrow">动态提醒</p><h3>需要你留意</h3></div><span className="mini-count">3 条</span></div>
              <div className="reminder-grid"><button onClick={() => navigate("task-list")}><span className="alert-dot urgent" /><b>1 项任务今天到期</b><small>LifeOS MVP · 18:00</small></button><button onClick={() => navigate("bills")}><span className="alert-dot" /><b>信用卡账单即将到期</b><small>还款日 · 7 月 20 日</small></button><button onClick={() => navigate("social")}><span className="alert-dot calm" /><b>本周联系父母</b><small>距离上次联系 12 天</small></button></div>
            </section>

            <TaskPanel tasks={tasks} taskDraft={taskDraft} setTaskDraft={setTaskDraft} addTask={addTask} toggleTask={toggleTask} onOpen={() => navigate("task-list")} className="span-7" />
            <HabitPanel habits={habits} toggleHabit={toggleHabit} className="span-5" />

            <section className="panel span-7">
              <div className="section-heading"><div><p className="eyebrow">知识库</p><h3>最近沉淀</h3></div><button className="text-button" onClick={() => navigate("knowledge-base")}>查看全部 →</button></div>
              <div className="note-list">{notes.map((note) => <button className="note-row" key={note.id} onClick={() => navigate("knowledge-base")}><span className="note-glyph">{note.title.slice(0, 1)}</span><span><b>{note.title}</b><small>{note.tag} · {note.date}</small></span><i>↗</i></button>)}</div>
            </section>
            <section className="ai-card span-5">
              <div className="ai-orb">✦</div><p className="eyebrow">SKILL</p><h3>让 Skill 替你整理今天</h3><p>基于任务、笔记和习惯，生成一份晚间复盘草稿。</p><button onClick={() => navigate("skill-list")}>查看 Skill <span>→</span></button>
            </section>
          </div>
        )}

        {active === "new-task" && <TaskCreatePage tasks={tasks} setTasks={setTasks} />}
        {active === "task-list" && <TaskListPage tasks={tasks} setTasks={setTasks} />}
        {(["projects", "meetings", "work-log"] as PageId[]).includes(active) && <WorkPage page={active} setTasks={setTasks} />}
        {active === "investments" && <WealthPage mode="investment" />}
        {active === "bills" && <WealthPage mode="finance" />}
        {(["import", "categories", "knowledge-graph", "knowledge-base"] as PageId[]).includes(active) && <KnowledgePage page={active} />}
        {(["daily-life", "health", "social", "hobbies"] as PageId[]).includes(active) && <LifePage page={active} habits={habits} toggleHabit={toggleHabit} />}
        {active === "skill-list" && <SkillPage tasks={tasks} />}
        {pageRecordActions[active] && <DomainRecordPanel records={records.filter((record) => pageRecordActions[active]?.includes(record.action))} onRemove={removeRecord} />}
      </section>

      {commandOpen && <div className="modal-backdrop" onMouseDown={() => setCommandOpen(false)}><div className="command-modal" onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label="快速导航"><input autoFocus value={commandQuery} onChange={(event) => setCommandQuery(event.target.value)} onKeyDown={(event) => { const first = commandItems.find((item) => item.label.toLowerCase().includes(commandQuery.trim().toLowerCase())); if (event.key === "Enter" && first) navigate(first.id); }} placeholder="输入页面名称…" /><div>{commandItems.filter((item) => item.label.toLowerCase().includes(commandQuery.trim().toLowerCase())).map((item) => <button key={item.id} onClick={() => navigate(item.id)}><span>{item.icon}</span>{item.label}<kbd>↵</kbd></button>)}</div></div></div>}
      {composer && <ActionComposer action={composer} onClose={() => setComposer(null)} onSave={saveComposer} />}
      {toast && <div className="toast" role="status">✓ {toast}</div>}
    </main>
  );
}

function TaskPanel({ tasks, taskDraft, setTaskDraft, addTask, toggleTask, onOpen, className }: { tasks: Task[]; taskDraft: string; setTaskDraft: (value: string) => void; addTask: (event: FormEvent) => void; toggleTask: (id: number) => void; onOpen?: () => void; className?: string }) {
  return <section className={`panel ${className ?? ""}`}><div className="section-heading"><div><p className="eyebrow">任务管理</p><h3>当前任务</h3></div>{onOpen && <button className="text-button" onClick={onOpen}>查看列表 →</button>}</div><form className="quick-add" onSubmit={addTask}><input value={taskDraft} onChange={(event) => setTaskDraft(event.target.value)} placeholder="添加一项任务…" aria-label="添加任务" /><button>＋</button></form><div className="task-list">{tasks.map((task) => <label className={`task-row ${task.done ? "done" : ""}`} key={task.id}><input type="checkbox" checked={task.done} onChange={() => toggleTask(task.id)} /><span className="checkmark">✓</span><span><b>{task.title}</b><small>{task.project}{task.attachments?.length ? ` · ${task.attachments.length} 个附件` : ""}</small></span></label>)}</div></section>;
}

function HabitPanel({ habits, toggleHabit, className }: { habits: Habit[]; toggleHabit: (id: number) => void; className?: string }) {
  return <section className={`panel ${className ?? ""}`}><div className="section-heading"><div><p className="eyebrow">生活管理</p><h3>今日习惯</h3></div><span className="mini-count">{habits.filter((habit) => habit.done).length}/{habits.length}</span></div><div className="habit-list">{habits.map((habit) => <button key={habit.id} className={`habit-row ${habit.done ? "done" : ""}`} onClick={() => toggleHabit(habit.id)}><span className="habit-check">✓</span><span><b>{habit.name}</b><small>连续 {habit.streak} 天</small></span><i>{habit.done ? "已完成" : "待打卡"}</i></button>)}</div></section>;
}

function Insight({ title, value, copy }: { title: string; value: string; copy: string }) { return <section className="insight span-4"><p className="eyebrow">{title}</p><strong>{value}</strong><p>{copy}</p><div className="insight-lines"><i /><i /><i /></div></section>; }

function TaskCreatePage({ tasks, setTasks }: { tasks: Task[]; setTasks: Dispatch<SetStateAction<Task[]>> }) {
  const [title, setTitle] = useState("");
  const [project, setProject] = useState("LifeOS");
  const [priority, setPriority] = useState<Task["priority"]>("中");
  const [status, setStatus] = useState<Task["status"]>("收集箱");
  const [due, setDue] = useState("");
  const [attachments, setAttachments] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  function submit(event: FormEvent) { event.preventDefault(); if (!title.trim()) return; setTasks([{ id: Date.now(), title: title.trim(), project, done: false, priority, status, due: due || "未设置", tags: [], attachments }, ...tasks]); setTitle(""); setAttachments([]); }
  return <div className="page-grid"><section className="panel span-8"><div className="section-heading"><div><p className="eyebrow">任务管理 · 快速捕获</p><h3>新建任务</h3></div><span className="soft-badge">支持自然语言</span></div><form className="detail-form" onSubmit={submit}><label className="full"><span>任务内容</span><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="例如：周五前提交报告 #工作 !高优" autoFocus /><small>支持 #标签、!高优、今天 / 明天 / 周五等表达</small></label><label><span>所属项目</span><select value={project} onChange={(event) => setProject(event.target.value)}><option>LifeOS</option><option>个人成长</option><option>财富管理</option><option>收集箱</option></select></label><label><span>GTD 状态</span><select value={status} onChange={(event) => setStatus(event.target.value as Task["status"])}><option>收集箱</option><option>下一步行动</option><option>等待他人</option><option>将来/也许</option></select></label><label><span>优先级</span><select value={priority} onChange={(event) => setPriority(event.target.value as Task["priority"])}><option>高</option><option>中</option><option>低</option></select></label><label><span>截止日期</span><input type="date" value={due} onChange={(event) => setDue(event.target.value)} /></label><div className="attachment-box full"><input ref={fileInput} type="file" multiple hidden onChange={(event) => setAttachments(Array.from(event.target.files ?? []).map((file) => file.name))} /><button type="button" className="secondary-button" onClick={() => fileInput.current?.click()}>添加附件</button>{attachments.length > 0 ? <span>{attachments.length} 个文件：{attachments.join("、")}</span> : <small>支持文档、图片和表格；文件名会随任务保存。</small>}</div><div className="form-actions full"><button type="submit" className="primary-button">保存任务</button></div></form></section><section className="feature-stack span-4"><article><p className="eyebrow">关联能力</p><h3>让任务带着上下文</h3><ul><li>关联项目与里程碑</li><li>链接知识库笔记</li><li>设置重复规则与提醒</li></ul></article><Insight title="收集箱" value={`${tasks.filter((task) => task.status === "收集箱").length} 项`} copy="先捕获，不急着分类；每日清空一次收集箱。" /></section></div>;
}

function TaskListPage({ tasks, setTasks }: { tasks: Task[]; setTasks: Dispatch<SetStateAction<Task[]>> }) {
  const [filter, setFilter] = useState("全部");
  const [view, setView] = useState("列表");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingTitle, setEditingTitle] = useState("");
  const filtered = tasks.filter((task) => filter === "全部" || (filter === "今日" && task.due === "今天") || (filter === "已逾期" && task.due === "已逾期") || task.status === filter);
  const toggle = (id: number) => setTasks((items) => items.map((task) => task.id === id ? { ...task, done: !task.done } : task));
  const remove = (id: number) => setTasks((items) => items.filter((task) => task.id !== id));
  const saveEdit = (id: number) => { if (editingTitle.trim()) setTasks((items) => items.map((task) => task.id === id ? { ...task, title: editingTitle.trim() } : task)); setEditingId(null); };
  return <div className="dashboard-grid"><section className="panel span-12"><div className="section-heading"><div><p className="eyebrow">任务管理 · GTD</p><h3>任务列表</h3></div><div className="segmented">{["列表", "看板", "四象限"].map((item) => <button className={view === item ? "active" : ""} onClick={() => setView(item)} key={item}>{item}</button>)}</div></div><div className="filter-row">{["全部", "今日", "已逾期", "收集箱", "下一步行动", "等待他人", "将来/也许"].map((item) => <button className={filter === item ? "active" : ""} onClick={() => setFilter(item)} key={item}>{item}</button>)}</div><div className={`advanced-task-list view-${view}`}>{filtered.map((task) => <article className={task.done ? "done" : ""} key={task.id}><button className="task-toggle" onClick={() => toggle(task.id)}>✓</button><span className={`priority p-${task.priority ?? "中"}`}>{task.priority ?? "中"}</span><div>{editingId === task.id ? <input className="inline-edit" value={editingTitle} onChange={(event) => setEditingTitle(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") saveEdit(task.id); if (event.key === "Escape") setEditingId(null); }} autoFocus /> : <b>{task.title}</b>}<small>{task.project} · {task.status ?? "收集箱"} {task.tags?.map((tag) => `#${tag}`).join(" ")}{task.attachments?.length ? ` · 📎 ${task.attachments.length}` : ""}</small></div><time>{task.due ?? "未设置"}</time><div className="row-actions">{editingId === task.id ? <button onClick={() => saveEdit(task.id)}>保存</button> : <button onClick={() => { setEditingId(task.id); setEditingTitle(task.title); }}>编辑</button>}<button onClick={() => remove(task.id)}>删除</button></div></article>)}{filtered.length === 0 && <p className="empty-state">当前筛选条件下没有任务。</p>}</div></section><section className="metric-card span-3"><p>今日任务</p><strong>{tasks.filter((task) => task.due === "今天").length}</strong><span className="trend">聚焦可完成事项</span></section><section className="metric-card span-3"><p>下一步行动</p><strong>{tasks.filter((task) => task.status === "下一步行动" && !task.done).length}</strong><span className="trend">保持清晰</span></section><section className="metric-card span-3"><p>等待他人</p><strong>{tasks.filter((task) => task.status === "等待他人").length}</strong><span className="trend">定期跟进</span></section><section className="metric-card span-3"><p>本周完成率</p><strong>{Math.round(tasks.filter((task) => task.done).length / Math.max(tasks.length, 1) * 100)}%</strong><span className="trend positive">持续推进</span></section></div>;
}

function WorkPage({ page, setTasks }: { page: PageId; setTasks: Dispatch<SetStateAction<Task[]>> }) {
  const [view, setView] = useState("看板");
  const content: Record<string, { eyebrow: string; title: string; cards: Array<[string, string, string]> }> = {
    projects: { eyebrow: "工作管理", title: "推进中的项目", cards: [["LifeOS MVP", "产品构建", "进行中 · 68%"], ["第三季度规划", "个人成长", "规划中 · 35%"], ["家庭数字档案", "生活系统", "待启动"]] },
    meetings: { eyebrow: "工作管理", title: "最近会议", cards: [["产品周会", "LifeOS", "今天 10:00"], ["季度目标对齐", "个人成长", "7 月 12 日"], ["技术方案评审", "LifeOS", "7 月 10 日"]] },
    "work-log": { eyebrow: "工作管理", title: "工作日志", cards: [["完成导航信息架构", "LifeOS", "今天"], ["整理首版数据模型", "LifeOS", "昨天"], ["确认 MVP 范围", "产品", "7 月 12 日"]] },
  };
  const current = content[page] ?? content.projects;
  if (page === "projects") return <div className="dashboard-grid"><section className="panel span-12"><div className="section-heading"><div><p className="eyebrow">工作管理 · 项目跟踪</p><h3>推进中的项目</h3></div><div className="segmented">{["看板", "列表", "时间轴", "甘特图"].map((item) => <button className={view === item ? "active" : ""} onClick={() => setView(item)} key={item}>{item}</button>)}</div></div><div className="project-grid">{current.cards.map(([title, meta, status], index) => <article key={title}><div className="project-top"><span>{meta}</span><i>{status}</i></div><h3>{title}</h3><p>{index === 0 ? "完成核心模块、同步接口与桌面端准备" : "明确目标、里程碑与阶段性交付物"}</p><div className="progress"><i style={{width: `${[68,35,8][index]}%`}} /></div><div className="milestones"><span>里程碑 {[3,2,0][index]}/4</span><span>关联资料 {[8,4,2][index]}</span></div></article>)}</div></section><Insight title="本周推进" value="7 项" copy="关键工作都在计划内，LifeOS MVP 是当前最需要保护的项目。" /><section className="panel span-8"><div className="section-heading"><div><p className="eyebrow">资源关联</p><h3>项目资料与交付物</h3></div><button data-action="添加项目资源" className="primary-small">＋ 添加资源</button></div><div className="resource-row"><span>◇ 技术架构说明</span><span>▤ 产品需求文档</span><span>✓ MVP 验收清单</span></div></section></div>;
  if (page === "meetings") return <div className="page-grid"><section className="panel span-8"><div className="section-heading"><div><p className="eyebrow">工作管理 · 会议纪要</p><h3>结构化会议记录</h3></div><button data-action="新建会议" className="primary-small">＋ 新建会议</button></div><div className="meeting-list">{current.cards.map(([title, meta, status], index) => <article key={title}><div><span className="soft-badge">{status}</span><h3>{title}</h3><p>{meta} · 参会 4 人</p></div><ul><li>决议：{index === 0 ? "本周完成导航与核心数据结构" : "确认下一阶段目标和负责人"}</li><li>待办：整理结论并同步相关项目</li></ul><button onClick={() => setTasks((items) => [{ id: Date.now() + index, title: `${title}：跟进会议待办`, project: meta, done: false, priority: "中", status: "下一步行动", due: "本周五", tags: ["会议"] }, ...items])}>转为任务</button></article>)}</div></section><section className="feature-stack span-4"><article><p className="eyebrow">会议模板</p><h3>从讨论到行动</h3><ul><li>参会人、议题与背景</li><li>决议与负责人</li><li>Action Items 与截止日期</li></ul></article><article className="integration-card"><span>AI 可选能力</span><h3>语音转写与摘要</h3><p>接口位已预留，接入模型后启用。</p></article></section></div>;
  return <div className="page-grid"><section className="panel span-8"><div className="section-heading"><div><p className="eyebrow">工作管理 · 工作日志</p><h3>今日复盘</h3></div><button data-action="保存工作日志" className="primary-small">保存日志</button></div><div className="journal-form"><label><span>今日产出</span><textarea defaultValue="完成 LifeOS 模块功能细化与任务流程设计。" /></label><label><span>问题与解决方案</span><textarea placeholder="记录遇到的问题、判断过程和解决方式…" /></label><label><span>明日计划</span><textarea placeholder="列出明天最重要的 1–3 件事…" /></label></div><div className="tag-row"><span>#产品构建</span><span>#系统设计</span><span>#深度工作</span></div></section><section className="feature-stack span-4"><Insight title="今日工时" value="6.5h" copy="LifeOS 4.2h · 规划 1.3h · 沟通 1.0h" /><article><p className="eyebrow">历史回溯</p><h3>按标签检索日志</h3><div className="tag-cloud"><span>#Bug修复 8</span><span>#客户沟通 5</span><span>#产品 12</span></div></article></section></div>;
}

function WealthPage({ mode }: { mode: "investment" | "finance" }) {
  const [period, setPeriod] = useState("本月");
  const [financeFilter, setFinanceFilter] = useState("全部");
  const bills = [
    { title: "工资收入", meta: "招商银行 · 工资 · 7 月 10 日", amount: "+¥18,600", type: "收入" },
    { title: "住房与物业", meta: "支付宝 · 居住 · 7 月 8 日", amount: "-¥4,280", type: "支出" },
    { title: "日常消费", meta: "微信 · 餐饮 · 今天", amount: "-¥126", type: "待分类" },
  ];
  if (mode === "finance") return <div className="dashboard-grid"><section className="wealth-hero span-8"><p className="eyebrow">财务管理 · 本月结余</p><strong>¥8,420</strong><span>收入 ¥21,600 · 支出 ¥13,180</span><div className="bars">{[38,52,45,66,61,78,72,88,82,94,90,100].map((height, i) => <i key={i} style={{height: `${height}%`}} />)}</div></section><Insight title="储蓄率" value="42%" copy="高于过去六个月均值 6%，当前现金流健康。" /><section className="panel span-8"><div className="section-heading"><div><p className="eyebrow">账单列表</p><h3>最近收支</h3></div><button data-action="记录账单" className="primary-small">＋ 记录账单</button></div><div className="filter-row">{["全部", "收入", "支出", "待分类"].map((item) => <button key={item} className={financeFilter === item ? "active" : ""} onClick={() => setFinanceFilter(item)}>{item}</button>)}</div><div className="work-list">{bills.filter((bill) => financeFilter === "全部" || bill.type === financeFilter).map((bill) => <article key={bill.title}><span><b>{bill.title}</b><small>{bill.meta}</small></span><i className={bill.type === "收入" ? "positive" : ""}>{bill.amount}</i></article>)}</div></section><section className="panel span-4"><p className="eyebrow">预算执行</p><h3>七月预算</h3><div className="budget-list"><div><span>餐饮</span><b>¥1,860 / 3,000</b><i><em style={{width:"62%"}} /></i></div><div><span>交通</span><b>¥620 / 1,200</b><i><em style={{width:"52%"}} /></i></div><div><span>居住</span><b>¥4,280 / 4,500</b><i><em className="warning" style={{width:"95%"}} /></i></div></div></section><section className="panel span-12"><div className="section-heading"><div><p className="eyebrow">账户管理</p><h3>多账户余额</h3></div><button data-action="导入账单 CSV" className="text-button">导入 CSV / Excel</button></div><div className="asset-grid"><div><span>银行卡</span><b>¥42,800</b><small>2 个账户</small></div><div><span>信用卡</span><b>-¥3,280</b><small>7 月 20 日还款</small></div><div><span>电子钱包</span><b>¥2,630</b><small>微信 / 支付宝</small></div><div><span>现金</span><b>¥860</b><small>手动维护</small></div></div></section></div>;
  return <div className="dashboard-grid"><section className="wealth-hero span-8"><p className="eyebrow">投资管理 · 净资产</p><strong>¥286,420</strong><span>本月增长 ¥8,420 · +3.0%</span><div className="bars">{[38,52,45,66,61,78,72,88,82,94,90,100].map((height, i) => <i key={i} style={{height: `${height}%`}} />)}</div></section><Insight title="本月收益" value="+3.0%" copy="资产波动仍在计划范围内，保持当前配置。" /><section className="panel span-8"><div className="section-heading"><div><p className="eyebrow">投资列表</p><h3>基金与股票</h3></div><div className="segmented">{["今日","本月","今年"].map((item) => <button className={period === item ? "active" : ""} onClick={() => setPeriod(item)} key={item}>{item}</button>)}</div></div><div className="holding-table"><div className="table-head"><span>标的</span><span>持仓</span><span>成本 / 现价</span><span>收益</span></div><article><b>沪深 300 ETF</b><span>12,000 份</span><span>3.82 / 4.06</span><i className="positive">+6.28%</i></article><article><b>全球科技指数</b><span>36,200 份</span><span>1.46 / 1.61</span><i className="positive">+10.27%</i></article><article><b>价值精选</b><span>8,500 份</span><span>2.31 / 2.24</span><i>-3.03%</i></article></div></section><section className="panel span-4"><p className="eyebrow">资产配置</p><h3>分散度分析</h3><div className="donut"><div><b>48%</b><small>指数基金</small></div></div><div className="legend"><span><i />指数基金 48%</span><span><i />股票 23%</span><span><i />现金 22%</span><span><i />其他 7%</span></div></section><section className="panel span-12"><div className="section-heading"><div><p className="eyebrow">交易与复盘</p><h3>最近交易流水</h3></div><button data-action="记录投资交易" className="primary-small">＋ 记录交易</button></div><div className="work-list"><article><span><b>定投沪深 300 ETF</b><small>买入 · 手续费 ¥2.60</small></span><i>¥2,000</i></article><article><span><b>全球科技指数分红再投</b><small>红利 · 自动再投资</small></span><i className="positive">+¥326</i></article></div><div className="note-callout"><b>买入逻辑</b><span>保持长期资产配置纪律，不因短期波动改变计划。</span></div></section></div>;
}

function KnowledgePage({ page }: { page: PageId }) {
  const [graphScope, setGraphScope] = useState("全局");
  const [selectedNode, setSelectedNode] = useState("LifeOS");
  if (page === "import") return <div className="page-grid"><section className="panel span-8"><div className="section-heading"><div><p className="eyebrow">知识库 · 文件导入</p><h3>把资料带回自己的系统</h3></div><span className="soft-badge">本地处理优先</span></div><button data-action="导入知识文件" className="drop-zone"><b>拖拽文件或文件夹到这里</b><span>支持 Markdown、PDF、Word、图片和网页文件</span><small>选择文件</small></button><div className="import-queue"><article><span>PDF</span><div><b>本地优先软件设计.pdf</b><small>12.4 MB · 正在提取文本</small></div><i>68%</i></article><article><span>MD</span><div><b>读书笔记文件夹</b><small>24 个文件 · 保留目录结构</small></div><i className="positive">完成</i></article></div></section><section className="feature-stack span-4"><article><p className="eyebrow">OCR 识别</p><h3>图片也可以被搜索</h3><p>OCR 接口已预留，当前版本展示处理队列。</p></article><article><p className="eyebrow">导入规则</p><ul><li>原文件保持不变</li><li>自动提取标题与日期</li><li>重复内容先提示再处理</li></ul></article></section></div>;
  if (page === "categories") return <div className="dashboard-grid"><section className="panel span-8"><div className="section-heading"><div><p className="eyebrow">知识库 · 分类管理</p><h3>三种方式组织同一份知识</h3></div><button data-action="新建知识分类" className="primary-small">＋ 新建分类</button></div><div className="organize-grid"><article><span>文件夹</span><h3>物理归类</h3><p>工作 / 学习 / 生活 / 归档</p><b>12 个文件夹</b></article><article><span>标签</span><h3>主题关联</h3><p>#系统思考 #技术 #复盘 #投资</p><b>36 个标签</b></article><article><span>MOC</span><h3>内容地图</h3><p>个人系统 · 本地优先 · 知识方法</p><b>6 张地图</b></article></div><div className="template-list"><h3>元数据模板</h3><article><b>读书笔记</b><span>作者 · 评分 · 状态 · 摘录</span><button data-action="编辑读书笔记模板">编辑</button></article><article><b>技术文档</b><span>技术栈 · 难度 · 适用项目</span><button data-action="编辑技术文档模板">编辑</button></article><article><b>灵感碎片</b><span>来源 · 主题 · 待发展</span><button data-action="编辑灵感模板">编辑</button></article></div></section><Insight title="已归类" value="86%" copy="还有 14 篇内容留在收集箱，建议本周完成整理。" /></div>;
  if (page === "knowledge-graph") return <div className="page-grid"><section className="panel span-8"><div className="section-heading"><div><p className="eyebrow">知识库 · 知识图谱</p><h3>发现内容之间的连接</h3></div><div className="segmented">{["全局", "局部"].map((scope) => <button key={scope} className={graphScope === scope ? "active" : ""} onClick={() => setGraphScope(scope)}>{scope}</button>)}</div></div><div className={`graph-canvas scope-${graphScope}`}>{["LifeOS", "本地优先", "任务管理", "知识方法", "数据主权"].map((node, index) => (graphScope === "全局" || node === selectedNode || node === "LifeOS") && <button key={node} className={`node n${index + 1} ${selectedNode === node ? "selected" : ""}`} onClick={() => setSelectedNode(node)}>{node}</button>)}<i className="edge e1" /><i className="edge e2" /><i className="edge e3" /><i className="edge e4" /></div></section><section className="feature-stack span-4"><article><p className="eyebrow">当前节点</p><h3>{selectedNode}</h3><ul><li>入链 8 · 出链 12</li><li>关联项目 3</li><li>最近更新：今天</li></ul></article><article><p className="eyebrow">未链接提及</p><h3>发现 5 个潜在连接</h3><button data-action="处理知识连接" className="secondary-button">逐条处理</button></article></section></div>;
  return <div className="page-grid"><section className="panel span-8"><div className="section-heading"><div><p className="eyebrow">知识库 · 第三方链接</p><h3>统一检索外部知识</h3></div><button data-action="连接第三方知识库" className="primary-small">＋ 连接知识库</button></div><div className="connector-list"><article><span className="connector-icon">N</span><div><b>Notion · 工作资料</b><small>只读索引 · 286 个页面 · 10 分钟前同步</small></div><i className="positive">已连接</i></article><article><span className="connector-icon">语</span><div><b>语雀 · 技术文档</b><small>只读索引 · 94 篇文档</small></div><i className="positive">已连接</i></article><article><span className="connector-icon">⌘</span><div><b>本地 Obsidian Vault</b><small>本地路径 · 1,248 个 Markdown 文件</small></div><i>待授权</i></article></div><div className="knowledge-cards">{notes.map((note) => <article key={note.id}><span>{note.tag}</span><h4>{note.title}</h4><p>来源：LifeOS 本地知识库 · 支持统一检索与引用标注。</p><small>{note.date}</small></article>)}</div></section><section className="feature-stack span-4"><Insight title="统一索引" value="1,628" copy="来自本地、Notion 和语雀的可检索条目。" /><article><p className="eyebrow">同步原则</p><ul><li>默认只读，避免误覆盖</li><li>明确标注内容来源</li><li>双向同步需单独授权</li></ul></article></section></div>;
}

function LifePage({ page, habits, toggleHabit }: { page: PageId; habits: Habit[]; toggleHabit: (id: number) => void }) {
  const [routines, setRoutines] = useStoredState<Routine[]>("lifeos.routines", initialRoutines);
  const [routineName, setRoutineName] = useState("");
  const [routineTime, setRoutineTime] = useState("09:00");
  const [routineCategory, setRoutineCategory] = useState("生活");
  const [routineForm, setRoutineForm] = useState(false);
  const [hobbyFilter, setHobbyFilter] = useState("全部");
  const hobbies = [
    { icon: "书", title: "《纳瓦尔宝典》", status: "在看", meta: "在读 · 68% · 评分待定", note: "长期主义不是坚持做一件事，而是持续做正确的事。" },
    { icon: "影", title: "Perfect Days", status: "看过", meta: "看过 · ★★★★☆", note: "平凡日常中的秩序与自由。" },
    { icon: "游", title: "京都秋日路线", status: "收藏", meta: "旅行收藏 · 6 个地点", note: "哲学之道、南禅寺与东山步行路线。" },
  ];
  function addRoutine(event: FormEvent) { event.preventDefault(); if (!routineName.trim()) return; setRoutines([...routines, { id: Date.now(), name: routineName.trim(), time: routineTime, category: routineCategory, done: false }]); setRoutineName(""); setRoutineForm(false); }
  if (page === "daily-life") return <div className="dashboard-grid"><HabitPanel habits={habits} toggleHabit={toggleHabit} className="span-7" /><Insight title="最长连续" value="21 天" copy="每日复盘正在成为稳定习惯。" /><section className="panel span-12"><div className="section-heading"><div><p className="eyebrow">生活管理 · 生活日常</p><h3>今天与接下来</h3></div><button className="primary-small" onClick={() => setRoutineForm(!routineForm)}>＋ 添加日常</button></div>{routineForm && <form className="routine-form" onSubmit={addRoutine}><input value={routineName} onChange={(event) => setRoutineName(event.target.value)} placeholder="例如：喝水、阅读、散步" autoFocus /><input type="time" value={routineTime} onChange={(event) => setRoutineTime(event.target.value)} /><select value={routineCategory} onChange={(event) => setRoutineCategory(event.target.value)}><option>生活</option><option>健康</option><option>家庭</option><option>个人成长</option></select><button className="primary-button">保存日常</button></form>}<div className="timeline">{routines.slice().sort((a, b) => a.time.localeCompare(b.time)).map((routine) => <article key={routine.id}><time>{routine.time}</time><button className={`routine-item ${routine.done ? "done" : ""}`} onClick={() => setRoutines((items) => items.map((item) => item.id === routine.id ? { ...item, done: !item.done } : item))}><span className={routine.category === "健康" ? "life" : "work"}><b>{routine.name}</b><small>{routine.category} · {routine.done ? "已完成" : "待完成"}</small></span><i>✓</i></button><button className="delete-button" onClick={() => setRoutines((items) => items.filter((item) => item.id !== routine.id))} aria-label={`删除${routine.name}`}>删除</button></article>)}</div></section></div>;
  if (page === "health") return <div className="dashboard-grid"><section className="panel span-8"><div className="section-heading"><div><p className="eyebrow">生活管理 · 健康追踪</p><h3>身体指标趋势</h3></div><button data-action="记录健康指标" className="primary-small">＋ 记录指标</button></div><div className="health-metrics"><article><span>体重</span><b>68.4 kg</b><small className="positive">本月 -0.8kg</small></article><article><span>睡眠</span><b>7.2 h</b><small>近 7 日均值</small></article><article><span>运动</span><b>4 次</b><small>本周 186 分钟</small></article><article><span>情绪</span><b>8 / 10</b><small>稳定</small></article></div><div className="line-chart">{[54,61,58,68,64,72,70,76,73,80,78,84].map((value, index) => <i key={index} style={{height:`${value}%`}} />)}</div></section><section className="feature-stack span-4"><article><p className="eyebrow">今日情绪</p><h3>平静且专注</h3><div className="mood-scale"><span>低</span><i><em style={{width:"80%"}} /></i><span>高</span></div><textarea placeholder="记录触发情绪的事件…" /></article><article data-action="连接健康数据" className="integration-card"><span>健康数据导入</span><h3>Apple Health / 手环</h3><p>点击配置数据授权。</p></article></section></div>;
  if (page === "social") return <div className="page-grid"><section className="panel span-8"><div className="section-heading"><div><p className="eyebrow">生活管理 · 社交管理</p><h3>重要的人</h3></div><button data-action="添加联系人" className="primary-small">＋ 添加联系人</button></div><div className="people-list"><article><span className="person-avatar">妈</span><div><b>妈妈</b><small>家人 · 上次联系 12 天前</small></div><i className="warning-text">今天联系</i></article><article><span className="person-avatar">L</span><div><b>李明</b><small>朋友 · 上次联系 8 天前</small></div><i>本周联系</i></article><article><span className="person-avatar">W</span><div><b>王老师</b><small>导师 · 上次联系 28 天前</small></div><i>7 月 25 日</i></article></div></section><section className="feature-stack span-4"><Insight title="待联系" value="3 人" copy="定期联络让重要关系不依赖临时想起。" /><article><p className="eyebrow">纪念日</p><h3>接下来 30 天</h3><p>7 月 28 日 · 父母结婚纪念日</p><p>8 月 6 日 · 李明生日</p></article></section></div>;
  const filteredHobbies = hobbies.filter((item) => hobbyFilter === "全部" || item.status === hobbyFilter);
  return <div className="dashboard-grid"><section className="panel span-12"><div className="section-heading"><div><p className="eyebrow">生活管理 · 兴趣爱好</p><h3>影音书游与收藏</h3></div><button data-action="添加兴趣内容" className="primary-small">＋ 添加内容</button></div><div className="segmented wide">{["全部", "想看", "在看", "看过", "收藏"].map((item) => <button key={item} className={hobbyFilter === item ? "active" : ""} onClick={() => setHobbyFilter(item)}>{item}</button>)}</div><div className="hobby-grid">{filteredHobbies.map((item) => <article key={item.title}><span>{item.icon}</span><h3>{item.title}</h3><p>{item.meta}</p><blockquote>{item.note}</blockquote></article>)}</div>{filteredHobbies.length === 0 && <p className="empty-state">这个分类还没有内容。</p>}</section><Insight title="本月投入" value="5 小时" copy="阅读与摄影是投入最多的两个兴趣。" /><section className="panel span-8"><p className="eyebrow">收藏分类</p><div className="resource-row"><span>食谱 18</span><span>旅行攻略 12</span><span>摄影教程 9</span><span>手工项目 5</span></div></section></div>;
}

function SkillPage({ tasks }: { tasks: Task[] }) { const pending = tasks.filter((task) => !task.done); return <div className="dashboard-grid"><section className="synergy-hero span-8"><span className="ai-orb large">✦</span><p className="eyebrow">SKILL 管理</p><h2>把技能变成可迭代的资产。</h2><p>学习、实践、输出形成闭环；每个自动化 Skill 只使用明确授权的数据。</p><div className="prompt-box"><textarea defaultValue={`帮我梳理今天剩余的 ${pending.length} 项任务，并生成晚间复盘提纲。`} /><button data-action="运行复盘 Skill">运行 Skill →</button></div></section><section className="panel span-4"><p className="eyebrow">技能雷达</p><h3>当前能力分布</h3><div className="radar"><span>技术 82</span><span>表达 68</span><span>管理 61</span><span>研究 76</span><span>设计 70</span></div></section><section className="panel span-12"><div className="section-heading"><div><p className="eyebrow">Skill 列表</p><h3>学习—实践—产出</h3></div><button data-action="新建 Skill" className="primary-small">＋ 新建 Skill</button></div><div className="skill-table"><article><div><span className="skill-icon">TS</span><b>TypeScript 架构</b></div><span><i style={{width:"82%"}} /></span><small>进阶 · 最近使用：今天</small><em>3 个项目 · 8 篇输出</em></article><article><div><span className="skill-icon">AI</span><b>AI Agent 设计</b></div><span><i style={{width:"68%"}} /></span><small>熟练 · 最近使用：今天</small><em>2 个项目 · 5 篇输出</em></article><article><div><span className="skill-icon">写</span><b>结构化写作</b></div><span><i style={{width:"74%"}} /></span><small>熟练 · 最近使用：昨天</small><em>12 篇文章 · 1 门课程</em></article></div></section><section className="panel span-7"><div className="section-heading"><div><p className="eyebrow">学习路径</p><h3>AI Agent 设计</h3></div><span className="soft-badge">68%</span></div><div className="path-list"><article className="done"><span>1</span><div><b>基础：工具调用与上下文</b><small>课程 4/4 · 实践 2/2</small></div></article><article className="active"><span>2</span><div><b>进阶：多智能体协作</b><small>课程 3/5 · 实践 1/3</small></div></article><article><span>3</span><div><b>输出：构建真实项目</b><small>关联 LifeOS Agent 模块</small></div></article></div></section><section className="panel span-5"><p className="eyebrow">熟练度评估</p><h3>最近一次评估</h3><div className="assessment"><div><span>自评</span><b>7.2</b></div><div><span>项目反馈</span><b>8.0</b></div><div><span>综合</span><b>7.6</b></div></div><p className="muted-copy">连续 14 天未实践时提醒复习，避免技能生疏。</p></section></div>; }

function DomainRecordPanel({ records, onRemove }: { records: ComposerRecord[]; onRemove: (id: number) => void }) {
  if (records.length === 0) return null;
  return <section className="panel domain-records"><div className="section-heading"><div><p className="eyebrow">本地数据</p><h3>你新增的记录</h3></div><span className="mini-count">{records.length} 条</span></div><div className="work-list">{records.map((record) => <article key={record.id}><span><b>{record.title}</b><small>{record.action}{record.details ? ` · ${record.details}` : ""}</small></span><button className="delete-button" onClick={() => onRemove(record.id)} aria-label={`删除${record.title}`}>删除</button></article>)}</div></section>;
}

function ActionComposer({ action, onClose, onSave }: { action: string; onClose: () => void; onSave: (action: string, title: string, details: string) => void }) {
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [files, setFiles] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const isFileAction = action.includes("附件") || action.includes("导入");
  return <div className="modal-backdrop" onMouseDown={onClose}><div className="composer-modal" role="dialog" aria-modal="true" aria-label={action} onMouseDown={(event) => event.stopPropagation()}><div className="section-heading"><div><p className="eyebrow">快速记录</p><h3>{action}</h3></div><button className="close-button" onClick={onClose}>×</button></div>{isFileAction ? <><input ref={fileInput} hidden type="file" multiple onChange={(event) => setFiles(Array.from(event.target.files ?? []).map((file) => file.name))} /><button type="button" className="drop-zone compact" onClick={() => fileInput.current?.click()}><b>选择文件</b><span>支持文档、图片、表格</span></button>{files.length > 0 && <div className="file-chips">{files.map((file) => <span key={file}>{file}</span>)}</div>}<label className="composer-field"><span>备注</span><textarea value={details} onChange={(event) => setDetails(event.target.value)} placeholder="补充来源、分类或处理说明…" /></label></> : <><label className="composer-field"><span>名称</span><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={action.includes("连接") ? "Notion、语雀或本地库名称" : "输入记录名称…"} autoFocus /></label><label className="composer-field"><span>备注</span><textarea value={details} onChange={(event) => setDetails(event.target.value)} placeholder="补充背景、时间、标签或下一步…" /></label></>}<div className="form-actions"><button className="secondary-button" onClick={onClose}>取消</button><button className="primary-button" onClick={() => onSave(action, isFileAction ? files.join("、") : title, details)} disabled={isFileAction ? files.length === 0 : !title.trim()}>保存记录</button></div></div></div>;
}
