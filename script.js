const CLASSES = [
  "Ranger",
  "Sorceress",
  "Witch",
  "Monk",
  "Warrior",
  "Mercenary",
  "Huntress",
  "Druid",
];

// Planned-but-not-currently-playable classes can be added here later:
// "Duelist", "Marauder", "Shadow", "Templar"

const SAVE_KEY = "poe2ClassWheelSaveV3";
const OLD_HISTORY_KEY = "poe2ClassWheelHistory";
const LAST_WINNER_WEIGHT = 0.25;
const NORMAL_WEIGHT = 1;

const PRESETS = {
  fair: {
    label: "Fair Wheel",
    description: "Last winner is reduced. Every other class stays equal.",
  },
  chaos: {
    label: "Chaos Mode",
    description: "Every class has exactly the same chance every spin.",
  },
  noRepeat: {
    label: "No Repeat",
    description: "The previous winner is blocked for one spin.",
  },
  punishment: {
    label: "Punishment",
    description: "Early RIPs make that same class more likely to be chosen again.",
  },
  mercy: {
    label: "Mercy",
    description: "Classes with more RIPs get lower odds for a while.",
  },
};

const DEATH_CAUSES = [
  "",
  "Boss",
  "One-shot",
  "Lag",
  "Bad positioning",
  "Greed",
  "Unknown",
  "Other",
];

const BACKUP_REMINDER_RUNS = 10;

const canvas = document.querySelector("#wheel");
const ctx = canvas.getContext("2d", { alpha: false });
const wheelWrap = document.querySelector("#wheelWrap");
const spinBtn = document.querySelector("#spinBtn");
const soundBtn = document.querySelector("#soundBtn");
const compactBtn = document.querySelector("#compactBtn");
const winnerText = document.querySelector("#winnerText");
const oddsText = document.querySelector("#oddsText");
const presetGrid = document.querySelector("#presetGrid");
const currentPresetPill = document.querySelector("#currentPresetPill");
const classToggleGrid = document.querySelector("#classToggleGrid");
const classPoolSummary = document.querySelector("#classPoolSummary");
const chanceBars = document.querySelector("#chanceBars");
const fairnessSummary = document.querySelector("#fairnessSummary");
const currentRunBody = document.querySelector("#currentRunBody");
const currentRunPill = document.querySelector("#currentRunPill");
const historyList = document.querySelector("#historyList");
const historyCount = document.querySelector("#historyCount");
const emptyHistory = document.querySelector("#emptyHistory");
const graveyardList = document.querySelector("#graveyardList");
const graveyardCount = document.querySelector("#graveyardCount");
const emptyGraveyard = document.querySelector("#emptyGraveyard");
const statsGrid = document.querySelector("#statsGrid");
const statsUpdated = document.querySelector("#statsUpdated");
const lastFiveList = document.querySelector("#lastFiveList");
const exportBtn = document.querySelector("#exportBtn");
const importForm = document.querySelector("#importForm");
const importFile = document.querySelector("#importFile");
const resetBtn = document.querySelector("#resetBtn");
const saveStatusPill = document.querySelector("#saveStatusPill");
const backupStatus = document.querySelector("#backupStatus");
const backupReminder = document.querySelector("#backupReminder");

const CLASS_THEMES = {
  Ranger: {
    primary: "#39a95c",
    secondary: "#124c2d",
    accent: "#b6f2a2",
    shadow: "rgba(57, 169, 92, 0.42)",
  },
  Sorceress: {
    primary: "#3f7df5",
    secondary: "#15235f",
    accent: "#cce6ff",
    shadow: "rgba(63, 125, 245, 0.42)",
  },
  Witch: {
    primary: "#8c46d9",
    secondary: "#2a134b",
    accent: "#e4c6ff",
    shadow: "rgba(140, 70, 217, 0.42)",
  },
  Monk: {
    primary: "#34b9a4",
    secondary: "#183d63",
    accent: "#cffff5",
    shadow: "rgba(52, 185, 164, 0.42)",
  },
  Warrior: {
    primary: "#bf3b2c",
    secondary: "#5e130e",
    accent: "#ffd0c0",
    shadow: "rgba(191, 59, 44, 0.42)",
  },
  Mercenary: {
    primary: "#c77d25",
    secondary: "#55412e",
    accent: "#ffe0a3",
    shadow: "rgba(199, 125, 37, 0.42)",
  },
  Huntress: {
    primary: "#86bd37",
    secondary: "#284f22",
    accent: "#edffc1",
    shadow: "rgba(134, 189, 55, 0.42)",
  },
  Druid: {
    primary: "#6f7f37",
    secondary: "#55331f",
    accent: "#f0d291",
    shadow: "rgba(111, 127, 55, 0.42)",
  },
};

const CLASS_MARKS = {
  Ranger: "RA",
  Sorceress: "SO",
  Witch: "WI",
  Monk: "MO",
  Warrior: "WA",
  Mercenary: "ME",
  Huntress: "HU",
  Druid: "DR",
};

function getClassTheme(className) {
  return CLASS_THEMES[className] || {
    primary: "#d7a94b",
    secondary: "#5d1515",
    accent: "#f2d37a",
    shadow: "rgba(242, 211, 122, 0.35)",
  };
}

function applyClassAccent(className) {
  const theme = getClassTheme(className);
  wheelWrap.style.setProperty("--winner-primary", theme.primary);
  wheelWrap.style.setProperty("--winner-accent", theme.accent);
  wheelWrap.style.setProperty("--wheel-glow", theme.shadow);
  document.documentElement.style.setProperty("--winner-primary", theme.primary);
  document.documentElement.style.setProperty("--winner-accent", theme.accent);
  document.documentElement.style.setProperty("--wheel-glow", theme.shadow);
  winnerText.style.color = theme.accent;
}

let currentRotation = 0;
let isSpinning = false;
let saveTimer = null;
let deferredRenderTimer = null;
let audioContext = null;
let state = loadSave();

function createId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function nowIso() {
  return new Date().toISOString();
}

function getDefaultSave() {
  const createdAt = nowIso();

  return {
    app: "poe2-class-wheel",
    version: 1,
    createdAt,
    updatedAt: createdAt,
    settings: {
      preset: "fair",
      soundEnabled: false,
      compactMode: false,
      lastExportRunCount: 0,
      collapsedPanels: {},
      enabledClasses: [...CLASSES],
    },
    currentRunId: "",
    history: [],
  };
}

function normalizeText(value) {
  return value === undefined || value === null ? "" : String(value);
}

function normalizeClassName(value) {
  const text = normalizeText(value).trim();
  const match = CLASSES.find((className) => className.toLowerCase() === text.toLowerCase());
  return match || text || "Unknown";
}

function normalizeEnabledClasses(value) {
  if (!Array.isArray(value)) return [...CLASSES];

  const cleaned = value
    .map(normalizeClassName)
    .filter((className, index, array) => CLASSES.includes(className) && array.indexOf(className) === index);

  return cleaned.length ? cleaned : [...CLASSES];
}

function normalizeLevel(value) {
  if (value === undefined || value === null || value === "") return "";
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  return String(Math.max(1, Math.min(100, Math.round(number))));
}

function parseLevel(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : null;
}

