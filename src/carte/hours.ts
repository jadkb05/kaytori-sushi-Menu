/**
 * Statut « ouvert / fermé » de la carte NFC, à l'heure de Casablanca, quel que soit le fuseau du téléphone.
 * Fonctions pures : la semaine est lue dans SITE.hours au build (parseWeek), puis transmise à la page en JSON.
 */
export const TIME_ZONE = "Africa/Casablanca";

/**
 * Heure légale du Maroc, en minutes par rapport à UTC : UTC+0 toute l'année, Ramadan compris, depuis le 20/09/2026
 * (base IANA). Écrite ici car un téléphone pas à jour croit encore à UTC+1 et afficherait un statut décalé d'une heure.
 * tests/carte.test.tsx la compare à TIME_ZONE sur l'année à venir : un échec annonce un nouveau changement d'heure.
 */
export const CASABLANCA_UTC_OFFSET = 0;

/** Minutes depuis minuit ; `close` dépasse 1440 quand la fermeture tombe après minuit (12h–01h → 720, 1500). */
export type Range = { open: number; close: number };
/** Lundi (0) → dimanche (6) ; null : fermé. */
export type Week = (Range | null)[];
export type ExceptionalHours = {
  /** AAAA-MM-JJ, premier et dernier jour inclus. */
  from: string;
  to: string;
  /** Même écriture que SITE.hours (« 12h–23h ») ; null : fermé. */
  range: string | null;
  label: string;
};
export type Schedule = { week: Week; exceptions: { from: string; to: string; range: Range | null; label: string }[] };

const DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const DAY = 1440;

export function parseRange(text: string): Range {
  const m = text.match(/^(\d{1,2})h(\d{2})?\s*[–-]\s*(\d{1,2})h(\d{2})?$/);
  if (!m) throw new Error(`Horaire illisible : « ${text} » (attendu : 12h–23h)`);
  const open = Number(m[1]) * 60 + Number(m[2] ?? 0);
  const close = Number(m[3]) * 60 + Number(m[4] ?? 0);
  if (open >= DAY || close > DAY) throw new Error(`Horaire impossible : « ${text} »`);
  return { open, close: close <= open ? close + DAY : close };
}

/** Indices des jours d'une ligne « Lundi – Jeudi » ou « Lundi ». */
export function parseDays(text: string): number[] {
  const bounds = text.split(/\s*[–-]\s*/).map((d) => DAYS.indexOf(d.trim().toLowerCase()));
  const [first, last = first] = bounds;
  if (bounds.length > 2 || bounds.includes(-1) || last < first) throw new Error(`Jours illisibles : « ${text} »`);
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

export function parseWeek(rows: readonly { days: string; range: string }[]): Week {
  const week: (Range | null)[] = Array(7).fill(null);
  for (const row of rows) {
    for (const day of parseDays(row.days)) {
      if (week[day]) throw new Error(`Jour présent deux fois : ${DAYS[day]}`);
      week[day] = parseRange(row.range);
    }
  }
  return week;
}

export const buildSchedule = (rows: readonly { days: string; range: string }[], exceptions: readonly ExceptionalHours[]): Schedule => ({
  week: parseWeek(rows),
  exceptions: exceptions.map((e) => ({ ...e, range: e.range === null ? null : parseRange(e.range) })),
});

/** Date et minutes à Casablanca. */
function wallClock(at: Date): { date: string; minutes: number } {
  const iso = new Date(at.getTime() + CASABLANCA_UTC_OFFSET * 60_000).toISOString();
  return { date: iso.slice(0, 10), minutes: Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16)) };
}

const addDays = (date: string, n: number) => new Date(Date.parse(date) + n * 86_400_000).toISOString().slice(0, 10);
/** Lundi = 0. */
export const weekdayOf = (date: string) => (new Date(date).getUTCDay() + 6) % 7;
const exceptionOn = (s: Schedule, date: string) => s.exceptions.find((e) => date >= e.from && date <= e.to);
const rangeOn = (s: Schedule, date: string) => {
  const e = exceptionOn(s, date);
  return e ? e.range : s.week[weekdayOf(date)];
};

export function formatTime(minutes: number): string {
  const m = minutes % DAY;
  if (m === 0) return "minuit";
  return `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, "0") : ""}`;
}

export type Status = {
  open: boolean;
  /** « Ouvert » / « Fermé ». */
  state: string;
  /** « jusqu’à 23h », « ouvre demain à 12h » ; vide si aucune ouverture connue. */
  detail: string;
  /** Jour de la semaine en cours (lundi = 0) ; après minuit, celui du service qui continue. */
  weekday: number;
  /** Libellé de l'horaire exceptionnel du jour. */
  exception: string | null;
};

export function statusAt(schedule: Schedule, at: Date): Status {
  const { date, minutes } = wallClock(at);
  // Service de la veille qui se poursuit après minuit, puis celui du jour.
  for (const [day, now] of [[addDays(date, -1), minutes + DAY], [date, minutes]] as const) {
    const r = rangeOn(schedule, day);
    if (r && now >= r.open && now < r.close) {
      return { open: true, state: "Ouvert", detail: `jusqu’à ${formatTime(r.close)}`, weekday: weekdayOf(day), exception: exceptionOn(schedule, day)?.label ?? null };
    }
  }
  const closed = { open: false, state: "Fermé", weekday: weekdayOf(date), exception: exceptionOn(schedule, date)?.label ?? null };
  for (let i = 0; i <= 60; i++) {
    const day = addDays(date, i);
    const r = rangeOn(schedule, day);
    if (!r || (i === 0 && minutes >= r.open)) continue;
    const when = i === 0 ? "" : i === 1 ? "demain " : i < 7 ? `${DAYS[weekdayOf(day)]} `
      : `le ${new Date(day).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" }).replace(/^1 /, "1er ")} `;
    return { ...closed, detail: `ouvre ${when}à ${formatTime(r.open)}` };
  }
  return { ...closed, detail: "" };
}
