export const DEFAULT_SETTINGS = Object.freeze({
  annualSalary: 501500,
  annualHours: 1950,
  eveningPercent: 40,
  weekendPercent: 23,
  weekendMinimum: 73,
  unpaidBreak: 0,
  breakAfterHours: 5.5,
  pensionPercent: 2,
  taxPercent: 30,
  holidayPayPercent: 12,
  defaultYear: new Date().getFullYear(),
});

const STORAGE_KEY = "vaktlonn.v1";
const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, aug: 8,
  sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12,
};
const MONTH_NAMES = [
  "januar", "februar", "mars", "april", "mai", "juni",
  "juli", "august", "september", "oktober", "november", "desember",
];
const WEEKDAYS = ["man", "tir", "ons", "tor", "fre", "lør", "søn"];
const TIME_PATTERN = /\b([01]?\d|2[0-4])[:.]([0-5]\d)\s*(?:-|–|—|til|to|>)\s*([01]?\d|2[0-4])[:.]([0-5]\d)\b/gi;
const ISO_DATE_PATTERN = /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g;
const NUM_DATE_PATTERN = /\b(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?\b(?![:.]\d)/g;
const TEXT_DATE_PATTERN = /\b(\d{1,2})\.?\s*(jan|feb|mar|apr|mai|may|jun|jul|aug|sep|okt|oct|nov|des|dec)[a-zæøå]*\.?(?:\s+(20\d\d))?/gi;

function dayNumber(year, month, day) {
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

function dateParts(day) {
  const date = new Date(day * 86_400_000);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

function validDate(year, month, day) {
  const check = new Date(Date.UTC(year, month - 1, day));
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
}

function normalizedYear(value, defaultYear) {
  if (!value) return defaultYear;
  const year = Number(value);
  return year < 100 ? year + 2000 : year;
}

export function parseDateFromLine(line, defaultYear) {
  const withoutTimes = line.replace(TIME_PATTERN, " ");
  ISO_DATE_PATTERN.lastIndex = 0;
  for (const match of withoutTimes.matchAll(ISO_DATE_PATTERN)) {
    const [, year, month, day] = match;
    if (validDate(Number(year), Number(month), Number(day))) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  TEXT_DATE_PATTERN.lastIndex = 0;
  for (const match of withoutTimes.matchAll(TEXT_DATE_PATTERN)) {
    const [, day, monthText, yearText] = match;
    const month = MONTHS[monthText.toLowerCase().slice(0, 3)];
    const year = normalizedYear(yearText, defaultYear);
    if (validDate(year, month, Number(day))) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }

  NUM_DATE_PATTERN.lastIndex = 0;
  for (const match of withoutTimes.matchAll(NUM_DATE_PATTERN)) {
    const [, day, month, yearText] = match;
    const year = normalizedYear(yearText, defaultYear);
    if (validDate(year, Number(month), Number(day))) {
      return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }
  }
  return null;
}

function parseClock(hourText, minuteText) {
  const hour = Number(hourText);
  const minute = Number(minuteText);
  if (hour === 24 && minute === 0) return 1440;
  return hour < 24 ? hour * 60 + minute : null;
}

export function parseShifts(text, defaultYear = DEFAULT_SETTINGS.defaultYear) {
  const shifts = [];
  let latestDate = null;
  for (const line of text.split(/\r?\n/)) {
    const foundDate = parseDateFromLine(line, defaultYear);
    if (foundDate) latestDate = foundDate;
    TIME_PATTERN.lastIndex = 0;
    for (const match of line.matchAll(TIME_PATTERN)) {
      if (!latestDate) continue;
      const startMinute = parseClock(match[1], match[2]);
      const endMinute = parseClock(match[3], match[4]);
      if (startMinute === null || endMinute === null) continue;
      const start = startMinute === 1440 ? 0 : startMinute;
      let end = endMinute;
      if (end <= start) end += 1440;
      const overtime = /\b(overtid|OT)\b/i.test(line);
      shifts.push({ date: latestDate, start: formatClock(start), end: formatClock(end % 1440), overtime });
      if (end === 1440 && endMinute === 1440) {
        shifts[shifts.length - 1].end = "24:00";
      }
    }
  }
  return deduplicateShifts(shifts);
}

function formatClock(totalMinutes) {
  const hour = Math.floor(totalMinutes / 60) % 24;
  const minute = totalMinutes % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function deduplicateShifts(shifts) {
  const unique = new Map();
  for (const shift of shifts) {
    const key = `${shift.date}|${shift.start}|${shift.end}`;
    const prior = unique.get(key);
    unique.set(key, { ...shift, overtime: Boolean(shift.overtime || prior?.overtime) });
  }
  return [...unique.values()].sort((a, b) =>
    `${a.date} ${a.start}`.localeCompare(`${b.date} ${b.start}`));
}

function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return dayNumber(year, month, day);
}

function publicHolidays(year) {
  const easter = easterSunday(year);
  return new Set([
    dayNumber(year, 1, 1), easter - 3, easter - 2, easter, easter + 1,
    dayNumber(year, 5, 1), dayNumber(year, 5, 17), easter + 39,
    easter + 49, easter + 50, dayNumber(year, 12, 25), dayNumber(year, 12, 26),
  ]);
}

function holidayWindows(year) {
  const easter = easterSunday(year);
  return [
    [dayNumber(year, 12, 24) * 1440 + 720, dayNumber(year, 12, 27) * 1440],
    [dayNumber(year, 12, 31) * 1440 + 720, dayNumber(year + 1, 1, 2) * 1440],
    [dayNumber(year, 1, 1) * 1440, dayNumber(year, 1, 2) * 1440],
    [(easter - 3) * 1440, (easter + 2) * 1440],
    [dayNumber(year, 5, 1) * 1440, dayNumber(year, 5, 2) * 1440],
    [dayNumber(year, 5, 17) * 1440, dayNumber(year, 5, 18) * 1440],
    [(easter + 39) * 1440, (easter + 40) * 1440],
    [(easter + 48) * 1440 + 720, (easter + 51) * 1440],
  ];
}

function isHolidayPeriod(absoluteMinute, windows) {
  return windows.some(([start, end]) => absoluteMinute >= start && absoluteMinute < end);
}

function round2(number) {
  return Math.round((number + Number.EPSILON) * 100) / 100;
}

export function calculateShift(shift, settings = DEFAULT_SETTINGS) {
  const [year, month, day] = shift.date.split("-").map(Number);
  const [startHour, startMinute] = shift.start.split(":").map(Number);
  const [endHour, endMinute] = shift.end.split(":").map(Number);
  let start = dayNumber(year, month, day) * 1440 + startHour * 60 + startMinute;
  let end = dayNumber(year, month, day) * 1440 + endHour * 60 + endMinute;
  if (end <= start) end += 1440;

  const duration = end - start;
  const pause = duration / 60 >= settings.breakAfterHours ? Number(settings.unpaidBreak) || 0 : 0;
  const paidMinutes = Math.max(0, duration - pause);
  const hourlyRate = Number(settings.annualSalary) / Number(settings.annualHours);
  const eveningRate = Math.max(hourlyRate * Number(settings.eveningPercent) / 100, 0);
  const weekendRate = Math.max(
    hourlyRate * Number(settings.weekendPercent) / 100,
    Number(settings.weekendMinimum),
  );
  const counters = { hours: 0, ordinary: 0, evening: 0, weekend: 0, holiday: 0, overtime50: 0, overtime100: 0 };
  const yearWindows = [
    ...holidayWindows(year - 1), ...holidayWindows(year), ...holidayWindows(year + 1),
  ];
  const publicDays = new Set([...publicHolidays(year), ...publicHolidays(year + 1)]);

  for (let i = 0; i < paidMinutes; i += 1) {
    const absoluteMinute = start + i;
    const currentDay = Math.floor(absoluteMinute / 1440);
    const minuteOfDay = absoluteMinute % 1440;
    const weekday = new Date(currentDay * 86_400_000).getUTCDay();
    const holiday = isHolidayPeriod(absoluteMinute, yearWindows);
    const hours = 1 / 60;
    counters.hours += hours;

    if (shift.overtime) {
      const isHundredPercent = minuteOfDay >= 1200 || minuteOfDay < 420
        || weekday === 0 || publicDays.has(currentDay) || holiday;
      counters[isHundredPercent ? "overtime100" : "overtime50"] += hours;
      continue;
    }

    counters.ordinary += hours;
    if (minuteOfDay >= 1020 || minuteOfDay < 360) counters.evening += hours;
    if (weekday === 0 || weekday === 6) counters.weekend += hours;
    if (holiday) counters.holiday += hours;
  }

  const amounts = {
    basePay: counters.ordinary * hourlyRate,
    eveningPay: counters.evening * eveningRate,
    weekendPay: counters.weekend * weekendRate,
    holidayPay: counters.holiday * hourlyRate * 4 / 3,
    overtimePay: counters.overtime50 * hourlyRate * 1.5 + counters.overtime100 * hourlyRate * 2,
  };
  return {
    ...Object.fromEntries(Object.entries(counters).map(([key, value]) => [key, round2(value)])),
    ...Object.fromEntries(Object.entries(amounts).map(([key, value]) => [key, round2(value)])),
    gross: round2(Object.values(amounts).reduce((total, amount) => total + amount, 0)),
  };
}

export function summarizeByMonth(shifts, settings = DEFAULT_SETTINGS) {
  const months = new Map();
  for (const shift of deduplicateShifts(shifts)) {
    const month = shift.date.slice(0, 7);
    const summary = months.get(month) ?? {
      hours: 0, basePay: 0, eveningPay: 0, weekendPay: 0, holidayPay: 0, overtimePay: 0, gross: 0,
    };
    const calculated = calculateShift(shift, settings);
    for (const key of Object.keys(summary)) summary[key] += calculated[key];
    months.set(month, summary);
  }

  return [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, values]) => {
    const pension = Math.round(values.gross * Number(settings.pensionPercent) / 100);
    const tax = Math.round((values.gross - pension) * Number(settings.taxPercent) / 100);
    return {
      month,
      ...Object.fromEntries(Object.entries(values).map(([key, value]) => [key, round2(value)])),
      pension: -pension,
      tax: -tax,
      netEstimate: round2(values.gross - pension - tax),
      accruedHolidayPay: Math.round(values.gross * Number(settings.holidayPayPercent) / 100),
    };
  });
}

function formatMoney(value) {
  return new Intl.NumberFormat("nb-NO", {
    style: "currency", currency: "NOK", maximumFractionDigits: 0,
  }).format(value);
}

function formatHours(value) {
  return new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 2 }).format(value);
}