function normalizeHistoryEntry(entry = {}) {
  const wonAt = entry.wonAt || entry.date || entry.importedAt || nowIso();
  const isDead = Boolean(entry.isDead || entry.dead || entry.status === "rip");

  return {
    id: normalizeText(entry.id).trim() || createId(),
    className: normalizeClassName(entry.className || entry.class || entry.characterClass),
    wonAt,
    updatedAt: entry.updatedAt || wonAt,
    level: normalizeLevel(entry.level),
    comment: normalizeText(entry.comment || entry.notes).trim(),
    isDead,
    deathAt: isDead ? (entry.deathAt || entry.ripAt || entry.diedAt || wonAt) : "",
    deathCause: normalizeText(entry.deathCause || entry.causeOfDeath || entry.cause).trim(),
    finishedAt: normalizeText(entry.finishedAt || entry.survivedAt).trim(),
  };
}

function normalizeSave(candidate) {
  const base = getDefaultSave();
  const source = candidate && typeof candidate === "object" ? candidate : {};
  const settings = source.settings && typeof source.settings === "object" ? source.settings : {};
  const preset = PRESETS[settings.preset] ? settings.preset : "fair";

  const history = Array.isArray(source.history) ? source.history.map(normalizeHistoryEntry) : [];
  const currentRunId = normalizeText(source.currentRunId).trim();
  const activeRunStillExists = history.some((entry) => entry.id === currentRunId && !entry.isDead && !entry.finishedAt);

  return {
    ...base,
    createdAt: source.createdAt || base.createdAt,
    updatedAt: source.updatedAt || base.updatedAt,
    currentRunId: activeRunStillExists ? currentRunId : "",
    settings: {
      preset,
      soundEnabled: Boolean(settings.soundEnabled),
      compactMode: Boolean(settings.compactMode),
      lastExportRunCount: Number.isFinite(Number(settings.lastExportRunCount)) ? Number(settings.lastExportRunCount) : 0,
      collapsedPanels: settings.collapsedPanels && typeof settings.collapsedPanels === "object" ? settings.collapsedPanels : {},
      enabledClasses: normalizeEnabledClasses(settings.enabledClasses),
    },
    history,
  };
}

