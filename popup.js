/**
 * Auto Scroll Popup Script
 * 控制面板逻辑
 */

// ===== DOM 引用 =====
const statusBadge = document.getElementById('statusBadge');
const progressFill = document.getElementById('progressFill');
const progressText = document.getElementById('progressText');
const btnToggle = document.getElementById('btnToggle');
const btnScrollTop = document.getElementById('btnScrollTop');
const btnScrollBottom = document.getElementById('btnScrollBottom');
const btnDown = document.getElementById('btnDown');
const btnUp = document.getElementById('btnUp');
const speedRange = document.getElementById('speedRange');
const speedValue = document.getElementById('speedValue');
const intervalRange = document.getElementById('intervalRange');
const intervalValue = document.getElementById('intervalValue');
const stepIntervalRange = document.getElementById('stepIntervalRange');
const stepIntervalValue = document.getElementById('stepIntervalValue');
const smoothConfig = document.getElementById('smoothConfig');
const stepConfig = document.getElementById('stepConfig');
const modeRadios = document.querySelectorAll('input[name="mode"]');

// ===== 状态 =====
let isRunning = false;
let direction = 'down';
let mode = 'smooth';
let statusPollId = null;

// ===== 工具函数 =====

/** 获取当前活动 tab */
async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

/** 向 content script 发送消息 */
async function sendToContent(message) {
  const tab = await getActiveTab();
  if (!tab?.id) return null;
  try {
    return await chrome.tabs.sendMessage(tab.id, message);
  } catch (e) {
    // content script 可能还未注入（如 chrome:// 页面）
    console.warn('无法连接到页面:', e.message);
    return null;
  }
}

/** 注入 content script（如果尚未注入） */
async function ensureContentScript() {
  const tab = await getActiveTab();
  if (!tab?.id) return false;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['content.js']
    });
  } catch (_) {
    // 已注入或无权限，忽略
  }
  return true;
}

// ===== UI 更新 =====

function setRunning(running) {
  isRunning = running;
  if (running) {
    btnToggle.textContent = '⏹ 停止滚动';
    btnToggle.classList.add('is-running');
    statusBadge.textContent = '滚动中';
    statusBadge.className = 'badge badge--running';
    startStatusPoll();
  } else {
    btnToggle.textContent = '▶ 开始滚动';
    btnToggle.classList.remove('is-running');
    statusBadge.textContent = '已停止';
    statusBadge.className = 'badge badge--stopped';
    stopStatusPoll();
  }
}

function updateProgress(progress) {
  const pct = Math.min(100, Math.max(0, progress));
  progressFill.style.width = pct + '%';
  progressText.textContent = pct + '%';
}

function updateModeUI() {
  if (mode === 'smooth') {
    smoothConfig.classList.remove('hidden');
    stepConfig.classList.add('hidden');
  } else {
    smoothConfig.classList.add('hidden');
    stepConfig.classList.remove('hidden');
  }
}

// ===== 状态轮询 =====

function startStatusPoll() {
  if (statusPollId) return;
  statusPollId = setInterval(async () => {
    const res = await sendToContent({ type: 'GET_STATUS' });
    if (res) {
      updateProgress(res.progress);
      if (!res.active && isRunning) {
        // 页面滚动到底/顶，自动停止
        setRunning(false);
      }
    }
  }, 500);
}

function stopStatusPoll() {
  if (statusPollId) {
    clearInterval(statusPollId);
    statusPollId = null;
  }
}

// ===== 事件绑定 =====

// 开始/停止
btnToggle.addEventListener('click', async () => {
  if (isRunning) {
    await sendToContent({ type: 'STOP_SCROLL' });
    setRunning(false);
  } else {
    await ensureContentScript();
    const config = buildConfig();
    const res = await sendToContent({ type: 'START_SCROLL', config });
    if (res?.success) {
      setRunning(true);
    } else {
      showError('无法在此页面运行（如 chrome:// 页面不支持）');
    }
  }
});

