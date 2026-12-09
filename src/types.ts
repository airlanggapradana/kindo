export type UserRole = 'orang_tua' | 'nakes' | 'admin';

export type UserAccountStatus = 'active' | 'suspended';

export type NakesVerificationStatus = 'pending' | 'verified' | 'rejected' | 'revoked';

export interface UserConsentRecord {
  version: string;
  acceptedAt: string;
}

export interface NotificationPreferences {
  enabled: boolean;
  kpspReminders: boolean;
  immunizationReminders: boolean;
  chatAlerts: boolean;
  appointmentReminders: boolean;
  fcmToken?: string;
  updatedAt?: string;
}

export interface PracticeSchedule {
  days: string[]; // e.g. ['Sen', 'Sel', 'Rab', 'Kam', 'Jum']
  startTime: string; // '08:00'
  endTime: string; // '15:00'
  slotMinutes: number; // e.g. 30
  facility?: string;
  note?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  role: UserRole;
  name?: string;
  assignedNakesId?: string | null;
  approvedNakesId?: string | null;
  province?: string;
  regency?: string;
  district?: string;
  village?: string;
  provinceCode?: string;
  regencyCode?: string;
  districtCode?: string;
  villageCode?: string;
  isVerified?: boolean; // For nakes (derived from verificationStatus === 'verified')
  verificationStatus?: NakesVerificationStatus;
  verifiedAt?: any;
  verifiedBy?: string;
  rejectionReason?: string;
  verificationNote?: string;
  status?: UserAccountStatus;
  suspendedReason?: string;
  suspendedAt?: any;
  createdAt?: any;
  sip?: string;
  specialty?: string;
  facility?: string;
  practiceSchedule?: PracticeSchedule;
  photoURL?: string;
  avatar?: string;
  isOnline?: boolean;
  lastActive?: any;
  consents?: UserConsentRecord[];
  notificationPrefs?: NotificationPreferences;
}

export interface NakesDirectoryEntry {
  uid: string;
  name: string;
  specialty?: string;
  facility?: string;
  practiceSchedule?: PracticeSchedule;
  province?: string;
  regency?: string;
  district?: string;
  village?: string;
  isVerified: boolean;
  isOnline?: boolean;
  lastActive?: any;
  photoURL?: string;
  avatar?: string;
  updatedAt?: any;
}

export type ChildTaskCategory =
  | 'gerak_kasar'
  | 'gerak_halus'
  | 'bicara_bahasa'
  | 'kemandirian'
  | 'skrining'
  | 'antropometri';

export type ChildTaskFrequency = 'harian' | 'mingguan' | 'sekali';

export interface ChildTask {
  id: string;
  userId: string;
  profileId: string;
  title: string;
  titleEn?: string;
  description: string;
  descriptionEn?: string;
  category: ChildTaskCategory;
  frequency: ChildTaskFrequency;
  source: 'auto_kpsp' | 'auto_schedule' | 'custom';
  completed: boolean;
  completedDates?: string[];
  dueDate?: string;
  createdAt?: any;
  updatedAt?: any;
}

export type AdminAction =
  | 'VERIFY_NAKES'
  | 'REJECT_NAKES'
  | 'REVOKE_NAKES'
  | 'ADD_NAKES'
  | 'SUSPEND_USER'
  | 'REACTIVATE_USER'
  | 'RESET_PASSWORD'
  | 'UPDATE_USER_REGION'
  | 'REASSIGN_PATIENT'
  | 'UPDATE_FOLLOW_UP'
  | 'VIEW_CASE_DETAIL'
  | 'SEND_ANNOUNCEMENT'
  | 'ARCHIVE_ANNOUNCEMENT'
  | 'EXPORT_DATA'
  | 'DELETE_USER_DATA'
  | 'UPDATE_DATA_REQUEST'
  | 'UPDATE_CONTENT'
  | 'TOGGLE_RUSDI'
  | 'UPDATE_TICKET'
  | 'LOG_INCIDENT';

export interface AdminLog {
  id?: string;
  action: AdminAction;
  adminId: string;
  adminName?: string;
  targetUid?: string;
  targetEmail?: string;
  targetType?: 'user' | 'announcement' | 'content' | 'system' | 'case' | 'ticket' | 'data_request';
  details?: Record<string, unknown>;
  timestamp?: any;
}

export type FollowUpStatus = 'unassigned' | 'assigned_pending' | 'consulted' | 'resolved';

export interface FollowUpCase {
  id: string; // resultId
  resultId: string;
  userId: string;
  profileId: string;
  assignedNakesId?: string | null;
  status: FollowUpStatus;
  note?: string;
  reminderSentAt?: any;
  lastActionAt?: any;
  resolvedAt?: any;
  updatedBy?: string;
}

export type AnnouncementLevel = 'info' | 'warning' | 'important';

export interface Announcement {
  id?: string;
  title: string;
  titleEn?: string;
  body: string;
  bodyEn?: string;
  level: AnnouncementLevel;
  audience: {
    roles: UserRole[]; // empty means all non-admin roles
    provinces?: string[]; // empty means all provinces
  };
  startsAt: string; // ISO string
  endsAt: string;   // ISO string
  archived?: boolean;
  createdBy: string;
  createdAt?: any;
}