function readJsonStorage(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

function migrateOldSave() {
  const base = getDefaultSave();
  const oldHistory = readJsonStorage(OLD_HISTORY_KEY, []);
  if (Array.isArray(oldHistory)) {
    base.history = oldHistory.map(normalizeHistoryEntry);
  }


  base.history.sort((a, b) => new Date(b.wonAt) - new Date(a.wonAt));
  base.currentRunId = base.history.find((entry) => !entry.isDead && !entry.finishedAt)?.id || "";
  base.updatedAt = nowIso();
  return base;
}

function loadSave() {
  const existing = readJsonStorage(SAVE_KEY, null);

  if (existing) {
    const normalized = normalizeSave(existing);
    localStorage.setItem(SAVE_KEY, JSON.stringify(normalized));
    return normalized;
  }

  const migrated = migrateOldSave();
  localStorage.setItem(SAVE_KEY, JSON.stringify(migrated));
  return migrated;
}

function saveNow(message = "Saved locally.", statusClass = "success") {
  state.updatedAt = nowIso();
  localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  updateSaveStatus(message, statusClass);
}

function scheduleSave(message = "Autosaved.") {
  clearTimeout(saveTimer);
  saveStatusPill.textContent = "Saving...";
  saveTimer = setTimeout(() => {
    saveNow(message, "success");
  }, 250);
}

function updateSaveStatus(message, statusClass = "") {
  saveStatusPill.textContent = state.updatedAt ? `Saved ${formatTimeOnly(state.updatedAt)}` : "Saved locally";
  backupStatus.textContent = message;
  backupStatus.classList.remove("error", "success");
  if (statusClass) backupStatus.classList.add(statusClass);
}

function getHistory() {
  return state.history;
}

function getLastWinner() {
  return getHistory()[0]?.className ?? null;
}

function getDeathEntries() {
  return getHistory().filter((entry) => entry.isDead);
}

function getPreset() {
  return state.settings.preset || "fair";
}

function getEnabledClasses() {
  const enabled = normalizeEnabledClasses(state.settings.enabledClasses);
  if (enabled.length !== state.settings.enabledClasses?.length) {
    state.settings.enabledClasses = enabled;
  }
  return enabled;
}

function isClassEnabled(className) {
  return getEnabledClasses().includes(className);
}

function getWheelClasses() {
  return getEnabledClasses();
}

function getRipCount(className) {
  return getDeathEntries().filter((entry) => entry.className === className).length;
}

function getEarlyDeathBonus(className) {
  return getDeathEntries()
    .filter((entry) => entry.className === className)
    .reduce((bonus, entry) => {
      const level = parseLevel(entry.level);
      if (level === null) return bonus + 0.25;
      if (level <= 20) return bonus + 1.25;
      if (level <= 40) return bonus + 0.8;
      if (level <= 60) return bonus + 0.35;
      return bonus + 0.1;
    }, 0);
}

function getWeights() {
  const preset = getPreset();
  const lastWinner = getLastWinner();
  const wheelClasses = getWheelClasses();

  return CLASSES.map((className) => {
    let weight = wheelClasses.includes(className) ? NORMAL_WEIGHT : 0;

    if (!wheelClasses.includes(className)) {
      return { className, weight, enabled: false };
    }

    if (preset === "fair" && className === lastWinner) {
      weight = LAST_WINNER_WEIGHT;
    }

    if (preset === "chaos") {
      weight = NORMAL_WEIGHT;
    }

    if (preset === "noRepeat" && className === lastWinner && wheelClasses.length > 1) {
      weight = 0;
    }

    if (preset === "punishment") {
      weight = NORMAL_WEIGHT + getEarlyDeathBonus(className);
    }

    if (preset === "mercy") {
      weight = NORMAL_WEIGHT / (1 + getRipCount(className) * 0.45);
      if (className === lastWinner) weight *= 0.5;
    }

    return { className, weight, enabled: true };
  });
}

function chooseWeightedClass() {
  const weightedClasses = getWeights();
  const totalWeight = weightedClasses.reduce((sum, item) => sum + item.weight, 0);
  let roll = Math.random() * totalWeight;

  for (const item of weightedClasses) {
    roll -= item.weight;
    if (roll <= 0) return item.className;
  }

  return weightedClasses.find((item) => item.weight > 0)?.className || getWheelClasses()[0] || CLASSES[0];
}

function getClassChance(className) {
  const weightedClasses = getWeights();
  const totalWeight = weightedClasses.reduce((sum, item) => sum + item.weight, 0);
  const item = weightedClasses.find((entry) => entry.className === className);
  return totalWeight > 0 && item ? (item.weight / totalWeight) * 100 : 0;
}

function applyWheelRotation(rotation = currentRotation) {
  canvas.style.transform = `translateZ(0) rotate(${rotation}rad)`;
}

function shadeHex(hex, percent) {
  const clean = hex.replace("#", "");
  const number = parseInt(clean.length === 3 ? clean.split("").map((x) => x + x).join("") : clean, 16);
  const amount = Math.round(2.55 * percent);
  const r = Math.max(0, Math.min(255, (number >> 16) + amount));
  const g = Math.max(0, Math.min(255, ((number >> 8) & 0x00ff) + amount));
  const b = Math.max(0, Math.min(255, (number & 0x0000ff) + amount));
  return `#${(0x1000000 + r * 0x10000 + g * 0x100 + b).toString(16).slice(1)}`;
}

function drawSegmentLabel(className, screenAngle, radius) {
  const theme = getClassTheme(className);
  const normalized = normalizeRadians(screenAngle);
  const isLeftSide = normalized > Math.PI / 2 && normalized < (Math.PI * 3) / 2;
  const textX = radius * 0.84;
  const markX = radius * 0.43;

  ctx.save();
  ctx.rotate(screenAngle);
  if (isLeftSide) ctx.rotate(Math.PI);
  ctx.textAlign = isLeftSide ? "left" : "right";
  ctx.textBaseline = "middle";
  ctx.font = "700 30px Georgia, serif";
  ctx.fillStyle = "#fff4d9";
  ctx.shadowColor = "rgba(0, 0, 0, 0.94)";
  ctx.shadowBlur = 10;
  ctx.fillText(className, isLeftSide ? -textX : textX, 0);

  ctx.font = "900 36px Georgia, serif";
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = theme.accent;
  ctx.fillText(CLASS_MARKS[className] || className.slice(0, 2).toUpperCase(), isLeftSide ? -markX : markX, 0);
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawRuneTicks(radius, count, color, length = 15, width = 2) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";

  for (let index = 0; index < count; index += 1) {
    const angle = (Math.PI * 2 * index) / count;
    const longTick = index % 4 === 0;
    ctx.save();
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(radius - (longTick ? length * 1.6 : length), 0);
    ctx.lineTo(radius, 0);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function drawWheel(rotation = currentRotation) {
  const size = canvas.width;
  const center = size / 2;
  const radius = size * 0.465;
  const wheelClasses = getWheelClasses();
  const segmentAngle = (Math.PI * 2) / wheelClasses.length;

  ctx.clearRect(0, 0, size, size);

  ctx.save();
  ctx.translate(center, center);

  const baseGradient = ctx.createRadialGradient(0, 0, radius * 0.2, 0, 0, radius + 36);
  baseGradient.addColorStop(0, "#2a1710");
  baseGradient.addColorStop(0.42, "#130b08");
  baseGradient.addColorStop(1, "#040202");

  ctx.beginPath();
  ctx.arc(0, 0, radius + 30, 0, Math.PI * 2);
  ctx.fillStyle = baseGradient;
  ctx.fill();

  ctx.save();
  ctx.globalAlpha = 0.38;
  drawRuneTicks(radius + 18, 64, "rgba(242, 211, 122, 0.44)", 10, 1.6);
  ctx.restore();

  wheelClasses.forEach((className, index) => {
    const startAngle = rotation + index * segmentAngle;
    const endAngle = startAngle + segmentAngle;
    const midAngle = startAngle + segmentAngle / 2;
    const theme = getClassTheme(className);

    const gradient = ctx.createRadialGradient(0, 0, radius * 0.05, 0, 0, radius);
    gradient.addColorStop(0, shadeHex(theme.accent, 8));
    gradient.addColorStop(0.21, theme.primary);
    gradient.addColorStop(0.68, theme.secondary);
    gradient.addColorStop(1, "#090403");

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, startAngle, endAngle);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();

    const sheen = ctx.createLinearGradient(
      Math.cos(midAngle) * radius * 0.1,
      Math.sin(midAngle) * radius * 0.1,
      Math.cos(midAngle) * radius,
      Math.sin(midAngle) * radius,
    );
    sheen.addColorStop(0, "rgba(255,255,255,0.19)");
    sheen.addColorStop(0.32, "rgba(255,255,255,0.04)");
    sheen.addColorStop(1, "rgba(0,0,0,0.22)");
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, startAngle + 0.018, endAngle - 0.018);
    ctx.closePath();
    ctx.fillStyle = sheen;
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 244, 217, 0.18)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.save();
    ctx.rotate(startAngle);
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(radius * 0.2, 0);
    ctx.lineTo(radius * 0.96, 0);
    ctx.stroke();
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(radius * 0.64, 0);
    ctx.lineTo(radius * 0.96, 0);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(midAngle);
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(radius * 0.51, 0, 18, 0.15, Math.PI * 2 - 0.15);
    ctx.stroke();
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.moveTo(radius * 0.58, -20);
    ctx.lineTo(radius * 0.69, 0);
    ctx.lineTo(radius * 0.58, 20);
    ctx.stroke();
    ctx.restore();

    drawSegmentLabel(className, midAngle, radius);
  });

  ctx.save();
  const outerMetal = ctx.createRadialGradient(0, 0, radius * 0.82, 0, 0, radius + 28);
  outerMetal.addColorStop(0, "rgba(255, 255, 255, 0)");
  outerMetal.addColorStop(0.54, "rgba(91, 44, 24, 0.34)");
  outerMetal.addColorStop(0.72, "#d7a94b");
  outerMetal.addColorStop(0.79, "#5d1515");
  outerMetal.addColorStop(0.9, "#f2d37a");
  outerMetal.addColorStop(1, "#170b07");
  ctx.beginPath();
  ctx.arc(0, 0, radius + 24, 0, Math.PI * 2);
  ctx.arc(0, 0, radius - 4, 0, Math.PI * 2, true);
  ctx.fillStyle = outerMetal;
  ctx.fill("evenodd");
  ctx.restore();

  drawRuneTicks(radius + 8, 96, "rgba(255, 236, 170, 0.38)", 9, 1.3);
  drawRuneTicks(radius - 8, 32, "rgba(217, 84, 54, 0.34)", 18, 2.1);

  ctx.beginPath();
  ctx.arc(0, 0, radius + 22, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(242, 211, 122, 0.7)";
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, radius - 8, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255, 240, 185, 0.28)";
  ctx.lineWidth = 3;
  ctx.stroke();

  const hubRadius = radius * 0.22;
  const hubGradient = ctx.createRadialGradient(-hubRadius * 0.25, -hubRadius * 0.35, 8, 0, 0, hubRadius);
  hubGradient.addColorStop(0, "#f8ddb0");
  hubGradient.addColorStop(0.18, "#a83d22");
  hubGradient.addColorStop(0.56, "#21100b");
  hubGradient.addColorStop(0.82, "#090403");
  hubGradient.addColorStop(1, "#d7a94b");

  ctx.beginPath();
  ctx.arc(0, 0, hubRadius + 20, 0, Math.PI * 2);
  ctx.fillStyle = "#0a0504";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, hubRadius + 14, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(242, 211, 122, 0.74)";
  ctx.lineWidth = 12;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, hubRadius, 0, Math.PI * 2);
  ctx.fillStyle = hubGradient;
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 239, 180, 0.82)";
  ctx.lineWidth = 3;
  ctx.stroke();

  drawRuneTicks(hubRadius + 3, 24, "rgba(255, 232, 160, 0.42)", 7, 1.4);

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0, 0, 0, 0.95)";
  ctx.shadowBlur = 8;
  ctx.fillStyle = "#f2d37a";
  ctx.font = "900 78px Georgia, serif";
  ctx.fillText("II", 0, -9);
  ctx.font = "800 18px Georgia, serif";
  ctx.letterSpacing = "2px";
  ctx.fillText("FATE", 0, hubRadius * 0.48);
  ctx.restore();

  ctx.restore();
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function normalizeRadians(angle) {
  const full = Math.PI * 2;
  return ((angle % full) + full) % full;
}


function getTargetRotationForIndex(index) {
  const full = Math.PI * 2;
  const pointerAngle = -Math.PI / 2;
  const segmentAngle = full / getWheelClasses().length;
  const targetBase = normalizeRadians(pointerAngle - (index + 0.5) * segmentAngle);
  const currentBase = normalizeRadians(currentRotation);
  let delta = targetBase - currentBase;

  if (delta < 0) delta += full;

  const fullSpins = 6 + Math.floor(Math.random() * 3);
  return currentRotation + delta + fullSpins * full;
}

