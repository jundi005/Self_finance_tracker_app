import React, { useEffect, useState, useMemo } from "react";
import {
  DailyTask,
  DailyTaskTemplate,
  WeeklyTask,
  MonthlyTask,
  Todo,
  Idea,
  Agenda,
  ScheduleTimeBlock,
  WeeklySchedule,
  DailyScheduleLog,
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
import ScheduleEditor from "../components/ScheduleEditor";

interface ProductivityProps {
  isWidgetMode?: boolean;
}

type TabType = "daily" | "schedule" | "weekly" | "monthly" | "todo" | "ideas";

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

  // Schedule State
  const [timeBlocks, setTimeBlocks] = useState<ScheduleTimeBlock[]>([]);
  const [weeklySchedules, setWeeklySchedules] = useState<WeeklySchedule[]>([]);
  const [dailyScheduleLogs, setDailyScheduleLogs] = useState<DailyScheduleLog[]>([]);

  // Schedule Editor State
  const [showScheduleEditor, setShowScheduleEditor] = useState(false);
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [addModalType, setAddModalType] = useState<
    "default" | "todo_options" | "todo_task" | "todo_agenda" | "idea"
  >("default");
  const [newTaskName, setNewTaskName] = useState("");
  const [newTodoAgenda, setNewTodoAgenda] = useState("");
  const [newIdeaTitle, setNewIdeaTitle] = useState("");
  const [newIdeaDesc, setNewIdeaDesc] = useState("");

  // Action Menu State (for Todo & Idea)
  const [activeTodoAction, setActiveTodoAction] = useState<string | null>(null);
  const [activeIdeaAction, setActiveIdeaAction] = useState<string | null>(null);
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
    setCurrentUser(user);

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

    // Fetch Schedule
    const { data: tbData } = await supabase
      .from("schedule_time_blocks")
      .select("*")
      .eq("user_id", user.id)
      .order("order_index", { ascending: true });
    if (tbData) setTimeBlocks(tbData);

    const { data: wsData } = await supabase
      .from("weekly_schedules")
      .select("*")
      .eq("user_id", user.id);
    if (wsData) setWeeklySchedules(wsData);

    const { data: dslData } = await supabase
      .from("daily_schedule_logs")
      .select("*")
      .eq("user_id", user.id)
      .eq("date", todayStr);
    if (dslData) setDailyScheduleLogs(dslData);

    setLoading(false);
  };

  const handleToggleScheduleLog = async (
    scheduleId: string,
    currentStatus: boolean,
  ) => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const existingLog = dailyScheduleLogs.find((l) => l.schedule_id === scheduleId);
    const newStatus = !currentStatus;

    if (existingLog) {
      setDailyScheduleLogs(
        dailyScheduleLogs.map((l) =>
          l.id === existingLog.id ? { ...l, is_completed: newStatus } : l,
        ),
      );
      await supabase
        .from("daily_schedule_logs")
        .update({ is_completed: newStatus })
        .eq("id", existingLog.id);
    } else {
      const tempId = "temp-" + Date.now();
      setDailyScheduleLogs([
        ...dailyScheduleLogs,
        {
          id: tempId,
          user_id: user.id,
          schedule_id: scheduleId,
          date: todayStr,
          is_completed: newStatus,
          created_at: new Date().toISOString(),
        },
      ]);
      const { data } = await supabase
        .from("daily_schedule_logs")
        .insert({
          user_id: user.id,
          schedule_id: scheduleId,
          date: todayStr,
          is_completed: newStatus,
        })
        .select()
        .single();
      if (data) {
        setDailyScheduleLogs((prev) =>
          prev.map((l) => (l.id === tempId ? data : l)),
        );
      }
    }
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

  const handleDeleteIdea = async (id: string) => {
    setIdeas(ideas.filter((t) => t.id !== id));
    await supabase.from("ideas").delete().eq("id", id);
  };

  const handleMoveIdeaToTask = async (idea: Idea) => {
    // Delete from ideas
    handleDeleteIdea(idea.id);

    // Insert into todos
    const text = idea.description ? `${idea.title} - ${idea.description}` : idea.title;
    
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data } = await supabase
        .from("todos")
        .insert({
          user_id: user.id,
          text: text,
          is_completed: false,
        })
        .select()
        .single();

      if (data) setTodos([data, ...todos]);
      sendTelegramMessage(`🚀 <b>Ide Menjadi Tugas!</b>\n\nIde "${idea.title}" telah dipindahkan ke To-Do List.`);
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
    } else if (activeTab === "schedule") {
      const currentDay = now.getDay(); // 0-6
      const todaySchedules = weeklySchedules.filter((ws) => ws.day_of_week === currentDay);
      if (todaySchedules.length === 0) return 0;
      return (
        (dailyScheduleLogs.filter((l) => l.is_completed).length /
          todaySchedules.length) *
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
    <div className={`max-w-7xl mx-auto ${isWidgetMode ? 'space-y-4' : 'space-y-6'}`}>
      {!isWidgetMode && (
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-light-text tracking-tight">
              Productivity
            </h1>
            <p className="text-medium-text text-sm mt-1">Kelola tugas harian, mingguan, dan ide-ide Anda.</p>
          </div>
        </div>
      )}

      <Card className="flex flex-col gap-4 bg-gradient-to-r from-slate-800 to-slate-800/80 border border-slate-700/50 shadow-md p-4 sm:p-6">
        <div className="flex justify-between items-center w-full">
          <h2 className="font-semibold text-lg text-light-text tracking-tight flex items-center gap-2">
            Progress{" "}
            {activeTab === "daily"
              ? "Hari Ini"
              : activeTab === "schedule"
                ? "Schedule Harian"
                : activeTab === "weekly"
                  ? "Minggu Ini"
                  : activeTab === "monthly"
                    ? "Bulan Ini"
                    : activeTab === "todo"
                      ? "To-Do List"
                      : "Ideas"}
          </h2>
          <div className="flex items-center gap-4">
            <span className="font-bold text-2xl text-primary drop-shadow-sm">
              {progress.toFixed(0)}%
            </span>
            <button
              onClick={handleOpenAddModal}
              className="flex-shrink-0 flex items-center justify-center w-10 h-10 sm:w-12 sm:h-12 bg-primary rounded-full hover:bg-primary-dark hover:scale-105 transition-all shadow-md text-white"
            >
              <PlusIcon />
            </button>
          </div>
        </div>
        <div className="w-full">
          <ProgressBar progress={progress} />
        </div>
      </Card>

      <div className="flex w-full space-x-1 p-1.5 bg-slate-800/40 rounded-xl mb-6 overflow-x-auto custom-scrollbar border border-slate-700/50">
        {[
          { id: "schedule", label: "Schedule" },
          { id: "daily", label: "Checklist" },
          { id: "weekly", label: "Weekly" },
          { id: "monthly", label: "Monthly" },
          { id: "todo", label: "To-Do List" },
          { id: "ideas", label: "Ideas" }
        ].map((tab) => (
          <button
            key={tab.id}
            className={`flex-1 min-w-[100px] py-2.5 px-4 text-sm font-semibold rounded-lg transition-all whitespace-nowrap ${
              activeTab === tab.id
                ? "bg-slate-700 text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-700/40"
            }`}
            onClick={() => setActiveTab(tab.id as TabType)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {["daily", "weekly", "monthly"].includes(activeTab) && (
        <Card className="overflow-hidden p-0 border border-slate-700/50 shadow-sm">
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse min-w-max">
              <thead>
                <tr className="bg-slate-800/80">
                  <th className="p-4 border-b border-slate-700/50 text-light-text font-semibold sticky left-0 z-20 min-w-[200px] bg-slate-800/95 backdrop-blur shadow-[1px_0_0_0_rgba(51,65,85,0.5)]">
                    Nama Tugas
                  </th>
                  {activeTab === "daily" &&
                    daysArray.map((day) => {
                      const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                      const isToday = dateStr === todayStr;
                      return (
                        <th
                          key={day}
                          className={`p-3 border-b border-slate-700/50 text-center text-xs font-medium min-w-[48px] ${isToday ? "bg-primary/20 text-primary-light" : "text-medium-text"}`}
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
                          className={`p-3 border-b border-slate-700/50 text-center text-xs font-medium min-w-[48px] ${isCurrent ? "bg-primary/20 text-primary-light" : "text-medium-text"}`}
                        >
                          W{week}
                        </th>
                      );
                    })}
                  {activeTab === "monthly" &&
                    monthsArray.map((month) => {
                      const isCurrent = month - 1 === currentMonth;
                      return (
                        <th
                          key={month}
                          className={`p-3 border-b border-slate-700/50 text-center text-xs font-medium min-w-[56px] ${isCurrent ? "bg-primary/20 text-primary-light" : "text-medium-text"}`}
                        >
                          {monthNamesShort[month - 1]}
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
                        className="group hover:bg-slate-700/20 transition-colors border-b border-slate-700/30 last:border-0"
                      >
                        <td
                          className="p-4 text-light-text text-sm sticky left-0 z-10 font-medium bg-slate-800 group-hover:bg-slate-750 transition-colors shadow-[1px_0_0_0_rgba(51,65,85,0.5)]"
                        >
                          <div className="flex items-center justify-between gap-4">
                            <div className="flex flex-col">
                              <span className="truncate max-w-[160px]" title={template.task_name}>{template.task_name}</span>
                              {template.reminder_time && (
                                <span className="text-[11px] text-primary mt-1 flex items-center gap-1 font-mono">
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
                              className={`p-2 text-center border-l border-slate-700/20 ${dateStr === todayStr ? "bg-primary/5" : ""}`}
                            >
                              <div className="flex justify-center items-center h-full">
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
                                  className={`h-5 w-5 rounded-md border-2 bg-slate-900/50 flex-shrink-0 transition-all ${isEditable ? "border-slate-500 text-primary focus:ring-primary focus:ring-offset-slate-800 cursor-pointer hover:border-primary" : "border-slate-700 text-slate-700 cursor-not-allowed opacity-40"} ${isChecked && isEditable ? "border-primary bg-primary/20" : ""}`}
                                />
                              </div>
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
                        className="group hover:bg-slate-700/20 transition-colors border-b border-slate-700/30 last:border-0"
                      >
                        <td
                          className="p-4 text-light-text text-sm sticky left-0 z-10 font-medium bg-slate-800 group-hover:bg-slate-750 transition-colors shadow-[1px_0_0_0_rgba(51,65,85,0.5)]"
                        >
                          <div className="flex items-center justify-between gap-4">
                            <span className="truncate max-w-[160px]" title={template.task_name}>{template.task_name}</span>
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
                              className={`p-2 text-center border-l border-slate-700/20 ${week === currentWeek ? "bg-primary/5" : ""}`}
                            >
                              <div className="flex justify-center items-center h-full">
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
                                  className={`h-5 w-5 rounded-md border-2 bg-slate-900/50 flex-shrink-0 transition-all ${isEditable ? "border-slate-500 text-primary focus:ring-primary focus:ring-offset-slate-800 cursor-pointer hover:border-primary" : "border-slate-700 text-slate-700 cursor-not-allowed opacity-40"} ${isChecked && isEditable ? "border-primary bg-primary/20" : ""}`}
                                />
                              </div>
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
                        className="group hover:bg-slate-700/20 transition-colors border-b border-slate-700/30 last:border-0"
                      >
                        <td
                          className="p-4 text-light-text text-sm sticky left-0 z-10 font-medium bg-slate-800 group-hover:bg-slate-750 transition-colors shadow-[1px_0_0_0_rgba(51,65,85,0.5)]"
                        >
                          <div className="flex items-center justify-between gap-4">
                            <span className="truncate max-w-[160px]" title={template.task_name}>{template.task_name}</span>
                          </div>
                        </td>
                        {monthsArray.map((month) => {
                          const isEditable = month <= currentMonth + 1;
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
                              className={`p-2 text-center border-l border-slate-700/20 ${month - 1 === currentMonth ? "bg-primary/5" : ""}`}
                            >
                              <div className="flex justify-center items-center h-full">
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
                                  className={`h-5 w-5 rounded-md border-2 bg-slate-900/50 flex-shrink-0 transition-all ${isEditable ? "border-slate-500 text-primary focus:ring-primary focus:ring-offset-slate-800 cursor-pointer hover:border-primary" : "border-slate-700 text-slate-700 cursor-not-allowed opacity-40"} ${isChecked && isEditable ? "border-primary bg-primary/20" : ""}`}
                                />
                              </div>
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
            <div key={agendaName} className="space-y-3">
              <h3 className="text-lg font-bold text-light-text flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-primary inline-block"></span>
                {agendaName}
              </h3>
              <ul className="space-y-3">
                <AnimatePresence>
                  {groupedTodos[agendaName].map((todo) => (
                    <motion.li
                      key={todo.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className="group flex flex-col p-4 rounded-xl bg-slate-800/60 border border-slate-700/50 hover:border-slate-600 transition-all shadow-sm relative overflow-hidden"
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
                          className="h-5 w-5 rounded-md border-2 bg-transparent border-slate-500 text-primary focus:ring-primary focus:ring-offset-slate-800 flex-shrink-0 mr-4 transition-all checked:border-primary cursor-pointer hover:border-primary"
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
                            className="flex-1 bg-slate-900/80 p-2 rounded-lg text-light-text focus:outline-none focus:ring-2 focus:ring-primary border border-slate-700 transition-all"
                            autoFocus
                            onClick={(e) => e.stopPropagation()}
                          />
                        ) : (
                          <span
                            className={`flex-1 text-base transition-all ${todo.is_completed ? "line-through text-slate-500" : "text-light-text"}`}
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
                            className="mt-4 pt-3 border-t border-slate-700/50 flex flex-wrap gap-2"
                          >
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingTodoText(todo.text);
                                setEditingTodoId(todo.id);
                              }}
                              className="px-3 py-1.5 bg-slate-700 text-light-text rounded-md hover:bg-slate-600 text-sm font-medium transition-colors flex items-center gap-1.5"
                            >
                              <EditIcon className="w-3.5 h-3.5" /> Edit
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteTodo(todo.id);
                              }}
                              className="px-3 py-1.5 bg-red-500/10 text-red-400 rounded-md hover:bg-red-500/20 text-sm font-medium transition-colors flex items-center gap-1.5"
                            >
                              <TrashIcon className="w-3.5 h-3.5" /> Hapus
                            </button>

                            <div className="relative group ml-auto">
                              <button className="px-3 py-1.5 bg-slate-700 text-light-text rounded-md hover:bg-slate-600 text-sm font-medium transition-colors">
                                Pindah Agenda
                              </button>
                              <div className="absolute right-0 mt-2 w-48 bg-slate-800 border border-slate-700 rounded-xl shadow-xl hidden group-hover:block z-20 overflow-hidden">
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleUpdateTodoAgenda(todo.id, "");
                                  }}
                                  className="w-full text-left px-4 py-2.5 text-sm hover:bg-slate-700 transition-colors"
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
                                    className="w-full text-left px-4 py-2.5 text-sm hover:bg-slate-700 transition-colors border-t border-slate-700/50"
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
            </div>
          ))}
          {todos.length === 0 && (
            <div className="text-center py-12 bg-slate-800/30 rounded-xl border border-slate-700/50 border-dashed">
              <p className="text-medium-text">Belum ada tugas. Tekan tombol + untuk menambahkan.</p>
            </div>
          )}
        </div>
      )}

      {activeTab === "schedule" && (
        <div className="space-y-8">
          <Card className="bg-slate-800/60 border border-slate-700/50">
            <h3 className="text-xl font-bold text-light-text mb-4">Schedule Hari Ini</h3>
            <div className="space-y-3">
              {timeBlocks.length > 0 ? (
                timeBlocks.map((block) => {
                  const currentDay = now.getDay();
                  const schedule = weeklySchedules.find(ws => ws.time_block_id === block.id && ws.day_of_week === currentDay);
                  if (!schedule || !schedule.activity_name) return null;
                  
                  const log = dailyScheduleLogs.find(l => l.schedule_id === schedule.id);
                  const isChecked = log ? log.is_completed : false;

                  return (
                    <div key={block.id} className="flex items-center p-3 rounded-lg bg-slate-700/30 border border-slate-700/50 transition-colors hover:bg-slate-700/50">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleScheduleLog(schedule.id, isChecked)}
                        className="h-5 w-5 rounded-md border-2 bg-transparent border-slate-500 text-primary focus:ring-primary focus:ring-offset-slate-800 mr-4 cursor-pointer hover:border-primary checked:border-primary transition-all"
                      />
                      <div>
                        <h4 className={`font-semibold text-lg ${isChecked ? "line-through text-slate-500" : "text-light-text"}`}>{schedule.activity_name}</h4>
                        <p className="text-xs font-medium text-primary-light/80">{block.block_name}</p>
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="text-medium-text text-sm">Belum ada schedule yang diatur. Silakan tambahkan blok waktu dan schedule melalui tombol Edit Schedule.</p>
              )}
            </div>
          </Card>

          <Card className="overflow-x-auto p-0 border border-slate-700/50">
            <div className="w-[1380px] p-4 bg-slate-800/80 border-b border-slate-700/50 flex justify-between items-center">
               <h3 className="text-lg font-bold text-light-text">Schedule Lengkap (Mingguan)</h3>
               <button 
                  onClick={() => setShowScheduleEditor(true)}
                  className="px-3 py-1.5 bg-primary/20 text-primary-light hover:bg-primary/40 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                >
                  <EditIcon />
                  Edit Schedule
                </button>
            </div>
            <table className="w-[1380px] text-center border-collapse min-w-max">
              <thead>
                <tr className="bg-slate-700/50 text-light-text text-sm">
                  <th className="p-3 border border-slate-700/50">WAKTU</th>
                  {['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map(day => (
                    <th key={day} className="p-3 border border-slate-700/50 font-semibold">{day}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {timeBlocks.map((block) => (
                  <tr key={block.id} className="border-b border-slate-700/50 text-sm">
                    <td className="p-3 border border-slate-700/50 font-semibold bg-slate-800/50 text-light-text whitespace-nowrap">
                      {block.block_name}
                    </td>
                    {[0, 1, 2, 3, 4, 5, 6].map(dayIdx => {
                      const schedule = weeklySchedules.find(ws => ws.time_block_id === block.id && ws.day_of_week === dayIdx);
                      return (
                        <td key={dayIdx} className="p-2 border border-slate-700/50 bg-slate-800/30 text-light-text/90">
                          {schedule ? schedule.activity_name : ''}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {activeTab === "ideas" && (
        <div className="space-y-4">
          <AnimatePresence>
            {ideas.map((idea) => (
              <motion.div
                key={idea.id}
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="relative overflow-hidden rounded-xl bg-slate-800/60 border border-slate-700/50 mb-3 shadow-sm"
              >
                {/* Swipe actions background */}
                <div className="absolute inset-0 flex justify-between items-center px-6 font-bold text-sm z-0">
                  <div className="flex items-center text-primary-light">
                    <svg className="w-5 h-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    Ke Task
                  </div>
                  <div className="flex items-center text-red-400">
                    Hapus
                    <svg className="w-5 h-5 ml-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </div>
                </div>

                <motion.div
                  drag="x"
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.8}
                  onDragEnd={(e, info) => {
                    if (info.offset.x > 100) {
                      handleMoveIdeaToTask(idea);
                    } else if (info.offset.x < -100) {
                      handleDeleteIdea(idea.id);
                    }
                  }}
                  className="relative z-10 flex items-start p-4 bg-slate-800 hover:bg-slate-700/80 transition-colors cursor-pointer"
                  onClick={() => setActiveIdeaAction(activeIdeaAction === idea.id ? null : idea.id)}
                >
                  <input
                    type="checkbox"
                    checked={idea.is_checked}
                    onChange={() => handleToggleIdea(idea.id, idea.is_checked)}
                    onClick={(e) => e.stopPropagation()}
                    className="h-5 w-5 mt-0.5 rounded-md border-2 bg-transparent border-slate-500 text-primary focus:ring-primary focus:ring-offset-slate-800 flex-shrink-0 mr-4 transition-all checked:border-primary cursor-pointer hover:border-primary"
                  />
                  <div className="flex-1 select-none">
                    <h4
                      className={`font-semibold text-lg transition-all ${idea.is_checked ? "line-through text-slate-500" : "text-light-text"}`}
                    >
                      {idea.title}
                    </h4>
                    {idea.description && (
                      <p
                        className={`text-sm mt-1.5 leading-relaxed transition-all ${idea.is_checked ? "text-slate-600" : "text-medium-text"}`}
                      >
                        {idea.description}
                      </p>
                    )}
                  </div>
                </motion.div>
                
                {/* Click options menu */}
                <AnimatePresence>
                  {activeIdeaAction === idea.id && (
                    <motion.div 
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="bg-slate-700/30 px-4 py-3 flex justify-end gap-3 border-t border-slate-700/50 relative z-20"
                    >
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleMoveIdeaToTask(idea); }} 
                        className="px-4 py-2 bg-primary/20 text-primary-light hover:bg-primary/40 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                        Pindah ke Task
                      </button>
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleDeleteIdea(idea.id); }} 
                        className="px-4 py-2 bg-red-500/20 text-red-400 hover:bg-red-500/40 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                        Hapus
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </AnimatePresence>
          {ideas.length === 0 && (
            <div className="text-center py-12 bg-slate-800/30 rounded-xl border border-slate-700/50 border-dashed">
              <p className="text-medium-text">Belum ada ide. Tekan tombol + untuk menambahkan.</p>
            </div>
          )}
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="w-full max-w-md bg-slate-800 rounded-2xl shadow-2xl border border-slate-700 overflow-hidden"
          >
            <div className="p-6">
              {addModalType === "todo_options" ? (
                <div className="space-y-3">
                  <h2 className="text-xl font-bold text-light-text mb-6 tracking-tight">
                    Pilih Aksi
                  </h2>
                  <button
                    onClick={() => setAddModalType("todo_agenda")}
                    className="w-full p-4 bg-slate-700/50 hover:bg-slate-700 rounded-xl font-medium transition-colors text-left flex items-center justify-between border border-slate-600/50"
                  >
                    <span>Tambah Agenda Baru</span>
                    <PlusIcon className="w-5 h-5 text-medium-text" />
                  </button>
                  <button
                    onClick={() => setAddModalType("todo_task")}
                    className="w-full p-4 bg-primary/10 hover:bg-primary/20 text-primary-light rounded-xl font-medium transition-colors text-left flex items-center justify-between border border-primary/20"
                  >
                    <span>Tambah Tugas</span>
                    <PlusIcon className="w-5 h-5" />
                  </button>
                  <button
                    onClick={() => setShowAddModal(false)}
                    className="w-full p-3 text-slate-400 hover:text-light-text mt-2 transition-colors font-medium text-center"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <>
                  <h2 className="text-xl font-bold mb-6 text-light-text tracking-tight">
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
                          className="w-full p-3.5 rounded-xl bg-slate-900/50 border border-slate-700 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary text-light-text placeholder-slate-500 transition-all"
                          autoFocus
                        />
                        <textarea
                          value={newIdeaDesc}
                          onChange={(e) => setNewIdeaDesc(e.target.value)}
                          placeholder="Deskripsi Ide (Opsional)"
                          className="w-full p-3.5 rounded-xl bg-slate-900/50 border border-slate-700 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary text-light-text placeholder-slate-500 min-h-[120px] transition-all resize-none"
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
                          className="w-full p-3.5 rounded-xl bg-slate-900/50 border border-slate-700 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary text-light-text placeholder-slate-500 transition-all"
                          autoFocus
                        />
                        {addModalType === "todo_task" && (
                          <div className="relative">
                            <select
                              value={newTodoAgenda}
                              onChange={(e) => setNewTodoAgenda(e.target.value)}
                              className="w-full p-3.5 rounded-xl bg-slate-900/50 border border-slate-700 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary text-light-text appearance-none transition-all cursor-pointer"
                            >
                              <option value="">Tanpa Agenda (Opsional)</option>
                              {agendas.map((a) => (
                                <option key={a.id} value={a.name}>
                                  {a.name}
                                </option>
                              ))}
                            </select>
                            <div className="absolute inset-y-0 right-4 flex items-center pointer-events-none text-slate-500">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                            </div>
                          </div>
                        )}
                      </>
                    )}

                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-700/50 mt-6">
                      <button
                        type="button"
                        onClick={() => setShowAddModal(false)}
                        className="px-5 py-2.5 text-medium-text hover:text-light-text font-medium rounded-lg transition-colors"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={!newTaskName.trim() && !newIdeaTitle.trim()}
                        className="px-6 py-2.5 bg-primary rounded-xl hover:bg-primary-dark transition-all font-semibold text-white disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-primary/20"
                      >
                        Simpan
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}

      {showScheduleEditor && currentUser && (
        <ScheduleEditor
          timeBlocks={timeBlocks}
          weeklySchedules={weeklySchedules}
          user={currentUser}
          onClose={() => setShowScheduleEditor(false)}
          onUpdate={fetchData}
        />
      )}
    </div>
  );
};

export default Productivity;
