import "./styles.css";

const STEP_OPTIONS = {
  mm: [
    { label: "0.1", mm: 0.1 },
    { label: "1", mm: 1 },
    { label: "5", mm: 5 },
    { label: "10", mm: 10 },
    { label: "20", mm: 20 },
  ],
  in: [
    { label: "0.01", mm: 0.01 * 25.4 },
    { label: "0.1", mm: 0.1 * 25.4 },
    { label: "0.25", mm: 0.25 * 25.4 },
    { label: "0.5", mm: 0.5 * 25.4 },
  ],
  frac: [
    { label: "1/64", mm: (1 / 64) * 25.4 },
    { label: "1/8", mm: (1 / 8) * 25.4 },
    { label: "1/4", mm: (1 / 4) * 25.4 },
    { label: "1/2", mm: (1 / 2) * 25.4 },
    { label: "1", mm: 25.4 },
  ],
};

let stepMM = STEP_OPTIONS.mm[1].mm;
let zMM = 0;
let motorEnabled = true;
let saveMode = false;
let memory = Array(8).fill(null);
let probeActive = false;
let pendingMotorCommand = null;

function getHostIP() {
  const fromQuery = new URLSearchParams(location.search).get("ip");
  if (fromQuery) {
    localStorage.setItem("hostIP", fromQuery);
    return fromQuery;
  }
  if (location.hostname && location.hostname !== "localhost") {
    return location.hostname;
  }
  return localStorage.getItem("hostIP") || "192.168.0.1";
}

let hostIP = getHostIP();
let ws = null;
let wsReconnectTimer = null;

const zDisplayMM = document.getElementById("zDisplayMM");
const zDisplayIN = document.getElementById("zDisplayIN");
const zDisplayFRAC = document.getElementById("zDisplayFRAC");
const stepOptionsMM = document.getElementById("stepOptionsMM");
const stepOptionsIN = document.getElementById("stepOptionsIN");
const stepOptionsFRAC = document.getElementById("stepOptionsFRAC");
const statusPill = document.getElementById("statusPill");
const messageBox = document.getElementById("messageBox");
const memorySection = document.getElementById("memorySection");
const memorySlots = document.getElementById("memorySlots");
const saveBtn = document.getElementById("saveBtn");
const probeBtn = document.getElementById("probeBtn");
const zeroBtn = document.getElementById("zeroBtn");
const motorBtn = document.getElementById("motorBtn");
const resetBtn = document.getElementById("resetBtn");
const hardResetBtn = document.getElementById("hardResetBtn");
const clearAlarmBtn = document.getElementById("clearAlarmBtn");
const homeUpBtn = document.getElementById("homeUpBtn");
const homeDownBtn = document.getElementById("homeDownBtn");
const jogUpBtn = document.getElementById("jogUpBtn");
const jogDownBtn = document.getElementById("jogDownBtn");
const stepUpBtn = document.getElementById("stepUpBtn");
const stepDownBtn = document.getElementById("stepDownBtn");

function mmToIn(mm) {
  return mm / 25.4;
}

function mmToFraction(mm) {
  const inches = mmToIn(mm);
  const sign = inches < 0 ? "-" : "+";
  const whole = Math.floor(Math.abs(inches));
  const frac = Math.abs(inches) - whole;
  const denom = 64;
  let numer = Math.round(frac * denom);
  if (numer === 0) return `${sign}${whole}`;
  if (numer === denom) return `${sign}${whole + 1}`;
  function gcd(a, b) {
    return b ? gcd(b, a % b) : a;
  }
  const g = gcd(numer, denom);
  numer /= g;
  const d = denom / g;
  return `${sign}${whole ? whole + " " : ""}${numer}/${d}`;
}

function formatZ(mm, mode) {
  if (mode === "mm") return `${mm >= 0 ? "+" : ""}${mm.toFixed(3)}`;
  if (mode === "in")
    return `${mmToIn(mm) >= 0 ? "+" : ""}${mmToIn(mm).toFixed(4)}`;
  return mmToFraction(mm);
}