function spinWheel() {
  if (isSpinning) return;

  const wheelClasses = getWheelClasses();
  if (!wheelClasses.length) {
    updateSaveStatus("Choose at least one class before spinning.", "error");
    return;
  }

  isSpinning = true;
  spinBtn.disabled = true;
  wheelWrap.classList.add("is-spinning");
  winnerText.textContent = "Spinning...";

  const chosenClass = chooseWeightedClass();
  const chosenIndex = wheelClasses.indexOf(chosenClass);
  const startRotation = currentRotation;
  const endRotation = getTargetRotationForIndex(chosenIndex);
  const duration = 4400;
  const startedAt = performance.now();

  function animate(now) {
    const progress = Math.min((now - startedAt) / duration, 1);
    const eased = easeOutCubic(progress);
    const animatedRotation = startRotation + (endRotation - startRotation) * eased;
    const visualDelta = animatedRotation - startRotation;
    applyWheelRotation(visualDelta);

    if (progress < 1) {
      requestAnimationFrame(animate);
      return;
    }

    currentRotation = endRotation;
    applyWheelRotation(0);
    drawWheel(currentRotation);
    recordWinner(chosenClass);
    isSpinning = false;
    spinBtn.disabled = false;
    wheelWrap.classList.remove("is-spinning");
  }

  requestAnimationFrame(animate);
}

function recordWinner(className) {
  const chance = getClassChance(className).toFixed(1);

  const entry = normalizeHistoryEntry({
    id: createId(),
    className,
    wonAt: nowIso(),
  });

  state.history.unshift(entry);
  state.currentRunId = entry.id;
  applyClassAccent(className);
  winnerText.textContent = className;
  oddsText.textContent = `${className} had a ${chance}% chance this spin. ${getAfterSpinOddsText(className)}`;
  revealWinnerEffects();
  saveNow(`Saved ${className} to your run history.`, "success");
  renderAll();
}

function getAfterSpinOddsText(className) {
  const preset = getPreset();
  if (preset === "fair") return "It now has reduced odds for the next spin.";
  if (preset === "noRepeat") return "It cannot win the very next spin.";
  if (preset === "chaos") return "Chaos Mode keeps every class equal next spin.";
  if (preset === "punishment") return "Future odds depend on early RIPs.";
  if (preset === "mercy") return "Future odds depend on the graveyard.";
  return `${className} has been recorded.`;
}

function revealWinnerEffects() {
  wheelWrap.classList.remove("winner-pulse");
  document.body.classList.remove("reveal-flash");
  void wheelWrap.offsetWidth;
  wheelWrap.classList.add("winner-pulse");
  document.body.classList.add("reveal-flash");
  setTimeout(() => document.body.classList.remove("reveal-flash"), 650);
  playRevealSound();
}

function playRevealSound() {
  if (!state.settings.soundEnabled) return;

  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    const now = audioContext.currentTime;
    const gain = audioContext.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    gain.connect(audioContext.destination);

    [110, 164.81, 220].forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(frequency, now + index * 0.06);
      oscillator.connect(gain);
      oscillator.start(now + index * 0.06);
      oscillator.stop(now + 0.55 + index * 0.04);
    });
  } catch {
    state.settings.soundEnabled = false;
    updateSoundButton();
    scheduleSave("Sound could not start in this browser, so it was turned off.");
  }
}

function formatDate(isoString) {
  if (!isoString) return "Unknown date";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(isoString));
}

function formatTimeOnly(isoString) {
  if (!isoString) return "locally";

  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(isoString));
}

function createField(labelText, inputElement) {
  const wrapper = document.createElement("div");
  const label = document.createElement("label");

  wrapper.className = "field";
  label.textContent = labelText;
  wrapper.append(label, inputElement);

  return wrapper;
}

function createDeathCauseSelect(value = "") {
  const select = document.createElement("select");
  const cleanValue = normalizeText(value).trim();
  const options = DEATH_CAUSES.includes(cleanValue) ? DEATH_CAUSES : [...DEATH_CAUSES, cleanValue];

  select.className = "death-cause-select";
  select.dataset.field = "deathCause";

  options.forEach((cause) => {
    const option = document.createElement("option");
    option.value = cause;
    option.textContent = cause || "Choose cause...";
    select.append(option);
  });

  select.value = cleanValue;
  return select;
}

function getActiveRun() {
  const entry = state.currentRunId ? findEntry(state.currentRunId) : null;
  if (!entry || entry.isDead || entry.finishedAt) return null;
  return entry;
}

function renderHistory() {
  const history = getHistory();

  historyList.innerHTML = "";
  historyCount.textContent = `${history.length} run${history.length === 1 ? "" : "s"}`;
  emptyHistory.hidden = history.length > 0;

  const fragment = document.createDocumentFragment();

  history.forEach((entry, index) => {
    const item = document.createElement("li");
    const badge = document.createElement("span");
    const content = document.createElement("div");
    const className = document.createElement("span");
    const statusTag = document.createElement("span");
    const time = document.createElement("span");
    const notes = document.createElement("div");
    const levelInput = document.createElement("input");
    const commentInput = document.createElement("textarea");
    const ripGrid = document.createElement("div");
    const ripToggle = document.createElement("label");
    const ripCheckbox = document.createElement("input");
    const causeInput = createDeathCauseSelect(entry.deathCause);
    const saveRow = document.createElement("div");
    const saveButton = document.createElement("button");
    const deleteButton = document.createElement("button");
    const savedStatus = document.createElement("span");

    item.dataset.entryId = entry.id;
    item.className = entry.isDead ? "is-dead" : "";

    const theme = getClassTheme(entry.className);

    badge.className = "history-badge";
    badge.textContent = index + 1;
    badge.style.background = `linear-gradient(135deg, ${theme.accent}, ${theme.primary})`;
    badge.style.boxShadow = `0 0 14px ${theme.shadow}`;

    content.className = "history-content";

    className.className = "history-class";
    className.textContent = entry.className;
    className.style.color = theme.accent;

    statusTag.className = `status-tag ${entry.isDead ? "rip" : ""}`;
    statusTag.textContent = entry.isDead ? "RIP" : (entry.finishedAt ? "Survived" : "Active / unfinished");
    className.append(statusTag);

    time.className = "history-time";
    time.textContent = `Chosen: ${formatDate(entry.wonAt)}${entry.isDead ? ` • Died: ${formatDate(entry.deathAt)}` : ""}`;

    notes.className = "history-notes";

    levelInput.type = "number";
    levelInput.min = "1";
    levelInput.max = "100";
    levelInput.placeholder = "e.g. 37";
    levelInput.value = entry.level;
    levelInput.dataset.field = "level";

    commentInput.placeholder = "Example: Got to Act 2, died to boss, liked the class...";
    commentInput.value = entry.comment;
    commentInput.dataset.field = "comment";

    notes.append(
      createField("Level", levelInput),
      createField("Comment", commentInput),
    );

    ripGrid.className = "rip-grid";
    ripToggle.className = "rip-toggle";
    ripCheckbox.type = "checkbox";
    ripCheckbox.checked = entry.isDead;
    ripCheckbox.dataset.field = "isDead";
    ripToggle.append(ripCheckbox, document.createTextNode("Mark RIP"));

    ripGrid.append(ripToggle, createField("Cause of Death", causeInput));

    saveRow.className = "save-note-row";

    saveButton.className = "save-note-btn";
    saveButton.type = "button";
    saveButton.textContent = "Save Now";
    saveButton.dataset.action = "save-entry";

    deleteButton.className = "ghost-btn small-btn danger-btn";
    deleteButton.type = "button";
    deleteButton.textContent = "Delete Run";
    deleteButton.dataset.action = "delete-entry";

    savedStatus.className = "saved-status";
    savedStatus.textContent = entry.updatedAt ? `Last saved ${formatTimeOnly(entry.updatedAt)}` : "Autosave ready";

    saveRow.append(saveButton, deleteButton, savedStatus);
    content.append(className, time, notes, ripGrid, saveRow);
    item.append(badge, content);
    fragment.append(item);
  });

  historyList.append(fragment);
  renderOddsText();
}