export type SupportTicketCategory = 'account' | 'verification' | 'technical' | 'content' | 'abuse' | 'other';
export type SupportTicketStatus = 'open' | 'in_progress' | 'resolved';

export interface SupportTicket {
  id?: string;
  userId: string;
  userEmail: string;
  userName?: string;
  userRole: UserRole;
  category: SupportTicketCategory;
  subject: string;
  message: string;
  reportedMessageExcerpt?: string;
  status: SupportTicketStatus;
  adminReply?: string;
  repliedAt?: any;
  createdAt?: any;
}

export type DataRequestType = 'export' | 'correction' | 'deletion';
export type DataRequestStatus = 'pending' | 'in_progress' | 'completed' | 'rejected';

export interface DataRequest {
  id?: string;
  userId: string;
  userEmail: string;
  userName?: string;
  type: DataRequestType;
  reason?: string;
  status: DataRequestStatus;
  adminNote?: string;
  dueDate?: string; // ISO string (e.g. +14 days)
  createdAt?: any;
  completedAt?: any;
}

export interface EducationContentOverride {
  id: 'sesuai' | 'meragukan' | 'penyimpangan';
  title: string;
  titleEn: string;
  summary: string;
  summaryEn: string;
  clinicalMeaning: string;
  clinicalMeaningEn: string;
  status: 'draft' | 'published';
  version: number;
  updatedAt?: any;
  updatedBy?: string;
}

export type AgeCategory = '3_bulan' | '6_bulan' | '9_bulan' | '12_bulan' | '15_bulan' | '18_bulan' | '21_bulan' | '24_bulan' | '30_bulan' | '36_bulan' | '42_bulan' | '48_bulan' | '54_bulan' | '60_bulan' | '66_bulan' | '72_bulan';
export type DevelopmentCategory = 'Gerak Kasar' | 'Gerak Halus' | 'Sosialisasi dan Kemandirian' | 'Bicara dan Bahasa';

export interface Question {
  id: string;
  kategori: DevelopmentCategory;
  kategoriEn?: string;
  pertanyaan: string;
  pertanyaanEn?: string;
  imageUrl?: string;
}

export interface Answer {
  questionId: string;
  jawaban: 'IYA' | 'TIDAK';
  skor: number;
}

export interface GrowthRecord {
  id?: string;
  month: number;
  heightCm: number;
  weightKg: number;
  headCircumferenceCm?: number;
  date?: string;
  note?: string;
  isEstimated?: boolean;
}

export interface ChildProfile {
  id?: string;
  userId?: string;
  name: string;
  birthDate?: string;
  ageInMonths: number;
  heightCm: number;
  weightKg: number;
  headCircumferenceCm?: number;
  birthWeightKg?: number;
  birthHeightCm?: number;
  birthHeadCircumferenceCm?: number;
  gestationalAgeWeeks?: number;
  gender: 'Laki-laki' | 'Perempuan';
  growthHistory?: GrowthRecord[];
}

export type ImmunizationCategory = 'dasar' | 'lanjutan' | 'vitamin_obat';

export interface ImmunizationRecord {
  id: string;
  userId: string;
  profileId: string;
  vaccineCode: string;
  vaccineName?: string;
  category: ImmunizationCategory;
  administeredDate: string; // YYYY-MM-DD
  facility?: string;
  batchNumber?: string;
  note?: string;
  updatedAt?: any;
}

export interface QuestionnaireResult {
  id?: string; // document id
  userId: string;
  profileId: string;
  ageCategory: AgeCategory;
  answers: Record<string, number>;
  totalScore: number;
  aiAnalysis?: string;
  aiAnalysisEn?: string;
  createdAt: string;
}

export type ChatAttachmentType = 'image' | 'pdf' | 'audio';

export interface ClinicalSoapNote {
  id: string;
  userId: string; // parent UID
  profileId: string; // child profile ID
  childName: string;
  nakesId: string;
  nakesName: string;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  sharedWithParent: boolean;
  followUpResultId?: string;
  createdAt?: any;
  updatedAt?: any;
}

export type AppointmentMode = 'chat' | 'audio' | 'video' | 'posyandu';
export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';

export interface ConsultationAppointment {
  id: string;
  parentId: string;
  parentName?: string;
  nakesId: string;
  nakesName?: string;
  profileId?: string;
  childName?: string;
  scheduledDate: string; // YYYY-MM-DD
  timeSlot: string; // HH:mm
  mode: AppointmentMode;
  topic: string;
  status: AppointmentStatus;
  nakesNote?: string;
  createdAt?: any;
  updatedAt?: any;
}

export type CallSessionType = 'audio' | 'video';
export type CallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed';

export interface CallSessionDoc {
  id: string;
  chatId: string;
  callerId: string;
  callerName: string;
  calleeId: string;
  type: CallSessionType;
  status: CallStatus;
  offer?: { type: RTCSdpType; sdp: string };
  answer?: { type: RTCSdpType; sdp: string };
  createdAt?: any;
  endedAt?: any;
}