function monthLabel(month) {
  const [year, monthNumber] = month.split("-").map(Number);
  return `${MONTH_NAMES[monthNumber - 1]} ${year}`;
}

function loadSavedData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    const shifts = Array.isArray(saved.shifts) ? saved.shifts : [];
    return {
      shifts: shifts.filter((shift) =>
        shift && /^\d{4}-\d{2}-\d{2}$/.test(shift.date)
        && /^\d{2}:\d{2}$/.test(shift.start) && /^\d{2}:\d{2}$/.test(shift.end)),
      settings: { ...DEFAULT_SETTINGS, ...(saved.settings || {}) },
    };
  } catch {
    return { shifts: [], settings: { ...DEFAULT_SETTINGS } };
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ shifts, settings }));
}

let shifts = [];
let settings = { ...DEFAULT_SETTINGS };

function makeLabel(text, input, className = "") {
  const label = document.createElement("label");
  if (className) label.className = className;
  const span = document.createElement("span");
  span.textContent = text;
  label.append(span, input);
  return label;
}

function renderShifts() {
  const list = document.querySelector("#shift-list");
  const empty = document.querySelector("#empty-shifts");
  const count = document.querySelector("#shift-count");
  const clearButton = document.querySelector("#clear-shifts");
  list.replaceChildren();
  empty.hidden = shifts.length > 0;
  clearButton.hidden = shifts.length === 0;
  count.textContent = `${shifts.length} ${shifts.length === 1 ? "vakt" : "vakter"}`;

  shifts.forEach((shift, index) => {
    const card = document.createElement("div");
    card.className = "shift-card";
    card.dataset.index = String(index);

    const dateInput = document.createElement("input");
    dateInput.type = "date";
    dateInput.value = shift.date;
    dateInput.dataset.field = "date";
    card.append(makeLabel("Dato", dateInput, "shift-date"));

    for (const [field, labelText] of [["start", "Fra"], ["end", "Til"]]) {
      const input = document.createElement("input");
      input.type = "time";
      input.value = shift[field];
      input.dataset.field = field;
      card.append(makeLabel(labelText, input));
    }

    const overtimeInput = document.createElement("input");
    overtimeInput.type = "checkbox";
    overtimeInput.checked = Boolean(shift.overtime);
    overtimeInput.dataset.field = "overtime";
    const overtimeLabel = document.createElement("label");
    overtimeLabel.className = "shift-overtime";
    overtimeLabel.append(overtimeInput, document.createTextNode("Overtid"));
    card.append(overtimeLabel);

    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "delete-shift";
    removeButton.dataset.remove = "true";
    removeButton.textContent = "Fjern";
    removeButton.setAttribute("aria-label", `Fjern vakt ${index + 1}`);
    card.append(removeButton);
    list.append(card);
  });
  renderResults();
}

