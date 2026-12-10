import type {
  AgentItem,
  AgentRunItem,
  AgentRunResult,
  ApiKeyCreated,
  ApiKeyItem,
  ArenaCompareResult,
  BookingAppointment,
  BookingCheckResult,
  ChatAttachment,
  ChatMessage,
  ConversationDetail,
  ConversationSummary,
  DailyBriefing,
  DailyChallengeItem,
  DailyHabitItem,
  DashboardStats,
  DeveloperPreset,
  FlashcardItem,
  InboxItem,
  InboxSummary,
  KnowledgeDoc,
  LearningGoal,
  LearningSummary,
  LoginResponse,
  MemoryRule,
  MilestoneItem,
  ModelInfo,
  ModelRouting,
  NotificationSettings,
  NotificationTestResult,
  ProjectItem,
  ProviderSettings,
  ProviderTestResult,
  SchedulerStatus,
  SlotWatcher,
  UsageLogItem,
  User,
} from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "http://127.0.0.1:8000";

const TOKEN_KEY = "sajat_ai_platform_token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const detail =
      data && typeof data === "object" && "detail" in data
        ? String((data as { detail: unknown }).detail)
        : `Hiba (${res.status})`;
    if (res.status === 401 && typeof window !== "undefined") {
      clearToken();
    }
    throw new ApiError(detail, res.status);
  }

  return data as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<LoginResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<User>("/api/auth/me"),

  // Dashboard & logs
  getDashboardStats: () => request<DashboardStats>("/api/dashboard/stats"),
  getLogs: (params?: { limit?: number; model?: string; source?: string }) => {
    const qs = new URLSearchParams();
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.model) qs.set("model", params.model);
    if (params?.source) qs.set("source", params.source);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<UsageLogItem[]>(`/api/dashboard/logs${suffix}`);
  },

  // API keys
  listApiKeys: () => request<ApiKeyItem[]>("/api/keys"),
  createApiKey: (payload: {
    name: string;
    rate_limit_per_min: number;
    expires_in_days?: number | null;
  }) =>
    request<ApiKeyCreated>("/api/keys", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateApiKey: (
    id: number,
    payload: { name?: string; rate_limit_per_min?: number; is_active?: boolean }
  ) =>
    request<ApiKeyItem>(`/api/keys/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteApiKey: (id: number) =>
    request<void>(`/api/keys/${id}`, { method: "DELETE" }),

  // Models & provider
  listModels: () => request<ModelInfo[]>("/api/models"),
  setDefaultModel: (model: string) =>
    request<{ status: string; default_model: string }>("/api/models/default", {
      method: "PUT",
      body: JSON.stringify({ model }),
    }),
  listPresets: () => request<DeveloperPreset[]>("/api/presets"),
  getProviderSettings: () => request<ProviderSettings>("/api/settings/provider"),
  updateProviderSettings: (payload: {
    ai_provider: "mock" | "ollama" | "openai_compatible";
    ai_base_url: string;
    ai_upstream_api_key?: string;
    default_model?: string;
    server_label?: string;
  }) =>
    request<ProviderSettings>("/api/settings/provider", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  testProviderConnection: () =>
    request<ProviderTestResult>("/api/settings/provider/test", {
      method: "POST",
    }),

  // Conversations
  listConversations: (projectId?: number | null) => {
    const suffix = projectId ? `?project_id=${projectId}` : "";
    return request<ConversationSummary[]>(`/api/conversations${suffix}`);
  },
  createConversation: (payload: {
    title?: string;
    model?: string;
    preset_id?: string;
    system_prompt?: string;
    project_id?: number | null;
  }) =>
    request<ConversationDetail>("/api/conversations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getConversation: (id: number) =>
    request<ConversationDetail>(`/api/conversations/${id}`),
  updateConversation: (
    id: number,
    payload: {
      title?: string;
      model?: string;
      preset_id?: string;
      system_prompt?: string;
      project_id?: number | null;
    }
  ) =>
    request<ConversationSummary>(`/api/conversations/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteConversation: (id: number) =>
    request<void>(`/api/conversations/${id}`, { method: "DELETE" }),

  // Projects & Side-by-Side Model Arena
  listProjects: () => request<ProjectItem[]>("/api/projects"),
  createProject: (payload: {
    name: string;
    description?: string;
    color?: string;
    custom_instructions?: string;
  }) =>
    request<ProjectItem>("/api/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateProject: (
    id: number,
    payload: {
      name?: string;
      description?: string;
      color?: string;
      custom_instructions?: string;
    }
  ) =>
    request<ProjectItem>(`/api/projects/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteProject: (id: number) =>
    request<void>(`/api/projects/${id}`, { method: "DELETE" }),

  compareModelsArena: (payload: {
    prompt: string;
    model_a: string;
    model_b: string;
    system_prompt?: string;
  }) =>
    request<ArenaCompareResult>("/api/arena/compare", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // Multi-Agent & Proactive Inbox
  listAgents: () => request<AgentItem[]>("/api/agents"),
  createAgent: (payload: {
    name: string;
    role: string;
    category: string;
    icon?: string;
    accent?: string;
    description?: string;
    system_prompt: string;
    model?: string;
    schedule_label?: string;
    tools?: string[];
    requires_approval?: boolean;
  }) =>
    request<AgentItem>("/api/agents", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateAgent: (
    id: number,
    payload: {
      name?: string;
      role?: string;
      description?: string;
      system_prompt?: string;
      model?: string;
      schedule_label?: string;
      tools?: string[];
      requires_approval?: boolean;
      is_enabled?: boolean;
    }
  ) =>
    request<AgentItem>(`/api/agents/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteAgent: (id: number) =>
    request<void>(`/api/agents/${id}`, { method: "DELETE" }),
  runAgent: (id: number, instruction?: string) =>
    request<AgentRunResult>(`/api/agents/${id}/run`, {
      method: "POST",
      body: JSON.stringify(instruction ? { instruction } : {}),
    }),
  runAllAgents: () =>
    request<AgentRunResult[]>("/api/agents/run-all", {
      method: "POST",
    }),
  listAgentRuns: (id: number) =>
    request<AgentRunItem[]>(`/api/agents/${id}/runs`),

  getInboxSummary: () => request<InboxSummary>("/api/inbox/summary"),
  listInbox: (params?: {
    unread_only?: boolean;
    pending_only?: boolean;
    severity?: string;
    category?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.unread_only) qs.set("unread_only", "true");
    if (params?.pending_only) qs.set("pending_only", "true");
    if (params?.severity) qs.set("severity", params.severity);
    if (params?.category) qs.set("category", params.category);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<InboxItem[]>(`/api/inbox${suffix}`);
  },
  decideInboxItem: (
    id: number,
    decision: "approved" | "rejected",
    note?: string
  ) =>
    request<InboxItem>(`/api/inbox/${id}/decision`, {
      method: "POST",
      body: JSON.stringify({ decision, ...(note ? { note } : {}) }),
    }),
  markInboxRead: (id: number, is_read = true) =>
    request<InboxItem>(`/api/inbox/${id}/read`, {
      method: "PATCH",
      body: JSON.stringify({ is_read }),
    }),
  markAllInboxRead: () =>
    request<{ status: string }>("/api/inbox/mark-all-read", {
      method: "POST",
    }),

  // Bookings & Slot Watchers
  listAppointments: () =>
    request<BookingAppointment[]>("/api/bookings/appointments"),
  createAppointment: (payload: {
    title: string;
    provider_name: string;
    category?: string;
    location?: string;
    booking_url?: string;
    starts_at: string;
    reminder_minutes_before?: number;
    notes?: string;
  }) =>
    request<BookingAppointment>("/api/bookings/appointments", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateAppointment: (
    id: number,
    payload: {
      status?: "confirmed" | "pending_approval" | "completed" | "cancelled";
      title?: string;
      notes?: string;
    }
  ) =>
    request<BookingAppointment>(`/api/bookings/appointments/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteAppointment: (id: number) =>
    request<void>(`/api/bookings/appointments/${id}`, { method: "DELETE" }),

  listWatchers: () => request<SlotWatcher[]>("/api/bookings/watchers"),
  createWatcher: (payload: {
    name: string;
    provider_name: string;
    category?: string;
    booking_url?: string;
    preferred_window?: string;
    check_interval_label?: string;
  }) =>
    request<SlotWatcher>("/api/bookings/watchers", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateWatcher: (
    id: number,
    payload: {
      is_active?: boolean;
      preferred_window?: string;
      check_interval_label?: string;
    }
  ) =>
    request<SlotWatcher>(`/api/bookings/watchers/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteWatcher: (id: number) =>
    request<void>(`/api/bookings/watchers/${id}`, { method: "DELETE" }),

  runBookingCheckNow: () =>
    request<BookingCheckResult>("/api/bookings/check-now", {
      method: "POST",
    }),

  // Daily Briefing
  getDailyBriefing: () => request<DailyBriefing>("/api/dashboard/briefing"),

  // Memory & Knowledge Base
  listMemories: () => request<MemoryRule[]>("/api/knowledge/memories"),
  createMemory: (payload: {
    title: string;
    content: string;
    category: string;
  }) =>
    request<MemoryRule>("/api/knowledge/memories", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateMemory: (
    id: number,
    payload: { title?: string; content?: string; category?: string; is_active?: boolean }
  ) =>
    request<MemoryRule>(`/api/knowledge/memories/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteMemory: (id: number) =>
    request<void>(`/api/knowledge/memories/${id}`, { method: "DELETE" }),

  listDocs: (params?: { q?: string; category?: string }) => {
    const qs = new URLSearchParams();
    if (params?.q) qs.set("q", params.q);
    if (params?.category) qs.set("category", params.category);
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return request<KnowledgeDoc[]>(`/api/knowledge/docs${suffix}`);
  },
  createDoc: (payload: {
    title: string;
    filename?: string;
    category?: string;
    content: string;
    tags?: string[];
  }) =>
    request<KnowledgeDoc>("/api/knowledge/docs", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  deleteDoc: (id: number) =>
    request<void>(`/api/knowledge/docs/${id}`, { method: "DELETE" }),

  // Integrations & Scheduler
  getNotificationSettings: () =>
    request<NotificationSettings>("/api/integrations/notifications"),
  updateNotificationSettings: (payload: {
    telegram_enabled?: boolean;
    telegram_bot_token?: string;
    telegram_chat_id?: string;
    webhook_enabled?: boolean;
    webhook_url?: string;
    notify_on_urgent?: boolean;
    notify_on_approval?: boolean;
    notify_on_reminders?: boolean;
  }) =>
    request<NotificationSettings>("/api/integrations/notifications", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  testNotification: (channel: "telegram" | "webhook") =>
    request<NotificationTestResult>(
      `/api/integrations/notifications/test?channel=${channel}`,
      { method: "POST" }
    ),

  getSchedulerStatus: () =>
    request<SchedulerStatus>("/api/integrations/scheduler"),
  updateSchedulerStatus: (payload: {
    enabled: boolean;
    interval_seconds?: number;
  }) =>
    request<SchedulerStatus>("/api/integrations/scheduler", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  // Model Routing (Hybrid / Task-based)
  getModelRouting: () => request<ModelRouting>("/api/settings/routing"),
  updateModelRouting: (payload: {
    coding_model?: string;
    reasoning_model?: string;
    fast_model?: string;
    cloud_fallback_enabled?: boolean;
    cloud_fallback_url?: string;
    cloud_fallback_key?: string;
  }) =>
    request<ModelRouting>("/api/settings/routing", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  // Learning, Flashcards, Habits & Micro-Challenges
  getLearningSummary: () => request<LearningSummary>("/api/learning/summary"),
  listLearningGoals: () => request<LearningGoal[]>("/api/learning/goals"),
  createLearningGoal: (payload: {
    title: string;
    category?: string;
    description?: string;
    milestones: string[];
  }) =>
    request<LearningGoal>("/api/learning/goals", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateLearningGoal: (
    id: number,
    payload: { title?: string; description?: string; milestones?: MilestoneItem[] }
  ) =>
    request<LearningGoal>(`/api/learning/goals/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteLearningGoal: (id: number) =>
    request<void>(`/api/learning/goals/${id}`, { method: "DELETE" }),

  listFlashcards: (dueOnly = false) =>
    request<FlashcardItem[]>(
      `/api/learning/flashcards${dueOnly ? "?due_only=true" : ""}`
    ),
  createFlashcard: (payload: {
    topic: string;
    front: string;
    back: string;
    goal_id?: number;
  }) =>
    request<FlashcardItem>("/api/learning/flashcards", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  reviewFlashcard: (id: number, rating: "hard" | "good" | "easy") =>
    request<FlashcardItem>(`/api/learning/flashcards/${id}/review`, {
      method: "POST",
      body: JSON.stringify({ rating }),
    }),
  deleteFlashcard: (id: number) =>
    request<void>(`/api/learning/flashcards/${id}`, { method: "DELETE" }),
  generateFlashcardsFromDoc: (docId: number) =>
    request<FlashcardItem[]>(
      `/api/learning/flashcards/generate-from-doc/${docId}`,
      { method: "POST" }
    ),

  listHabits: () => request<DailyHabitItem[]>("/api/learning/habits"),
  createHabit: (payload: {
    title: string;
    category?: string;
    target_label?: string;
  }) =>
    request<DailyHabitItem>("/api/learning/habits", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  toggleHabitToday: (id: number) =>
    request<DailyHabitItem>(`/api/learning/habits/${id}/toggle-today`, {
      method: "POST",
    }),
  deleteHabit: (id: number) =>
    request<void>(`/api/learning/habits/${id}`, { method: "DELETE" }),

  getTodayChallenge: () =>
    request<DailyChallengeItem>("/api/learning/challenge/today"),
  generateNewChallenge: () =>
    request<DailyChallengeItem>("/api/learning/challenge/new", {
      method: "POST",
    }),
  submitChallengeAnswer: (id: number, answer: string) =>
    request<DailyChallengeItem>(`/api/learning/challenge/${id}/submit`, {
      method: "POST",
      body: JSON.stringify({ answer }),
    }),

  streamConversationMessage: async (
    conversationId: number,
    payload: {
      content: string;
      model?: string;
      temperature?: number;
      use_knowledge?: boolean;
      use_web_search?: boolean;
      attachments?: ChatAttachment[];
    },
    handlers: {
      onDelta: (chunk: string) => void;
      onDone: (message: ChatMessage, conversationTitle: string) => void;
      onError: (error: string) => void;
    }
  ) => {
    const token = getToken();
    const res = await fetch(
      `${API_BASE_URL}/api/conversations/${conversationId}/chat`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ ...payload, stream: true }),
      }
    );

    if (!res.ok || !res.body) {
      let detail = `Streaming hiba (${res.status})`;
      try {
        const errJson = await res.json();
        if (errJson?.detail) detail = String(errJson.detail);
      } catch {
        // ignore
      }
      handlers.onError(detail);
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const parts = buffer.split("\n\n");
      buffer = parts.pop() ?? "";

      for (const part of parts) {
        const line = part
          .split("\n")
          .find((l) => l.startsWith("data:"));
        if (!line) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;
        try {
          const evt = JSON.parse(jsonStr);
          if (evt.type === "delta" && typeof evt.content === "string") {
            handlers.onDelta(evt.content);
          } else if (evt.type === "done" && evt.message) {
            handlers.onDone(evt.message, evt.conversation_title || "");
          } else if (evt.type === "error") {
            handlers.onError(evt.error || "Ismeretlen AI hiba");
          }
        } catch {
          // ignore malformed partial frame
        }
      }
    }
  },
};
