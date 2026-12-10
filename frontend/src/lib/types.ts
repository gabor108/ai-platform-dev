export interface User {
  id: number;
  email: string;
  name: string;
  role: string;
  created_at: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface ApiKeyItem {
  id: number;
  name: string;
  key_prefix: string;
  rate_limit_per_min: number;
  is_active: boolean;
  request_count: number;
  last_used_at: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface ApiKeyCreated extends ApiKeyItem {
  secret_key: string;
}

export interface ModelInfo {
  id: string;
  name: string;
  provider: string;
  parameter_size: string;
  context_length: number;
  quantization: string;
  category: string;
  description: string;
  status: string;
  is_default: boolean;
}

export interface ProviderSettings {
  ai_provider: "mock" | "ollama" | "openai_compatible";
  ai_base_url: string;
  has_upstream_api_key: boolean;
  default_model: string;
  server_label: string;
}

export interface ProviderTestResult {
  ok: boolean;
  provider: string;
  base_url: string;
  latency_ms: number;
  models_found: number;
  message: string;
}

export interface DeveloperPreset {
  id: string;
  name: string;
  description: string;
  system_prompt: string;
}

export interface ChatMessage {
  id: number;
  role: "system" | "user" | "assistant";
  content: string;
  model: string | null;
  prompt_tokens: number;
  completion_tokens: number;
  latency_ms: number;
  created_at: string;
}

export interface ConversationSummary {
  id: number;
  project_id: number | null;
  title: string;
  model: string;
  preset_id: string;
  system_prompt: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

export interface ConversationDetail extends ConversationSummary {
  messages: ChatMessage[];
}

export interface UsageLogItem {
  id: number;
  api_key_name: string;
  endpoint: string;
  model: string;
  provider: string;
  status_code: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  latency_ms: number;
  source: string;
  created_at: string;
}

export interface DailyUsagePoint {
  date: string;
  requests: number;
  tokens: number;
  avg_latency_ms: number;
}

export interface ModelUsageShare {
  model: string;
  requests: number;
  tokens: number;
}

export interface TelemetrySnapshot {
  provider: string;
  server_label: string;
  status: "demo" | "online" | "offline" | string;
  is_simulated: boolean;
  endpoint: string;
  gpu_name: string;
  cpu_percent: number;
  ram_used_gb: number;
  ram_total_gb: number;
  vram_used_gb: number;
  vram_total_gb: number;
  gpu_util_percent: number;
  loaded_models: string[];
}

export interface DashboardStats {
  total_requests: number;
  requests_today: number;
  total_tokens: number;
  avg_latency_ms: number;
  error_rate_percent: number;
  active_api_keys: number;
  total_conversations: number;
  daily_series: DailyUsagePoint[];
  model_breakdown: ModelUsageShare[];
  telemetry: TelemetrySnapshot;
  recent_logs: UsageLogItem[];
}

export interface AgentItem {
  id: number;
  slug: string;
  name: string;
  role: string;
  category: "coding" | "email" | "finance" | "monitoring" | "research" | "custom" | string;
  icon: string;
  accent: "indigo" | "cyan" | "emerald" | "amber" | "violet" | string;
  description: string;
  system_prompt: string;
  model: string;
  schedule_label: string;
  tools: string[];
  requires_approval: boolean;
  is_enabled: boolean;
  run_count: number;
  last_run_at: string | null;
  last_status: string;
  created_at: string;
}

export interface AgentRunItem {
  id: number;
  agent_id: number;
  trigger: string;
  status: string;
  summary: string;
  findings_count: number;
  latency_ms: number;
  tokens_used: number;
  created_at: string;
}

export interface InboxItem {
  id: number;
  agent_id: number | null;
  agent_name: string;
  agent_category: string;
  run_id: number | null;
  title: string;
  summary: string;
  details: string;
  severity: "info" | "warning" | "urgent" | string;
  requires_approval: boolean;
  approval_status: "none" | "pending" | "approved" | "rejected" | string;
  proposed_action: string | null;
  action_note: string | null;
  is_read: boolean;
  resolved_at: string | null;
  created_at: string;
}

export interface AgentRunResult {
  agent: AgentItem;
  run: AgentRunItem;
  inbox_item: InboxItem;
}

export interface InboxSummary {
  unread_count: number;
  pending_approvals: number;
  urgent_count: number;
  active_agents: number;
}

export interface BookingAppointment {
  id: number;
  title: string;
  provider_name: string;
  category: string;
  location: string;
  booking_url: string;
  starts_at: string;
  reminder_minutes_before: number;
  status: "confirmed" | "pending_approval" | "completed" | "cancelled" | string;
  notes: string;
  reminder_sent: boolean;
  created_at: string;
}

export interface SlotWatcher {
  id: number;
  name: string;
  provider_name: string;
  category: string;
  booking_url: string;
  preferred_window: string;
  check_interval_label: string;
  is_active: boolean;
  last_checked_at: string | null;
  last_found_slot: string | null;
  created_at: string;
}

export interface BookingCheckResult {
  checked_watchers: number;
  upcoming_appointments: number;
  created_notifications: number;
  summary: string;
  inbox_items: InboxItem[];
}

export interface MemoryRule {
  id: number;
  title: string;
  content: string;
  category: "preference" | "coding" | "schedule" | "finance" | "general" | string;
  is_active: boolean;
  created_at: string;
}

export interface KnowledgeDoc {
  id: number;
  title: string;
  filename: string;
  category: string;
  content: string;
  tags: string[];
  char_count: number;
  created_at: string;
}

export interface NotificationSettings {
  telegram_enabled: boolean;
  telegram_chat_id: string;
  has_telegram_token: boolean;
  webhook_enabled: boolean;
  webhook_url: string;
  notify_on_urgent: boolean;
  notify_on_approval: boolean;
  notify_on_reminders: boolean;
}

export interface NotificationTestResult {
  ok: boolean;
  channel: string;
  message: string;
}

export interface SchedulerStatus {
  enabled: boolean;
  running: boolean;
  interval_seconds: number;
  last_tick_at: string | null;
  total_ticks: number;
  auto_reminders_sent: number;
  auto_agent_runs: number;
}

export interface DailyBriefing {
  greeting: string;
  headline: string;
  active_agents: number;
  pending_approvals: number;
  unread_notifications: number;
  active_memories: number;
  knowledge_docs: number;
  scheduler_enabled: boolean;
  telegram_enabled: boolean;
  upcoming_appointments: BookingAppointment[];
  top_pending_items: InboxItem[];
}

export interface ModelRouting {
  coding_model: string;
  reasoning_model: string;
  fast_model: string;
  cloud_fallback_enabled: boolean;
  cloud_fallback_url: string;
  has_cloud_fallback_key: boolean;
}

export interface MilestoneItem {
  id: string;
  title: string;
  done: boolean;
}

export interface LearningGoal {
  id: number;
  title: string;
  category: string;
  description: string;
  milestones: MilestoneItem[];
  progress_percent: number;
  streak_days: number;
  last_studied_at: string | null;
  created_at: string;
}

export interface FlashcardItem {
  id: number;
  goal_id: number | null;
  topic: string;
  front: string;
  back: string;
  box: number;
  review_count: number;
  next_review_at: string;
  last_reviewed_at: string | null;
  is_due: boolean;
  created_at: string;
}

export interface DailyHabitItem {
  id: number;
  title: string;
  category: string;
  target_label: string;
  streak_days: number;
  total_completions: number;
  last_completed_date: string | null;
  completed_today: boolean;
  is_active: boolean;
  created_at: string;
}

export interface DailyChallengeItem {
  id: number;
  topic: string;
  question: string;
  hint: string;
  sample_solution: string;
  user_answer: string | null;
  ai_feedback: string | null;
  score: number | null;
  status: "open" | "completed" | string;
  created_at: string;
}

export interface LearningSummary {
  total_goals: number;
  avg_goal_progress: number;
  due_flashcards: number;
  total_flashcards: number;
  habits_done_today: number;
  total_habits: number;
  best_streak: number;
  completed_challenges: number;
}

export interface ProjectItem {
  id: number;
  name: string;
  description: string;
  color: "indigo" | "cyan" | "emerald" | "amber" | "violet" | "rose" | string;
  custom_instructions: string;
  conversation_count: number;
  created_at: string;
}

export interface ChatAttachment {
  filename: string;
  content: string;
}

export interface ArenaModelResult {
  model: string;
  content: string;
  prompt_tokens: number;
  completion_tokens: number;
  latency_ms: number;
}

export interface ArenaCompareResult {
  prompt: string;
  result_a: ArenaModelResult;
  result_b: ArenaModelResult;
}