function appendLine(container, label, amount, className = "") {
  const line = document.createElement("div");
  line.className = `pay-line ${className}`.trim();
  const title = document.createElement("span");
  title.textContent = label;
  const value = document.createElement("strong");
  value.textContent = amount;
  line.append(title, value);
  container.append(line);
}

function renderResults() {
  const results = document.querySelector("#monthly-results");
  results.replaceChildren();
  const summaries = summarizeByMonth(shifts, settings);
  if (summaries.length === 0) {
    const empty = document.createElement("div");
    empty.className = "result-empty";
    empty.textContent = "Legg til vakter for å se lønnsanslaget.";
    results.append(empty);
    return;
  }

  for (const summary of summaries) {
    const card = document.createElement("article");
    card.className = "month-card";
    const head = document.createElement("div");
    head.className = "month-head";
    const name = document.createElement("h3");
    name.className = "month-name";
    name.textContent = monthLabel(summary.month);
    const hours = document.createElement("span");
    hours.className = "month-hours";
    hours.textContent = `${formatHours(summary.hours)} timer`;
    head.append(name, hours);

    const lines = document.createElement("div");
    lines.className = "month-lines";
    appendLine(lines, "Grunnlønn", formatMoney(summary.basePay));
    appendLine(lines, "Kveld/natt-tillegg", formatMoney(summary.eveningPay));
    appendLine(lines, "Helgetillegg", formatMoney(summary.weekendPay));
    appendLine(lines, "Høytidstillegg", formatMoney(summary.holidayPay));
    appendLine(lines, "Overtid", formatMoney(summary.overtimePay));
    appendLine(lines, "Brutto", formatMoney(summary.gross), "pay-total");
    const net = document.createElement("div");
    net.className = "net-total";
    net.append(document.createTextNode("Anslått utbetalt "));
    const netAmount = document.createElement("strong");
    netAmount.textContent = formatMoney(summary.netEstimate);
    net.append(netAmount);
    net.append(document.createElement("br"), document.createTextNode(
      `Trekk: ${formatMoney(summary.pension + summary.tax)} · Feriepenger opptjent: ${formatMoney(summary.accruedHolidayPay)}`,
    ));
    card.append(head, lines, net);
    results.append(card);
  }
}

