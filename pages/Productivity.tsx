import React, { useEffect, useState, useMemo } from "react";
import {
  DailyTask,
  DailyTaskTemplate,
  WeeklyTask,
  MonthlyTask,
  Todo,
  Idea,
  Agenda,
} from "../types";
import { DEFAULT_WEEKLY_TASKS, DEFAULT_MONTHLY_TASKS } from "../constants";
import Card from "../components/Card";
import ProgressBar from "../components/ProgressBar";
import { PlusIcon, EditIcon, TrashIcon } from "../components/icons/Icons";
import { supabase } from "../lib/supabaseClient";
import { motion, AnimatePresence } from "framer-motion";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import { getFormattedDate } from "../lib/dateUtils";
import { sendTelegramMessage } from "../lib/telegram";

interface ProductivityProps {
  isWidgetMode?: boolean;
}

type TabType = "daily" | "weekly" | "monthly" | "todo" | "ideas";

const Productivity: React.FC<ProductivityProps> = ({
  isWidgetMode = false,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>("daily");
  const [loading, setLoading] = useState(true);

  // Daily State
  const [dailyTemplates, setDailyTemplates] = useState<DailyTaskTemplate[]>([]);
  const [dailyTasks, setDailyTasks] = useState<DailyTask[]>([]);

  // Weekly State
  const [weeklyTemplates, setWeeklyTemplates] = useState<
    { task_name: string }[]
  >([]);
  const [weeklyTasks, setWeeklyTasks] = useState<WeeklyTask[]>([]);

  // Monthly State
  const [monthlyTemplates, setMonthlyTemplates] = useState<
    { task_name: string }[]
  >([]);
  const [monthlyTasks, setMonthlyTasks] = useState<MonthlyTask[]>([]);

  // Todo & Ideas State
  const [todos, setTodos] = useState<Todo[]>([]);
  const [agendas, setAgendas] = useState<Agenda[]>([]);
  const [ideas, setIdeas] = useState<Idea[]>([]);

  // Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [addModalType, setAddModalType] = useState<
    "default" | "todo_options" | "todo_task" | "todo_agenda" | "idea"
  >("default");
  const [newTaskName, setNewTaskName] = useState("");
  const [newTodoAgenda, setNewTodoAgenda] = useState("");
  const [newIdeaTitle, setNewIdeaTitle] = useState("");
  const [newIdeaDesc, setNewIdeaDesc] = useState("");

  // Action Menu State (for Todo)
  const [activeTodoAction, setActiveTodoAction] = useState<string | null>(null);
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [editingTodoText, setEditingTodoText] = useState("");

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth(); // 0-11

  // Daily Helpers
  const todayStr = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .split("T")[0];
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = new Date(
    yesterday.getTime() - yesterday.getTimezoneOffset() * 60000,
  )
    .toISOString()
    .split("T")[0];
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const daysArray = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const monthName = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(now);

  // Weekly Helpers
  const getWeekNumber = (d: Date) => {
    d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  };
  const currentWeek = getWeekNumber(now);

  // Calculate total weeks in current year
  const getTotalWeeksInYear = (year: number) => {
    const d = new Date(year, 11, 31);
    const week = getWeekNumber(d);
    return week === 1 ? 52 : week;
  };
  const totalWeeks = getTotalWeeksInYear(currentYear);
  const weeksArray = Array.from({ length: totalWeeks }, (_, i) => i + 1);

  // Monthly Helpers
  const monthsArray = Array.from({ length: 12 }, (_, i) => i + 1);
  const monthNamesShort = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "Mei",
    "Jun",
    "Jul",
    "Ags",
    "Sep",
    "Okt",
    "Nov",
    "Des",
  ];

  const fetchData = async () => {
    setLoading(true);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setLoading(false);
      return;
    }

    // Fetch Daily
    const { data: dTemplates } = await supabase
      .from("daily_task_templates")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: true });
    if (dTemplates) setDailyTemplates(dTemplates);

    const firstDayStr = new Date(currentYear, currentMonth, 1)
      .toISOString()
      .split("T")[0];
    const lastDayStr = new Date(currentYear, currentMonth + 1, 0)
      .toISOString()
      .split("T")[0];
    const { data: dTasks } = await supabase
      .from("daily_tasks")
      .select("*")
      .eq("user_id", user.id)
      .gte("date", firstDayStr)
      .lte("date", lastDayStr);
    if (dTasks) setDailyTasks(dTasks);

    // Fetch Weekly
    const { data: wTasks } = await supabase
      .from("weekly_tasks")
      .select("*")
      .eq("user_id", user.id)
      .eq("year", currentYear);
    if (wTasks) {
      setWeeklyTasks(wTasks);
      const uniqueTasks = Array.from(
        new Set(wTasks.map((t) => t.task_name)),
      ).map((name) => ({ task_name: name }));
      if (uniqueTasks.length === 0) {
        setWeeklyTemplates(DEFAULT_WEEKLY_TASKS);
      } else {
        setWeeklyTemplates(uniqueTasks);
      }
    }

    // Fetch Monthly
    const { data: mTasks } = await supabase
      .from("monthly_tasks")
      .select("*")
      .eq("user_id", user.id)
      .eq("year", currentYear);
    if (mTasks) {
      setMonthlyTasks(mTasks);
      const uniqueTasks = Array.from(
        new Set(mTasks.map((t) => t.task_name)),
      ).map((name) => ({ task_name: name }));
      if (uniqueTasks.length === 0) {
        setMonthlyTemplates(DEFAULT_MONTHLY_TASKS);
      } else {
        setMonthlyTemplates(uniqueTasks);
      }
    }

    // Fetch Todos
    const { data: tData } = await supabase
      .from("todos")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    if (tData) setTodos(tData);

    // Fetch Agendas (ignore error if table doesn't exist yet)
    const { data: aData } = await supabase
      .from("agendas")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    if (aData) setAgendas(aData);

    // Fetch Ideas
    const { data: iData } = await supabase
      .from("ideas")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });
    if (iData) setIdeas(iData);

    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleToggleDaily = async (
    templateName: string,
    dateStr: string,
    currentStatus: boolean,
  ) => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const existingTask = dailyTasks.find(
      (t) => t.task_name === templateName && t.date === dateStr,
    );
    const newStatus = !currentStatus;

    if (existingTask) {
      setDailyTasks(
        dailyTasks.map((t) =>
          t.id === existingTask.id ? { ...t, is_checked: newStatus } : t,
        ),
      );
      await supabase
        .from("daily_tasks")
        .update({ is_checked: newStatus })
        .eq("id", existingTask.id);
    } else {
      const tempId = "temp-" + Date.now();
      setDailyTasks([
        ...dailyTasks,
        {
          id: tempId,
          user_id: user.id,
          task_name: templateName,
          date: dateStr,
          is_checked: newStatus,
        },
      ]);
      const { data } = await supabase
        .from("daily_tasks")
        .insert({
          user_id: user.id,
          task_name: templateName,
          date: dateStr,
          is_checked: newStatus,
        })
        .select()
        .single();
      if (data)
        setDailyTasks((currentTasks) =>
          currentTasks.map((t) => (t.id === tempId ? data : t)),
        );
      
      if (newStatus) {
        sendTelegramMessage(`✅ <b>Tugas Selesai!</b>\n\nSelamat! Anda telah menyelesaikan tugas harian: <b>${templateName}</b>. Terus semangat! 🔥`);
      }
    }
  };

  const handleToggleWeekly = async (
    templateName: string,
    weekNum: number,
    currentStatus: boolean,
  ) => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const existingTask = weeklyTasks.find(
      (t) => t.task_name === templateName && t.week_number === weekNum,
    );
    const newStatus = !currentStatus;

    if (existingTask) {
      setWeeklyTasks(
        weeklyTasks.map((t) =>
          t.id === existingTask.id ? { ...t, is_checked: newStatus } : t,
        ),
      );
      await supabase
        .from("weekly_tasks")
        .update({ is_checked: newStatus })
        .eq("id", existingTask.id);
    } else {
      const tempId = "temp-" + Date.now();
      setWeeklyTasks([
        ...weeklyTasks,
        {
          id: tempId,
          user_id: user.id,
          task_name: templateName,
          week_number: weekNum,
          year: currentYear,
          is_checked: newStatus,
        },
      ]);
      const { data } = await supabase
        .from("weekly_tasks")
        .insert({
          user_id: user.id,
          task_name: templateName,
          week_number: weekNum,
          year: currentYear,
          is_checked: newStatus,
        })
        .select()
        .single();
      if (data)
        setWeeklyTasks((currentTasks) =>
          currentTasks.map((t) => (t.id === tempId ? data : t)),
        );

      if (newStatus) {
        sendTelegramMessage(`✅ <b>Tugas Mingguan Selesai!</b>\n\nAnda telah menyelesaikan: <b>${templateName}</b>. Bagus sekali! 🚀`);
      }
    }
  };

  const handleToggleMonthly = async (
    templateName: string,
    monthNum: number,
    currentStatus: boolean,
  ) => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const existingTask = monthlyTasks.find(
      (t) => t.task_name === templateName && t.month === monthNum,
    );
    const newStatus = !currentStatus;

    if (existingTask) {
      setMonthlyTasks(
        monthlyTasks.map((t) =>
          t.id === existingTask.id ? { ...t, is_checked: newStatus } : t,
        ),
      );
      await supabase
        .from("monthly_tasks")
        .update({ is_checked: newStatus })
        .eq("id", existingTask.id);
    } else {
      const tempId = "temp-" + Date.now();
      setMonthlyTasks([
        ...monthlyTasks,
        {
          id: tempId,
          user_id: user.id,
          task_name: templateName,
          month: monthNum,
          year: currentYear,
          is_checked: newStatus,
        },
      ]);
      const { data } = await supabase
        .from("monthly_tasks")
        .insert({
          user_id: user.id,
          task_name: templateName,
          month: monthNum,
          year: currentYear,
          is_checked: newStatus,
        })
        .select()
        .single();
      if (data)
        setMonthlyTasks((currentTasks) =>
          currentTasks.map((t) => (t.id === tempId ? data : t)),
        );

      if (newStatus) {
        sendTelegramMessage(`✅ <b>Tugas Bulanan Selesai!</b>\n\nTarget tercapai: <b>${templateName}</b>. Terus pertahankan konsistensi Anda! 🏆`);
      }
    }
  };

  const handleToggleTodo = async (id: string, currentStatus: boolean) => {
    setTodos(
      todos.map((t) =>
        t.id === id ? { ...t, is_completed: !currentStatus } : t,
      ),
    );
    await supabase
      .from("todos")
      .update({ is_completed: !currentStatus })
      .eq("id", id);
    
    if (!currentStatus) {
      const todo = todos.find(t => t.id === id);
      if (todo) {
        sendTelegramMessage(`✅ <b>To-Do Selesai!</b>\n\nSatu beban berkurang: <b>${todo.text}</b>. Mantap! ✨`);
      }
    }
  };

  const handleToggleIdea = async (id: string, currentStatus: boolean) => {
    setIdeas(
      ideas.map((t) =>
        t.id === id ? { ...t, is_checked: !currentStatus } : t,
      ),
    );
    await supabase
      .from("ideas")
      .update({ is_checked: !currentStatus })
      .eq("id", id);
  };

  const handleOpenAddModal = () => {
    if (activeTab === "todo") {
      setAddModalType("todo_options");
    } else if (activeTab === "ideas") {
      setAddModalType("idea");
    } else {
      setAddModalType("default");
    }
    setShowAddModal(true);
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    if (addModalType === "default") {
      if (!newTaskName.trim()) return;
      if (activeTab === "daily") {
        const { data } = await supabase
          .from("daily_task_templates")
          .insert({ user_id: user.id, task_name: newTaskName })
          .select()
          .single();
        if (data) setDailyTemplates([...dailyTemplates, data]);
      } else if (activeTab === "weekly") {
        setWeeklyTemplates([...weeklyTemplates, { task_name: newTaskName }]);
        await supabase
          .from("weekly_tasks")
          .insert({
            user_id: user.id,
            task_name: newTaskName,
            week_number: currentWeek,
            year: currentYear,
            is_checked: false,
          });
      } else if (activeTab === "monthly") {
        setMonthlyTemplates([...monthlyTemplates, { task_name: newTaskName }]);
        await supabase
          .from("monthly_tasks")
          .insert({
            user_id: user.id,
            task_name: newTaskName,
            month: currentMonth,
            year: currentYear,
            is_checked: false,
          });
      }
    } else if (addModalType === "todo_task") {
      if (!newTaskName.trim()) return;
      const { data } = await supabase
        .from("todos")
        .insert({
          user_id: user.id,
          text: newTaskName,
          agenda: newTodoAgenda || null,
          is_completed: false,
        })
        .select()
        .single();
      if (data) setTodos([data, ...todos]);
      sendTelegramMessage(`📝 <b>To-Do Baru Ditambahkan</b>\n\n📌 <b>Task:</b> ${newTaskName}\n📂 <b>Agenda:</b> ${newTodoAgenda || '-'}`);
    } else if (addModalType === "todo_agenda") {
      if (!newTaskName.trim()) return;
      const { data } = await supabase
        .from("agendas")
        .insert({
          user_id: user.id,
          name: newTaskName,
        })
        .select()
        .single();
      if (data) setAgendas([data, ...agendas]);
    } else if (addModalType === "idea") {
      if (!newIdeaTitle.trim()) return;
      const { data } = await supabase
        .from("ideas")
        .insert({
          user_id: user.id,
          title: newIdeaTitle,
          description: newIdeaDesc,
          is_checked: false,
        })
        .select()
        .single();
      if (data) setIdeas([data, ...ideas]);
      sendTelegramMessage(`💡 <b>Ide Baru Tercetus!</b>\n\n✨ <b>Judul:</b> ${newIdeaTitle}\n📝 <b>Detail:</b> ${newIdeaDesc || '-'}`);
    }

    setNewTaskName("");
    setNewTodoAgenda("");
    setNewIdeaTitle("");
    setNewIdeaDesc("");
    setShowAddModal(false);
  };

  const handleDeleteTodo = async (id: string) => {
    setTodos(todos.filter((t) => t.id !== id));
    await supabase.from("todos").delete().eq("id", id);
  };

  const handleUpdateTodoAgenda = async (id: string, agendaName: string) => {
    setTodos(
      todos.map((t) => (t.id === id ? { ...t, agenda: agendaName } : t)),
    );
    await supabase.from("todos").update({ agenda: agendaName }).eq("id", id);
    setActiveTodoAction(null);
  };

  const handleSaveEditTodo = async (id: string) => {
    if (!editingTodoText.trim()) return;
    setTodos(
      todos.map((t) => (t.id === id ? { ...t, text: editingTodoText } : t)),
    );
    await supabase.from("todos").update({ text: editingTodoText }).eq("id", id);
    setEditingTodoId(null);
    setActiveTodoAction(null);
  };

  // Calculate Progress
  const progress = useMemo(() => {
    if (activeTab === "daily") {
      const todayTasks = dailyTasks.filter((t) => t.date === todayStr);
      if (dailyTemplates.length === 0) return 0;
      return (
        (todayTasks.filter((t) => t.is_checked).length /
          dailyTemplates.length) *
        100
      );
    } else if (activeTab === "weekly") {
      const thisWeekTasks = weeklyTasks.filter(
        (t) => t.week_number === currentWeek,
      );
      if (weeklyTemplates.length === 0) return 0;
      return (
        (thisWeekTasks.filter((t) => t.is_checked).length /
          weeklyTemplates.length) *
        100
      );
    } else if (activeTab === "monthly") {
      const thisMonthTasks = monthlyTasks.filter(
        (t) => t.month === currentMonth,
      );
      if (monthlyTemplates.length === 0) return 0;
      return (
        (thisMonthTasks.filter((t) => t.is_checked).length /
          monthlyTemplates.length) *
        100
      );
    } else if (activeTab === "todo") {
      if (todos.length === 0) return 0;
      return (todos.filter((t) => t.is_completed).length / todos.length) * 100;
    } else if (activeTab === "ideas") {
      if (ideas.length === 0) return 0;
      return (ideas.filter((t) => t.is_checked).length / ideas.length) * 100;
    }
    return 0;
  }, [
    activeTab,
    dailyTasks,
    dailyTemplates,
    weeklyTasks,
    weeklyTemplates,
    monthlyTasks,
    monthlyTemplates,
    todos,
    ideas,
    todayStr,
    currentWeek,
    currentMonth,
  ]);

  const DonutChart = ({ percentage }: { percentage: number }) => {
    const data = [
      { name: "Done", value: percentage },
      { name: "Pending", value: 100 - percentage },
    ];
    return (
      <div className="w-6 h-6 ml-2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius="60%"
              outerRadius="100%"
              startAngle={90}
              endAngle={-270}
              dataKey="value"
              stroke="none"
            >
              <Cell fill="#8b5cf6" />
              <Cell fill="#334155" />
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
    );
  };

  if (loading)
    return (
      <div className="text-center p-4 text-medium-text">
        Memuat data produktivitas...
      </div>
    );

  // Group Todos by Agenda
  const groupedTodos = todos.reduce(
    (acc, todo) => {
      const agenda = todo.agenda || "Tanpa Agenda";
      if (!acc[agenda]) acc[agenda] = [];
      acc[agenda].push(todo);
      return acc;
    },
    {} as Record<string, Todo[]>,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
        <h1 className="text-3xl font-bold text-light-text tracking-tight">
          Productivity
        </h1>
      </div>

      <Card>
        <div className="flex justify-between items-center mb-2">
          <h2 className="font-bold">
            Progress{" "}
            {activeTab === "daily"
              ? "Hari Ini"
              : activeTab === "weekly"
                ? "Minggu Ini"
                : activeTab === "monthly"
                  ? "Bulan Ini"
                  : activeTab === "todo"
                    ? "To-Do List"
                    : "Ideas"}
          </h2>
          <div className="flex items-center gap-4">
            <span className="font-bold text-primary">
              {progress.toFixed(0)}%
            </span>
            <button
              onClick={handleOpenAddModal}
              className="p-1.5 bg-primary rounded-lg hover:bg-primary-dark transition-colors text-white"
            >
              <PlusIcon />
            </button>
          </div>
        </div>
        <ProgressBar progress={progress} />
      </Card>

      <div className="flex space-x-2 border-b border-slate-700 mb-4 overflow-x-auto custom-scrollbar">
        {["daily", "weekly", "monthly", "todo", "ideas"].map((tab) => (
          <button
            key={tab}
            className={`pb-2 px-4 font-medium transition-colors whitespace-nowrap ${activeTab === tab ? "border-b-2 border-primary text-primary-light" : "text-medium-text hover:text-light-text"}`}
            onClick={() => setActiveTab(tab as TabType)}
          >
            {tab === "daily"
              ? "Daily Checklist"
              : tab === "weekly"
                ? "Weekly"
                : tab === "monthly"
                  ? "Monthly"
                  : tab === "todo"
                    ? "To-Do List"
                    : "Ideas"}
          </button>
        ))}
      </div>

      {["daily", "weekly", "monthly"].includes(activeTab) && (
        <Card className="overflow-hidden p-0">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse min-w-max">
              <thead>
                <tr>
                  <th className="p-3 border-b border-r border-slate-700 bg-slate-800 text-light-text font-semibold sticky left-0 z-20 min-w-[200px]">
                    Nama Tugas
                  </th>
                  {activeTab === "daily" &&
                    daysArray.map((day) => {
                      const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                      const isToday = dateStr === todayStr;
                      return (
                        <th
                          key={day}
                          className={`p-2 border-b border-slate-700 text-center text-xs font-medium min-w-[40px] ${isToday ? "bg-primary/20 text-primary-light" : "bg-slate-800 text-medium-text"}`}
                        >
                          {day}
                        </th>
                      );
                    })}
                  {activeTab === "weekly" &&
                    weeksArray.map((week) => {
                      const isCurrent = week === currentWeek;
                      return (
                        <th
                          key={week}
                          className={`p-2 border-b border-slate-700 text-center text-xs font-medium min-w-[40px] ${isCurrent ? "bg-primary/20 text-primary-light" : "bg-slate-800 text-medium-text"}`}
                        >
                          W{week}
                        </th>
                      );
                    })}
                  {activeTab === "monthly" &&
                    monthsArray.map((month) => {
                      const isCurrent = month === currentMonth;
                      return (
                        <th
                          key={month}
                          className={`p-2 border-b border-slate-700 text-center text-xs font-medium min-w-[50px] ${isCurrent ? "bg-primary/20 text-primary-light" : "bg-slate-800 text-medium-text"}`}
                        >
                          {monthNamesShort[month]}
                        </th>
                      );
                    })}
                </tr>
              </thead>
              <tbody>
                {activeTab === "daily" &&
                  dailyTemplates.map((template, index) => {
                    const taskChecks = dailyTasks.filter(
                      (t) => t.task_name === template.task_name && t.is_checked,
                    ).length;
                    const pct = (taskChecks / daysInMonth) * 100;
                    return (
                      <tr
                        key={template.id}
                        className={
                          index % 2 === 0 ? "bg-slate-800" : "bg-slate-700"
                        }
                      >
                        <td
                          className={`p-3 border-r border-slate-700 text-light-text text-sm sticky left-0 z-10 font-medium ${index % 2 === 0 ? "bg-slate-800" : "bg-slate-700"}`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex flex-col">
                              <span>{template.task_name}</span>
                              {template.reminder_time && (
                                <span className="text-[10px] text-primary mt-0.5 flex items-center gap-1">
                                  <svg
                                    className="w-3 h-3"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth="2"
                                      d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                                    ></path>
                                  </svg>
                                  {template.reminder_time.substring(0, 5)}
                                </span>
                              )}
                            </div>
                            <DonutChart percentage={pct} />
                          </div>
                        </td>
                        {daysArray.map((day) => {
                          const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                          const isEditable =
                            dateStr === todayStr || dateStr === yesterdayStr;
                          const taskRecord = dailyTasks.find(
                            (t) =>
                              t.task_name === template.task_name &&
                              t.date === dateStr,
                          );
                          const isChecked = taskRecord
                            ? taskRecord.is_checked
                            : false;

                          return (
                            <td
                              key={day}
                              className={`p-2 border-slate-700 text-center border-t ${dateStr === todayStr ? "bg-primary/5" : ""}`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                disabled={!isEditable}
                                onChange={() =>
                                  handleToggleDaily(
                                    template.task_name,
                                    dateStr,
                                    isChecked,
                                  )
                                }
                                className={`h-5 w-5 rounded border-2 bg-transparent flex-shrink-0 ${isEditable ? "border-primary text-primary focus:ring-primary-dark cursor-pointer" : "border-slate-600 text-slate-500 cursor-not-allowed opacity-50"}`}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}

                {activeTab === "weekly" &&
                  weeklyTemplates.map((template, index) => {
                    const taskChecks = weeklyTasks.filter(
                      (t) => t.task_name === template.task_name && t.is_checked,
                    ).length;
                    const pct = (taskChecks / totalWeeks) * 100;
                    return (
                      <tr
                        key={template.task_name}
                        className={
                          index % 2 === 0 ? "bg-slate-800" : "bg-slate-700"
                        }
                      >
                        <td
                          className={`p-3 border-r border-slate-700 text-light-text text-sm sticky left-0 z-10 font-medium ${index % 2 === 0 ? "bg-slate-800" : "bg-slate-700"}`}
                        >
                          <div className="flex items-center justify-between">
                            <span>{template.task_name}</span>
                            <DonutChart percentage={pct} />
                          </div>
                        </td>
                        {weeksArray.map((week) => {
                          const isEditable = week <= currentWeek;
                          const taskRecord = weeklyTasks.find(
                            (t) =>
                              t.task_name === template.task_name &&
                              t.week_number === week,
                          );
                          const isChecked = taskRecord
                            ? taskRecord.is_checked
                            : false;

                          return (
                            <td
                              key={week}
                              className={`p-2 border-slate-700 text-center border-t ${week === currentWeek ? "bg-primary/5" : ""}`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                disabled={!isEditable}
                                onChange={() =>
                                  handleToggleWeekly(
                                    template.task_name,
                                    week,
                                    isChecked,
                                  )
                                }
                                className={`h-5 w-5 rounded border-2 bg-transparent flex-shrink-0 ${isEditable ? "border-primary text-primary focus:ring-primary-dark cursor-pointer" : "border-slate-600 text-slate-500 cursor-not-allowed opacity-50"}`}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}

                {activeTab === "monthly" &&
                  monthlyTemplates.map((template, index) => {
                    const taskChecks = monthlyTasks.filter(
                      (t) => t.task_name === template.task_name && t.is_checked,
                    ).length;
                    const pct = (taskChecks / 12) * 100;
                    return (
                      <tr
                        key={template.task_name}
                        className={
                          index % 2 === 0 ? "bg-slate-800" : "bg-slate-700"
                        }
                      >
                        <td
                          className={`p-3 border-r border-slate-700 text-light-text text-sm sticky left-0 z-10 font-medium ${index % 2 === 0 ? "bg-slate-800" : "bg-slate-700"}`}
                        >
                          <div className="flex items-center justify-between">
                            <span>{template.task_name}</span>
                            <DonutChart percentage={pct} />
                          </div>
                        </td>
                        {monthsArray.map((month) => {
                          const isEditable = month <= currentMonth;
                          const taskRecord = monthlyTasks.find(
                            (t) =>
                              t.task_name === template.task_name &&
                              t.month === month,
                          );
                          const isChecked = taskRecord
                            ? taskRecord.is_checked
                            : false;

                          return (
                            <td
                              key={month}
                              className={`p-2 border-slate-700 text-center border-t ${month === currentMonth ? "bg-primary/5" : ""}`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                disabled={!isEditable}
                                onChange={() =>
                                  handleToggleMonthly(
                                    template.task_name,
                                    month,
                                    isChecked,
                                  )
                                }
                                className={`h-5 w-5 rounded border-2 bg-transparent flex-shrink-0 ${isEditable ? "border-primary text-primary focus:ring-primary-dark cursor-pointer" : "border-slate-600 text-slate-500 cursor-not-allowed opacity-50"}`}
                              />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {activeTab === "todo" && (
        <div className="space-y-6">
          {Object.keys(groupedTodos).map((agendaName) => (
            <Card key={agendaName} className="p-4">
              <h3 className="text-lg font-bold text-primary-light mb-4 border-b border-slate-700 pb-2">
                {agendaName}
              </h3>
              <ul className="space-y-2">
                <AnimatePresence>
                  {groupedTodos[agendaName].map((todo) => (
                    <motion.li
                      key={todo.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -20 }}
                      className="flex flex-col p-3 rounded-lg bg-slate-700/50 relative"
                    >
                      <div
                        className="flex items-center cursor-pointer"
                        onClick={() => {
                          if (editingTodoId === todo.id) return;
                          setActiveTodoAction(
                            activeTodoAction === todo.id ? null : todo.id,
                          );
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={todo.is_completed}
                          onChange={(e) => {
                            e.stopPropagation();
                            handleToggleTodo(todo.id, todo.is_completed);
                          }}
                          className="h-5 w-5 rounded border-2 bg-transparent border-primary text-primary focus:ring-primary-dark flex-shrink-0 mr-3"
                        />
                        {editingTodoId === todo.id ? (
                          <input
                            type="text"
                            value={editingTodoText}
                            onChange={(e) => setEditingTodoText(e.target.value)}
                            onBlur={() => handleSaveEditTodo(todo.id)}
                            onKeyDown={(e) =>
                              e.key === "Enter" && handleSaveEditTodo(todo.id)
                            }
                            className="flex-1 bg-slate-600 p-1 rounded text-light-text focus:outline-none focus:ring-1 focus:ring-primary"
                            autoFocus
                            onClick={(e) => e.stopPropagation()}
                          />
                        ) : (
                          <span
                            className={`flex-1 ${todo.is_completed ? "line-through text-medium-text" : "text-light-text"}`}
                          >
                            {todo.text}
                          </span>
                        )}
                      </div>

                      {activeTodoAction === todo.id &&
                        editingTodoId !== todo.id && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            className="mt-3 pt-3 border-t border-slate-600 flex flex-wrap gap-2"
                          >
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingTodoText(todo.text);
                                setEditingTodoId(todo.id);
                              }}
                              className="px-3 py-1 bg-blue-500/20 text-blue-400 rounded hover:bg-blue-500/30 text-sm"
                            >
                              Edit
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteTodo(todo.id);
                              }}
                              className="px-3 py-1 bg-red-500/20 text-red-400 rounded hover:bg-red-500/30 text-sm"
                            >
                              Hapus
                            </button>

                            <div className="relative group">
                              <button className="px-3 py-1 bg-slate-600 text-light-text rounded hover:bg-slate-500 text-sm">
                                Kelompokkan
                              </button>
                              <div className="absolute left-0 mt-1 w-48 bg-slate-800 border border-slate-700 rounded shadow-xl hidden group-hover:block z-10">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleUpdateTodoAgenda(todo.id, "");
                                  }}
                                  className="w-full text-left px-4 py-2 text-sm hover:bg-slate-700"
                                >
                                  Tanpa Agenda
                                </button>
                                {agendas.map((a) => (
                                  <button
                                    key={a.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleUpdateTodoAgenda(todo.id, a.name);
                                    }}
                                    className="w-full text-left px-4 py-2 text-sm hover:bg-slate-700"
                                  >
                                    {a.name}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </motion.div>
                        )}
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </Card>
          ))}
          {todos.length === 0 && (
            <p className="text-center text-medium-text">Belum ada tugas.</p>
          )}
        </div>
      )}

      {activeTab === "ideas" && (
        <Card>
          <ul className="space-y-3">
            <AnimatePresence>
              {ideas.map((idea) => (
                <motion.li
                  key={idea.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  className="flex items-start p-3 rounded-lg bg-slate-700/50"
                >
                  <input
                    type="checkbox"
                    checked={idea.is_checked}
                    onChange={() => handleToggleIdea(idea.id, idea.is_checked)}
                    className="h-5 w-5 mt-1 rounded border-2 bg-transparent border-primary text-primary focus:ring-primary-dark flex-shrink-0 mr-3 cursor-pointer"
                  />
                  <div className="flex-1">
                    <h4
                      className={`font-bold ${idea.is_checked ? "line-through text-medium-text" : "text-light-text"}`}
                    >
                      {idea.title}
                    </h4>
                    {idea.description && (
                      <p
                        className={`text-sm mt-1 ${idea.is_checked ? "text-slate-500" : "text-medium-text"}`}
                      >
                        {idea.description}
                      </p>
                    )}
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
            {ideas.length === 0 && (
              <p className="text-center text-medium-text">Belum ada ide.</p>
            )}
          </ul>
        </Card>
      )}

      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-md">
            {addModalType === "todo_options" ? (
              <div className="space-y-4">
                <h2 className="text-lg font-semibold text-light-text mb-4">
                  Pilih Aksi
                </h2>
                <button
                  onClick={() => setAddModalType("todo_agenda")}
                  className="w-full p-3 bg-slate-700 hover:bg-slate-600 rounded-lg font-bold transition-colors"
                >
                  Tambah Agenda
                </button>
                <button
                  onClick={() => setAddModalType("todo_task")}
                  className="w-full p-3 bg-primary hover:bg-primary-dark rounded-lg font-bold transition-colors text-white"
                >
                  Tambah Tugas
                </button>
                <button
                  onClick={() => setShowAddModal(false)}
                  className="w-full p-3 text-medium-text hover:text-light-text mt-2"
                >
                  Batal
                </button>
              </div>
            ) : (
              <>
                <h2 className="text-lg font-semibold mb-4 text-light-text">
                  {addModalType === "todo_task"
                    ? "Tambah Tugas"
                    : addModalType === "todo_agenda"
                      ? "Tambah Agenda"
                      : addModalType === "idea"
                        ? "Tambah Ide"
                        : `Tambah Tugas ${activeTab === "daily" ? "Harian" : activeTab === "weekly" ? "Mingguan" : "Bulanan"}`}
                </h2>
                <form onSubmit={handleAddTask} className="space-y-4">
                  {addModalType === "idea" ? (
                    <>
                      <input
                        type="text"
                        value={newIdeaTitle}
                        onChange={(e) => setNewIdeaTitle(e.target.value)}
                        placeholder="Judul Ide"
                        className="w-full p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary text-light-text"
                        autoFocus
                      />
                      <textarea
                        value={newIdeaDesc}
                        onChange={(e) => setNewIdeaDesc(e.target.value)}
                        placeholder="Deskripsi Ide"
                        className="w-full p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary text-light-text min-h-[100px]"
                      />
                    </>
                  ) : (
                    <>
                      <input
                        type="text"
                        value={newTaskName}
                        onChange={(e) => setNewTaskName(e.target.value)}
                        placeholder={
                          addModalType === "todo_agenda"
                            ? "Nama Agenda"
                            : "Nama Tugas"
                        }
                        className="w-full p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary text-light-text"
                        autoFocus
                      />
                      {addModalType === "todo_task" && (
                        <select
                          value={newTodoAgenda}
                          onChange={(e) => setNewTodoAgenda(e.target.value)}
                          className="w-full p-2 rounded bg-dark-accent focus:outline-none focus:ring-2 focus:ring-primary text-light-text"
                        >
                          <option value="">Tanpa Agenda (Opsional)</option>
                          {agendas.map((a) => (
                            <option key={a.id} value={a.name}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddModal(false)}
                      className="p-2 text-medium-text hover:text-light-text"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      className="p-2 bg-primary rounded hover:bg-primary-dark transition-colors font-bold text-white"
                    >
                      Simpan
                    </button>
                  </div>
                </form>
              </>
            )}
          </Card>
        </div>
      )}
    </div>
  );
};

export default Productivity;