function renderCurrentRun() {
  const entry = getActiveRun();
  currentRunBody.innerHTML = "";

  if (!entry) {
    currentRunPill.textContent = "No active run";
    const empty = document.createElement("div");
    empty.className = "current-run-empty";
    empty.textContent = "No active exile right now. Spin the wheel and the chosen class will appear here as your current run.";
    currentRunBody.append(empty);
    return;
  }

  const theme = getClassTheme(entry.className);
  currentRunPill.textContent = "Active";

  const card = document.createElement("div");
  const titleRow = document.createElement("div");
  const title = document.createElement("strong");
  const meta = document.createElement("span");
  const notes = document.createElement("div");
  const levelInput = document.createElement("input");
  const commentInput = document.createElement("textarea");
  const causeSelect = createDeathCauseSelect(entry.deathCause);
  const actions = document.createElement("div");
  const ripButton = document.createElement("button");
  const survivedButton = document.createElement("button");

  card.className = "current-run-card-inner";
  card.style.borderColor = theme.primary;
  card.style.boxShadow = `inset 0 0 0 1px ${theme.shadow}`;

  titleRow.className = "current-run-title-row";
  title.textContent = entry.className;
  title.style.color = theme.accent;
  meta.className = "meta-line";
  meta.textContent = `Started ${formatDate(entry.wonAt)}`;
  titleRow.append(title, meta);

  notes.className = "history-notes";
  levelInput.type = "number";
  levelInput.min = "1";
  levelInput.max = "100";
  levelInput.placeholder = "e.g. 42";
  levelInput.value = entry.level;
  levelInput.dataset.currentField = "level";

  commentInput.placeholder = "How far did this run get? What killed it? Anything worth remembering?";
  commentInput.value = entry.comment;
  commentInput.dataset.currentField = "comment";
  causeSelect.dataset.currentField = "deathCause";

  notes.append(
    createField("Level", levelInput),
    createField("Run Notes", commentInput),
  );

  actions.className = "current-run-actions";
  ripButton.className = "ghost-btn compact-btn danger-btn";
  ripButton.type = "button";
  ripButton.dataset.currentAction = "rip";
  ripButton.textContent = "Mark RIP";

  survivedButton.className = "primary-btn compact-btn";
  survivedButton.type = "button";
  survivedButton.dataset.currentAction = "survived";
  survivedButton.textContent = "Mark Survived / Finished";

  actions.append(ripButton, survivedButton);
  card.append(titleRow, notes, createField("Death Cause", causeSelect), actions);
  currentRunBody.append(card);
}

function renderOddsText() {
  const lastWinner = getLastWinner();
  const preset = PRESETS[getPreset()];

  const activeCount = getWheelClasses().length;

  if (!lastWinner) {
    oddsText.textContent = `${preset.label}: ${preset.description} ${activeCount}/${CLASSES.length} classes active.`;
    return;
  }

  oddsText.textContent = `${preset.label}. Last winner: ${lastWinner}. Its next-spin chance is ${getClassChance(lastWinner).toFixed(1)}%. ${activeCount}/${CLASSES.length} classes active.`;
}

function renderPresets() {
  const preset = getPreset();
  currentPresetPill.textContent = PRESETS[preset].label;

  presetGrid.querySelectorAll(".preset-card").forEach((button) => {
    button.setAttribute("aria-checked", String(button.dataset.preset === preset));
  });
}

function renderClassToggles() {
  const enabledClasses = getWheelClasses();
  classPoolSummary.textContent = `${enabledClasses.length} / ${CLASSES.length} active`;
  classToggleGrid.innerHTML = "";

  const fragment = document.createDocumentFragment();

  CLASSES.forEach((className) => {
    const theme = getClassTheme(className);
    const label = document.createElement("label");
    const input = document.createElement("input");
    const name = document.createElement("span");
    const check = document.createElement("span");

    label.className = `class-toggle ${enabledClasses.includes(className) ? "is-active" : "is-inactive"}`;
    label.style.setProperty("--class-accent", theme.accent);
    label.style.setProperty("--class-primary", theme.primary);
    label.title = enabledClasses.includes(className)
      ? `${className} can be picked`
      : `${className} is excluded from spins`;

    input.type = "checkbox";
    input.checked = enabledClasses.includes(className);
    input.value = className;
    input.dataset.classToggle = "true";

    name.className = "class-toggle-name";
    name.textContent = className;

    check.className = "class-toggle-check";
    check.textContent = "✓";
    check.setAttribute("aria-hidden", "true");

    label.append(input, name, check);
    fragment.append(label);
  });

  classToggleGrid.append(fragment);
}

function renderChanceBars() {
  const weights = getWeights();
  const totalWeight = weights.reduce((sum, entry) => sum + entry.weight, 0);
  const highestChance = Math.max(...weights.map((entry) => totalWeight ? (entry.weight / totalWeight) * 100 : 0), 1);

  chanceBars.innerHTML = "";
  const fragment = document.createDocumentFragment();

  weights.forEach((entry) => {
    const chance = totalWeight ? (entry.weight / totalWeight) * 100 : 0;
    const row = document.createElement("div");
    const name = document.createElement("span");
    const track = document.createElement("div");
    const fill = document.createElement("div");
    const value = document.createElement("span");

    const theme = getClassTheme(entry.className);

    row.className = `chance-row ${entry.enabled ? "" : "is-disabled"}`;
    name.textContent = entry.className;
    name.style.color = theme.accent;
    track.className = "chance-track";
    fill.className = "chance-fill";
    fill.style.width = chance > 0 ? `${Math.max(3, (chance / highestChance) * 100)}%` : "0%";
    fill.style.background = `linear-gradient(90deg, ${theme.secondary}, ${theme.primary}, ${theme.accent})`;
    fill.style.boxShadow = `0 0 16px ${theme.shadow}`;
    value.textContent = entry.enabled ? `${chance.toFixed(1)}%` : "Off";

    track.append(fill);
    row.append(name, track, value);
    fragment.append(row);
  });

  chanceBars.append(fragment);

  const lastWinner = getLastWinner();
  const blocked = weights.filter((entry) => entry.enabled && entry.weight === 0).map((entry) => entry.className);
  const excluded = weights.filter((entry) => !entry.enabled).map((entry) => entry.className);
  const highest = weights
    .filter((entry) => entry.enabled)
    .map((entry) => ({ ...entry, chance: totalWeight ? (entry.weight / totalWeight) * 100 : 0 }))
    .sort((a, b) => b.chance - a.chance)[0];

  fairnessSummary.textContent = `${PRESETS[getPreset()].label}: ${PRESETS[getPreset()].description} ${lastWinner ? `Last winner: ${lastWinner}. ` : ""}${blocked.length ? `Blocked this spin: ${blocked.join(", ")}. ` : ""}${excluded.length ? `Excluded: ${excluded.join(", ")}. ` : ""}${highest ? `Highest current chance: ${highest.className} at ${highest.chance.toFixed(1)}%.` : ""}`;
}