function setStatus(message, isError = false) {
  const status = document.querySelector("#ocr-status");
  status.textContent = message;
  status.dataset.error = String(isError);
}

function syncSettingsInputs() {
  document.querySelectorAll("[data-setting]").forEach((input) => {
    input.value = settings[input.dataset.setting];
  });
}

async function readImages(files) {
  if (!window.Tesseract) {
    setStatus("Tekstgjenkjenningen kunne ikke lastes. Kontroller internettforbindelsen og prøv igjen.", true);
    return;
  }
  let added = 0;
  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    if (!file.type.startsWith("image/")) continue;
    setStatus(`Leser bilde ${index + 1} av ${files.length}: ${file.name} …`);
    try {
      const result = await window.Tesseract.recognize(file, "nor+eng", {
        logger: (progress) => {
          if (progress.status === "recognizing text" && Number.isFinite(progress.progress)) {
            setStatus(`Leser bilde ${index + 1} av ${files.length}: ${Math.round(progress.progress * 100)} %`);
          }
        },
      });
      const parsed = parseShifts(result.data.text, settings.defaultYear);
      shifts = deduplicateShifts([...shifts, ...parsed]);
      added += parsed.length;
      saveData();
      renderShifts();
    } catch (error) {
      console.error("OCR-feil", error);
      setStatus(`Klarte ikke å lese ${file.name}. Prøv et tydeligere bilde eller legg inn vakten manuelt.`, true);
    }
  }
  if (added > 0) {
    setStatus(`Ferdig. Fant ${added} vakt${added === 1 ? "" : "er"}. Kontroller at dato og tider stemmer.`);
  } else {
    setStatus("Fant ingen vakter i bildene. Prøv et skarpere bilde eller legg inn vakten manuelt.", true);
  }
}

