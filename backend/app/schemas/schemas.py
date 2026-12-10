from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


# --- Auth ---
class LoginRequest(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    id: int
    email: str
    name: str
    role: str
    created_at: datetime

    model_config = {"from_attributes": True}


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8)


# --- API Keys ---
class ApiKeyCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    rate_limit_per_min: int = Field(default=60, ge=1, le=10000)
    expires_in_days: int | None = Field(default=None, ge=1, le=3650)


class ApiKeyUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    rate_limit_per_min: int | None = Field(default=None, ge=1, le=10000)
    is_active: bool | None = None


class ApiKeyOut(BaseModel):
    id: int
    name: str
    key_prefix: str
    rate_limit_per_min: int
    is_active: bool
    request_count: int
    last_used_at: datetime | None
    expires_at: datetime | None
    created_at: datetime

    model_config = {"from_attributes": True}


class ApiKeyCreateResponse(ApiKeyOut):
    secret_key: str


# --- Models & Provider Settings ---
class ModelInfo(BaseModel):
    id: str
    name: str
    provider: str
    parameter_size: str = "N/A"
    context_length: int = 32768
    quantization: str = "Q4_K_M"
    category: str = "coding"
    description: str = ""
    status: str = "ready"
    is_default: bool = False


class ProviderSettingsOut(BaseModel):
    ai_provider: Literal["mock", "ollama", "openai_compatible"]
    ai_base_url: str
    has_upstream_api_key: bool
    default_model: str
    server_label: str = "Távoli AI Szerver"


class ProviderSettingsUpdate(BaseModel):
    ai_provider: Literal["mock", "ollama", "openai_compatible"]
    ai_base_url: str = Field(min_length=1, max_length=500)
    ai_upstream_api_key: str | None = None
    default_model: str | None = None
    server_label: str | None = None


class ProviderTestResponse(BaseModel):
    ok: bool
    provider: str
    base_url: str
    latency_ms: int
    models_found: int
    message: str


# --- Conversations & Web Chat ---
class ConversationCreate(BaseModel):
    title: str = "Új beszélgetés"
    model: str | None = None
    preset_id: str = "developer"
    system_prompt: str | None = None
    project_id: int | None = None


class ConversationUpdate(BaseModel):
    title: str | None = None
    model: str | None = None
    preset_id: str | None = None
    system_prompt: str | None = None
    project_id: int | None = None


class MessageOut(BaseModel):
    id: int
    role: str
    content: str
    model: str | None
    prompt_tokens: int
    completion_tokens: int
    latency_ms: int
    created_at: datetime

    model_config = {"from_attributes": True}


class ConversationOut(BaseModel):
    id: int
    project_id: int | None = None
    title: str
    model: str
    preset_id: str
    system_prompt: str
    created_at: datetime
    updated_at: datetime
    message_count: int = 0

    model_config = {"from_attributes": True}


class ConversationDetailOut(ConversationOut):
    messages: list[MessageOut] = []


class ChatAttachmentIn(BaseModel):
    filename: str
    content: str


class WebChatSendRequest(BaseModel):
    content: str = Field(min_length=1)
    model: str | None = None
    temperature: float = Field(default=0.3, ge=0.0, le=2.0)
    stream: bool = True
    use_knowledge: bool = False
    use_web_search: bool = False
    attachments: list[ChatAttachmentIn] = Field(default_factory=list)


# --- OpenAI-compatible API ---
class OpenAIMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str


class OpenAIChatCompletionRequest(BaseModel):
    model: str | None = None
    messages: list[OpenAIMessage] = Field(min_length=1)
    temperature: float = Field(default=0.3, ge=0.0, le=2.0)
    max_tokens: int | None = Field(default=None, ge=1, le=32768)
    stream: bool = False


# --- Dashboard & Logs ---
class UsageLogOut(BaseModel):
    id: int
    api_key_name: str
    endpoint: str
    model: str
    provider: str
    status_code: int
    prompt_tokens: int
    completion_tokens: int
    total_tokens: int
    latency_ms: int
    source: str
    created_at: datetime

    model_config = {"from_attributes": True}