function renderGraveyard() {
  const deadEntries = getDeathEntries().sort((a, b) => new Date(b.deathAt || b.wonAt) - new Date(a.deathAt || a.wonAt));

  graveyardList.innerHTML = "";
  graveyardCount.textContent = `${deadEntries.length} RIP${deadEntries.length === 1 ? "" : "s"}`;
  emptyGraveyard.hidden = deadEntries.length > 0;
  document.querySelector(".graveyard-card")?.classList.toggle("is-empty", deadEntries.length === 0);

  const fragment = document.createDocumentFragment();

  deadEntries.forEach((entry) => {
    const item = document.createElement("li");
    const name = document.createElement("span");
    const meta = document.createElement("span");
    const cause = document.createElement("span");
    const actions = document.createElement("div");
    const reviveButton = document.createElement("button");

    const theme = getClassTheme(entry.className);

    item.dataset.entryId = entry.id;
    item.style.borderColor = theme.primary;
    item.style.boxShadow = `inset 0 0 0 1px ${theme.shadow}`;
    name.className = "rip-name";
    name.textContent = entry.className;
    name.style.color = theme.accent;

    const levelText = entry.level ? `Level ${entry.level}` : "Level unknown";
    meta.className = "meta-line";
    meta.textContent = `${levelText} • Died ${formatDate(entry.deathAt || entry.wonAt)}`;

    cause.className = "rip-cause";
    cause.textContent = entry.deathCause || entry.comment || "Cause of death not recorded. Very suspicious.";

    reviveButton.className = "ghost-btn small-btn";
    reviveButton.type = "button";
    reviveButton.dataset.action = "revive-entry";
    reviveButton.textContent = "Undo RIP";
    actions.className = "save-note-row";
    actions.append(reviveButton);

    item.append(name, meta, cause, actions);
    fragment.append(item);
  });

  graveyardList.append(fragment);
}

function getClassCounts() {
  return CLASSES.map((className) => ({
    className,
    played: getHistory().filter((entry) => entry.className === className).length,
    deaths: getDeathEntries().filter((entry) => entry.className === className).length,
    highest: Math.max(0, ...getHistory()
      .filter((entry) => entry.className === className)
      .map((entry) => parseLevel(entry.level) || 0)),
  }));
}

function getAverageDeathLevel() {
  const levels = getDeathEntries().map((entry) => parseLevel(entry.level)).filter((level) => level !== null);
  if (levels.length === 0) return null;
  return levels.reduce((sum, level) => sum + level, 0) / levels.length;
}

function getTop(items, key) {
  const sorted = [...items].sort((a, b) => b[key] - a[key]);
  return sorted[0] && sorted[0][key] > 0 ? sorted[0] : null;
}

function getMostUnlucky(classCounts) {
  const candidates = classCounts
    .filter((item) => item.deaths > 0)
    .map((item) => ({
      ...item,
      score: item.deaths * 2 - item.highest / 50,
    }))
    .sort((a, b) => b.score - a.score);

  return candidates[0] || null;
}

function createStat(label, value, note) {
  const card = document.createElement("div");
  const labelEl = document.createElement("span");
  const valueEl = document.createElement("span");
  const noteEl = document.createElement("span");

  card.className = "stat-card";
  labelEl.className = "stat-label";
  labelEl.textContent = label;
  valueEl.className = "stat-value";
  valueEl.textContent = value;
  noteEl.className = "stat-note";
  noteEl.textContent = note;

  card.append(labelEl, valueEl, noteEl);
  return card;
}

function renderStats() {
  const history = getHistory();
  const deadEntries = getDeathEntries();
  const classCounts = getClassCounts();
  const mostPlayed = getTop(classCounts, "played");
  const highest = [...history]
    .map((entry) => ({ ...entry, numericLevel: parseLevel(entry.level) || 0 }))
    .sort((a, b) => b.numericLevel - a.numericLevel)[0];
  const mostDeaths = getTop(classCounts, "deaths");
  const avgDeathLevel = getAverageDeathLevel();
  const mostUnlucky = getMostUnlucky(classCounts);

  statsGrid.innerHTML = "";
  const statsFragment = document.createDocumentFragment();
  statsFragment.append(
    createStat("Total Runs", String(history.length), "Every spin recorded in your local save."),
    createStat("Total RIPs", String(deadEntries.length), "Runs marked as dead in the chronicle."),
    createStat("Most Played", mostPlayed ? mostPlayed.className : "—", mostPlayed ? `${mostPlayed.played} run${mostPlayed.played === 1 ? "" : "s"}` : "No class has been chosen yet."),
    createStat("Highest Level", highest && highest.numericLevel > 0 ? `Lvl ${highest.numericLevel}` : "—", highest && highest.numericLevel > 0 ? highest.className : "Add levels to your runs to track this."),
    createStat("Most Deaths", mostDeaths ? mostDeaths.className : "—", mostDeaths ? `${mostDeaths.deaths} RIP${mostDeaths.deaths === 1 ? "" : "s"}` : "No deaths recorded yet."),
    createStat("Avg RIP Level", avgDeathLevel === null ? "—" : avgDeathLevel.toFixed(1), avgDeathLevel === null ? "Mark RIPs and add levels to calculate this." : "Average level reached before death."),
    createStat("Most Unlucky", mostUnlucky ? mostUnlucky.className : "—", mostUnlucky ? `${mostUnlucky.deaths} RIPs, highest lvl ${mostUnlucky.highest || "unknown"}` : "Needs at least one RIP."),
    createStat("Current Rule", PRESETS[getPreset()].label, PRESETS[getPreset()].description),
    createStat("Save Version", `v${state.version}`, "Versioned local save with migration support."),
  );
  statsGrid.append(statsFragment);

  statsUpdated.textContent = history.length ? `Updated ${formatTimeOnly(state.updatedAt)}` : "No data";

  lastFiveList.innerHTML = "";
  const lastFive = history.slice(0, 5);

  if (lastFive.length === 0) {
    const empty = document.createElement("li");
    empty.textContent = "No winners yet.";
    lastFiveList.append(empty);
    renderBestRunTable(classCounts);
    return;
  }

  const lastFiveFragment = document.createDocumentFragment();

  lastFive.forEach((entry) => {
    const item = document.createElement("li");
    const left = document.createElement("strong");
    const right = document.createElement("span");
    left.textContent = `${entry.className}${entry.isDead ? " †" : ""}`;
    right.textContent = `${entry.level ? `Lvl ${entry.level} • ` : ""}${formatDate(entry.wonAt)}`;
    item.append(left, right);
    lastFiveFragment.append(item);
  });

  lastFiveList.append(lastFiveFragment);
  renderBestRunTable(classCounts);
}

