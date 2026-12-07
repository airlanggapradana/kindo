import { addDays, addMonths, format } from 'date-fns';
import { EDUKASI_CATEGORIES } from '../data/edukasiData';
import { QUESTIONS_DATA } from '../data/questions';
import type {
  ChildProfile,
  ChildTask,
  ChildTaskCategory,
  DevelopmentCategory,
  QuestionnaireResult,
} from '../types';

const DOMAIN_TO_TASK_CATEGORY: Record<DevelopmentCategory, ChildTaskCategory> = {
  'Gerak Kasar': 'gerak_kasar',
  'Gerak Halus': 'gerak_halus',
  'Bicara dan Bahasa': 'bicara_bahasa',
  'Sosialisasi dan Kemandirian': 'kemandirian',
};

export function todayIsoDate(now = new Date()): string {
  return format(now, 'yyyy-MM-dd');
}

export function isCompletedToday(task: ChildTask, today = todayIsoDate()): boolean {
  if (task.frequency === 'harian') {
    return Boolean(task.completedDates?.includes(today));
  }
  return Boolean(task.completed);
}

export function computeDailyStreak(completedDates: string[] = [], now = new Date()): number {
  if (completedDates.length === 0) return 0;
  const set = new Set(completedDates);
  let streak = 0;
  let cursor = now;
  // If not yet checked today, allow streak counting from yesterday
  if (!set.has(format(cursor, 'yyyy-MM-dd'))) {
    cursor = addDays(cursor, -1);
  }
  while (set.has(format(cursor, 'yyyy-MM-dd'))) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/**
 * Generates deterministic recommended stimulation and schedule tasks for a child
 * based on their latest KPSP screening result and growth monitoring schedule.
 */
export function generateRecommendedTasks(
  userId: string,
  profile: ChildProfile,
  latestResult: QuestionnaireResult | null,
  now = new Date(),
): ChildTask[] {
  const profileId = profile.id || 'default';
  const tasks: ChildTask[] = [];

  if (!latestResult) {
    tasks.push({
      id: `auto_${profileId}_first_kpsp`,
      userId,
      profileId,
      title: `Lakukan skrining KPSP pertama untuk ${profile.name}`,
      titleEn: `Complete the first KPSP screening for ${profile.name}`,
      description: 'Isi 10 pertanyaan perkembangan sesuai usia anak agar KINDO dapat menyusun rencana stimulasi yang tepat.',
      descriptionEn: 'Answer 10 age-appropriate developmental questions so KINDO can tailor your child’s stimulation plan.',
      category: 'skrining',
      frequency: 'sekali',
      source: 'auto_schedule',
      completed: false,
      dueDate: format(now, 'yyyy-MM-dd'),
    });

    const baselineActs = EDUKASI_CATEGORIES.sesuai.recommendedActivities.slice(0, 3);
    baselineActs.forEach((act) => {
      tasks.push({
        id: `auto_${profileId}_${act.id}`,
        userId,
        profileId,
        title: act.title,
        titleEn: act.titleEn,
        description: `${act.description} (${act.frequency})`,
        descriptionEn: `${act.descriptionEn} (${act.frequencyEn})`,
        category: act.aspect,
        frequency: 'harian',
        source: 'auto_kpsp',
        completed: false,
        completedDates: [],
      });
    });
  } else {
    const status: 'sesuai' | 'meragukan' | 'penyimpangan' =
      latestResult.totalScore >= 9
        ? 'sesuai'
        : latestResult.totalScore >= 7
          ? 'meragukan'
          : 'penyimpangan';

    const questions = QUESTIONS_DATA[latestResult.ageCategory] || [];
    const weakCategories = new Set<ChildTaskCategory>();
    for (const q of questions) {
      if (latestResult.answers?.[q.id] === 0) {
        const mapped = DOMAIN_TO_TASK_CATEGORY[q.kategori];
        if (mapped) weakCategories.add(mapped);
      }
    }

    const catContent = EDUKASI_CATEGORIES[status];
    const prioritized = [
      ...catContent.recommendedActivities.filter((a) => weakCategories.has(a.aspect)),
      ...catContent.recommendedActivities.filter((a) => !weakCategories.has(a.aspect)),
    ].slice(0, 4);

    prioritized.forEach((act) => {
      tasks.push({
        id: `auto_${profileId}_${act.id}`,
        userId,
        profileId,
        title: act.title,
        titleEn: act.titleEn,
        description: `${act.description} (${act.frequency})`,
        descriptionEn: `${act.descriptionEn} (${act.frequencyEn})`,
        category: act.aspect,
        frequency: 'harian',
        source: 'auto_kpsp',
        completed: false,
        completedDates: [],
      });
    });

    const resultDate = new Date(latestResult.createdAt || now);
    if (status === 'penyimpangan') {
      tasks.unshift({
        id: `auto_${profileId}_consult_priority`,
        userId,
        profileId,
        title: 'Konsultasi prioritas dengan Nakes / Puskesmas',
        titleEn: 'Priority consultation with Health Worker / Puskesmas',
        description: `Skor KPSP terakhir ${latestResult.totalScore}/10 (Penyimpangan). Segera diskusikan hasil skrining bersama Nakes pendamping atau faskes terdekat.`,
        descriptionEn: `Latest KPSP score was ${latestResult.totalScore}/10 (Possible Deviation). Please discuss the result with your assigned health worker or nearest clinic.`,
        category: 'skrining',
        frequency: 'sekali',
        source: 'auto_schedule',
        completed: false,
        dueDate: format(addDays(resultDate, 3), 'yyyy-MM-dd'),
      });
    } else if (status === 'meragukan') {
      tasks.unshift({
        id: `auto_${profileId}_rescreen_2w`,
        userId,
        profileId,
        title: 'Jadwalkan skrining ulang KPSP (2 minggu)',
        titleEn: 'Schedule KPSP re-screening (in 2 weeks)',
        description: `Skor KPSP terakhir ${latestResult.totalScore}/10 (Meragukan). Lakukan stimulasi rutin harian lalu evaluasi ulang setelah 14 hari.`,
        descriptionEn: `Latest KPSP score was ${latestResult.totalScore}/10 (Borderline). Practice daily stimulation and re-screen after 14 days.`,
        category: 'skrining',
        frequency: 'sekali',
        source: 'auto_schedule',
        completed: false,
        dueDate: format(addDays(resultDate, 14), 'yyyy-MM-dd'),
      });
    } else {
      tasks.push({
        id: `auto_${profileId}_next_kpsp_3m`,
        userId,
        profileId,
        title: 'Persiapan skrining KPSP berkala berikutnya (3 bulan)',
        titleEn: 'Next routine KPSP screening (in 3 months)',
        description: 'Lanjutkan pemantauan berkala setiap 3 bulan sesuai standar Kemenkes RI.',
        descriptionEn: 'Continue routine developmental screening every 3 months per Kemenkes RI standards.',
        category: 'skrining',
        frequency: 'sekali',
        source: 'auto_schedule',
        completed: false,
        dueDate: format(addMonths(resultDate, 3), 'yyyy-MM-dd'),
      });
    }
  }

  tasks.push({
    id: `auto_${profileId}_monthly_growth`,
    userId,
    profileId,
    title: 'Catat pengukuran BB, TB, & Lingkar Kepala bulanan',
    titleEn: 'Log monthly weight, height, & head circumference',
    description: 'Perbarui data antropometri anak setelah penimbangan di Posyandu atau rumah agar kurva WHO selalu terkini.',
    descriptionEn: 'Update anthropometric measurements after Posyandu or home checkups to keep the WHO chart up to date.',
    category: 'antropometri',
    frequency: 'mingguan',
    source: 'auto_schedule',
    completed: false,
    completedDates: [],
  });

  return tasks;
}
