const STORAGE_KEY = "trail-gel-planner-state-v1";

const defaultState = {
  planName: "",
  gelIntervalMinutes: "",
  stages: []
};

let state = loadState();

const planNameInput = document.querySelector("#plan-name");
const gelIntervalInput = document.querySelector("#gel-interval");
const gelIntervalError = document.querySelector("#gel-interval-error");
const stagesBody = document.querySelector("#stages-body");
const addStageButton = document.querySelector("#add-stage");
const exportButton = document.querySelector("#export-csv");
const resetButton = document.querySelector("#reset-plan");
const emptyState = document.querySelector("#table-empty");
const autosaveStatus = document.querySelector("#autosave-status");
const stageTemplate = document.querySelector("#stage-row-template");

const summaryNodes = {
  stages: document.querySelector("#summary-stages"),
  distance: document.querySelector("#summary-distance"),
  elevation: document.querySelector("#summary-elevation"),
  adjusted: document.querySelector("#summary-adjusted"),
  time: document.querySelector("#summary-time"),
  gels: document.querySelector("#summary-gels")
};

init();

function init() {
  if (state.stages.length === 0) {
    state.stages.push(createEmptyStage(1));
  }

  planNameInput.value = state.planName;
  gelIntervalInput.value = state.gelIntervalMinutes;

  planNameInput.addEventListener("input", (event) => {
    state.planName = event.target.value;
    persistState();
  });

  gelIntervalInput.addEventListener("input", (event) => {
    state.gelIntervalMinutes = event.target.value;
    render();
    persistState();
  });

  addStageButton.addEventListener("click", () => {
    state.stages.push(createEmptyStage(state.stages.length + 1));
    render();
    persistState();
  });

  resetButton.addEventListener("click", resetPlan);
  exportButton.addEventListener("click", exportCsv);

  render();
}

function createEmptyStage(index) {
  return {
    id: createId(),
    name: `Этап ${index}`,
    distance: "",
    elevation: "",
    speedUnit: "kmh",
    speedValue: ""
  };
}

function loadState() {
  try {
    const rawValue = localStorage.getItem(STORAGE_KEY);
    if (!rawValue) {
      return cloneDefaultState();
    }

    const parsedValue = JSON.parse(rawValue);
    return {
      planName: parsedValue.planName ?? "",
      gelIntervalMinutes: parsedValue.gelIntervalMinutes ?? "",
      stages: Array.isArray(parsedValue.stages) ? parsedValue.stages : []
    };
  } catch (error) {
    console.warn("Не удалось восстановить расчет из localStorage:", error);
    return cloneDefaultState();
  }
}

function persistState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  autosaveStatus.textContent = `Сохранено: ${new Date().toLocaleTimeString("ru-RU", {
    hour: "2-digit",
    minute: "2-digit"
  })}`;
}