function renderStepRow(container, options) {
  container.innerHTML = "";
  options.forEach((opt) => {
    const btn = document.createElement("button");
    btn.className = "step-option" + (opt.mm === stepMM ? " active" : "");
    btn.textContent = opt.label;
    btn.onclick = () => {
      stepMM = opt.mm;
      renderStepOptions();
    };
    container.appendChild(btn);
  });
}

function renderStepOptions() {
  renderStepRow(stepOptionsMM, STEP_OPTIONS.mm);
  renderStepRow(stepOptionsIN, STEP_OPTIONS.in);
  renderStepRow(stepOptionsFRAC, STEP_OPTIONS.frac);
}

function updateDisplays() {
  zDisplayMM.textContent = formatZ(zMM, "mm");
  zDisplayIN.textContent = formatZ(zMM, "in");
  zDisplayFRAC.textContent = formatZ(zMM, "frac");
}

function setStatus(mode, text) {
  statusPill.className = "status-pill " + mode;
  statusPill.textContent = text;
}

let messageOwner = null;

function showMessage(owner, text) {
  messageOwner = owner;
  messageBox.textContent = text;
  messageBox.classList.add("visible");
}

function clearMessage(owner) {
  if (messageOwner !== owner) return;
  messageOwner = null;
  messageBox.classList.remove("visible");
}

function pulse(btn) {
  const rect = btn.getBoundingClientRect();
  const ripple = document.createElement("span");
  ripple.className = "ripple";
  ripple.style.width = ripple.style.height =
    Math.max(rect.width, rect.height) + "px";
  ripple.style.left =
    rect.width / 2 - Math.max(rect.width, rect.height) / 2 + "px";
  ripple.style.top =
    rect.height / 2 - Math.max(rect.width, rect.height) / 2 + "px";
  btn.appendChild(ripple);
  setTimeout(() => ripple.remove(), 400);
}

const REALTIME_CHARS = new Set(["~", "!", "\x85"]);

function sendGcode(line) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  console.log("%c→ WS", "color:#29b6f6", line);
  ws.send(REALTIME_CHARS.has(line) ? line : line + "\n");
}

function moveTo(mm, reason = "READY") {
  const delta = mm - zMM;
  setStatus("moving", reason);
  sendGcode(`$J=G91 G21 Z${delta.toFixed(4)} F500`);
}

function stepMove(dir, btn) {
  if (!motorEnabled) return;
  pulse(btn);
  const delta = stepMM * (dir === "up" ? 1 : -1);
  moveTo(zMM + delta, dir === "up" ? "STEP UP" : "STEP DOWN");
}

function jogStart(dir, btn) {
  if (!motorEnabled) return;
  pulse(btn);
  setStatus("moving", dir === "up" ? "JOG UP" : "JOG DOWN");
  const delta = dir === "up" ? 1000 : -1000;
  sendGcode(`$J=G91 G21 Z${delta} F500`);
}

function jogStop() {
  sendGcode("\x85");
  setStatus("ready", "READY");
}

function homeUp(btn) {
  pulse(btn);
  sendGcode("$/axes/z/homing/positive_direction=true");
  sendGcode("$H");
  setStatus("moving", "HOME UP");
}

function homeDown(btn) {
  pulse(btn);
  sendGcode("$/axes/z/homing/positive_direction=false");
  sendGcode("$H");
  setStatus("moving", "HOME DOWN");
}

function probe(btn) {
  if (probeActive) return;
  pulse(btn);
  probeActive = true;
  btn.classList.add("probing");
  setStatus("probing", "PROBING");
  sendGcode("G38.2 G91 Z-25 F100");
}

function zeroZ(btn) {
  pulse(btn);
  sendGcode("G92 Z0");
}