class DailyUsagePoint(BaseModel):
    date: str
    requests: int
    tokens: int
    avg_latency_ms: int


class ModelUsageShare(BaseModel):
    model: str
    requests: int
    tokens: int


class TelemetrySnapshot(BaseModel):
    provider: str
    server_label: str
    status: str  # demo | online | offline
    is_simulated: bool
    endpoint: str
    gpu_name: str
    cpu_percent: float
    ram_used_gb: float
    ram_total_gb: float
    vram_used_gb: float
    vram_total_gb: float
    gpu_util_percent: float
    loaded_models: list[str]


class DashboardStatsResponse(BaseModel):
    total_requests: int
    requests_today: int
    total_tokens: int
    avg_latency_ms: int
    error_rate_percent: float
    active_api_keys: int
    total_conversations: int
    daily_series: list[DailyUsagePoint]
    model_breakdown: list[ModelUsageShare]
    telemetry: TelemetrySnapshot
    recent_logs: list[UsageLogOut]
    extra: dict[str, Any] = {}


# --- Multi-Agent & Proactive Inbox ---
class AgentCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    role: str = Field(min_length=2, max_length=140)
    category: Literal["coding", "email", "finance", "monitoring", "booking", "learning", "research", "custom"] = "custom"
    icon: str = "sparkles"
    accent: Literal["indigo", "cyan", "emerald", "amber", "violet", "rose"] = "indigo"
    description: str = ""
    system_prompt: str = Field(min_length=5)
    model: str | None = None
    schedule_label: str = "Manuális"
    tools: list[str] = Field(default_factory=list)
    requires_approval: bool = True
    is_enabled: bool = True


class AgentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    role: str | None = Field(default=None, min_length=2, max_length=140)
    description: str | None = None
    system_prompt: str | None = None
    model: str | None = None
    schedule_label: str | None = None
    tools: list[str] | None = None
    requires_approval: bool | None = None
    is_enabled: bool | None = None


class AgentOut(BaseModel):
    id: int
    slug: str
    name: str
    role: str
    category: str
    icon: str
    accent: str
    description: str
    system_prompt: str
    model: str
    schedule_label: str
    tools: list[str]
    requires_approval: bool
    is_enabled: bool
    run_count: int
    last_run_at: datetime | None
    last_status: str
    created_at: datetime


class AgentRunRequest(BaseModel):
    instruction: str | None = None


class AgentRunOut(BaseModel):
    id: int
    agent_id: int
    trigger: str
    status: str
    summary: str
    findings_count: int
    latency_ms: int
    tokens_used: int
    created_at: datetime

    model_config = {"from_attributes": True}


class InboxItemOut(BaseModel):
    id: int
    agent_id: int | None
    agent_name: str
    agent_category: str
    run_id: int | None
    title: str
    summary: str
    details: str
    severity: str
    requires_approval: bool
    approval_status: str
    proposed_action: str | None
    action_note: str | None
    is_read: bool
    resolved_at: datetime | None
    created_at: datetime

    model_config = {"from_attributes": True}


class AgentRunResultOut(BaseModel):
    agent: AgentOut
    run: AgentRunOut
    inbox_item: InboxItemOut


class InboxDecisionRequest(BaseModel):
    decision: Literal["approved", "rejected"]
    note: str | None = None


class InboxReadRequest(BaseModel):
    is_read: bool = True


class InboxSummaryOut(BaseModel):
    unread_count: int
    pending_approvals: int
    urgent_count: int
    active_agents: int


