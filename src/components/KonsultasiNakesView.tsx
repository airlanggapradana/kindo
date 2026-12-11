import React, { useState, useEffect, useRef } from "react";
import { db } from "../lib/firebase";
import {
  collection,
  query,
  or,
  and,
  where,
  getDocs,
  getDoc,
  addDoc,
  serverTimestamp,
  onSnapshot,
  orderBy,
  updateDoc,
  doc,
} from "firebase/firestore";
import {
  UserProfile,
  type CallSessionDoc,
  type ChatAttachmentType,
  type ClinicalSoapNote,
  type PracticeSchedule,
} from "../types";
import {
  Search,
  Phone,
  Video,
  MoreVertical,
  Paperclip,
  Camera,
  Smile,
  Mic,
  Send,
  ChevronLeft,
  X,
  Check,
  CheckCheck,
  PhoneOff,
  PhoneIncoming,
  MicOff,
  VideoOff,
  Award,
  MapPin,
  ShieldCheck,
  Sparkles,
  Calendar,
  UserCheck,
  MessageSquare,
  Users,
  Stethoscope,
  Clock,
  Baby,
  FileText,
  Database,
  Loader2,
  User,
  RefreshCw,
  Languages,
  Lock,
  AlertCircle,
  Info,
  ArrowRight,
  Download,
  ExternalLink,
} from "lucide-react";
import { cn } from "../lib/utils";
import dayjs from "dayjs";
import {
  getNakesPlaceholder,
  getParentPlaceholder,
} from "../utils/avatarPlaceholders";
import { authorizedFetch } from "../lib/api";
import {
  formatFileSize,
  pickSupportedAudioMime,
  uploadConsultationMedia,
  validateChatAttachment,
} from "../lib/chatMedia";
import { formatPracticeSchedule } from "../lib/teleconsultation";
import { useLanguage } from "../contexts/LanguageContext";
import ModalSheet from "./ui/ModalSheet";
import TeleconsultationCallModal from "./TeleconsultationCallModal";
import ConsultationSchedulePanel from "./ConsultationSchedulePanel";

interface ContactItem {
  id: string;
  uid: string;
  name: string;
  role: string;
  category: "dokter" | "bidan" | "gizi" | "posyandu";
  avatar: string;
  lastMessage: string;
  timestamp: string;
  online: boolean;
  unreadCount?: number;
  statusText?: string;
  isGroup?: boolean;
  isAssignedNakes?: boolean;
  specialty?: string;
  sipNumber?: string;
  facility?: string;
  activeHours?: string;
  practiceSchedule?: PracticeSchedule;
  childrenNames?: string;
}

interface ChatMessage {
  id: string;
  senderId: string;
  receiverId?: string;
  text: string;
  timestamp: string;
  isMe: boolean;
  isVoice?: boolean;
  voiceDuration?: string;
  attachmentUrl?: string;
  attachmentPath?: string;
  attachmentName?: string;
  attachmentType?: ChatAttachmentType | "doc";
  attachmentMimeType?: string;
  attachmentSizeBytes?: number;
  createdAt?: any;
}

const KONSULTASI_I18N = {
  id: {
    headerTitle: "Konsultasi Nakes",
    headerSubtitle: "Pusat layanan komunikasi dokter, bidan & kader",
    serviceActive: "Layanan Aktif",
    searchPlaceholder: "Cari nakes, dokter, atau posyandu...",
    categories: {
      all: "Semua",
      dokter: "Dokter",
      bidan: "Bidan KIA",
      gizi: "Gizi & MPASI",
      posyandu: "Posyandu",
    },
    databaseContacts: "Kontak Database",
    loadingDb: "Memuat data dari database...",
    syncingDb: "Sinkronisasi pengguna & pesan Firestore",
    emptyParents: "Belum Ada Orang Tua di Database",
    emptyParentsDesc:
      "Data akun orang tua yang tersimpan di koleksi Firestore users akan muncul otomatis di sini.",
    emptyNakes: "Belum Ada Nakes di Database",
    emptyNakesDesc:
      "Data akun nakes yang tersimpan di koleksi Firestore users akan muncul otomatis di sini.",
    badgeYourPatient: "Pasien Anda",
    badgeYourNakes: "Nakes Anda",
    startNewChat: "Mulai percakapan baru...",
    online: "Online",
    offline: "Offline",
    backToList: "Kembali ke Daftar Kontak",
    clickProfile: "Klik untuk melihat profil dokter",
    callVoice: "Mulai Panggilan Suara",
    callVideo: "Mulai Telekonsultasi Video",
    practiceProfile: "Profil & Jadwal Praktik",
    languageToggleTitle: "Pilih Bahasa / Choose Language (ID / EN)",
    verifiedNoticeTitle: "Layanan Konsultasi Tenaga Medis Resmi Terverifikasi",
    verifiedNoticeDesc:
      "Konsultasikan perkembangan motorik, bicara, dan pemantauan kurva KMS balita dengan pendampingan langsung.",
    quickQuestionsLabel: "Pertanyaan Cepat:",
    quickQuestions: [
      "Kirim Data Skrining KPSP Terbaru",
      "Tanya Rekomendasi Menu MPASI",
      "Konsultasi Kurva KMS Balita",
      "Jadwal Penimbangan Posyandu",
    ],
    chatPlaceholder: "Ketik pesan konsultasi klinis / tumbuh kembang...",
    attachTooltip: "Kirim Foto KMS / Hasil Pemeriksaan",
    cameraTooltip: "Ambil Foto Dokumen Anak",
    sendMessageTooltip: "Kirim Pesan",
    recordVoiceTooltip: "Rekam Pesan Suara",
    sendVoiceTooltip: "Kirim Pesan Suara",
    recordingVoice: "Merekam Pesan Suara...",
    cancel: "Batal",
    send: "Kirim",
    connectingVoice: "Menghubungkan ke Tenaga Kesehatan...",
    connectedVoice: "Terhubung:",
    activeVoiceCall: "Panggilan Suara Aktif",
    micActive: "Bisukan Mikrofon",
    micMuted: "Aktifkan Mikrofon",
    endCall: "Akhiri Panggilan",
    encryptedVideo: "Telekonsultasi Video Terenkripsi",
    doctorCameraActive: "Kamera Tenaga Kesehatan Aktif",
    selfCamera: "Kamera Mandiri",
    endConsultation: "Selesai Konsultasi",
    profileDetailsTitle: "Rincian Profil Tenaga Kesehatan",
    specialtyLabel: "Keahlian & Spesialisasi",
    defaultSpecialty: "Tumbuh Kembang, Nutrisi & Stimulasi Balita",
    sipLabel: "Surat Izin Praktik (SIP)",
    defaultSip: "SIP.440/1082/DS-A/2024 (Terverifikasi)",
    facilityLabel: "Fasilitas Praktik",
    defaultFacility: "RS UMS & Puskesmas Pembina",
    hoursLabel: "Jadwal Praktik Konsultasi",
    defaultHours: "Senin - Jumat, 08:00 - 15:00 WIB",
    closeInfo: "Tutup Informasi",
    emptySelectPromptTitle: "Ruang Konsultasi Medis",
    emptySelectPromptDesc:
      "Pilih kontak tenaga kesehatan atau orang tua di daftar sebelah kiri untuk membuka percakapan konsultasi langsung dari database.",
    medicalEncryptedBadge: "Terenkripsi Medis",
    youBadge: "Anda",
    cameraOffBadge: "Kamera Mati",
    badgeNeedReferral: "Perlu Rujukan",
    badgeNotReferred: "Bukan Nakes Rujukan",
    lockedChatBannerTitle: "Konsultasi Terkunci: Khusus Nakes Rujukan",
    lockedChatBannerDesc:
      "Chat konsultasi tersedia dengan Nakes pendamping yang ditugaskan oleh Admin KINDO.",
    noReferralAlertTitle: "Belum Ada Nakes Rujukan",
    noReferralAlertDesc:
      "Admin KINDO perlu menugaskan Nakes terverifikasi sebagai pendamping sebelum konsultasi dibuka.",
    switchToReferredAction: "Buka Chat Nakes Rujukan",
    callRestricted:
      "Panggilan suara dan telekonsultasi hanya dapat dilakukan kepada Tenaga Medis rujukan pendamping anak Anda.",
    officialReferralTitle: "Tenaga Medis Rujukan Resmi Terverifikasi",
    officialReferralDesc:
      "Anda terhubung langsung dengan Nakes rujukan pendamping anak Anda untuk pemantauan tumbuh kembang dan konsultasi klinis.",
    awaitingNakesReferral: "Menunggu Surat Rujukan dari Nakes",
    awaitingNakesReferralNote:
      "Hubungi pengelola layanan untuk menanyakan penugasan Nakes pendamping.",
    parentHeaderTitle: "Nakes Rujukan Anda",
    parentHeaderSubtitle: "Komunikasi privat dengan dokter / bidan pendamping",
    emptyReferralTitle: "Belum Ada Nakes Rujukan",
    emptyReferralSubtitle:
      "Layanan konsultasi chat langsung hanya tersedia untuk Tenaga Medis (Dokter/Bidan) yang telah memberikan rujukan pendampingan resmi untuk buah hati Anda.",
    howToGetReferralTitle: "Alur Penerbitan Rujukan:",
    step1Title: "Skrining KPSP Balita",
    step1Desc:
      "Lakukan skrining berkala 10 pertanyaan perkembangan anak di menu Dashboard.",
    step2Title: "Penugasan Nakes",
    step2Desc: "Admin menetapkan Nakes terverifikasi sebagai pendamping.",
    step3Title: "Rujukan Otomatis Terhubung",
    step3Desc: "Ruang chat terbuka setelah penugasan disetujui.",
    backToDashboardAction: "Buka Dashboard & Skrining",
    referralOnlyBadge: "Khusus Rujukan Resmi",
    featureKmsTitle: "Evaluasi Kurva KMS",
    featureKmsDesc:
      "Pantau grafik berat dan tinggi badan bersama dokter anak / bidan pendamping.",
    featureKpspTitle: "Bimbingan Skrining KPSP",
    featureKpspDesc:
      "Konsultasikan stimulasi 4 aspek perkembangan bila ada indikasi meragukan.",
    featureCallTitle: "Telemedis Terjadwal",
    featureCallDesc:
      "Sesi panggilan suara dan telekonsultasi sesuai jam praktik resmi.",
    nakesClinicalBadge: "Panel Klinis Nakes",
    nakesHeaderTitle: "Konsultasi Pasien",
    nakesHeaderSubtitle: "Ruang komunikasi & pendampingan orang tua balita",
    nakesSearchPlaceholder: "Cari nama orang tua atau balita...",
    nakesListTitle: "Daftar Pasien & Orang Tua",
    nakesFilterAssigned: "Pasien Anda",
    nakesFilterUnread: "Belum Dibaca",
    nakesClickProfile: "Klik untuk melihat data orang tua & balita",
    nakesEmergencyNotice:
      "Panel Klinis Nakes • Untuk kondisi darurat balita, arahkan orang tua menghubungi 119 atau ke IGD.",
    nakesAssignedBannerTitle: "Pasien Dampingan Resmi Anda",
    nakesAssignedBannerDesc:
      "Anda terdaftar sebagai Nakes pendamping resmi untuk pasien ini. Berikan evaluasi KPSP, saran stimulasi, atau tindak lanjut gizi balita.",
    nakesUnassignedBannerTitle: "Orang Tua Belum Dirujuk ke Anda",
    nakesUnassignedBannerDesc:
      "Hubungi Admin untuk meninjau penugasan pendampingan akun ini.",
    nakesOfflineTitle: "Orang Tua / Pasien Sedang Offline",
    nakesOfflineFallbackDesc:
      "Pesan arahan klinis Anda akan tersimpan dan diterima saat orang tua membuka aplikasi kembali.",
    nakesQuickRepliesLabel: "Balasan Cepat:",
    nakesQuickReplies: [
      "Halo Ayah/Bunda, bagaimana perkembangan si kecil hari ini?",
      "Mohon kirimkan hasil skrining KPSP terbaru untuk dievaluasi.",
      "Tingkatkan asupan protein hewani (telur, ikan, daging) pada MPASI.",
      "Jadwalkan kunjungan penimbangan ke Posyandu/Puskesmas terdekat.",
    ],
    nakesChatPlaceholder:
      "Ketik arahan medis, evaluasi KPSP, atau saran untuk orang tua...",
    nakesPatientProfileTitle: "Rincian Profil Orang Tua & Balita",
    nakesChildDataLabel: "Data Balita Terdaftar",
    nakesNoChildData: "Belum ada profil balita tertaut",
    nakesMentoringStatusLabel: "Status Pendampingan",
    nakesMentoringAssigned: "Pasien Rujukan Resmi Anda",
    nakesMentoringUnassigned: "Belum Dirujuk ke Anda",
    nakesDomicileLabel: "Wilayah / Domisili",
    nakesDomicileEmpty: "Wilayah belum diisi",
    nakesPresenceLabel: "Status Kehadiran Pasien",
    parentCameraActive: "Kamera Orang Tua / Pasien Aktif",
  },
  en: {
    headerTitle: "Health Worker Consultation",
    headerSubtitle:
      "Communication center with doctors, midwives & health workers",
    serviceActive: "Active Service",
    searchPlaceholder: "Search health worker, doctor, or posyandu...",
    categories: {
      all: "All",
      dokter: "Doctors",
      bidan: "Midwives",
      gizi: "Nutrition",
      posyandu: "Posyandu",
    },
    databaseContacts: "Database Contacts",
    loadingDb: "Loading data from database...",
    syncingDb: "Syncing Firestore users & messages",
    emptyParents: "No Parents in Database",
    emptyParentsDesc:
      "Parent accounts stored in the Firestore users collection will appear here automatically.",
    emptyNakes: "No Health Workers in Database",
    emptyNakesDesc:
      "Health worker accounts stored in the Firestore users collection will appear here automatically.",
    badgeYourPatient: "Your Patient",
    badgeYourNakes: "Your Health Worker",
    startNewChat: "Start a new conversation...",
    online: "Online",
    offline: "Offline",
    backToList: "Back to Contact List",
    clickProfile: "Click to view doctor profile",
    callVoice: "Start Voice Call",
    callVideo: "Start Video Consultation",
    practiceProfile: "Profile & Practice Schedule",
    languageToggleTitle: "Choose Language (ID / EN)",
    verifiedNoticeTitle: "Official Verified Medical Consultation Service",
    verifiedNoticeDesc:
      "Consult child motor, speech development, and toddler KMS growth curve monitoring with direct medical supervision.",
    quickQuestionsLabel: "Quick Questions:",
    quickQuestions: [
      "Send Latest KPSP Screening Data",
      "Ask for Weaning Food (MPASI) Advice",
      "Consult Toddler KMS Growth Curve",
      "Posyandu Weighing Schedule",
    ],
    chatPlaceholder: "Type your clinical / child development message...",
    attachTooltip: "Send Growth Chart Photo / Medical Record",
    cameraTooltip: "Take Photo of Child Document",
    sendMessageTooltip: "Send Message",
    recordVoiceTooltip: "Record Voice Message",
    sendVoiceTooltip: "Send Voice Message",
    recordingVoice: "Recording Voice Message...",
    cancel: "Cancel",
    send: "Send",
    connectingVoice: "Connecting to Health Worker...",
    connectedVoice: "Connected:",
    activeVoiceCall: "Active Voice Call",
    micActive: "Mute Microphone",
    micMuted: "Unmute Microphone",
    endCall: "End Call",
    encryptedVideo: "Encrypted Video Consultation",
    doctorCameraActive: "Health Worker Camera Active",
    selfCamera: "Self Camera",
    endConsultation: "End Consultation",
    profileDetailsTitle: "Health Worker Profile Details",
    specialtyLabel: "Specialty & Expertise",
    defaultSpecialty: "Child Growth, Nutrition & Toddler Stimulation",
    sipLabel: "Medical Practice License (SIP)",
    defaultSip: "SIP.440/1082/DS-A/2024 (Verified)",
    facilityLabel: "Practice Facility",
    defaultFacility: "UMS Hospital & Main Health Center",
    hoursLabel: "Consultation Hours",
    defaultHours: "Monday - Friday, 08:00 - 15:00 WIB",
    closeInfo: "Close Details",
    emptySelectPromptTitle: "Medical Consultation Room",
    emptySelectPromptDesc:
      "Select a health worker or parent contact on the left to start a direct consultation from the database.",
    medicalEncryptedBadge: "Medically Encrypted",
    youBadge: "You",
    cameraOffBadge: "Camera Off",
    badgeNeedReferral: "Referral Required",
    badgeNotReferred: "Not Referred Worker",
    lockedChatBannerTitle: "Consultation Locked: Referred Nakes Only",
    lockedChatBannerDesc:
      "Consultation chat is available with the health professional assigned by a KINDO administrator.",
    noReferralAlertTitle: "No Referred Health Worker Yet",
    noReferralAlertDesc:
      "A KINDO administrator must assign a verified health professional before consultation opens.",
    switchToReferredAction: "Open Referred Chat",
    callRestricted:
      "Voice and video calls are strictly restricted to your officially assigned referral health worker.",
    officialReferralTitle: "Official Verified Referral Health Worker",
    officialReferralDesc:
      "You are directly connected with your assigned referral health worker for developmental monitoring and clinical consultation.",
    awaitingNakesReferral: "Awaiting Referral from Health Worker",
    awaitingNakesReferralNote:
      "Contact KINDO support about assigning a health professional.",
    parentHeaderTitle: "Your Referred Health Worker",
    parentHeaderSubtitle:
      "Private consultation with your assigned doctor/midwife",
    emptyReferralTitle: "No Referred Health Worker Yet",
    emptyReferralSubtitle:
      "Direct chat consultation is exclusively available for health workers who have officially issued a referral to supervise your child.",
    howToGetReferralTitle: "Referral Issuance Flow:",
    step1Title: "Toddler KPSP Screening",
    step1Desc:
      "Complete periodic 10-question development questionnaires on the Dashboard.",
    step2Title: "Care Assignment",
    step2Desc: "An administrator assigns a verified health professional.",
    step3Title: "Automatic Referral Connection",
    step3Desc: "Chat becomes available after the assignment is approved.",
    backToDashboardAction: "Open Dashboard & Screening",
    referralOnlyBadge: "Official Referral Only",
    featureKmsTitle: "KMS Growth Curve Evaluation",
    featureKmsDesc:
      "Monitor weight and height curves directly with your assigned pediatrician / midwife.",
    featureKpspTitle: "KPSP Screening Guidance",
    featureKpspDesc:
      "Consult 4 developmental aspects stimulation if any milestones are in doubt.",
    featureCallTitle: "Scheduled Telemedicine",
    featureCallDesc:
      "Direct voice and video consultations during official health facility service hours.",
    nakesClinicalBadge: "Clinician Panel",
    nakesHeaderTitle: "Patient Consultation",
    nakesHeaderSubtitle: "Parent communication & toddler clinical mentoring",
    nakesSearchPlaceholder: "Search parent or toddler name...",
    nakesListTitle: "Patients & Parents",
    nakesFilterAssigned: "Your Patients",
    nakesFilterUnread: "Unread",
    nakesClickProfile: "Click to view parent & toddler details",
    nakesEmergencyNotice:
      "Clinician Panel • For pediatric emergencies, direct parents to call 119 or visit the ER.",
    nakesAssignedBannerTitle: "Your Officially Referred Patient",
    nakesAssignedBannerDesc:
      "You are registered as the official supervising health worker for this patient. Provide KPSP review, stimulation advice, or nutrition follow-up.",
    nakesUnassignedBannerTitle: "Parent Not Yet Referred to You",
    nakesUnassignedBannerDesc:
      "Contact an administrator to review the care assignment for this account.",
    nakesOfflineTitle: "Parent / Patient is Currently Offline",
    nakesOfflineFallbackDesc:
      "Your clinical guidance will be saved and delivered when the parent returns.",
    nakesQuickRepliesLabel: "Quick Replies:",
    nakesQuickReplies: [
      "Hello Parent, how is your child doing today?",
      "Please share the latest KPSP screening results for review.",
      "Increase animal protein (eggs, fish, meat) in complementary meals.",
      "Schedule a weighing checkup at the nearest Posyandu/Health Center.",
    ],
    nakesChatPlaceholder:
      "Type medical guidance, KPSP review, or advice for parent...",
    nakesPatientProfileTitle: "Parent & Toddler Profile Details",
    nakesChildDataLabel: "Registered Toddler Data",
    nakesNoChildData: "No linked toddler profile yet",
    nakesMentoringStatusLabel: "Mentoring Status",
    nakesMentoringAssigned: "Your Officially Referred Patient",
    nakesMentoringUnassigned: "Not Yet Referred to You",
    nakesDomicileLabel: "Area / Domicile",
    nakesDomicileEmpty: "Domicile not specified",
    nakesPresenceLabel: "Patient Presence Status",
    parentCameraActive: "Parent / Patient Camera Active",
  },
};