function renderBestRunTable(classCounts) {
  const statsCard = document.querySelector(".stats-card");
  let panel = document.querySelector("#bestRunPanel");

  if (!panel) {
    panel = document.createElement("div");
    panel.id = "bestRunPanel";
    panel.className = "best-run-panel";
    statsCard.append(panel);
  }

  panel.innerHTML = "";
  const title = document.createElement("h3");
  const wrap = document.createElement("div");
  const table = document.createElement("table");
  const thead = document.createElement("thead");
  const tbody = document.createElement("tbody");

  title.textContent = "Best Run Per Class";
  wrap.className = "best-run-table-wrap";
  table.className = "best-run-table";
  thead.innerHTML = "<tr><th>Class</th><th>Best Level</th><th>Runs</th><th>RIPs</th></tr>";

  classCounts.forEach((item) => {
    const row = document.createElement("tr");
    const theme = getClassTheme(item.className);
    row.innerHTML = `
      <td><strong style="color: ${theme.accent}">${item.className}</strong></td>
      <td>${item.highest > 0 ? `Lvl ${item.highest}` : "—"}</td>
      <td>${item.played}</td>
      <td>${item.deaths}</td>
    `;
    tbody.append(row);
  });

  table.append(thead, tbody);
  wrap.append(table);
  panel.append(title, wrap);
}

function scheduleSecondaryRender() {
  clearTimeout(deferredRenderTimer);
  deferredRenderTimer = setTimeout(() => {
    renderGraveyard();
    renderStats();
    renderChanceBars();
    renderOddsText();
  }, 180);
}

function applyCompactMode() {
  document.body.classList.toggle("compact-mode", Boolean(state.settings.compactMode));
  compactBtn.textContent = `Compact: ${state.settings.compactMode ? "On" : "Off"}`;
  compactBtn.setAttribute("aria-pressed", String(state.settings.compactMode));
}

function renderBackupReminder() {
  const runCount = getHistory().length;
  const lastExport = Number(state.settings.lastExportRunCount || 0);
  const runsSinceExport = Math.max(0, runCount - lastExport);

  if (runCount === 0) {
    backupReminder.textContent = "Backup reminder: after you have runs saved, export every 10 runs so browser data loss does not wipe your progress.";
    backupReminder.classList.remove("needs-backup");
    return;
  }

  if (runsSinceExport >= BACKUP_REMINDER_RUNS) {
    backupReminder.textContent = `Backup reminder: ${runsSinceExport} runs since your last export. Download a save backup when you get a chance.`;
    backupReminder.classList.add("needs-backup");
    return;
  }

  backupReminder.textContent = `Backup reminder: ${runsSinceExport}/${BACKUP_REMINDER_RUNS} runs since your last export.`;
  backupReminder.classList.remove("needs-backup");
}

function renderSoundButton() {
  updateSoundButton();
}

function updateSoundButton() {
  soundBtn.textContent = `Sound: ${state.settings.soundEnabled ? "On" : "Off"}`;
  soundBtn.setAttribute("aria-pressed", String(state.settings.soundEnabled));
}

function renderAll() {
  applyClassAccent(getLastWinner() || "");
  applyCompactMode();
  applyCollapsedPanels();
  renderPresets();
  renderClassToggles();
  renderChanceBars();
  renderCurrentRun();
  renderHistory();
  renderGraveyard();
  renderStats();
  renderSoundButton();
  renderBackupReminder();
  applyWheelRotation(0);
  drawWheel(currentRotation);
}

function findEntry(entryId) {
  return state.history.find((entry) => entry.id === entryId);
}

function setEntryField(entry, field, value) {
  if (!entry) return;

  if (field === "level") entry.level = normalizeLevel(value);
  if (field === "comment") entry.comment = normalizeText(value);
  if (field === "deathCause") entry.deathCause = normalizeText(value);

  entry.updatedAt = nowIso();
}

function handleCurrentRunInput(event) {
  const field = event.target.dataset.currentField;
  if (!field) return;

  const entry = getActiveRun();
  if (!entry) return;

  setEntryField(entry, field, event.target.value);
  scheduleSave("Autosaved your current run.");
  scheduleSecondaryRender();
}

function handleCurrentRunChange(event) {
  const field = event.target.dataset.currentField;
  if (!field) return;

  const entry = getActiveRun();
  if (!entry) return;

  setEntryField(entry, field, event.target.value);
  saveNow("Saved your current run.", "success");
  renderAll();
}

function markEntryRip(entry, message = "Moved this exile into the RIP Graveyard.") {
  if (!entry) return;
  entry.isDead = true;
  entry.deathAt = entry.deathAt || nowIso();
  entry.finishedAt = "";
  entry.updatedAt = nowIso();

  if (state.currentRunId === entry.id) {
    state.currentRunId = "";
  }

  saveNow(message, "success");
  renderAll();
}

function finishCurrentRun(entry) {
  if (!entry) return;
  entry.finishedAt = nowIso();
  entry.isDead = false;
  entry.deathAt = "";
  entry.updatedAt = nowIso();

  if (state.currentRunId === entry.id) {
    state.currentRunId = "";
  }

  saveNow("Marked this run as survived / finished.", "success");
  renderAll();
}

function handleCurrentRunClick(event) {
  const button = event.target.closest("button[data-current-action]");
  if (!button) return;

  const entry = getActiveRun();
  if (!entry) return;

  if (button.dataset.currentAction === "rip") {
    markEntryRip(entry);
  }

  if (button.dataset.currentAction === "survived") {
    finishCurrentRun(entry);
  }
}

function toggleCompactMode() {
  state.settings.compactMode = !state.settings.compactMode;
  applyCompactMode();
  saveNow(`Compact mode turned ${state.settings.compactMode ? "on" : "off"}.`, "success");
}

function setupCollapsibles() {
  document.querySelectorAll(".collapsible-panel[data-panel]").forEach((section) => {
    const panel = section.dataset.panel;
    const header = section.querySelector(".history-header");
    if (!header || header.querySelector(".collapse-btn")) return;

    const existingPill = header.querySelector(".pill");
    const actions = document.createElement("div");
    const toggle = document.createElement("button");

    actions.className = "header-actions";
    toggle.className = "collapse-btn";
    toggle.type = "button";
    toggle.dataset.collapsePanel = panel;
    toggle.setAttribute("aria-label", `Collapse ${panel} panel`);

    if (existingPill) actions.append(existingPill);
    actions.append(toggle);
    header.append(actions);
  });

  applyCollapsedPanels();
}

function applyCollapsedPanels() {
  document.querySelectorAll(".collapsible-panel[data-panel]").forEach((section) => {
    const panel = section.dataset.panel;
    const collapsed = Boolean(state.settings.collapsedPanels?.[panel]);
    const button = section.querySelector(".collapse-btn");
    section.classList.toggle("is-collapsed", collapsed);
    if (button) {
      button.textContent = collapsed ? "+" : "−";
      button.setAttribute("aria-expanded", String(!collapsed));
    }
  });
}

function handleCollapseClick(event) {
  const button = event.target.closest("button[data-collapse-panel]");
  if (!button) return;

  const panel = button.dataset.collapsePanel;
  state.settings.collapsedPanels = state.settings.collapsedPanels || {};
  state.settings.collapsedPanels[panel] = !state.settings.collapsedPanels[panel];
  applyCollapsedPanels();
  saveNow(`${panel} panel ${state.settings.collapsedPanels[panel] ? "collapsed" : "expanded"}.`, "success");
}

function handleHistoryInput(event) {
  const field = event.target.dataset.field;
  if (!field || field === "isDead") return;

  const item = event.target.closest("li[data-entry-id]");
  const entry = findEntry(item?.dataset.entryId);
  setEntryField(entry, field, event.target.value);

  const savedStatus = item.querySelector(".saved-status");
  if (savedStatus) savedStatus.textContent = "Autosaving...";

  scheduleSave("Autosaved your run notes.");
  scheduleSecondaryRender();
}

