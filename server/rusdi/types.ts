export type ActionId = 'open_screening' | 'open_education' | 'open_consultation' | 'open_puskesmas' | 'open_onboarding' | 'open_dashboard';
export interface KnowledgeDocument { id: string; title: string; keywords: string[]; answer: string; action: ActionId | null; sourceFile?: string; category?: string }
export interface KnowledgeQuestion { number: number; text: string; appText: string; category: string; originalCategory: string; row: number }
export interface KnowledgeForm { ageMonths: number; file: string; hash: string; sheet: string; questions: KnowledgeQuestion[] }
export interface KnowledgeSnapshot { version: string; bankHash: string; sourceHash: string; documents: KnowledgeDocument[]; forms: KnowledgeForm[]; textDifferences: { ageMonths: number; number: number }[] }
export type ChatThinkingStepId =
  | 'analyzing_question'
  | 'loading_child_profile'
  | 'analyzing_child_screening'
  | 'loading_nakes_patients'
  | 'analyzing_nakes_patients'
  | 'checking_equipment'
  | 'checking_kpsp_stats'
  | 'matching_child_profile'
  | 'searching_knowledge_base'
  | 'semantic_search'
  | 'generating_answer';

export interface ChatProgressEvent {
  step: ChatThinkingStepId;
  label: string;
}

export interface ChatInput {
  message: string;
  history: { role: 'user' | 'assistant'; content: string }[];
  locale: 'id';
  currentView?: string;
  activeProfileId?: string;
  /** Non-authoritative display hint only; server always verifies real role from Firestore. */
  userRole?: 'orang_tua' | 'nakes' | 'admin';
}
export interface ChatAnswer { requestId: string; answer: string; mode: 'facts' | 'rag' | 'faq' | 'not_found' | 'restricted' | 'unavailable'; sources: { id: string; title: string }[]; actions: { id: ActionId; label: string }[]; knowledgeVersion: string }

export type LiveToolName =
  | 'lookup_rusdi_knowledge'
  | 'get_kpsp_questionnaire_info'
  | 'get_my_child_screening_data'
  | 'get_nakes_patients_data';
export interface LiveTokenInput { currentView?: string; resumptionHandle?: string; activeProfileId?: string }
export interface LiveTokenPayload {
  token: string;
  model: string;
  apiVersion: 'v1alpha' | 'v1beta';
  voiceName: string;
  expiresAt: string;
  knowledgeVersion: string;
}
export interface LiveToolInput {
  name: LiveToolName;
  args: Record<string, unknown>;
  history: { role: 'user' | 'assistant'; content: string }[];
  currentView?: string;
  activeProfileId?: string;
}
export interface LiveToolDocument { id: string; title: string; content: string }
export interface LiveToolResult extends ChatAnswer {
  documents: LiveToolDocument[];
  ruleGuidance: string;
}