function render() {
  const focusState = captureFocusState();
  stagesBody.innerHTML = "";

  const intervalValidation = validateInterval(state.gelIntervalMinutes);
  const computedStages = state.stages.map((stage, index) => computeStage(stage, intervalValidation.value, index));
  gelIntervalError.textContent = intervalValidation.error ?? "";

  emptyState.hidden = computedStages.length > 0;

  computedStages.forEach((computedStage, index) => {
    const fragment = stageTemplate.content.cloneNode(true);
    const row = fragment.querySelector(".stage-row");
    row.dataset.stageId = computedStage.stage.id;
    const inputs = {
      name: row.querySelector('[data-role="name"]'),
      distance: row.querySelector('[data-role="distance"]'),
      elevation: row.querySelector('[data-role="elevation"]'),
      speedUnit: row.querySelector('[data-role="speed-unit"]'),
      speedValue: row.querySelector('[data-role="speed-value"]')
    };

    row.querySelector('[data-role="adjusted"]').textContent = formatDistance(computedStage.adjustedDistanceKm);
    row.querySelector('[data-role="time"]').textContent = formatMinutesAsTime(computedStage.stageMinutes);
    row.querySelector('[data-role="gels"]').textContent = String(computedStage.gels);

    inputs.name.value = computedStage.stage.name;
    inputs.distance.value = computedStage.stage.distance;
    inputs.elevation.value = computedStage.stage.elevation;
    inputs.speedUnit.value = computedStage.stage.speedUnit;
    inputs.speedValue.value = computedStage.stage.speedValue;

    row.querySelector('[data-role="label-name"]').textContent = `Название этапа ${index + 1}`;
    row.querySelector('[data-role="label-distance"]').textContent = `Километраж этапа ${index + 1}`;
    row.querySelector('[data-role="label-elevation"]').textContent = `Набор высоты этапа ${index + 1}`;
    row.querySelector('[data-role="label-speed-unit"]').textContent = `Режим скорости этапа ${index + 1}`;
    row.querySelector('[data-role="label-speed-value"]').textContent = `Скорость или темп этапа ${index + 1}`;

    updateError(row, "name", computedStage.errors.name);
    updateError(row, "distance", computedStage.errors.distance);
    updateError(row, "elevation", computedStage.errors.elevation);
    updateError(row, "speed", computedStage.errors.speed);

    inputs.name.addEventListener("input", (event) => updateStageField(computedStage.stage.id, "name", event.target.value));
    inputs.distance.addEventListener("input", (event) => updateStageField(computedStage.stage.id, "distance", event.target.value));
    inputs.elevation.addEventListener("input", (event) => updateStageField(computedStage.stage.id, "elevation", event.target.value));
    inputs.speedUnit.addEventListener("change", (event) => updateStageField(computedStage.stage.id, "speedUnit", event.target.value));
    inputs.speedValue.addEventListener("input", (event) => updateStageField(computedStage.stage.id, "speedValue", event.target.value));

    row.querySelector('[data-role="remove"]').addEventListener("click", () => removeStage(computedStage.stage.id));

    stagesBody.appendChild(fragment);
  });

  updateSummary(computedStages);
  restoreFocusState(focusState);
}

function updateStageField(stageId, field, value) {
  state.stages = state.stages.map((stage) => stage.id === stageId ? { ...stage, [field]: value } : stage);
  render();
  persistState();
}

function removeStage(stageId) {
  state.stages = state.stages.filter((stage) => stage.id !== stageId);
  if (state.stages.length === 0) {
    state.stages.push(createEmptyStage(1));
  } else {
    state.stages = state.stages.map((stage, index) => ({
      ...stage,
      name: stage.name.trim() === "" ? `Этап ${index + 1}` : stage.name
    }));
  }

  render();
  persistState();
}

function resetPlan() {
  const confirmed = window.confirm("Очистить текущий расчет и начать новый?");
  if (!confirmed) {
    return;
  }

  state = cloneDefaultState();
  state.stages = [createEmptyStage(1)];
  planNameInput.value = "";
  gelIntervalInput.value = "";
  render();
  persistState();
}

function updateError(row, field, message) {
  row.querySelector(`[data-error-for="${field}"]`).textContent = message ?? "";
}

function validateInterval(rawValue) {
  const normalized = normalizeNumber(rawValue);
  if (normalized === null || normalized <= 0) {
    return { value: null, error: "Укажите интервал гелей больше 0 минут." };
  }

  return { value: Math.round(normalized), error: null };
}