function handleHistoryChange(event) {
  const field = event.target.dataset.field;
  if (!field) return;

  const item = event.target.closest("li[data-entry-id]");
  const entry = findEntry(item?.dataset.entryId);
  if (!entry) return;

  if (field === "deathCause") {
    setEntryField(entry, field, event.target.value);
    saveNow("Saved the death cause.", "success");
    renderAll();
    return;
  }

  if (field !== "isDead") return;

  entry.isDead = event.target.checked;
  entry.deathAt = entry.isDead ? (entry.deathAt || nowIso()) : "";
  if (entry.isDead) {
    entry.finishedAt = "";
    if (state.currentRunId === entry.id) state.currentRunId = "";
  }
  entry.updatedAt = nowIso();

  saveNow(entry.isDead ? "Moved this exile into the RIP Graveyard." : "Removed RIP status from this run.", "success");
  renderAll();
}

function handleHistoryClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const item = button.closest("li[data-entry-id]");
  const entry = findEntry(item?.dataset.entryId);
  if (!entry) return;

  if (button.dataset.action === "save-entry") {
    saveNow("Saved this run immediately.", "success");
    renderAll();
  }

  if (button.dataset.action === "delete-entry") {
    const ok = confirm(`Delete this ${entry.className} run from history?`);
    if (!ok) return;

    state.history = state.history.filter((historyEntry) => historyEntry.id !== entry.id);
    saveNow("Deleted one run from your local save.", "success");
    renderAll();
  }
}

function handleGraveyardClick(event) {
  const button = event.target.closest("button[data-action='revive-entry']");
  if (!button) return;

  const item = button.closest("li[data-entry-id]");
  const entry = findEntry(item?.dataset.entryId);
  if (!entry) return;

  entry.isDead = false;
  entry.deathAt = "";
  entry.updatedAt = nowIso();
  saveNow("RIP undone. The run is back in history only.", "success");
  renderAll();
}

function handleClassToggleChange(event) {
  const input = event.target.closest("input[data-class-toggle]");
  if (!input) return;

  const className = input.value;
  const enabledClasses = getWheelClasses();
  let nextEnabled;

  if (input.checked) {
    nextEnabled = [...new Set([...enabledClasses, className])].filter((item) => CLASSES.includes(item));
  } else {
    if (enabledClasses.length <= 1) {
      input.checked = true;
      updateSaveStatus("At least one class must stay active.", "error");
      return;
    }
    nextEnabled = enabledClasses.filter((item) => item !== className);
  }

  state.settings.enabledClasses = nextEnabled;
  saveNow(`${className} ${input.checked ? "added to" : "removed from"} the spin pool.`, "success");
  renderAll();
}

function handlePresetClick(event) {
  const button = event.target.closest("button[data-preset]");
  if (!button) return;

  const preset = button.dataset.preset;
  if (!PRESETS[preset]) return;

  state.settings.preset = preset;
  saveNow(`Changed wheel rules to ${PRESETS[preset].label}.`, "success");
  renderAll();
}

function toggleSound() {
  state.settings.soundEnabled = !state.settings.soundEnabled;
  updateSoundButton();
  saveNow(`Sound turned ${state.settings.soundEnabled ? "on" : "off"}.`, "success");

  if (state.settings.soundEnabled) {
    playRevealSound();
  }
}

function exportSave() {
  state.settings.lastExportRunCount = getHistory().length;
  saveNow("Prepared export backup.", "success");
  const data = JSON.stringify(state, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const date = new Date().toISOString().slice(0, 10);

  link.href = url;
  link.download = `poe2-class-wheel-save-${date}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  updateSaveStatus("Exported a JSON backup. Keep it somewhere safe.", "success");
  renderBackupReminder();
}

function normalizeImportedPayload(payload) {
  if (Array.isArray(payload)) {
    return normalizeSave({ history: payload });
  }

  if (payload?.save && typeof payload.save === "object") {
    return normalizeSave(payload.save);
  }

  if (Array.isArray(payload?.history) || payload?.version || payload?.settings) {
    return normalizeSave(payload);
  }

  throw new Error("This does not look like a PoE2 Class Wheel save file.");
}

function mergeSaves(current, imported) {
  const merged = normalizeSave(current);
  const byId = new Map(merged.history.map((entry) => [entry.id, entry]));

  imported.history.forEach((incoming) => {
    const existing = byId.get(incoming.id);
    if (!existing) {
      byId.set(incoming.id, incoming);
      return;
    }

    const existingDate = new Date(existing.updatedAt || existing.wonAt).getTime();
    const incomingDate = new Date(incoming.updatedAt || incoming.wonAt).getTime();
    byId.set(incoming.id, incomingDate > existingDate ? incoming : existing);
  });
  merged.history = [...byId.values()].sort((a, b) => new Date(b.wonAt) - new Date(a.wonAt));
  merged.settings = { ...merged.settings, ...imported.settings };
  merged.updatedAt = nowIso();
  return merged;
}

async function handleImport(event) {
  event.preventDefault();

  const mode = event.submitter?.value || "merge";
  const file = importFile.files?.[0];

  if (!file) {
    updateSaveStatus("Choose a JSON save file first.", "error");
    return;
  }

  try {
    const text = await file.text();
    const payload = JSON.parse(text);
    const imported = normalizeImportedPayload(payload);

    if (mode === "replace") {
      const ok = confirm("Replace your current save with this file? This cannot be undone unless you exported a backup.");
      if (!ok) return;
      state = imported;
      state.updatedAt = nowIso();
      saveNow("Imported save and replaced current data.", "success");
    } else {
      state = mergeSaves(state, imported);
      saveNow("Imported save and merged it with your current data.", "success");
    }

    importFile.value = "";
    renderAll();
  } catch (error) {
    updateSaveStatus(`Import failed: ${error.message}`, "error");
  }
}

function resetEverything() {
  const backupFirst = confirm("Reset everything in this browser? Export a backup first if you want to keep your data.");
  if (!backupFirst) return;

  const typed = prompt("Type RESET to confirm deleting the local save.");
  if (typed !== "RESET") {
    updateSaveStatus("Reset cancelled.");
    return;
  }

  localStorage.removeItem(SAVE_KEY);
  state = getDefaultSave();
  saveNow("Reset complete. New empty save created.", "success");
  currentRotation = 0;
  winnerText.textContent = "Awaiting fate...";
  renderAll();
}

function handleWheelKeydown(event) {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  spinWheel();
}

spinBtn.addEventListener("click", spinWheel);
wheelWrap.addEventListener("click", spinWheel);
wheelWrap.addEventListener("keydown", handleWheelKeydown);
soundBtn.addEventListener("click", toggleSound);
compactBtn.addEventListener("click", toggleCompactMode);
document.addEventListener("click", handleCollapseClick);
currentRunBody.addEventListener("input", handleCurrentRunInput);
currentRunBody.addEventListener("change", handleCurrentRunChange);
currentRunBody.addEventListener("click", handleCurrentRunClick);
classToggleGrid.addEventListener("change", handleClassToggleChange);
presetGrid.addEventListener("click", handlePresetClick);
historyList.addEventListener("input", handleHistoryInput);
historyList.addEventListener("change", handleHistoryChange);
historyList.addEventListener("click", handleHistoryClick);
graveyardList.addEventListener("click", handleGraveyardClick);
exportBtn.addEventListener("click", exportSave);
importForm.addEventListener("submit", handleImport);
resetBtn.addEventListener("click", resetEverything);

setupCollapsibles();
renderAll();
updateSaveStatus("Autosave ready. Your data is stored locally in this browser.", "success");