function applyMotorState(enabled) {
  motorEnabled = enabled;
  document.body.classList.toggle("motor-off", !enabled);
  motorBtn.classList.toggle("motor-on", enabled);
  motorBtn.classList.toggle("motor-off-state", !enabled);
  motorBtn.textContent = enabled ? "● MOTOR ON" : "● MOTOR OFF";
}

function toggleMotor(btn) {
  const requested = !motorEnabled;
  pendingMotorCommand = requested;
  sendGcode(requested ? "$MI" : "$MD");
}

function toggleSaveMode() {
  saveMode = !saveMode;
  saveBtn.classList.toggle("active", saveMode);
  memorySection.classList.toggle("save-mode", saveMode);
}

function renderMemory() {
  memorySlots.innerHTML = "";
  memory.forEach((val, i) => {
    const slot = document.createElement("button");
    slot.className = "mem-slot" + (val !== null ? " has-value" : "");
    slot.innerHTML = `
      <div class="mem-num">M${i + 1}</div>
      <div class="mem-z ${val === null ? "empty" : ""}">${
        val === null ? "·" : formatZ(val, "mm")
      }</div>
    `;
    slot.onclick = () => onMemorySlot(i, slot);
    memorySlots.appendChild(slot);
  });
}

function onMemorySlot(i, el) {
  pulse(el);
  if (saveMode) {
    memory[i] = zMM;
    renderMemory();
    const newEl = memorySlots.children[i];
    newEl.classList.add("flash");
    setTimeout(() => newEl.classList.remove("flash"), 250);
    toggleSaveMode();
  } else if (memory[i] !== null) {
    moveTo(memory[i], `GOTO M${i + 1}`);
  }
}


const ALARM_MESSAGES = {
  1: "Hard limit triggered. Position lost, re-home.",
  2: "Soft limit. Move exceeds travel.",
  3: "Reset while in motion. Position lost, re-home.",
  4: "Probe fail. Probe already triggered before cycle start.",
  5: "Probe fail. No contact within programmed travel.",
  6: "Homing fail. Reset during homing cycle.",
  7: "Homing fail. Safety door opened during homing.",
  8: "Homing fail. Could not clear limit switch on pulloff.",
  9: "Homing fail. Limit switch not found in search distance.",
};

const ERROR_MESSAGES = {};

let lastAlarmDetail = "Code unknown";
let alarmQueried = false;