function computeStage(stage, gelInterval, index) {
  const errors = {
    name: null,
    distance: null,
    elevation: null,
    speed: null
  };

  const name = stage.name.trim() || `Этап ${index + 1}`;
  const distance = normalizeNumber(stage.distance);
  const elevation = normalizeNumber(stage.elevation);
  const speedDetails = parseSpeed(stage.speedUnit, stage.speedValue);

  if (distance === null || distance <= 0) {
    errors.distance = "Километраж должен быть больше 0.";
  }

  if (elevation === null && String(stage.elevation).trim() !== "") {
    errors.elevation = "Набор высоты должен быть 0 или больше.";
  }

  if (elevation !== null && elevation < 0) {
    errors.elevation = "Набор высоты должен быть 0 или больше.";
  }

  if (speedDetails.error) {
    errors.speed = speedDetails.error;
  }

  const safeDistance = distance && distance > 0 ? distance : 0;
  const safeElevation = elevation && elevation >= 0 ? elevation : 0;
  const adjustedDistanceKm = safeDistance + safeElevation / 100;
  let stageMinutes = 0;
  let gels = 0;

  if (!errors.distance && !errors.elevation && !errors.speed && speedDetails.minutesPerKm !== null) {
    stageMinutes = Math.round(adjustedDistanceKm * speedDetails.minutesPerKm);
    if (gelInterval) {
      gels = Math.max(0, Math.floor((stageMinutes - 1) / gelInterval));
    }
  }

  return {
    stage: {
      ...stage,
      name
    },
    errors,
    adjustedDistanceKm,
    stageMinutes,
    gels
  };
}

function parseSpeed(unit, rawValue) {
  const trimmed = String(rawValue ?? "").trim();
  if (!trimmed) {
    return {
      minutesPerKm: null,
      error: "Укажите скорость или темп."
    };
  }

  if (unit === "pace") {
    const paceMatch = trimmed.match(/^(\d{1,2}):([0-5]\d)$/);
    if (!paceMatch) {
      return {
        minutesPerKm: null,
        error: "Для темпа используйте формат мм:сс, например 6:30."
      };
    }

    const minutes = Number(paceMatch[1]);
    const seconds = Number(paceMatch[2]);
    const totalMinutes = minutes + seconds / 60;
    if (totalMinutes <= 0) {
      return {
        minutesPerKm: null,
        error: "Темп должен быть больше 0."
      };
    }

    return {
      minutesPerKm: totalMinutes,
      error: null
    };
  }

  const speed = normalizeNumber(trimmed);
  if (speed === null || speed <= 0) {
    return {
      minutesPerKm: null,
      error: "Скорость должна быть больше 0."
    };
  }

  return {
    minutesPerKm: 60 / speed,
    error: null
  };
}

function normalizeNumber(rawValue) {
  const trimmed = String(rawValue ?? "").trim();
  if (!trimmed) {
    return null;
  }

  const normalized = Number(trimmed.replace(",", "."));
  return Number.isFinite(normalized) ? normalized : null;
}

function updateSummary(computedStages) {
  const totals = computedStages.reduce((accumulator, computedStage) => {
    const distance = normalizeNumber(computedStage.stage.distance) ?? 0;
    const elevation = normalizeNumber(computedStage.stage.elevation) ?? 0;

    return {
      stages: accumulator.stages + 1,
      distance: accumulator.distance + Math.max(0, distance),
      elevation: accumulator.elevation + Math.max(0, elevation),
      adjusted: accumulator.adjusted + computedStage.adjustedDistanceKm,
      time: accumulator.time + computedStage.stageMinutes,
      gels: accumulator.gels + computedStage.gels
    };
  }, {
    stages: 0,
    distance: 0,
    elevation: 0,
    adjusted: 0,
    time: 0,
    gels: 0
  });

  summaryNodes.stages.textContent = String(totals.stages);
  summaryNodes.distance.textContent = formatDistance(totals.distance);
  summaryNodes.elevation.textContent = `${Math.round(totals.elevation)} м`;
  summaryNodes.adjusted.textContent = formatDistance(totals.adjusted);
  summaryNodes.time.textContent = formatMinutesAsTime(totals.time);
  summaryNodes.gels.textContent = String(totals.gels);
}

function formatDistance(value) {
  return `${value.toFixed(1)} км`;
}

function formatMinutesAsTime(totalMinutes) {
  const safeMinutes = Math.max(0, Math.round(totalMinutes));
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  return `${hours}:${String(minutes).padStart(2, "0")}`;
}