// 回到顶部
btnScrollTop.addEventListener('click', async () => {
  await ensureContentScript();
  await sendToContent({ type: 'STOP_SCROLL' });
  const tab = await getActiveTab();
  if (tab?.id) {
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.scrollTo({ top: 0, behavior: 'smooth' })
    });
  }
  setRunning(false);
  updateProgress(0);
});

// 跳到底部
btnScrollBottom.addEventListener('click', async () => {
  await ensureContentScript();
  await sendToContent({ type: 'STOP_SCROLL' });
  const tab = await getActiveTab();
  if (tab?.id) {
    chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })
    });
  }
  setRunning(false);
  updateProgress(100);
});

// 方向切换
[btnDown, btnUp].forEach(btn => {
  btn.addEventListener('click', () => {
    direction = btn.dataset.dir;
    btnDown.classList.toggle('dir-btn--active', direction === 'down');
    btnUp.classList.toggle('dir-btn--active', direction === 'up');
    // 如果正在运行，实时更新方向
    if (isRunning) {
      sendToContent({ type: 'UPDATE_CONFIG', config: { direction } });
    }
    saveSettings();
  });
});

// 模式切换
modeRadios.forEach(radio => {
  radio.addEventListener('change', () => {
    mode = radio.value;
    updateModeUI();
    saveSettings();
  });
});

// 速度滑块
speedRange.addEventListener('input', () => {
  const v = speedRange.value;
  speedValue.textContent = v + ' px';
  if (isRunning) {
    sendToContent({ type: 'UPDATE_CONFIG', config: { speed: Number(v) } });
  }
  saveSettings();
});

// 间隔滑块
intervalRange.addEventListener('input', () => {
  const v = intervalRange.value;
  intervalValue.textContent = v + ' ms';
  if (isRunning) {
    sendToContent({ type: 'UPDATE_CONFIG', config: { interval: Number(v) } });
  }
  saveSettings();
});

// 分步间隔滑块
stepIntervalRange.addEventListener('input', () => {
  const v = stepIntervalRange.value;
  stepIntervalValue.textContent = v + ' s';
  saveSettings();
});

// ===== 配置构建 =====

function buildConfig() {
  return {
    speed: Number(speedRange.value),
    interval: Number(intervalRange.value),
    stepInterval: Number(stepIntervalRange.value) * 1000,
    direction,
    mode
  };
}

// ===== 持久化设置 =====

function saveSettings() {
  chrome.storage.local.set({
    autoScrollSettings: {
      speed: speedRange.value,
      interval: intervalRange.value,
      stepInterval: stepIntervalRange.value,
      direction,
      mode
    }
  });
}

async function loadSettings() {
  const data = await chrome.storage.local.get('autoScrollSettings');
  const s = data.autoScrollSettings;
  if (!s) return;

  if (s.speed) {
    speedRange.value = s.speed;
    speedValue.textContent = s.speed + ' px';
  }
  if (s.interval) {
    intervalRange.value = s.interval;
    intervalValue.textContent = s.interval + ' ms';
  }
  if (s.stepInterval) {
    stepIntervalRange.value = s.stepInterval;
    stepIntervalValue.textContent = s.stepInterval + ' s';
  }
  if (s.direction) {
    direction = s.direction;
    btnDown.classList.toggle('dir-btn--active', direction === 'down');
    btnUp.classList.toggle('dir-btn--active', direction === 'up');
  }
  if (s.mode) {
    mode = s.mode;
    modeRadios.forEach(r => { r.checked = r.value === mode; });
    updateModeUI();
  }
}

// ===== 错误提示 =====

function showError(msg) {
  statusBadge.textContent = '⚠ ' + msg;
  statusBadge.className = 'badge badge--stopped';
  setTimeout(() => {
    statusBadge.textContent = '已停止';
  }, 3000);
}

// ===== 监听 content script 消息 =====

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === 'SCROLL_ENDED') {
    setRunning(false);
  }
});

// ===== 初始化 =====

async function init() {
  await loadSettings();

  // 查询当前页面滚动状态
  const res = await sendToContent({ type: 'GET_STATUS' });
  if (res) {
    updateProgress(res.progress);
    if (res.active) {
      setRunning(true);
    }
  }
}

init();