# --- Bookings & Slot Watchers ---
class BookingAppointmentCreate(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    provider_name: str = Field(min_length=2, max_length=140)
    category: str = "fodrasz"
    location: str = ""
    booking_url: str = ""
    starts_at: datetime
    reminder_minutes_before: int = Field(default=1440, ge=5, le=20160)
    notes: str = ""


class BookingAppointmentUpdate(BaseModel):
    title: str | None = None
    provider_name: str | None = None
    location: str | None = None
    booking_url: str | None = None
    starts_at: datetime | None = None
    reminder_minutes_before: int | None = Field(default=None, ge=5, le=20160)
    status: Literal["confirmed", "pending_approval", "completed", "cancelled"] | None = None
    notes: str | None = None


class BookingAppointmentOut(BaseModel):
    id: int
    title: str
    provider_name: str
    category: str
    location: str
    booking_url: str
    starts_at: datetime
    reminder_minutes_before: int
    status: str
    notes: str
    reminder_sent: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class SlotWatcherCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    provider_name: str = Field(min_length=2, max_length=140)
    category: str = "fodrasz"
    booking_url: str = ""
    preferred_window: str = "Hétköznap 16:00 után"
    check_interval_label: str = "30 percenként"
    is_active: bool = True


class SlotWatcherUpdate(BaseModel):
    name: str | None = None
    provider_name: str | None = None
    booking_url: str | None = None
    preferred_window: str | None = None
    check_interval_label: str | None = None
    is_active: bool | None = None


class SlotWatcherOut(BaseModel):
    id: int
    name: str
    provider_name: str
    category: str
    booking_url: str
    preferred_window: str
    check_interval_label: str
    is_active: bool
    last_checked_at: datetime | None
    last_found_slot: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class BookingCheckResultOut(BaseModel):
    checked_watchers: int
    upcoming_appointments: int
    created_notifications: int
    summary: str
    inbox_items: list[InboxItemOut]


# --- Memory & Knowledge Base (RAG-ready) ---
class MemoryRuleCreate(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    content: str = Field(min_length=3)
    category: Literal["preference", "coding", "schedule", "finance", "general"] = "preference"
    is_active: bool = True


class MemoryRuleUpdate(BaseModel):
    title: str | None = None
    content: str | None = None
    category: Literal["preference", "coding", "schedule", "finance", "general"] | None = None
    is_active: bool | None = None


class MemoryRuleOut(BaseModel):
    id: int
    title: str
    content: str
    category: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class KnowledgeDocCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    filename: str = "jegyzet.md"
    category: str = "notes"
    content: str = Field(min_length=3)
    tags: list[str] = Field(default_factory=list)


class KnowledgeDocOut(BaseModel):
    id: int
    title: str
    filename: str
    category: str
    content: str
    tags: list[str]
    char_count: int
    created_at: datetime


# --- Integrations (Telegram / Webhook) & Background Scheduler ---
class NotificationSettingsOut(BaseModel):
    telegram_enabled: bool
    telegram_chat_id: str
    has_telegram_token: bool
    webhook_enabled: bool
    webhook_url: str
    notify_on_urgent: bool
    notify_on_approval: bool
    notify_on_reminders: bool


class NotificationSettingsUpdate(BaseModel):
    telegram_enabled: bool | None = None
    telegram_bot_token: str | None = None
    telegram_chat_id: str | None = None
    webhook_enabled: bool | None = None
    webhook_url: str | None = None
    notify_on_urgent: bool | None = None
    notify_on_approval: bool | None = None
    notify_on_reminders: bool | None = None


class NotificationTestResponse(BaseModel):
    ok: bool
    channel: str
    message: str


class SchedulerStatusOut(BaseModel):
    enabled: bool
    running: bool
    interval_seconds: int
    last_tick_at: datetime | None
    total_ticks: int
    auto_reminders_sent: int
    auto_agent_runs: int


class SchedulerUpdateRequest(BaseModel):
    enabled: bool
    interval_seconds: int | None = Field(default=None, ge=30, le=3600)


class DailyBriefingOut(BaseModel):
    greeting: str
    headline: str
    active_agents: int
    pending_approvals: int
    unread_notifications: int
    active_memories: int
    knowledge_docs: int
    scheduler_enabled: bool
    telegram_enabled: bool
    upcoming_appointments: list[BookingAppointmentOut]
    top_pending_items: list[InboxItemOut]


# --- Model Routing (Task-based & Hybrid Local/Cloud) ---
class ModelRoutingOut(BaseModel):
    coding_model: str
    reasoning_model: str
    fast_model: str
    cloud_fallback_enabled: bool
    cloud_fallback_url: str
    has_cloud_fallback_key: bool


class ModelRoutingUpdate(BaseModel):
    coding_model: str | None = None
    reasoning_model: str | None = None
    fast_model: str | None = None
    cloud_fallback_enabled: bool | None = None
    cloud_fallback_url: str | None = None
    cloud_fallback_key: str | None = None


# --- Learning, Spaced Repetition Flashcards, Daily Habits & Micro-Challenges ---
class MilestoneItem(BaseModel):
    id: str
    title: str
    done: bool = False


class LearningGoalCreate(BaseModel):
    title: str = Field(min_length=2, max_length=180)
    category: str = "coding"
    description: str = ""
    milestones: list[str] = Field(default_factory=list)


class LearningGoalUpdate(BaseModel):
    title: str | None = None
    description: str | None = None
    milestones: list[MilestoneItem] | None = None


class LearningGoalOut(BaseModel):
    id: int
    title: str
    category: str
    description: str
    milestones: list[MilestoneItem]
    progress_percent: int
    streak_days: int
    last_studied_at: datetime | None
    created_at: datetime


class FlashcardCreate(BaseModel):
    topic: str = Field(min_length=1, max_length=120)
    front: str = Field(min_length=2)
    back: str = Field(min_length=2)
    goal_id: int | None = None


class FlashcardReviewRequest(BaseModel):
    rating: Literal["hard", "good", "easy"]


class FlashcardOut(BaseModel):
    id: int
    goal_id: int | None
    topic: str
    front: str
    back: str
    box: int
    review_count: int
    next_review_at: datetime
    last_reviewed_at: datetime | None
    is_due: bool
    created_at: datetime


class DailyHabitCreate(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    category: str = "learning"
    target_label: str = "Napi 30 perc"


class DailyHabitOut(BaseModel):
    id: int
    title: str
    category: str
    target_label: str
    streak_days: int
    total_completions: int
    last_completed_date: str | None
    completed_today: bool
    is_active: bool
    created_at: datetime


class DailyChallengeSubmitRequest(BaseModel):
    answer: str = Field(min_length=2)


class DailyChallengeOut(BaseModel):
    id: int
    topic: str
    question: str
    hint: str
    sample_solution: str
    user_answer: str | None
    ai_feedback: str | None
    score: int | None
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class LearningSummaryOut(BaseModel):
    total_goals: int
    avg_goal_progress: int
    due_flashcards: int
    total_flashcards: int
    habits_done_today: int
    total_habits: int
    best_streak: int
    completed_challenges: int


# --- Projects (Claude Projects style) & Model Arena ---
class ProjectCreate(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    description: str = ""
    color: Literal["indigo", "cyan", "emerald", "amber", "violet", "rose"] = "indigo"
    custom_instructions: str = ""


class ProjectUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    color: Literal["indigo", "cyan", "emerald", "amber", "violet", "rose"] | None = None
    custom_instructions: str | None = None


class ProjectOut(BaseModel):
    id: int
    name: str
    description: str
    color: str
    custom_instructions: str
    conversation_count: int = 0
    created_at: datetime


class ArenaCompareRequest(BaseModel):
    prompt: str = Field(min_length=2)
    model_a: str
    model_b: str
    system_prompt: str = ""
    temperature: float = Field(default=0.3, ge=0.0, le=2.0)


class ArenaModelResult(BaseModel):
    model: str
    content: str
    prompt_tokens: int
    completion_tokens: int
    latency_ms: int


class ArenaCompareResponse(BaseModel):
    prompt: str
    result_a: ArenaModelResult
    result_b: ArenaModelResult