function exportCsv() {
  const intervalValidation = validateInterval(state.gelIntervalMinutes);
  const computedStages = state.stages.map((stage, index) => computeStage(stage, intervalValidation.value, index));
  const planTitle = state.planName.trim() || "Расчет трейла";

  const rows = [
    ["Название расчета", planTitle],
    ["Интервал гелей, мин", intervalValidation.value ?? ""],
    [],
    ["Этап", "Км", "Набор, м", "Режим", "Скорость/темп", "Приведенные км", "Время", "Гели"]
  ];

  computedStages.forEach((computedStage) => {
    rows.push([
      computedStage.stage.name,
      formatCsvNumber(computedStage.stage.distance),
      formatCsvInteger(computedStage.stage.elevation),
      computedStage.stage.speedUnit === "kmh" ? "км/ч" : "мин/км",
      formatCsvSpeedValue(computedStage.stage.speedUnit, computedStage.stage.speedValue),
      formatCsvDecimal(computedStage.adjustedDistanceKm, 1),
      formatMinutesAsTime(computedStage.stageMinutes),
      String(computedStage.gels)
    ]);
  });

  rows.push([]);
  rows.push([
    "Итоги",
    summaryNodes.distance.textContent,
    summaryNodes.elevation.textContent,
    "",
    "",
    summaryNodes.adjusted.textContent,
    summaryNodes.time.textContent,
    summaryNodes.gels.textContent
  ]);

  const csv = rows
    .map((row) => row.map(escapeCsvCell).join(";"))
    .join("\r\n");

  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = slugify(planTitle) || "trail-plan";
  link.download += ".csv";
  link.click();
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value) {
  const stringValue = String(value ?? "");
  return `"${stringValue.replaceAll('"', '""')}"`;
}

function slugify(value) {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
}

function cloneDefaultState() {
  return JSON.parse(JSON.stringify(defaultState));
}

function createId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `stage-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function captureFocusState() {
  const activeElement = document.activeElement;
  if (!activeElement || !activeElement.matches("[data-role], #plan-name, #gel-interval")) {
    return null;
  }

  return {
    identifier: activeElement.dataset.role ?? activeElement.id,
    stageRowId: activeElement.closest(".stage-row")?.dataset.stageId ?? null,
    selectionStart: typeof activeElement.selectionStart === "number" ? activeElement.selectionStart : null,
    selectionEnd: typeof activeElement.selectionEnd === "number" ? activeElement.selectionEnd : null
  };
}

function restoreFocusState(focusState) {
  if (!focusState) {
    return;
  }

  let target = null;
  if (focusState.stageRowId) {
    const row = stagesBody.querySelector(`[data-stage-id="${focusState.stageRowId}"]`);
    target = row?.querySelector(`[data-role="${focusState.identifier}"]`) ?? null;
  } else if (focusState.identifier === "plan-name") {
    target = planNameInput;
  } else if (focusState.identifier === "gel-interval") {
    target = gelIntervalInput;
  }

  if (!target) {
    return;
  }

  target.focus({ preventScroll: true });
  if (focusState.selectionStart !== null && focusState.selectionEnd !== null && typeof target.setSelectionRange === "function") {
    target.setSelectionRange(focusState.selectionStart, focusState.selectionEnd);
  }
}

function formatCsvNumber(rawValue) {
  const normalized = normalizeNumber(rawValue);
  if (normalized === null) {
    return rawValue ?? "";
  }

  return formatCsvLocalizedNumber(rawValue);
}

function formatCsvInteger(rawValue) {
  const normalized = normalizeNumber(rawValue);
  if (normalized === null) {
    return rawValue ?? "";
  }

  return String(Math.round(normalized));
}

function formatCsvSpeedValue(unit, rawValue) {
  if (unit === "pace") {
    return rawValue ?? "";
  }

  return formatCsvNumber(rawValue);
}

function formatCsvDecimal(value, fractionDigits) {
  return value.toFixed(fractionDigits).replace(".", ",");
}

function formatCsvLocalizedNumber(rawValue) {
  return String(rawValue).trim().replace(".", ",");
}