function handleStatusReport(line) {
  // FluidNC: <Idle|WPos:0.000,0.000,-12.345|FS:0,0>
  const state = /^<(\w+)/.exec(line);
  const wpos = /WPos:(-?[\d.]+),(-?[\d.]+),(-?[\d.]+)/.exec(line);
  if (wpos) {
    zMM = parseFloat(wpos[3]);
    updateDisplays();
  }
  if (state) {
    const s = state[1].toLowerCase();
    clearAlarmBtn.classList.toggle("visible", s === "alarm");
    if (s === "alarm") {
      if (!alarmQueried) {
        alarmQueried = true;
        sendGcode("$A");
      }
      setStatus("error", "ALARM");
      showMessage("alarm", lastAlarmDetail);
    } else if (s === "hold") setStatus("error", "HOLD");
    else if (s === "jog" || s === "run") setStatus("moving", s.toUpperCase());
    else if (s === "home") setStatus("moving", "HOMING");
    else {
      lastAlarmDetail = "Code unknown";
      alarmQueried = false;
      clearMessage("alarm");
      setStatus("ready", "READY");
    }
  }
  if (/\[PRB:/.test(line)) {
    probeActive = false;
    document.querySelectorAll(".probing").forEach((b) => b.classList.remove("probing"));
    setStatus("ready", "PROBE OK");
    setTimeout(() => setStatus("ready", "READY"), 800);
  }
}

function connectWS() {
  if (wsReconnectTimer) {
    clearTimeout(wsReconnectTimer);
    wsReconnectTimer = null;
  }
  setStatus("off", "CONNECTING");
  ws = new WebSocket(`ws://${hostIP}/`);
  ws.onopen = () => {
    sendGcode("$Report/Status=0");
    sendGcode("$e");
  };
  ws.onclose = () => {
    setStatus("error", "OFFLINE");
    wsReconnectTimer = setTimeout(connectWS, 2000);
  };
  ws.onerror = () => ws.close();
  ws.onmessage = (ev) => {
    Promise.resolve(ev.data instanceof Blob ? ev.data.text() : String(ev.data)).then(
      (text) => {
        text
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .forEach((line) => {
            console.log("%c← WS", "color:#00e676", line);
            if (line.startsWith("<")) handleStatusReport(line);
            else if (line.startsWith("ALARM:")) {
              const code = parseInt(line.slice(6), 10);
              const msg = ALARM_MESSAGES[code] || "Unknown alarm.";
              lastAlarmDetail = `ALARM ${code}: ${msg}`;
              setStatus("error", "ALARM");
              showMessage("alarm", lastAlarmDetail);
            } else if (line.startsWith("Active alarm:")) {
              const code = parseInt(line.slice(14).trim(), 10);
              const msg = ALARM_MESSAGES[code] || "Unknown alarm.";
              lastAlarmDetail = `ALARM ${code}: ${msg}`;
              setStatus("error", "ALARM");
              showMessage("alarm", lastAlarmDetail);
            } else if (line.startsWith("error:")) {
              pendingMotorCommand = null;
              const code = parseInt(line.slice(6), 10);
              const msg = ERROR_MESSAGES[code] || "Unknown error.";
              setStatus("error", "ERROR");
              showMessage("error", `ERROR ${code}: ${msg}`);
            } else if (line === "ok") {
              clearMessage("error");
              if (pendingMotorCommand !== null) {
                applyMotorState(pendingMotorCommand);
                pendingMotorCommand = null;
              }
            } else {
              const errEntry = /^(\d+):\s(.+)/.exec(line);
              if (errEntry) ERROR_MESSAGES[parseInt(errEntry[1], 10)] = errEntry[2];
            }
          });
      }
    );
  };
}

function setHostIP(ip) {
  hostIP = ip;
  localStorage.setItem("hostIP", ip);
  if (ws) ws.close();
  connectWS();
}

statusPill.addEventListener("click", () => {
  const next = prompt("FluidNC host IP:", hostIP);
  if (next && next !== hostIP) setHostIP(next.trim());
});

motorBtn.addEventListener("click", () => toggleMotor(motorBtn));

resetBtn.addEventListener("click", () => {
  setStatus("off", "SOFT RESET");
  sendGcode("\x18");
});
hardResetBtn.addEventListener("click", () => {
  setStatus("off", "HARD RESET");
  sendGcode("$Bye");
});
clearAlarmBtn.addEventListener("click", () => sendGcode("$X"));
homeUpBtn.addEventListener("click", () => homeUp(homeUpBtn));
probeBtn.addEventListener("click", () => probe(probeBtn));
zeroBtn.addEventListener("click", () => zeroZ(zeroBtn));
homeDownBtn.addEventListener("click", () => homeDown(homeDownBtn));
stepUpBtn.addEventListener("click", () => stepMove("up", stepUpBtn));
stepDownBtn.addEventListener("click", () => stepMove("down", stepDownBtn));
saveBtn.addEventListener("click", toggleSaveMode);

for (const [btn, dir] of [
  [jogUpBtn, "up"],
  [jogDownBtn, "down"],
]) {
  btn.addEventListener("pointerdown", () => jogStart(dir, btn));
  btn.addEventListener("pointerup", jogStop);
  btn.addEventListener("pointerleave", jogStop);
  btn.addEventListener("pointercancel", jogStop);
}

renderMemory();
renderStepOptions();
updateDisplays();
connectWS();
setInterval(() => sendGcode("?"), 500);