function initialize() {
  const saved = loadSavedData();
  shifts = deduplicateShifts(saved.shifts);
  settings = saved.settings;
  syncSettingsInputs();
  renderShifts();

  document.querySelector("#image-files").addEventListener("change", async (event) => {
    const files = [...event.currentTarget.files];
    if (files.length) await readImages(files);
    event.currentTarget.value = "";
  });

  document.querySelector("#manual-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const shift = {
      date: String(form.get("date")),
      start: String(form.get("start")),
      end: String(form.get("end")),
      overtime: form.has("overtime"),
    };
    shifts = deduplicateShifts([...shifts, shift]);
    saveData();
    renderShifts();
    event.currentTarget.reset();
  });

  document.querySelector("#shift-list").addEventListener("change", (event) => {
    const input = event.target.closest("[data-field]");
    if (!input) return;
    const card = input.closest(".shift-card");
    const shift = shifts[Number(card.dataset.index)];
    shift[input.dataset.field] = input.dataset.field === "overtime" ? input.checked : input.value;
    shifts = deduplicateShifts(shifts);
    saveData();
    renderShifts();
  });

  document.querySelector("#shift-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove]");
    if (!button) return;
    const card = button.closest(".shift-card");
    shifts.splice(Number(card.dataset.index), 1);
    saveData();
    renderShifts();
  });

  document.querySelector("#clear-shifts").addEventListener("click", () => {
    if (!window.confirm("Slette alle registrerte vakter fra denne enheten?")) return;
    shifts = [];
    saveData();
    renderShifts();
  });

  document.querySelectorAll("[data-setting]").forEach((input) => {
    input.addEventListener("change", () => {
      const value = input.type === "number" ? Number(input.value) : input.value;
      if (!Number.isFinite(value) || value < 0) {
        syncSettingsInputs();
        return;
      }
      settings[input.dataset.setting] = value;
      saveData();
      renderResults();
    });
  });

  let installPrompt;
  const installButton = document.querySelector("#install-button");
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    installPrompt = event;
    installButton.hidden = false;
  });
  installButton.addEventListener("click", async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    installPrompt = null;
    installButton.hidden = true;
  });
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", initialize);
}
