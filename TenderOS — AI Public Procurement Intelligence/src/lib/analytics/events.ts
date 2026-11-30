/** Product analytics event catalogue (PostHog). Keep names stable — dashboards depend on them. */
export const EVENTS = {
  signup_completed: "signup_completed",
  onboarding_step_completed: "onboarding_step_completed",
  onboarding_completed: "onboarding_completed",
  profile_completion_updated: "profile_completion_updated",
  tender_search: "tender_search",
  tender_viewed: "tender_viewed",
  match_computed: "match_computed",
  match_feedback: "match_feedback",
  document_uploaded: "document_uploaded",
  ai_analysis_run: "ai_analysis_run",
  compliance_generated: "compliance_generated",
  compliance_item_verified: "compliance_item_verified",
  decision_recorded: "decision_recorded",
  bid_workspace_created: "bid_workspace_created",
  subscription_changed: "subscription_changed",
} as const;
export type EventName = keyof typeof EVENTS;