const getTranslatedRole = (role: string, lang: "id" | "en") => {
  if (lang === "id") return role;
  const map: Record<string, string> = {
    "Dokter Spesialis Anak (Sp.A)": "Pediatrician (Sp.A)",
    "Bidan Praktik Mandiri & Fasilitator KIA":
      "Independent Midwife & MCH Specialist",
    "Nutrisionis Klinis & Ahli Gizi": "Clinical Nutritionist & Dietitian",
    "Perawat Komunitas Pediatrik": "Pediatric Community Nurse",
    "Penyuluh Kesehatan Masyarakat": "Public Health Educator",
    "Tim Kader & Tenaga Posyandu Balita": "Posyandu Community Health Team",
    "Tenaga Kesehatan": "Health Worker",
    "Orang Tua Balita": "Parent / Guardian",
    Dokter: "Doctor",
  };
  return map[role] || role;
};

export default function KonsultasiNakesView({
  currentUser,
  initialTargetUser,
  onBackToDashboard,
  unreadCount = 0,
}: {
  currentUser: UserProfile;
  initialTargetUser?: UserProfile | { email: string; uid: string } | null;
  onBackToDashboard: () => void;
  unreadCount?: number;
}) {
  const { language, setLanguage } = useLanguage();
  const txt = KONSULTASI_I18N[language] || KONSULTASI_I18N.id;

  const [searchQuery, setSearchQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState<
    | "all"
    | "online"
    | "assigned"
    | "unread"
    | "dokter"
    | "bidan"
    | "gizi"
    | "posyandu"
  >("all");
  const [loadingContacts, setLoadingContacts] = useState(true);
  const [contacts, setContacts] = useState<ContactItem[]>([]);
  const [rawUserDocs, setRawUserDocs] = useState<
    { docId: string; data: any }[]
  >([]);
  const [extraAssignedNakesDoc, setExtraAssignedNakesDoc] = useState<{
    docId: string;
    data: any;
  } | null>(null);
  const [childMap, setChildMap] = useState<Record<string, string>>({});
  const [sentMessagesRaw, setSentMessagesRaw] = useState<any[]>([]);
  const [receivedMessagesRaw, setReceivedMessagesRaw] = useState<any[]>([]);
  const [presenceTick, setPresenceTick] = useState(0);
  const [selectedContact, setSelectedContact] = useState<ContactItem | null>(
    () => {
      if (initialTargetUser) {
        if (currentUser.role === "orang_tua") {
          const assignedId = currentUser.approvedNakesId;
          if (
            !assignedId ||
            (assignedId !== initialTargetUser.uid &&
              (initialTargetUser as any).id !== assignedId)
          ) {
            return null;
          }
        }
        return {
          id: initialTargetUser.uid,
          uid: initialTargetUser.uid,
          name:
            (initialTargetUser as any).name ||
            (initialTargetUser.email
              ? initialTargetUser.email.split("@")[0]
              : "Pengguna"),
          role:
            currentUser.role === "nakes"
              ? "Orang Tua Balita"
              : "Tenaga Kesehatan",
          category: "dokter",
          avatar:
            currentUser.role === "nakes"
              ? getParentPlaceholder(
                  (initialTargetUser as any).name || initialTargetUser.email,
                )
              : getNakesPlaceholder("dokter", (initialTargetUser as any).name),
          lastMessage: "Memulai sesi konsultasi...",
          timestamp: "",
          online: Boolean((initialTargetUser as any).isOnline),
          isAssignedNakes: true,
        };
      }
      return null;
    },
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState("");
  const [mobileView, setMobileView] = useState<"list" | "chat">(() =>
    currentUser.role === "nakes" && !initialTargetUser ? "list" : "chat",
  );

  // Interactive states (Real WebRTC Call, Storage Media, Voice Recorder, Scheduling & Shared SOAP)
  const [callSession, setCallSession] = useState<{
    mode: "outgoing" | "incoming";
    type: "audio" | "video";
    incomingCall?: CallSessionDoc | null;
  } | null>(null);
  const [incomingCallAlert, setIncomingCallAlert] =
    useState<CallSessionDoc | null>(null);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<{
    tone: "error" | "info";
    text: string;
  } | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [sharedSoapNotes, setSharedSoapNotes] = useState<ClinicalSoapNote[]>(
    [],
  );

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const voiceSecondsRef = useRef<number>(0);

  const [liveAssignedNakesId, setLiveAssignedNakesId] = useState<string | null>(
    currentUser.approvedNakesId || null,
  );

  // Keep current user's assigned referral in sync live with Firestore
  useEffect(() => {
    if (!currentUser?.uid) return;
    const unsub = onSnapshot(doc(db, "users", currentUser.uid), (docSnap) => {
      if (docSnap.exists()) {
        const d = docSnap.data();
        setLiveAssignedNakesId(d.approvedNakesId || null);
      }
    });
    return () => unsub();
  }, [currentUser?.uid]);

  // Periodic presence re-evaluation tick every 30s
  useEffect(() => {
    const interval = window.setInterval(() => {
      setPresenceTick((t) => t + 1);
    }, 30000);
    return () => window.clearInterval(interval);
  }, []);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Live listener for incoming WebRTC calls directed to current user
  useEffect(() => {
    if (!currentUser?.uid) return;
    const qCalls = query(
      collection(db, "calls"),
      where("calleeId", "==", currentUser.uid),
      where("status", "==", "ringing"),
    );
    const unsub = onSnapshot(
      qCalls,
      (snap) => {
        const docs = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }) as CallSessionDoc)
          .filter((c) => c.callerId !== currentUser.uid);
        setIncomingCallAlert(docs[0] || null);
      },
      () => {
        setIncomingCallAlert(null);
      },
    );
    return () => unsub();
  }, [currentUser?.uid]);

  // Load shared SOAP clinical notes for parents so they can review clinician summaries
  useEffect(() => {
    if (currentUser.role !== "orang_tua" || !currentUser?.uid) {
      setSharedSoapNotes([]);
      return;
    }
    const qNotes = query(
      collection(db, "clinicalNotes"),
      where("userId", "==", currentUser.uid),
      where("sharedWithParent", "==", true),
    );
    const unsub = onSnapshot(
      qNotes,
      (snap) => {
        const list = snap.docs.map(
          (d) => ({ id: d.id, ...d.data() }) as ClinicalSoapNote,
        );
        list.sort((a, b) => {
          const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tb - ta;
        });
        setSharedSoapNotes(list);
      },
      () => setSharedSoapNotes([]),
    );
    return () => unsub();
  }, [currentUser.role, currentUser?.uid]);

  // Cleanup active voice recorder on unmount
  useEffect(() => {
    return () => {
      try {
        if (
          mediaRecorderRef.current &&
          mediaRecorderRef.current.state !== "inactive"
        ) {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      voiceStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // 1. Live Firestore listener for target users (parents read sanitized `nakesDirectory`, never private `users` docs)
  useEffect(() => {
    setLoadingContacts(true);
    if (currentUser.role === "nakes" && !currentUser.isVerified) {
      setRawUserDocs([]);
      setLoadingContacts(false);
      return;
    }
    const qUsers =
      currentUser.role === "nakes"
        ? query(
            collection(db, "users"),
            where("role", "==", "orang_tua"),
            where("approvedNakesId", "==", currentUser.uid),
          )
        : query(
            collection(db, "nakesDirectory"),
            where("isVerified", "==", true),
          );

    const unsubscribeUsers = onSnapshot(
      qUsers,
      (snapshot) => {
        const docs = snapshot.docs.map((docSnap) => ({
          docId: docSnap.id,
          data: docSnap.data(),
        }));
        setRawUserDocs(docs);
        setLoadingContacts(false);
      },
      (err) => {
        console.error("Firestore contacts onSnapshot error:", err);
        setRawUserDocs([]);
        setLoadingContacts(false);
      },
    );

    return () => unsubscribeUsers();
  }, [currentUser.role, currentUser.uid, currentUser.isVerified]);

  // 1b. Live listener on assigned nakes public directory document for parent
  useEffect(() => {
    if (currentUser.role !== "orang_tua" || !liveAssignedNakesId) {
      setExtraAssignedNakesDoc(null);
      return;
    }
    const unsubAssigned = onSnapshot(
      doc(db, "nakesDirectory", liveAssignedNakesId),
      (docSnap) => {
        if (docSnap.exists()) {
          setExtraAssignedNakesDoc({ docId: docSnap.id, data: docSnap.data() });
        } else {
          setExtraAssignedNakesDoc(null);
        }
      },
      () => {},
    );
    return () => unsubAssigned();
  }, [currentUser.role, liveAssignedNakesId]);

  // 2. Live listener for childProfiles when Nakes is logged in
  useEffect(() => {
    if (currentUser.role !== "nakes") {
      setChildMap({});
      return;
    }
    const assignedParents = rawUserDocs
      .filter((item) => item.data.approvedNakesId === currentUser.uid)
      .map((item) => item.docId);
    if (!assignedParents.length) {
      setChildMap({});
      return;
    }
    const namesByParent: Record<string, string> = {};
    const unsubscribers = [] as (() => void)[];
    for (let offset = 0; offset < assignedParents.length; offset += 5) {
      const batch = assignedParents.slice(offset, offset + 5);
      const unsubChildren = onSnapshot(
        query(collection(db, "childProfiles"), where("userId", "in", batch)),
        (childSnap) => {
          const nextMap: Record<string, string> = {};
          childSnap.docs.forEach((cDoc) => {
            const cData = cDoc.data();
            if (cData.userId) {
              const existing = nextMap[cData.userId];
              nextMap[cData.userId] = existing
                ? `${existing}, ${cData.name}`
                : `${cData.name} (${cData.ageInMonths || 0} bln)`;
            }
          });
          for (const uid of batch) delete namesByParent[uid];
          Object.assign(namesByParent, nextMap);
          setChildMap({ ...namesByParent });
        },
        (cErr) => {
          console.warn("Error listening child profiles:", cErr);
        },
      );
      unsubscribers.push(unsubChildren);
    }
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [currentUser.role, currentUser.uid, rawUserDocs]);

  // 3. Real-time listeners for sent & received messages to keep lastMessage, timestamp, and unreadCount live
  useEffect(() => {
    if (!currentUser?.uid) return;
    const qSent = query(
      collection(db, "messages"),
      where("senderId", "==", currentUser.uid),
    );
    const qRecv = query(
      collection(db, "messages"),
      where("receiverId", "==", currentUser.uid),
    );

    const unsubSent = onSnapshot(
      qSent,
      (snap) => {
        setSentMessagesRaw(snap.docs.map((d) => d.data()));
      },
      (err) => {
        console.warn("Sent messages listener error:", err);
      },
    );

    const unsubRecv = onSnapshot(
      qRecv,
      (snap) => {
        setReceivedMessagesRaw(snap.docs.map((d) => d.data()));
      },
      (err) => {
        console.warn("Received messages listener error:", err);
      },
    );

    return () => {
      unsubSent();
      unsubRecv();
    };
  }, [currentUser?.uid]);

  // 4. Derive live contacts & sync selectedContact whenever Firestore users, messages, or presence tick updates
  useEffect(() => {
    const userDocs = [...rawUserDocs];
    if (currentUser.role === "orang_tua" && extraAssignedNakesDoc) {
      const existingIdx = userDocs.findIndex(
        (u) =>
          u.data.uid === extraAssignedNakesDoc.docId ||
          u.docId === extraAssignedNakesDoc.docId,
      );
      if (existingIdx >= 0) {
        userDocs[existingIdx] = extraAssignedNakesDoc;
      } else {
        userDocs.unshift(extraAssignedNakesDoc);
      }
    }

    const messageMetaMap: Record<
      string,
      { lastText: string; timeStr: string; unread: number; timestampMs: number }
    > = {};
    [...sentMessagesRaw, ...receivedMessagesRaw].forEach((m) => {
      const otherUid =
        m.senderId === currentUser.uid
          ? m.receiverId
          : m.receiverId === currentUser.uid
            ? m.senderId
            : null;
      if (!otherUid) return;
      const mDate = m.createdAt?.toDate
        ? m.createdAt.toDate()
        : new Date(m.createdAt || Date.now());
      const mTimeMs = mDate.getTime();
      const existing = messageMetaMap[otherUid];
      const isUnread = m.receiverId === currentUser.uid && m.read === false;

      if (!existing || mTimeMs >= existing.timestampMs) {
        messageMetaMap[otherUid] = {
          lastText: m.text || (m.isVoice ? "Pesan suara" : "Lampiran berkas"),
          timeStr: dayjs(mDate).format("HH:mm"),
          unread: (existing ? existing.unread : 0) + (isUnread ? 1 : 0),
          timestampMs: mTimeMs,
        };
      } else if (isUnread) {
        existing.unread += 1;
      }
    });

    const dbContacts: ContactItem[] = userDocs.map(({ docId, data }, idx) => {
      const uid = data.uid || docId;
      const isAssigned =
        currentUser.role === "orang_tua"
          ? Boolean(
              liveAssignedNakesId &&
              (liveAssignedNakesId === uid || liveAssignedNakesId === docId),
            )
          : data.approvedNakesId === currentUser.uid;

      const msgMeta = messageMetaMap[uid];

      let category: "dokter" | "bidan" | "gizi" | "posyandu" = "dokter";
      const nameLower = (data.name || "").toLowerCase();
      const roleLower = (data.role || "").toLowerCase();
      const specLower = (data.specialty || "").toLowerCase();
      if (
        nameLower.includes("bidan") ||
        nameLower.includes("bdn") ||
        specLower.includes("bidan") ||
        roleLower.includes("bidan")
      ) {
        category = "bidan";
      } else if (
        nameLower.includes("gizi") ||
        nameLower.includes("nutrisi") ||
        specLower.includes("gizi") ||
        roleLower.includes("gizi")
      ) {
        category = "gizi";
      } else if (
        nameLower.includes("posyandu") ||
        roleLower.includes("posyandu")
      ) {
        category = "posyandu";
      }

      const roleDisplay =
        currentUser.role === "nakes"
          ? childMap[uid]
            ? `Orang Tua • Balita: ${childMap[uid]}`
            : "Orang Tua Balita"
          : isAssigned
            ? language === "en"
              ? "Official Referral Health Worker"
              : "Nakes Rujukan Anda (Aktif)"
            : data.isVerified
              ? language === "en"
                ? "Verified Health Worker"
                : "Tenaga Medis Terverifikasi"
              : language === "en"
                ? "Health Worker"
                : "Tenaga Kesehatan";

      const isTargetNakes =
        currentUser.role !== "nakes" || data.role === "nakes";
      const avatar = isTargetNakes
        ? getNakesPlaceholder(
            category,
            data.name || (data.email ? data.email.split("@")[0] : ""),
          )
        : data.photoURL ||
          data.avatar ||
          getParentPlaceholder(
            data.name || (data.email ? data.email.split("@")[0] : ""),
          );

      // Real-time live presence from Firestore
      let isOnline = false;
      if (data.isOnline === true) {
        if (data.lastActive) {
          const actDate = data.lastActive.toDate
            ? data.lastActive.toDate()
            : new Date(data.lastActive);
          const diffMinutes = (Date.now() - actDate.getTime()) / (1000 * 60);
          isOnline = diffMinutes <= 10;
        } else {
          isOnline = true;
        }
      }

      let statusText = "";
      if (isOnline) {
        if (currentUser.role === "nakes") {
          statusText = isAssigned
            ? language === "en"
              ? "Online • Active Referred Patient"
              : "Online • Pasien Dampingan Aktif"
            : language === "en"
              ? "Online • Parent Active"
              : "Online • Orang Tua Aktif";
        } else {
          statusText = isAssigned
            ? language === "en"
              ? "Online • Your Primary Health Worker"
              : "Online • Nakes Pendamping Profil Anda"
            : language === "en"
              ? "Online • Ready for Consultation"
              : "Online • Siap Melayani Konsultasi";
        }
      } else if (data.lastActive) {
        const actDate = data.lastActive.toDate
          ? data.lastActive.toDate()
          : new Date(data.lastActive);
        const timeFormatted = dayjs(actDate).format("HH:mm");
        const isToday = dayjs(actDate).isSame(dayjs(), "day");
        statusText = isToday
          ? language === "en"
            ? `Last active today ${timeFormatted}`
            : `Terakhir aktif hari ini ${timeFormatted}`
          : language === "en"
            ? `Last active ${dayjs(actDate).format("DD MMM")}`
            : `Terakhir aktif ${dayjs(actDate).format("DD MMM")}`;
      } else {
        statusText =
          currentUser.role === "nakes"
            ? language === "en"
              ? "Offline • Parent currently inactive"
              : "Offline • Orang tua sedang tidak aktif"
            : language === "en"
              ? "Offline • Outside service hours"
              : "Offline • Di luar jam praktik";
      }

      const defaultFacility =
        currentUser.role === "nakes"
          ? language === "en"
            ? "Domicile not specified"
            : "Wilayah belum diisi"
          : "Puskesmas Wilayah";

      return {
        id: docId,
        uid: uid,
        name:
          data.name ||
          (data.email ? data.email.split("@")[0] : `Pengguna ${idx + 1}`),
        role: roleDisplay,
        category: category,
        avatar: avatar,
        lastMessage: msgMeta
          ? msgMeta.lastText
          : currentUser.role === "nakes"
            ? isAssigned
              ? "Pasien rujukan aktif"
              : "Belum ada riwayat pesan"
            : isAssigned
              ? "Konsultasi nakes aktif"
              : "Belum ada riwayat pesan",
        timestamp: msgMeta ? msgMeta.timeStr : "",
        unreadCount: msgMeta ? msgMeta.unread : 0,
        online: isOnline,
        statusText: statusText,
        isAssignedNakes: isAssigned,
        specialty:
          data.specialty ||
          (currentUser.role !== "nakes" || data.role === "nakes"
            ? "Pemantauan Antropometri & Skrining KPSP"
            : "Tumbuh Kembang Balita"),
        sipNumber: data.isVerified
          ? language === "en"
            ? "Verified"
            : "Terverifikasi"
          : "-",
        facility:
          data.practiceSchedule?.facility ||
          data.facility ||
          [data.village, data.district, data.regency]
            .filter(Boolean)
            .join(", ") ||
          defaultFacility,
        activeHours: formatPracticeSchedule(
          data.practiceSchedule,
          language === "en",
        ),
        practiceSchedule: data.practiceSchedule,
        childrenNames: childMap[uid],
      };
    });

    dbContacts.sort((a, b) => {
      if (a.isAssignedNakes && !b.isAssignedNakes) return -1;
      if (!a.isAssignedNakes && b.isAssignedNakes) return 1;
      const aTime = messageMetaMap[a.uid]?.timestampMs || 0;
      const bTime = messageMetaMap[b.uid]?.timestampMs || 0;
      if (aTime !== bTime) return bTime - aTime;
      return a.name.localeCompare(b.name);
    });

    setContacts(dbContacts);

    setSelectedContact((prev) => {
      if (currentUser.role === "orang_tua") {
        const assigned = dbContacts.find((c) => c.isAssignedNakes);
        return assigned || null;
      }
      if (prev) {
        const foundExisting = dbContacts.find(
          (c) => c.uid === prev.uid || c.id === prev.id,
        );
        if (foundExisting) return foundExisting;
      }
      if (initialTargetUser) {
        const foundInitial = dbContacts.find(
          (c) => c.uid === initialTargetUser.uid,
        );
        if (foundInitial) return foundInitial;
      }
      return dbContacts[0] || null;
    });
  }, [
    rawUserDocs,
    extraAssignedNakesDoc,
    childMap,
    sentMessagesRaw,
    receivedMessagesRaw,
    liveAssignedNakesId,
    currentUser.role,
    currentUser.uid,
    initialTargetUser,
    language,
    presenceTick,
  ]);

  // Firestore live message listener
  useEffect(() => {
    if (!selectedContact?.uid) return;

    const targetUid = selectedContact.uid;
    const chatId =
      currentUser.role === "nakes"
        ? `${currentUser.uid}_${targetUid}`
        : `${targetUid}_${currentUser.uid}`;

    const q = query(
      collection(db, "messages"),
      and(
        where("chatId", "==", chatId),
        or(
          where("senderId", "==", currentUser.uid),
          where("receiverId", "==", currentUser.uid),
        ),
      ),
      orderBy("createdAt", "asc"),
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        if (!snapshot.empty) {
          const liveMsgs: ChatMessage[] = snapshot.docs.map((docSnap) => {
            const data = docSnap.data();
            const isMe = data.senderId === currentUser.uid;
            const date = data.createdAt ? data.createdAt.toDate() : new Date();
            return {
              id: docSnap.id,
              senderId: data.senderId,
              receiverId: data.receiverId,
              text: data.text || "",
              timestamp: dayjs(date).format("HH:mm"),
              isMe,
              isVoice: data.isVoice || false,
              voiceDuration: data.voiceDuration || undefined,
              attachmentUrl: data.attachmentUrl || undefined,
              attachmentPath: data.attachmentPath || undefined,
              attachmentName: data.attachmentName || undefined,
              attachmentType: data.attachmentType || undefined,
              attachmentMimeType: data.attachmentMimeType || undefined,
              attachmentSizeBytes:
                typeof data.attachmentSizeBytes === "number"
                  ? data.attachmentSizeBytes
                  : undefined,
              createdAt: data.createdAt,
            };
          });
          setMessages(liveMsgs);
        } else {
          if (currentUser.role === "nakes") {
            setMessages([]);
          } else {
            setMessages([
              {
                id: "init-starter",
                senderId: selectedContact.uid,
                text:
                  language === "en"
                    ? `Hello Parent, I am ${selectedContact.name}. Feel free to ask any questions regarding child growth, KMS chart, or nutrition.`
                    : `Halo Ayah/Bunda, saya ${selectedContact.name}. Silakan sampaikan pertanyaan mengenai tumbuh kembang, grafik KMS, atau asupan nutrisi si kecil.`,
                timestamp: dayjs().format("HH:mm"),
                isMe: false,
              },
            ]);
          }
        }

        // Mark unread messages directed to current user as read
        snapshot.docs.forEach((docSnap) => {
          const msgData = docSnap.data();
          if (msgData.senderId !== currentUser.uid && msgData.read === false) {
            updateDoc(doc(db, "messages", docSnap.id), { read: true }).catch(
              console.error,
            );
          }
        });
      },
      (err) => {
        console.warn("Firestore message listener warning:", err);
      },
    );

    return () => unsubscribe();
  }, [
    selectedContact?.uid,
    selectedContact?.id,
    selectedContact?.name,
    currentUser.uid,
    currentUser.role,
    language,
  ]);

  // Scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Voice recording timer
  useEffect(() => {
    let timer: any;
    if (isRecordingVoice) {
      timer = setInterval(() => {
        setVoiceSeconds((p) => {
          const next = p + 1;
          voiceSecondsRef.current = next;
          return next;
        });
      }, 1000);
    } else {
      setVoiceSeconds(0);
      voiceSecondsRef.current = 0;
    }
    return () => clearInterval(timer);
  }, [isRecordingVoice]);

  // Referral states for patient (orang_tua)
  const referredContact = React.useMemo(() => {
    if (currentUser.role !== "orang_tua") return null;
    return contacts.find((c) => c.isAssignedNakes) || null;
  }, [contacts, currentUser.role]);

  const isChatAllowed =
    currentUser.role !== "orang_tua" ||
    Boolean(selectedContact?.isAssignedNakes);

  const handleSendMessage = async (customText?: string) => {
    if (!isChatAllowed || !selectedContact) return;
    const textToSend = (customText || inputText).trim();
    if (!textToSend) return;

    const newMsg: ChatMessage = {
      id: "msg_" + Date.now(),
      senderId: currentUser.uid,
      receiverId: selectedContact.uid,
      text: textToSend,
      timestamp: dayjs().format("HH:mm"),
      isMe: true,
    };

    setMessages((prev) => [...prev, newMsg]);
    setInputText("");

    try {
      const targetUid = selectedContact.uid;
      const chatId =
        currentUser.role === "nakes"
          ? `${currentUser.uid}_${targetUid}`
          : `${targetUid}_${currentUser.uid}`;

      await addDoc(collection(db, "messages"), {
        chatId,
        senderId: currentUser.uid,
        receiverId: targetUid,
        text: textToSend,
        createdAt: serverTimestamp(),
        read: false,
      });

      // Metadata-only notification so open high-risk followUps transition to "consulted"
      void authorizedFetch("/api/follow-ups/mark-consulted", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ peerUid: targetUid }),
      }).catch(() => {});
    } catch (err) {
      console.error("Failed to save message in Firestore:", err);
    }
  };

  const getCurrentChatId = (peerUid: string) =>
    currentUser.role === "nakes"
      ? `${currentUser.uid}_${peerUid}`
      : `${peerUid}_${currentUser.uid}`;

  const stopVoiceStream = () => {
    voiceStreamRef.current?.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore
      }
    });
    voiceStreamRef.current = null;
    mediaRecorderRef.current = null;
    audioChunksRef.current = [];
  };

  const startVoiceRecording = async () => {
    if (!isChatAllowed || !selectedContact || uploadingMedia) return;
    setMediaNotice(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setMediaNotice({
        tone: "error",
        text:
          language === "en"
            ? "Voice recording is not supported in this browser."
            : "Perekaman pesan suara tidak didukung di browser ini.",
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;
      audioChunksRef.current = [];
      const mimeType = pickSupportedAudioMime();
      const recorder = new MediaRecorder(
        stream,
        MediaRecorder.isTypeSupported(mimeType) ? { mimeType } : undefined,
      );
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };
      recorder.start(250);
      setIsRecordingVoice(true);
    } catch {
      stopVoiceStream();
      setMediaNotice({
        tone: "error",
        text:
          language === "en"
            ? "Microphone permission denied. Please allow access to record voice notes."
            : "Izin mikrofon ditolak. Aktifkan izin mikrofon di browser untuk merekam pesan suara.",
      });
    }
  };

  const cancelVoiceRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = () => stopVoiceStream();
      recorder.stop();
    } else {
      stopVoiceStream();
    }
    setIsRecordingVoice(false);
  };

  const handleVoiceSend = async () => {
    if (!isChatAllowed || !selectedContact) return;
    const recorder = mediaRecorderRef.current;
    const recordedSeconds = Math.max(1, voiceSecondsRef.current);
    const durationFormatted = `${Math.floor(recordedSeconds / 60)}:${String(recordedSeconds % 60).padStart(2, "0")}`;
    setIsRecordingVoice(false);

    if (!recorder) {
      stopVoiceStream();
      return;
    }

    const mimeUsed = recorder.mimeType || pickSupportedAudioMime();
    const audioBlob: Blob = await new Promise((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: mimeUsed });
        stopVoiceStream();
        resolve(blob);
      };
      if (recorder.state !== "inactive") {
        recorder.stop();
      } else {
        const blob = new Blob(audioChunksRef.current, { type: mimeUsed });
        stopVoiceStream();
        resolve(blob);
      }
    });

    if (audioBlob.size <= 0) {
      setMediaNotice({
        tone: "error",
        text:
          language === "en"
            ? "Recorded audio was empty. Try again."
            : "Rekaman suara kosong. Silakan coba lagi.",
      });
      return;
    }

    setUploadingMedia(true);
    setMediaNotice(null);
    try {
      const targetUid = selectedContact.uid;
      const chatId = getCurrentChatId(targetUid);
      const ext = mimeUsed.includes("ogg")
        ? "ogg"
        : mimeUsed.includes("mp4")
          ? "m4a"
          : "webm";
      const uploaded = await uploadConsultationMedia({
        chatId,
        senderUid: currentUser.uid,
        file: audioBlob,
        fileName: `voice_note.${ext}`,
        mimeType: mimeUsed,
      });

      await addDoc(collection(db, "messages"), {
        chatId,
        senderId: currentUser.uid,
        receiverId: targetUid,
        text:
          language === "en"
            ? `Voice Note (${durationFormatted})`
            : `Pesan Suara (${durationFormatted})`,
        isVoice: true,
        voiceDuration: durationFormatted,
        attachmentUrl: uploaded.url,
        attachmentPath: uploaded.storagePath,
        attachmentName: uploaded.fileName,
        attachmentType: "audio",
        attachmentMimeType: uploaded.mimeType,
        attachmentSizeBytes: uploaded.sizeBytes,
        createdAt: serverTimestamp(),
        read: false,
      });

      void authorizedFetch("/api/follow-ups/mark-consulted", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ peerUid: targetUid }),
      }).catch(() => {});
    } catch (err: any) {
      console.error("Voice note upload error:", err);
      setMediaNotice({
        tone: "error",
        text:
          language === "en"
            ? "Failed to upload voice note to cloud storage. Check Storage rules or connection."
            : "Gagal mengunggah pesan suara ke Storage. Pastikan aturan Firebase Storage aktif & koneksi stabil.",
      });
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!isChatAllowed || !selectedContact || !file) return;

    const validation = validateChatAttachment(file);
    if (!validation.ok) {
      setMediaNotice({
        tone: "error",
        text:
          language === "en"
            ? validation.errorEn || "Invalid file."
            : validation.errorId || "File tidak valid.",
      });
      return;
    }

    setUploadingMedia(true);
    setMediaNotice(null);
    try {
      const targetUid = selectedContact.uid;
      const chatId = getCurrentChatId(targetUid);
      const uploaded = await uploadConsultationMedia({
        chatId,
        senderUid: currentUser.uid,
        file,
        fileName: file.name,
        mimeType: file.type,
      });

      const caption =
        uploaded.type === "image"
          ? language === "en"
            ? `Photo Attachment: ${file.name}`
            : `Lampiran Foto: ${file.name}`
          : language === "en"
            ? `PDF Document: ${file.name}`
            : `Lampiran Dokumen PDF: ${file.name}`;

      await addDoc(collection(db, "messages"), {
        chatId,
        senderId: currentUser.uid,
        receiverId: targetUid,
        text: caption,
        attachmentUrl: uploaded.url,
        attachmentPath: uploaded.storagePath,
        attachmentName: file.name,
        attachmentType: uploaded.type,
        attachmentMimeType: uploaded.mimeType,
        attachmentSizeBytes: uploaded.sizeBytes,
        createdAt: serverTimestamp(),
        read: false,
      });

      void authorizedFetch("/api/follow-ups/mark-consulted", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ peerUid: targetUid }),
      }).catch(() => {});
    } catch (err) {
      console.error("File upload error:", err);
      setMediaNotice({
        tone: "error",
        text:
          language === "en"
            ? "Failed to upload attachment to Firebase Storage. Please verify Storage rules and try again."
            : "Gagal mengunggah berkas ke Firebase Storage. Pastikan aturan Storage sudah dideploy lalu coba lagi.",
      });
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleDeclineIncomingCall = async () => {
    if (!incomingCallAlert?.id) return;
    const cid = incomingCallAlert.id;
    setIncomingCallAlert(null);
    await updateDoc(doc(db, "calls", cid), {
      status: "declined",
      endedAt: serverTimestamp(),
    }).catch(() => {});
  };

  const handleAcceptIncomingCall = () => {
    if (!incomingCallAlert) return;
    const callerContact = contacts.find(
      (c) => c.uid === incomingCallAlert.callerId,
    );
    if (callerContact) {
      setSelectedContact(callerContact);
      setMobileView("chat");
    }
    setCallSession({
      mode: "incoming",
      type: incomingCallAlert.type || "audio",
      incomingCall: incomingCallAlert,
    });
    setIncomingCallAlert(null);
  };

  const onlineCount = contacts.filter((c) => c.online).length;
  const assignedCount = contacts.filter((c) => c.isAssignedNakes).length;
  const unreadContactsCount = contacts.filter(
    (c) => (c.unreadCount || 0) > 0,
  ).length;

  // Filter contacts: for patients (orang_tua), strictly show only the officially referred health worker
  const filteredContacts = contacts.filter((c) => {
    if (currentUser.role === "orang_tua") {
      return Boolean(c.isAssignedNakes);
    }

    const q = searchQuery.toLowerCase();
    const matchesSearch =
      c.name.toLowerCase().includes(q) ||
      c.role.toLowerCase().includes(q) ||
      (c.childrenNames && c.childrenNames.toLowerCase().includes(q)) ||
      (c.specialty && c.specialty.toLowerCase().includes(q));

    const matchesCategory =
      filterCategory === "all"
        ? true
        : filterCategory === "online"
          ? c.online
          : filterCategory === "assigned"
            ? Boolean(c.isAssignedNakes)
            : filterCategory === "unread"
              ? Boolean(c.unreadCount && c.unreadCount > 0)
              : filterCategory === "posyandu"
                ? c.category === "posyandu" || c.isGroup
                : c.category === filterCategory;

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="w-full h-full flex flex-col md:flex-row gap-4 lg:gap-6 overflow-hidden select-none font-sans">
      {/* LEFT PANEL: Contacts & Consultation Channels */}
      <aside
        aria-label="Daftar Kontak dan Saluran Konsultasi"
        className={cn(
          "w-full md:w-[320px] lg:w-[360px] shrink-0 flex flex-col gap-3.5 h-full overflow-hidden",
          mobileView === "list" ? "flex" : "hidden md:flex",
        )}
      >
        {/* Top Header Card */}
        <div
          className={cn(
            "bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border shadow-xs shrink-0",
            currentUser.role === "nakes"
              ? "border-indigo-200/80 dark:border-indigo-900/60"
              : "border-slate-200 dark:border-slate-800",
          )}
        >
          {currentUser.role === "nakes" && (
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800">
                <Stethoscope className="w-3 h-3" />
                {txt.nakesClinicalBadge}
              </span>
              <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                {onlineCount} Online
              </span>
            </div>
          )}

          <div className="flex items-center justify-between mb-3 gap-2">
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50 tracking-tight flex items-center gap-2">
                {currentUser.role === "nakes" ? (
                  <Users className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                ) : (
                  <Stethoscope className="w-5 h-5 text-[#1b4332] dark:text-emerald-400 shrink-0" />
                )}
                {currentUser.role === "nakes"
                  ? txt.nakesHeaderTitle
                  : txt.parentHeaderTitle}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {currentUser.role === "nakes"
                  ? txt.nakesHeaderSubtitle
                  : txt.parentHeaderSubtitle}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Language Toggle ID / EN */}
              <div
                className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xs"
                role="group"
                aria-label={txt.languageToggleTitle}
              >
                <button
                  type="button"
                  onClick={() => setLanguage("id")}
                  className={cn(
                    "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all",
                    language === "id"
                      ? currentUser.role === "nakes"
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-[#1b4332] text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
                  )}
                  title="Bahasa Indonesia"
                >
                  <span className="text-[10px]">🇮🇩</span>
                  <span>ID</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage("en")}
                  className={cn(
                    "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all",
                    language === "en"
                      ? currentUser.role === "nakes"
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-[#1b4332] text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
                  )}
                  title="English"
                >
                  <span className="text-[10px]">🇬🇧</span>
                  <span>EN</span>
                </button>
              </div>

              <span
                className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"
                title={txt.serviceActive}
              />
            </div>
          </div>

          {currentUser.role === "nakes" ? (
            <>
              {/* Search Box (Patient / Parent Search) */}
              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  aria-label={txt.nakesSearchPlaceholder}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={txt.nakesSearchPlaceholder}
                  className="w-full min-h-12 bg-slate-50 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 rounded-xl pl-10 pr-11 py-2.5 text-base font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label={
                      language === "en" ? "Clear search" : "Hapus pencarian"
                    }
                    onClick={() => setSearchQuery("")}
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Patient-Centric Filter Pills for Nakes */}
              <div
                className="flex items-center gap-1.5 mt-3 overflow-x-auto no-scrollbar pt-1"
                role="group"
                aria-label={
                  language === "en"
                    ? "Filter patient contacts"
                    : "Filter daftar pasien"
                }
              >
                {[
                  {
                    id: "all",
                    label: `${txt.categories.all} (${contacts.length})`,
                  },
                  { id: "online", label: `Online (${onlineCount})` },
                  {
                    id: "assigned",
                    label: `${txt.nakesFilterAssigned} (${assignedCount})`,
                  },
                  {
                    id: "unread",
                    label: `${txt.nakesFilterUnread}${unreadContactsCount > 0 ? ` (${unreadContactsCount})` : ""}`,
                  },
                ].map((tab) => (
                  <button
                    type="button"
                    key={tab.id}
                    aria-pressed={filterCategory === tab.id}
                    onClick={() => setFilterCategory(tab.id as any)}
                    className={cn(
                      "min-h-11 text-xs font-semibold px-3 py-2 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer",
                      filterCategory === tab.id
                        ? "bg-indigo-600 text-white shadow-xs"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-bold text-emerald-800 dark:text-emerald-300">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                {txt.referralOnlyBadge}
              </span>
              {referredContact ? (
                <span
                  className={cn(
                    "text-[10px] font-bold px-2 py-0.5 rounded-full",
                    referredContact.online
                      ? "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400",
                  )}
                >
                  {referredContact.online ? "Online" : "Offline"}
                </span>
              ) : (
                <span className="text-[10px] bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 font-semibold px-2 py-0.5 rounded-full">
                  {txt.awaitingNakesReferral}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Contacts List Card (Direct Database Integration) */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-3 sm:p-4 border border-slate-200 dark:border-slate-800 shadow-xs flex-1 overflow-y-auto space-y-1.5">
          <div className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider px-2 py-1 flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Database
                className={cn(
                  "w-3.5 h-3.5",
                  currentUser.role === "nakes"
                    ? "text-indigo-600 dark:text-indigo-400"
                    : "text-emerald-600 dark:text-emerald-400",
                )}
              />
              {currentUser.role === "orang_tua"
                ? txt.parentHeaderTitle
                : `${txt.nakesListTitle} (${filteredContacts.length})`}
            </span>
            <div className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            </div>
          </div>

          {loadingContacts ? (
            <div className="flex flex-col items-center justify-center py-16 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#1b4332] dark:text-emerald-400" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {txt.loadingDb}
              </p>
              <span className="text-[10px] text-slate-400">
                {txt.syncingDb}
              </span>
            </div>
          ) : filteredContacts.length === 0 ? (
            currentUser.role === "orang_tua" ? (
              <div className="flex flex-col items-center justify-center py-6 px-2 text-center">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-100 to-teal-100 dark:from-emerald-950/60 dark:to-teal-950/60 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-center mb-3 text-[#1b4332] dark:text-emerald-400 shadow-xs">
                  <Stethoscope className="w-7 h-7" />
                </div>
                <h4 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-1">
                  {txt.emptyReferralTitle}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mb-3">
                  {txt.emptyReferralSubtitle}
                </p>

                {/* 3 Step Guidance */}
                <div className="w-full text-left space-y-2 mb-4 bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200/80 dark:border-slate-700/60">
                  <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                    {txt.howToGetReferralTitle}
                  </div>
                  <div className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="w-4 h-4 rounded-full bg-[#1b4332] text-white flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                      1
                    </span>
                    <span>{txt.step1Desc}</span>
                  </div>
                  <div className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="w-4 h-4 rounded-full bg-[#1b4332] text-white flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                      2
                    </span>
                    <span>{txt.step2Desc}</span>
                  </div>
                  <div className="flex items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300">
                    <span className="w-4 h-4 rounded-full bg-[#1b4332] text-white flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5">
                      3
                    </span>
                    <span>{txt.step3Desc}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onBackToDashboard}
                  className="w-full py-2.5 px-3 bg-[#1b4332] hover:bg-[#2d6a4f] text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-1.5"
                >
                  <span>{txt.backToDashboardAction}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center py-12 px-3 text-center">
                <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-2.5 text-slate-400">
                  <Users className="w-6 h-6" />
                </div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">
                  {txt.emptyParents}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-[220px] leading-relaxed">
                  {txt.emptyParentsDesc}
                </p>
              </div>
            )
          ) : (
            filteredContacts.map((contact) => {
              const isSelected =
                selectedContact?.id === contact.id ||
                selectedContact?.uid === contact.uid;
              return (
                <button
                  type="button"
                  key={contact.id || contact.uid}
                  onClick={() => {
                    setSelectedContact(contact);
                    setMobileView("chat");
                  }}
                  className={cn(
                    "w-full flex items-center gap-3 p-2.5 sm:p-3 rounded-xl transition-all text-left group border",
                    isSelected
                      ? "bg-[#1b4332]/5 dark:bg-emerald-950/40 border-[#1b4332]/20 dark:border-emerald-800 shadow-xs"
                      : "bg-white dark:bg-slate-900 border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60",
                  )}
                >
                  {/* Avatar with Online / Offline Indicator */}
                  <div className="relative shrink-0">
                    <img
                      src={contact.avatar}
                      alt={contact.name}
                      className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700 shadow-xs"
                    />
                    {contact.online ? (
                      <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full">
                        <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-75" />
                      </span>
                    ) : (
                      <span className="absolute bottom-0 right-0 w-3 h-3 bg-slate-400 dark:bg-slate-500 border-2 border-white dark:border-slate-900 rounded-full" />
                    )}
                  </div>

                  {/* Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <span
                        className={cn(
                          "text-xs sm:text-sm font-bold truncate",
                          isSelected
                            ? "text-[#1b4332] dark:text-emerald-400"
                            : "text-slate-900 dark:text-slate-100",
                        )}
                      >
                        {contact.name}
                      </span>
                      {contact.timestamp && (
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {contact.timestamp}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-[130px]">
                        {getTranslatedRole(contact.role, language)}
                      </span>
                      {contact.online ? (
                        <span className="text-[9px] text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.2 rounded-full border border-emerald-200/80 dark:border-emerald-800 shrink-0">
                          Online
                        </span>
                      ) : (
                        <span className="text-[9px] text-slate-500 dark:text-slate-400 font-medium bg-slate-100 dark:bg-slate-800 px-1.5 py-0.2 rounded-full shrink-0">
                          Offline
                        </span>
                      )}
                      {contact.isAssignedNakes ? (
                        <span className="text-[9px] bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-bold px-1.5 py-0.5 rounded-full shrink-0 flex items-center gap-1 border border-emerald-200/80 dark:border-emerald-800">
                          <ShieldCheck className="w-2.5 h-2.5 text-emerald-600 dark:text-emerald-400" />
                          {currentUser.role === "nakes"
                            ? txt.badgeYourPatient
                            : txt.badgeYourNakes}
                        </span>
                      ) : (
                        currentUser.role === "orang_tua" && (
                          <span className="text-[9px] bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-medium px-1.5 py-0.5 rounded-full shrink-0 flex items-center gap-0.5 border border-slate-200/60 dark:border-slate-700">
                            <Lock className="w-2.5 h-2.5 text-slate-400" />
                            {txt.badgeNeedReferral}
                          </span>
                        )
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-1">
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate font-normal flex-1">
                        {contact.lastMessage || txt.startNewChat}
                      </p>
                      {Boolean(
                        contact.unreadCount && contact.unreadCount > 0,
                      ) && (
                        <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 shadow-xs tabular-nums">
                          {contact.unreadCount}
                          <span className="sr-only">
                            {language === "en"
                              ? " unread messages"
                              : " pesan belum dibaca"}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* RIGHT MAIN PANEL: Active Medical Consultation Chat Window */}
      <section
        aria-label="Ruang Percakapan Konsultasi Medis"
        className={cn(
          "flex-1 bg-white dark:bg-slate-900 rounded-2xl md:rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col h-full overflow-hidden relative",
          mobileView === "chat" ? "flex" : "hidden md:flex",
        )}
      >
        {!selectedContact ? (
          currentUser.role === "orang_tua" ? (
            <div className="flex-1 flex flex-col items-center justify-start sm:justify-center p-4 sm:p-10 text-center bg-gradient-to-b from-slate-50/70 via-white to-slate-50/50 dark:from-slate-950/60 dark:via-slate-900 dark:to-slate-950/80 relative overflow-y-auto">
              {/* Top Bar with Header Title & Language Toggle */}
              <div className="w-full max-w-2xl flex items-center justify-between mb-4 shrink-0">
                <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                  {txt.parentHeaderTitle}
                </span>
                <div
                  className="flex items-center bg-white dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xs"
                  role="group"
                  aria-label={txt.languageToggleTitle}
                >
                  <button
                    type="button"
                    onClick={() => setLanguage("id")}
                    className={cn(
                      "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all",
                      language === "id"
                        ? "bg-[#1b4332] text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
                    )}
                    title="Bahasa Indonesia"
                  >
                    <span className="text-[10px]">🇮🇩</span>
                    <span>ID</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguage("en")}
                    className={cn(
                      "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all",
                      language === "en"
                        ? "bg-[#1b4332] text-white shadow-xs"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
                    )}
                    title="English"
                  >
                    <span className="text-[10px]">🇬🇧</span>
                    <span>EN</span>
                  </button>
                </div>
              </div>

              {/* Hero Icon with glowing badge */}
              <div className="relative mb-4 mt-2 sm:mt-0">
                <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-[#1b4332] to-emerald-600 flex items-center justify-center text-white shadow-lg shadow-emerald-900/20">
                  <Stethoscope className="w-10 h-10" />
                </div>
                <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-white dark:bg-slate-900 p-0.5 shadow-md flex items-center justify-center">
                  <div className="w-full h-full rounded-full bg-emerald-500 text-white flex items-center justify-center">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800 mb-3">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                {txt.referralOnlyBadge}
              </span>

              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 tracking-tight mb-2 max-w-lg">
                {txt.emptyReferralTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md leading-relaxed mb-6">
                {txt.emptyReferralSubtitle}
              </p>

              {/* Feature Preview Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl w-full mb-6 text-left">
                <div className="p-4 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 shadow-2xs">
                  <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center mb-2.5">
                    <FileText className="w-4 h-4" />
                  </div>
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 mb-1">
                    {txt.featureKmsTitle}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {txt.featureKmsDesc}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 shadow-2xs">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mb-2.5">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 mb-1">
                    {txt.featureKpspTitle}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {txt.featureKpspDesc}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 shadow-2xs">
                  <div className="w-8 h-8 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 flex items-center justify-center mb-2.5">
                    <Video className="w-4 h-4" />
                  </div>
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 mb-1">
                    {txt.featureCallTitle}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {txt.featureCallDesc}
                  </p>
                </div>
              </div>

              {/* Referral Notice */}
              <div className="max-w-xl w-full p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/90 dark:border-amber-900/60 rounded-2xl flex items-start gap-3 text-left mb-6 shadow-2xs">
                <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  <span className="font-bold block mb-0.5">
                    {txt.noReferralAlertTitle}
                  </span>
                  {txt.noReferralAlertDesc}
                </div>
              </div>

              {/* CTA Button to return to Dashboard */}
              <button
                type="button"
                onClick={onBackToDashboard}
                className="py-3 px-6 bg-[#1b4332] hover:bg-[#2d6a4f] text-white rounded-xl text-xs sm:text-sm font-bold transition-all shadow-md hover:shadow-lg flex items-center gap-2 cursor-pointer"
              >
                <span>{txt.backToDashboardAction}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50/60 dark:bg-slate-950/40 relative">
              {/* Language Toggle in Empty State */}
              <div
                className="absolute top-4 right-4 flex items-center bg-white dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xs"
                role="group"
                aria-label={txt.languageToggleTitle}
              >
                <button
                  type="button"
                  onClick={() => setLanguage("id")}
                  className={cn(
                    "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all",
                    language === "id"
                      ? "bg-[#1b4332] text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
                  )}
                  title="Bahasa Indonesia"
                >
                  <span className="text-[10px]">🇮🇩</span>
                  <span>ID</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage("en")}
                  className={cn(
                    "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition-all",
                    language === "en"
                      ? "bg-[#1b4332] text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200",
                  )}
                  title="English"
                >
                  <span className="text-[10px]">🇬🇧</span>
                  <span>EN</span>
                </button>
              </div>

              <div className="w-16 h-16 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 flex items-center justify-center mb-4 text-[#1b4332] dark:text-emerald-400">
                <MessageSquare className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">
                {txt.emptySelectPromptTitle}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                {txt.emptySelectPromptDesc}
              </p>
            </div>
          )
        ) : (
          <>
            {/* Chat Window Header (decongested for 320px, 44x44px targets) */}
            <header className="px-3 sm:px-6 py-2.5 sm:py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md z-10">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                {/* Mobile Back Button */}
                <button
                  type="button"
                  onClick={() => setMobileView("list")}
                  aria-label={txt.backToList}
                  title={txt.backToList}
                  className="md:hidden w-11 h-11 flex items-center justify-center text-slate-700 hover:text-slate-900 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0 cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                </button>

                {/* Clickable Contact Profile Trigger */}
                <button
                  type="button"
                  onClick={() => setShowInfoModal(true)}
                  title={
                    currentUser.role === "nakes"
                      ? txt.nakesClickProfile
                      : txt.clickProfile
                  }
                  className="flex items-center gap-2.5 min-w-0 text-left rounded-xl py-1 pr-1 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                >
                  <div className="relative shrink-0">
                    <img
                      src={selectedContact.avatar}
                      alt=""
                      className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700 shadow-xs"
                    />
                    {selectedContact.online ? (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-white dark:border-slate-900 rounded-full"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 right-0 w-3 h-3 bg-slate-400 dark:bg-slate-500 border-2 border-white dark:border-slate-900 rounded-full"
                      />
                    )}
                  </div>

                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 flex items-center gap-1.5 truncate">
                      <span className="truncate">{selectedContact.name}</span>
                      {selectedContact.isAssignedNakes ? (
                        <span className="hidden sm:inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full text-[11px] border border-emerald-200/80 dark:border-emerald-800 shrink-0">
                          <ShieldCheck
                            className="w-3.5 h-3.5 text-emerald-600"
                            aria-hidden="true"
                          />
                          <span>
                            {currentUser.role === "nakes"
                              ? txt.badgeYourPatient
                              : txt.badgeYourNakes}
                          </span>
                        </span>
                      ) : (
                        currentUser.role === "orang_tua" && (
                          <span className="hidden sm:inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 font-bold bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-full text-[11px] border border-amber-200 dark:border-amber-800 shrink-0">
                            <Lock
                              className="w-3 h-3 text-amber-600"
                              aria-hidden="true"
                            />
                            <span>{txt.badgeNotReferred}</span>
                          </span>
                        )
                      )}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300 font-medium truncate flex items-center gap-1.5">
                      <span className="truncate">
                        {getTranslatedRole(selectedContact.role, language)}
                      </span>
                      <span aria-hidden="true">•</span>
                      <span
                        className={cn(
                          "font-semibold shrink-0",
                          selectedContact.online
                            ? "text-emerald-700 dark:text-emerald-300"
                            : "text-slate-500 dark:text-slate-400",
                        )}
                      >
                        {selectedContact.online ? txt.online : txt.offline}
                      </span>
                    </p>
                  </div>
                </button>
              </div>

              {/* Action Icons & Language Toggle (desktop sm+ shows inline lang toggle; mobile uses App header toggle) */}
              <div className="flex items-center gap-1 shrink-0">
                <div
                  className="hidden sm:flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-2xs mr-1"
                  role="group"
                  aria-label={txt.languageToggleTitle}
                >
                  <button
                    type="button"
                    aria-pressed={language === "id"}
                    onClick={() => setLanguage("id")}
                    className={cn(
                      "min-h-9 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer",
                      language === "id"
                        ? "bg-[#1b4332] text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
                    )}
                    title="Bahasa Indonesia"
                  >
                    ID
                  </button>
                  <button
                    type="button"
                    aria-pressed={language === "en"}
                    onClick={() => setLanguage("en")}
                    className={cn(
                      "min-h-9 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer",
                      language === "en"
                        ? "bg-[#1b4332] text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white",
                    )}
                    title="English"
                  >
                    EN
                  </button>
                </div>

                <button
                  type="button"
                  disabled={!isChatAllowed}
                  onClick={() => {
                    if (!isChatAllowed) return;
                    setShowScheduleModal(true);
                  }}
                  aria-label={
                    language === "en"
                      ? "Schedule consultation"
                      : "Jadwal & janji temu konsultasi"
                  }
                  title={
                    language === "en"
                      ? "Schedule consultation"
                      : "Jadwal Konsultasi"
                  }
                  className={cn(
                    "w-11 h-11 flex items-center justify-center rounded-xl transition-all",
                    isChatAllowed
                      ? "text-slate-700 dark:text-slate-200 hover:text-[#1b4332] hover:bg-[#1b4332]/10 dark:hover:text-emerald-400 dark:hover:bg-emerald-900/30 cursor-pointer"
                      : "text-slate-300 dark:text-slate-600 cursor-not-allowed opacity-40",
                  )}
                >
                  <Calendar className="w-5 h-5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  disabled={!isChatAllowed}
                  onClick={() => {
                    if (!isChatAllowed) return;
                    setCallSession({ mode: "outgoing", type: "audio" });
                  }}
                  aria-label={
                    !isChatAllowed ? txt.callRestricted : txt.callVoice
                  }
                  title={!isChatAllowed ? txt.callRestricted : txt.callVoice}
                  className={cn(
                    "w-11 h-11 flex items-center justify-center rounded-xl transition-all",
                    isChatAllowed
                      ? "text-slate-700 dark:text-slate-200 hover:text-[#1b4332] hover:bg-[#1b4332]/10 dark:hover:text-emerald-400 dark:hover:bg-emerald-900/30 cursor-pointer"
                      : "text-slate-300 dark:text-slate-600 cursor-not-allowed opacity-40",
                  )}
                >
                  <Phone className="w-5 h-5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  disabled={!isChatAllowed}
                  onClick={() => {
                    if (!isChatAllowed) return;
                    setCallSession({ mode: "outgoing", type: "video" });
                  }}
                  aria-label={
                    !isChatAllowed ? txt.callRestricted : txt.callVideo
                  }
                  title={!isChatAllowed ? txt.callRestricted : txt.callVideo}
                  className={cn(
                    "w-11 h-11 flex items-center justify-center rounded-xl transition-all",
                    isChatAllowed
                      ? "text-slate-700 dark:text-slate-200 hover:text-[#1b4332] hover:bg-[#1b4332]/10 dark:hover:text-emerald-400 dark:hover:bg-emerald-900/30 cursor-pointer"
                      : "text-slate-300 dark:text-slate-600 cursor-not-allowed opacity-40",
                  )}
                >
                  <Video className="w-5 h-5" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowInfoModal(true)}
                  aria-label={txt.practiceProfile}
                  title={txt.practiceProfile}
                  className="w-11 h-11 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-[#1b4332] hover:bg-[#1b4332]/10 dark:hover:text-emerald-400 dark:hover:bg-emerald-900/30 rounded-xl transition-all cursor-pointer"
                >
                  <MoreVertical className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </header>

            {/* Chat Feed Area */}
            <div
              role="log"
              aria-live="polite"
              aria-relevant="additions"
              aria-label={
                language === "en"
                  ? "Consultation message history"
                  : "Riwayat pesan konsultasi"
              }
              className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-4 bg-slate-50/60 dark:bg-slate-950/40"
            >
              {/* Emergency Alert Banner - Role-aware with clickable tel:119 */}
              {currentUser.role === "nakes" ? (
                <div className="max-w-lg mx-auto px-3.5 py-2.5 bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-900/60 rounded-2xl flex flex-wrap items-center justify-center gap-2 text-xs sm:text-sm text-indigo-900 dark:text-indigo-200 font-semibold text-center shadow-xs">
                  <Stethoscope
                    className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{txt.nakesEmergencyNotice}</span>
                  <a
                    href="tel:119"
                    className="min-h-11 -my-2 px-2 inline-flex items-center gap-1 underline font-extrabold text-indigo-800 dark:text-indigo-200"
                  >
                    <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>119</span>
                  </a>
                </div>
              ) : (
                <div className="max-w-lg mx-auto px-3.5 py-2.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded-2xl flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs sm:text-sm text-[#B91C1C] dark:text-rose-200 font-semibold text-center shadow-xs">
                  <span
                    aria-hidden="true"
                    className="w-2 h-2 rounded-full bg-rose-500 shrink-0"
                  />
                  <span>
                    {language === "en"
                      ? "This chat is not for emergencies. Visit the nearest ER or call"
                      : "Chat ini bukan untuk kondisi darurat. Datang ke IGD atau hubungi"}
                  </span>
                  <a
                    href="tel:119"
                    className="min-h-11 -my-2 px-2 inline-flex items-center gap-1 underline font-extrabold text-[#991B1B] dark:text-rose-200"
                  >
                    <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>119</span>
                  </a>
                </div>
              )}

              {/* Referral / Mentoring Status Notice Banner */}
              {currentUser.role === "nakes" ? (
                selectedContact.isAssignedNakes ? (
                  <div className="max-w-lg mx-auto p-3.5 bg-slate-100/90 dark:bg-slate-800/70 border border-indigo-200/80 dark:border-indigo-800/60 rounded-2xl text-center text-xs text-slate-800 dark:text-slate-200 shadow-xs">
                    <span className="font-bold flex items-center justify-center gap-1.5 mb-1 text-indigo-800 dark:text-indigo-300">
                      <UserCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      {txt.nakesAssignedBannerTitle}
                    </span>
                    <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {txt.nakesAssignedBannerDesc}
                    </p>
                  </div>
                ) : (
                  <div className="max-w-lg mx-auto p-3.5 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-2xl text-center text-xs text-amber-900 dark:text-amber-200 shadow-xs">
                    <span className="font-bold flex items-center justify-center gap-1.5 mb-1 text-amber-800 dark:text-amber-300">
                      <Info className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      {txt.nakesUnassignedBannerTitle}
                    </span>
                    <p className="text-[11px] leading-relaxed text-amber-700 dark:text-amber-300">
                      {txt.nakesUnassignedBannerDesc}
                    </p>
                  </div>
                )
              ) : selectedContact.isAssignedNakes ? (
                <div className="max-w-lg mx-auto p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl text-center text-xs text-emerald-900 dark:text-emerald-300 shadow-xs">
                  <span className="font-bold flex items-center justify-center gap-1.5 mb-1 text-emerald-800 dark:text-emerald-200">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    {txt.officialReferralTitle}
                  </span>
                  <p className="text-[11px] leading-relaxed text-emerald-700 dark:text-emerald-400">
                    {txt.officialReferralDesc}
                  </p>
                </div>
              ) : (
                currentUser.role === "orang_tua" && (
                  <div className="max-w-lg mx-auto p-4 bg-amber-50/95 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 rounded-2xl text-amber-900 dark:text-amber-200 shadow-xs">
                    <div className="flex items-center gap-2 font-bold text-xs sm:text-sm text-amber-800 dark:text-amber-300 mb-1.5">
                      <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>{txt.lockedChatBannerTitle}</span>
                    </div>
                    <p className="text-xs text-amber-700 dark:text-amber-300/90 leading-relaxed mb-3">
                      {txt.lockedChatBannerDesc}
                    </p>

                    {/* Dynamic Actions */}
                    <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-amber-200/60 dark:border-amber-800/50">
                      <button
                        type="button"
                        onClick={() => setShowInfoModal(true)}
                        className="text-xs font-semibold px-3 py-1.5 bg-white dark:bg-slate-800 text-amber-900 dark:text-amber-200 rounded-xl border border-amber-200 dark:border-amber-700 hover:bg-amber-100/50 dark:hover:bg-slate-700 transition-colors flex items-center gap-1.5 shadow-2xs"
                      >
                        <Info className="w-3.5 h-3.5" />
                        <span>{txt.practiceProfile}</span>
                      </button>

                      {referredContact ? (
                        <button
                          type="button"
                          onClick={() => setSelectedContact(referredContact)}
                          className="text-xs font-bold px-3 py-1.5 bg-[#0F766E] text-white rounded-xl hover:bg-[#115E59] transition-colors flex items-center gap-1.5 shadow-xs"
                        >
                          <Stethoscope className="w-3.5 h-3.5" />
                          <span>
                            {txt.switchToReferredAction} (
                            {referredContact.name.split(",")[0]})
                          </span>
                        </button>
                      ) : (
                        <div className="w-full mt-1 p-2.5 bg-amber-100/70 dark:bg-amber-900/30 rounded-xl border border-amber-200/80 dark:border-amber-800/50 text-[11px] text-amber-800 dark:text-amber-300 flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1 shrink-0" />
                          <span>{txt.awaitingNakesReferralNote}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )
              )}

              {/* Offline Notice Banner (Role-aware) */}
              {!selectedContact.online && (
                <div className="max-w-lg mx-auto p-3.5 bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl flex items-start gap-3 text-xs text-slate-700 dark:text-slate-300 shadow-2xs">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-400 mt-1 shrink-0" />
                  <div className="flex-1">
                    <span className="font-bold text-slate-800 dark:text-slate-200 block">
                      {currentUser.role === "nakes"
                        ? txt.nakesOfflineTitle
                        : language === "en"
                          ? "Health Worker is currently Offline"
                          : "Tenaga Medis Sedang Offline"}
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5 leading-relaxed">
                      {currentUser.role === "nakes"
                        ? `${selectedContact.statusText ? `${selectedContact.statusText}. ` : ""}${txt.nakesOfflineFallbackDesc}`
                        : selectedContact.statusText ||
                          (language === "en"
                            ? "You can still leave messages or submit KPSP records. The health worker will reply once online."
                            : "Anda tetap dapat mengirimkan pesan konsultasi atau data skrining. Tenaga medis akan merespons saat kembali bertugas.")}
                    </span>
                  </div>
                </div>
              )}

              {/* Incoming WebRTC Call Banner */}
              {incomingCallAlert && !callSession && (
                <div
                  role="alert"
                  className="max-w-lg mx-auto p-3.5 rounded-2xl bg-[#0F766E] text-white shadow-lg flex flex-wrap items-center justify-between gap-3 animate-pulse"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                      <PhoneIncoming className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold truncate">
                        {incomingCallAlert.callerName}
                      </p>
                      <p className="text-[11px] text-teal-100">
                        {incomingCallAlert.type === "video"
                          ? language === "en"
                            ? "Incoming WebRTC video call..."
                            : "Panggilan video telekonsultasi masuk..."
                          : language === "en"
                            ? "Incoming WebRTC voice call..."
                            : "Panggilan suara telekonsultasi masuk..."}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleDeclineIncomingCall()}
                      className="min-h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                    >
                      {language === "en" ? "Decline" : "Tolak"}
                    </button>
                    <button
                      type="button"
                      onClick={handleAcceptIncomingCall}
                      className="min-h-9 px-3.5 rounded-xl bg-white text-[#0F766E] hover:bg-teal-50 text-xs font-extrabold cursor-pointer"
                    >
                      {language === "en" ? "Answer" : "Terima"}
                    </button>
                  </div>
                </div>
              )}

              {/* Messages Stream */}
              {messages.map((msg) => {
                const renderMediaBody = (isOutgoing: boolean) => {
                  if (
                    msg.attachmentUrl &&
                    (msg.attachmentType === "image" ||
                      msg.attachmentMimeType?.startsWith("image/"))
                  ) {
                    return (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => setPreviewImageUrl(msg.attachmentUrl!)}
                          className="block rounded-xl overflow-hidden border border-white/20 cursor-pointer max-w-[260px]"
                        >
                          <img
                            src={msg.attachmentUrl}
                            alt={msg.attachmentName || "Lampiran"}
                            loading="lazy"
                            className="w-full max-h-56 object-cover"
                          />
                        </button>
                        {msg.attachmentName && (
                          <p
                            className={cn(
                              "text-[11px] truncate",
                              isOutgoing
                                ? "text-teal-100"
                                : "text-slate-500 dark:text-slate-400",
                            )}
                          >
                            {msg.attachmentName}{" "}
                            {msg.attachmentSizeBytes
                              ? `(${formatFileSize(msg.attachmentSizeBytes)})`
                              : ""}
                          </p>
                        )}
                      </div>
                    );
                  }
                  if (
                    msg.attachmentUrl &&
                    (msg.attachmentType === "pdf" ||
                      msg.attachmentMimeType === "application/pdf")
                  ) {
                    return (
                      <a
                        href={msg.attachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={cn(
                          "flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors",
                          isOutgoing
                            ? "bg-white/15 border-white/25 hover:bg-white/20 text-white"
                            : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-50 text-slate-900 dark:text-slate-100",
                        )}
                      >
                        <FileText
                          className="w-5 h-5 shrink-0"
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-bold truncate">
                            {msg.attachmentName || "Dokumen.pdf"}
                          </p>
                          <p
                            className={cn(
                              "text-[10px]",
                              isOutgoing ? "text-teal-100" : "text-slate-500",
                            )}
                          >
                            PDF{" "}
                            {msg.attachmentSizeBytes
                              ? `• ${formatFileSize(msg.attachmentSizeBytes)}`
                              : ""}
                          </p>
                        </div>
                        <Download
                          className="w-4 h-4 shrink-0"
                          aria-hidden="true"
                        />
                      </a>
                    );
                  }
                  if (msg.isVoice || msg.attachmentType === "audio") {
                    return (
                      <div className="space-y-1.5 min-w-[210px]">
                        <div className="flex items-center gap-2 font-medium text-xs">
                          <Mic
                            className={cn(
                              "w-4 h-4 shrink-0",
                              isOutgoing
                                ? "text-teal-200"
                                : "text-[#0F766E] dark:text-[#5EEAD4]",
                            )}
                          />
                          <span>{msg.text}</span>
                          {msg.voiceDuration && (
                            <span className={cn("text-[10px] opacity-80")}>
                              ({msg.voiceDuration})
                            </span>
                          )}
                        </div>
                        {msg.attachmentUrl && (
                          <audio
                            controls
                            preload="metadata"
                            src={msg.attachmentUrl}
                            className="w-full h-9 max-w-[260px]"
                          />
                        )}
                      </div>
                    );
                  }
                  return msg.text;
                };

                if (msg.isMe) {
                  return (
                    <div key={msg.id} className="flex flex-col items-end">
                      <div className="bg-[#0F766E] text-white px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl rounded-tr-xs text-xs sm:text-sm font-normal leading-relaxed max-w-[85%] sm:max-w-[70%] shadow-xs">
                        {renderMediaBody(true)}
                      </div>
                      <span className="text-xs text-slate-500 dark:text-slate-400 mt-1 pr-1 flex items-center gap-1 font-medium">
                        {msg.timestamp}
                        <CheckCheck
                          aria-hidden="true"
                          className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400 inline"
                        />
                        <span className="sr-only">
                          {language === "en" ? "Read" : "Dibaca"}
                        </span>
                      </span>
                    </div>
                  );
                } else {
                  return (
                    <div key={msg.id} className="flex flex-col items-start">
                      <div className="bg-[#F1F5F9] dark:bg-[#1B2942] text-[#0F172A] dark:text-[#F1F5F9] border border-slate-200/80 dark:border-slate-700/60 px-4 sm:px-5 py-2.5 sm:py-3 rounded-2xl rounded-tl-xs text-xs sm:text-sm font-normal leading-relaxed max-w-[85%] sm:max-w-[70%] shadow-xs">
                        {renderMediaBody(false)}
                      </div>
                      <span className="text-[10px] text-slate-400 mt-1 pl-1 font-medium">
                        {msg.timestamp}
                      </span>
                    </div>
                  );
                }
              })}

              <div ref={messagesEndRef} />
            </div>

            {/* Quick Consultation Chips (Role-aware) */}
            {isChatAllowed && (
              <div className="px-3 sm:px-6 py-2 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider shrink-0">
                  {currentUser.role === "nakes"
                    ? txt.nakesQuickRepliesLabel
                    : txt.quickQuestionsLabel}
                </span>
                {(currentUser.role === "nakes"
                  ? txt.nakesQuickReplies
                  : txt.quickQuestions
                ).map((topic) => (
                  <button
                    type="button"
                    key={topic}
                    onClick={() => handleSendMessage(topic)}
                    className={cn(
                      "min-h-11 text-xs sm:text-sm font-medium px-3.5 py-2 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-full transition-colors whitespace-nowrap shrink-0 border border-slate-200/80 dark:border-slate-700 cursor-pointer",
                      currentUser.role === "nakes"
                        ? "hover:bg-indigo-50 hover:text-indigo-700 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-300"
                        : "hover:bg-[#1b4332]/10 hover:text-[#1b4332] dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300",
                    )}
                  >
                    {topic}
                  </button>
                ))}
              </div>
            )}

            {/* Bottom Message Input Capsule Bar vs Locked State */}
            {isChatAllowed ? (
              <div className="p-2.5 sm:p-4 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 shrink-0">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSendMessage();
                  }}
                  className="bg-slate-100/90 dark:bg-slate-800/90 rounded-2xl p-1 sm:p-1.5 flex items-center gap-1 sm:gap-1.5 border border-slate-300 dark:border-slate-700 focus-within:border-[#0F766E] dark:focus-within:border-[#5EEAD4] focus-within:ring-2 focus-within:ring-[#0F766E]/25 dark:focus-within:ring-[#5EEAD4]/25 shadow-xs transition-all"
                >
                  {/* Attachment Button */}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => void handleFileUpload(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingMedia}
                    onClick={() => fileInputRef.current?.click()}
                    aria-label={txt.attachTooltip}
                    title={txt.attachTooltip}
                    className="w-11 h-11 flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:text-[#1b4332] dark:hover:text-emerald-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {uploadingMedia ? (
                      <Loader2
                        className="w-5 h-5 animate-spin text-[#0F766E]"
                        aria-hidden="true"
                      />
                    ) : (
                      <Paperclip className="w-5 h-5" aria-hidden="true" />
                    )}
                  </button>

                  {/* Input Box (16px to prevent iOS Safari zoom) */}
                  <input
                    type="text"
                    aria-label={
                      currentUser.role === "nakes"
                        ? txt.nakesChatPlaceholder
                        : txt.chatPlaceholder
                    }
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={
                      currentUser.role === "nakes"
                        ? txt.nakesChatPlaceholder
                        : txt.chatPlaceholder
                    }
                    className="flex-1 min-w-0 min-h-11 bg-transparent border-0 !outline-none focus:outline-none focus-visible:!outline-none focus:ring-0 text-base font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 px-1"
                  />

                  {/* Camera Button */}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label={txt.cameraTooltip}
                    title={txt.cameraTooltip}
                    className="w-11 h-11 hidden sm:flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:text-[#1b4332] dark:hover:text-emerald-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors shrink-0 cursor-pointer"
                  >
                    <Camera className="w-5 h-5" aria-hidden="true" />
                  </button>

                  {/* Emoji Picker Container (non-nested valid HTML) */}
                  <div className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                      aria-label="Emoji"
                      aria-expanded={showEmojiPicker}
                      title="Emoji"
                      className="w-11 h-11 flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:text-[#1b4332] dark:hover:text-emerald-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer"
                    >
                      <Smile className="w-5 h-5" aria-hidden="true" />
                    </button>

                    {showEmojiPicker && (
                      <div
                        role="dialog"
                        aria-label={
                          language === "en" ? "Choose emoji" : "Pilih emoji"
                        }
                        onClick={(e) => e.stopPropagation()}
                        className="absolute bottom-14 right-0 bg-white dark:bg-slate-800 p-2 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 grid grid-cols-4 gap-1 z-30 w-48"
                      >
                        {["👍", "❤️", "👶", "🥛", "🍎", "🩺", "🙏", "😊"].map(
                          (emoji) => (
                            <button
                              type="button"
                              key={emoji}
                              aria-label={emoji}
                              onClick={() => {
                                setInputText((prev) => prev + emoji);
                                setShowEmojiPicker(false);
                              }}
                              className="w-11 h-11 rounded-xl text-lg hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                            >
                              {emoji}
                            </button>
                          ),
                        )}
                      </div>
                    )}
                  </div>

                  {/* Send / Microphone Button in Brand Green */}
                  {inputText.trim() ? (
                    <button
                      type="submit"
                      aria-label={txt.sendMessageTooltip}
                      title={txt.sendMessageTooltip}
                      className="w-11 h-11 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-xl flex items-center justify-center transition-all shadow-sm shrink-0 cursor-pointer"
                    >
                      <Send className="w-5 h-5 ml-0.5" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={uploadingMedia}
                      onClick={() => {
                        if (isRecordingVoice) {
                          void handleVoiceSend();
                        } else {
                          void startVoiceRecording();
                        }
                      }}
                      aria-label={
                        isRecordingVoice
                          ? txt.sendVoiceTooltip
                          : txt.recordVoiceTooltip
                      }
                      title={
                        isRecordingVoice
                          ? txt.sendVoiceTooltip
                          : txt.recordVoiceTooltip
                      }
                      className={cn(
                        "w-11 h-11 rounded-xl flex items-center justify-center transition-all shadow-sm shrink-0 cursor-pointer disabled:opacity-50",
                        isRecordingVoice
                          ? "bg-rose-600 text-white animate-pulse"
                          : "bg-[#1b4332] hover:bg-[#143527] text-white",
                      )}
                    >
                      <Mic className="w-5 h-5" aria-hidden="true" />
                    </button>
                  )}
                </form>

                {/* Media upload / validation feedback */}
                {mediaNotice && (
                  <div
                    role="alert"
                    className={cn(
                      "mt-2 px-3 py-2 rounded-xl border text-xs flex items-center justify-between gap-2",
                      mediaNotice.tone === "error"
                        ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200"
                        : "bg-teal-50 dark:bg-teal-950/40 border-teal-200 dark:border-teal-900 text-[#0F766E] dark:text-[#5EEAD4]",
                    )}
                  >
                    <span>{mediaNotice.text}</span>
                    <button
                      type="button"
                      onClick={() => setMediaNotice(null)}
                      aria-label="Tutup"
                      className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Voice recording alert */}
                {isRecordingVoice && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="mt-2 px-3 py-2 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-rose-800 dark:text-rose-300"
                  >
                    <span className="flex items-center gap-2 font-semibold tabular-nums">
                      <span
                        aria-hidden="true"
                        className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping"
                      />
                      {txt.recordingVoice} ({Math.floor(voiceSeconds / 60)}:
                      {String(voiceSeconds % 60).padStart(2, "0")})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={cancelVoiceRecording}
                        className="min-h-11 px-3 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 font-semibold text-xs cursor-pointer"
                      >
                        {txt.cancel}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleVoiceSend()}
                        className="min-h-11 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer"
                      >
                        {txt.send}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 sm:p-4 bg-slate-50 dark:bg-slate-900/90 border-t border-slate-200 dark:border-slate-800 shrink-0">
                <div className="bg-white dark:bg-slate-800 border border-amber-200/80 dark:border-amber-900/60 rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-200 dark:border-amber-800">
                      <Lock className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate flex items-center gap-1.5">
                        <span>{txt.lockedChatBannerTitle}</span>
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {referredContact
                          ? `${txt.badgeYourNakes}: ${referredContact.name}`
                          : txt.awaitingNakesReferral}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    {referredContact ? (
                      <button
                        type="button"
                        onClick={() => setSelectedContact(referredContact)}
                        className="px-3.5 py-2 bg-[#0F766E] hover:bg-[#115E59] text-white rounded-xl text-xs font-bold transition-all shadow-xs flex items-center gap-1.5"
                      >
                        <span>{txt.switchToReferredAction}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowInfoModal(true)}
                        className="px-3.5 py-2 bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-600 rounded-xl text-xs font-bold transition-all shadow-2xs flex items-center gap-1.5"
                      >
                        <Info className="w-3.5 h-3.5" />
                        <span>{txt.practiceProfile}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* --- REAL WEBRTC TELECONSULTATION CALL MODAL --- */}
      {selectedContact && (
        <TeleconsultationCallModal
          open={Boolean(callSession)}
          mode={callSession?.mode || "outgoing"}
          callType={callSession?.type || "audio"}
          chatId={getCurrentChatId(selectedContact.uid)}
          currentUser={currentUser}
          peer={{
            uid: selectedContact.uid,
            name: selectedContact.name,
            role: getTranslatedRole(selectedContact.role, language),
            avatar: selectedContact.avatar,
          }}
          incomingCall={callSession?.incomingCall}
          onClose={() => setCallSession(null)}
          onFallbackToChat={(reason) => {
            setCallSession(null);
            if (reason) setMediaNotice({ tone: "info", text: reason });
          }}
        />
      )}

      {/* --- CONSULTATION SCHEDULE MODAL --- */}
      <ModalSheet
        open={showScheduleModal && Boolean(selectedContact)}
        onClose={() => setShowScheduleModal(false)}
        mobileVariant="sheet"
        maxWidthClass="sm:max-w-2xl"
        title={
          language === "en"
            ? "Consultation Schedule & Appointments"
            : "Jadwal & Janji Temu Konsultasi"
        }
        description={selectedContact ? selectedContact.name : undefined}
      >
        {selectedContact && (
          <ConsultationSchedulePanel
            currentUser={currentUser}
            compact
            filterParentUid={
              currentUser.role === "nakes" ? selectedContact.uid : undefined
            }
            peerNakes={
              currentUser.role === "orang_tua"
                ? {
                    uid: selectedContact.uid,
                    name: selectedContact.name,
                    facility: selectedContact.facility,
                    practiceSchedule: selectedContact.practiceSchedule,
                  }
                : null
            }
          />
        )}
      </ModalSheet>

      {/* --- IMAGE ATTACHMENT LIGHTBOX --- */}
      <ModalSheet
        open={Boolean(previewImageUrl)}
        onClose={() => setPreviewImageUrl(null)}
        mobileVariant="sheet"
        maxWidthClass="sm:max-w-3xl"
        title={
          language === "en" ? "Image Attachment" : "Pratinjau Lampiran Foto"
        }
        footer={
          previewImageUrl ? (
            <a
              href={previewImageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-11 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-sm inline-flex items-center justify-center gap-2"
            >
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
              <span>
                {language === "en" ? "Open Original Image" : "Buka Gambar Asli"}
              </span>
            </a>
          ) : undefined
        }
      >
        {previewImageUrl && (
          <img
            src={previewImageUrl}
            alt="Lampiran Konsultasi"
            className="w-full max-h-[65vh] object-contain rounded-xl bg-slate-100 dark:bg-slate-900"
          />
        )}
      </ModalSheet>

      {/* --- MODAL 3: Contact / Profile Details Modal (ModalSheet) --- */}
      <ModalSheet
        open={showInfoModal && Boolean(selectedContact)}
        onClose={() => setShowInfoModal(false)}
        mobileVariant="sheet"
        maxWidthClass="sm:max-w-md"
        title={
          currentUser.role === "nakes"
            ? txt.nakesPatientProfileTitle
            : txt.profileDetailsTitle
        }
        footer={
          <button
            type="button"
            onClick={() => setShowInfoModal(false)}
            className={cn(
              "w-full min-h-11 text-white font-semibold rounded-xl text-sm transition-colors cursor-pointer",
              currentUser.role === "nakes"
                ? "bg-indigo-600 hover:bg-indigo-700"
                : "bg-[#1b4332] hover:bg-[#143527]",
            )}
          >
            {txt.closeInfo}
          </button>
        }
      >
        {selectedContact && (
          <div>
            <div className="flex flex-col items-center text-center mb-5">
              <img
                src={selectedContact.avatar}
                alt={selectedContact.name}
                className={cn(
                  "w-18 h-18 rounded-full object-cover border-2 shadow-sm mb-2.5",
                  currentUser.role === "nakes"
                    ? "border-indigo-600"
                    : "border-[#1b4332]",
                )}
              />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {selectedContact.name}
              </h3>
              <p
                className={cn(
                  "text-xs sm:text-sm font-semibold",
                  currentUser.role === "nakes"
                    ? "text-indigo-600 dark:text-indigo-400"
                    : "text-[#1b4332] dark:text-emerald-400",
                )}
              >
                {getTranslatedRole(selectedContact.role, language)}
              </p>
            </div>

            {currentUser.role === "nakes" ? (
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl flex items-start gap-2.5">
                  <Baby
                    className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">
                      {txt.nakesChildDataLabel}
                    </span>
                    <span>
                      {selectedContact.childrenNames || txt.nakesNoChildData}
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl flex items-start gap-2.5">
                  <ShieldCheck
                    className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">
                      {txt.nakesMentoringStatusLabel}
                    </span>
                    <span>
                      {selectedContact.isAssignedNakes
                        ? txt.nakesMentoringAssigned
                        : txt.nakesMentoringUnassigned}
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl flex items-start gap-2.5">
                  <MapPin
                    className="w-4 h-4 text-rose-500 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">
                      {txt.nakesDomicileLabel}
                    </span>
                    <span>
                      {selectedContact.facility || txt.nakesDomicileEmpty}
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">
                      {txt.nakesPresenceLabel}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block truncate">
                      {selectedContact.statusText ||
                        (selectedContact.online
                          ? language === "en"
                            ? "Online • Parent Active"
                            : "Online • Orang Tua Aktif"
                          : language === "en"
                            ? "Offline • Parent Inactive"
                            : "Offline • Orang Tua Tidak Aktif")}
                    </span>
                  </div>
                  <div className="shrink-0">
                    {selectedContact.online ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        <span
                          aria-hidden="true"
                          className="w-2 h-2 rounded-full bg-emerald-500"
                        />
                        Online
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                        <span
                          aria-hidden="true"
                          className="w-2 h-2 rounded-full bg-slate-400"
                        />
                        Offline
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl flex items-start gap-2.5">
                  <Award
                    className="w-4 h-4 text-[#1b4332] dark:text-emerald-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">
                      {txt.specialtyLabel}
                    </span>
                    <span>
                      {selectedContact.specialty ||
                        (language === "en"
                          ? "Child Growth, Nutrition & Stimulation"
                          : "Tumbuh Kembang, Nutrisi & Stimulasi Balita")}
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl flex items-start gap-2.5">
                  <ShieldCheck
                    className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">
                      {txt.sipLabel}
                    </span>
                    <span>
                      {selectedContact.sipNumber ||
                        (language === "en"
                          ? "SIP.440/1082/DS-A/2024 (Verified)"
                          : "SIP.440/1082/DS-A/2024 (Terverifikasi)")}
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl flex items-start gap-2.5">
                  <MapPin
                    className="w-4 h-4 text-rose-500 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">
                      {txt.facilityLabel}
                    </span>
                    <span>
                      {selectedContact.facility ||
                        (language === "en"
                          ? "UMS Hospital & Primary Community Health Center"
                          : "RS UMS & Puskesmas Pembina")}
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl flex items-start gap-2.5">
                  <Clock
                    className="w-4 h-4 text-indigo-500 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">
                      {txt.hoursLabel}
                    </span>
                    <span>
                      {selectedContact.activeHours ||
                        (language === "en"
                          ? "Monday - Friday, 08:00 - 15:00 WIB"
                          : "Senin - Jumat, 08:00 - 15:00 WIB")}
                    </span>
                  </div>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="font-bold text-slate-800 dark:text-slate-200 block text-xs">
                      {language === "en"
                        ? "Health Worker Status"
                        : "Status Layanan Nakes"}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 block truncate">
                      {selectedContact.statusText ||
                        (selectedContact.online
                          ? language === "en"
                            ? "Online • Ready for Consultation"
                            : "Online • Siap Melayani Konsultasi"
                          : language === "en"
                            ? "Offline • Outside Service Hours"
                            : "Offline • Di Luar Jam Pelayanan")}
                    </span>
                  </div>
                  <div className="shrink-0">
                    {selectedContact.online ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        <span
                          aria-hidden="true"
                          className="w-2 h-2 rounded-full bg-emerald-500"
                        />
                        Online
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                        <span
                          aria-hidden="true"
                          className="w-2 h-2 rounded-full bg-slate-400"
                        />
                        Offline
                      </span>
                    )}
                  </div>
                </div>
                {/* Shared SOAP Clinical Notes from Nakes (visible to parents) */}
                {sharedSoapNotes.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
                    <span className="font-bold text-slate-900 dark:text-white text-xs block">
                      {language === "en"
                        ? "Shared Clinical Summaries (SOAP)"
                        : "Ringkasan Catatan Klinis Nakes (SOAP)"}
                    </span>
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {sharedSoapNotes.slice(0, 5).map((note) => (
                        <div
                          key={note.id}
                          className="p-2.5 rounded-xl bg-[#F0FDFA] dark:bg-teal-950/40 border border-[#CCFBF1] dark:border-teal-800/70 text-xs space-y-1"
                        >
                          <p className="font-bold text-[#0F766E] dark:text-[#5EEAD4]">
                            {note.childName} • {note.nakesName}
                          </p>
                          <p className="text-slate-700 dark:text-slate-200">
                            <strong>A:</strong> {note.assessment}
                          </p>
                          <p className="text-slate-700 dark:text-slate-200">
                            <strong>P:</strong> {note.plan}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </ModalSheet>
    </div>
  );
}
