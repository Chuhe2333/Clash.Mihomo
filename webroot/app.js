(() => {
  const PID_FILE = "/data/clash/run/clash.pid";
  const RESTART_SCRIPT_FILE = "/data/clash/run/webui_restart.sh";
  const RESTART_STATUS_FILE = "/data/clash/run/webui_restart.status";

  const LOG_SOURCES = {
    run: {
      key: "run",
      title: "运行日志",
      path: "/data/clash/run/run.logs",
      sample: `[13:30:01]info: Clash内核已启动.
[13:30:02]info: 开启Tun模式.
[13:30:02]info: iptables规则已应用.
`,
    },
    kernel: {
      key: "kernel",
      title: "内核日志",
      path: "/data/clash/run/kernel.log",
      sample: `time="2026-12-21T13:30:01+08:00" level=info msg="Start initial configuration in progress"
time="2026-12-21T13:30:01+08:00" level=info msg="RESTful API listening at: [::]:9090"
time="2026-12-21T13:30:01+08:00" level=info msg="Tun adapter listening at: Mihomo(198.18.0.1)"
`,
    },
  };

  const TARGETS = {
    template: {
      key: "template",
      title: "配置文件",
      path: "/data/clash/template",
      checkProxies: false,
      sample: `mixed-port: 7890
allow-lan: false
mode: Rule
geodata-mode: true
external-controller: 0.0.0.0:9090
tun:
  enable: true
  device: Mihomo
  stack: system
  auto-route: true
`,
    },
    config: {
      key: "config",
      title: "订阅与规则",
      path: "/data/clash/config.yaml",
      checkProxies: true,
      sample: `proxies:
proxy-providers:
  订阅名字: {interval: 3600, type: http, url: "链接"}
proxy-groups:
  - {name: "PROXY", type: select, url: 'http://www.gstatic.com/generate_204', interval: 300, include-all: true}
rules:
  - GEOSITE,PRIVATE,DIRECT
  - GEOSITE,CN,DIRECT
  - GEOIP,PRIVATE,DIRECT
  - GEOIP,CN,DIRECT
  - MATCH,PROXY
`,
    },
  };

  const homeView = document.getElementById("home-view");
  const editorView = document.getElementById("editor-view");
  const logView = document.getElementById("log-view");
  const openTemplateBtn = document.getElementById("open-template-btn");
  const openConfigBtn = document.getElementById("open-config-btn");
  const openLogsBtn = document.getElementById("open-logs-btn");
  const backBtn = document.getElementById("back-btn");
  const editorHeading = document.getElementById("editor-heading");
  const editorPathBadge = document.getElementById("editor-path-badge");

  const logBackBtn = document.getElementById("log-back-btn");
  const logReloadBtn = document.getElementById("log-reload-btn");
  const logHeading = document.getElementById("log-heading");
  const logPathBadge = document.getElementById("log-path-badge");
  const logContent = document.getElementById("log-content");
  const logStats = document.getElementById("log-stats");
  const logTabs = Array.from(document.querySelectorAll(".log-tab"));

  const editor = document.getElementById("config-editor");
  const lineNumbers = document.getElementById("line-numbers");
  const editorStats = document.getElementById("editor-stats");
  const dirtyBadge = document.getElementById("dirty-badge");
  const warningBox = document.getElementById("config-warning");
  const warningText = document.getElementById("config-warning-text");
  const statusPill = document.getElementById("kernel-status");
  const statusLabel = statusPill.querySelector(".status-label");
  const reloadBtn = document.getElementById("reload-btn");
  const saveBtn = document.getElementById("save-btn");
  const restartBtn = document.getElementById("restart-btn");
  const restartBtnLabel = document.getElementById("restart-btn-label");
  const toastEl = document.getElementById("toast");
  const toastIcon = document.getElementById("toast-icon");
  const toastMessage = document.getElementById("toast-message");

  let currentTarget = null;
  let currentLogKey = "run";
  let returnViewFromLog = "home";
  let skipNextPopConfirm = false;
  let savedContent = "";
  let isBusy = false;
  let isRestarting = false;
  let restartPollTimer = null;
  let toastTimer = null;
  let callbackSeq = 0;

  const hasKsuBridge = () =>
    typeof window.ksu !== "undefined" && typeof window.ksu.exec === "function";

  function ksuExec(command, options = {}) {
    return new Promise((resolve, reject) => {
      if (!hasKsuBridge()) {
        reject(new Error("未检测到 KernelSU / APatch WebUI 环境"));
        return;
      }
      const cbName = `__clash_exec_cb_${Date.now()}_${++callbackSeq}`;
      window[cbName] = (errno, stdout, stderr) => {
        delete window[cbName];
        resolve({
          errno: Number(errno),
          stdout: typeof stdout === "string" ? stdout : "",
          stderr: typeof stderr === "string" ? stderr : "",
        });
      };
      try {
        window.ksu.exec(command, JSON.stringify(options), cbName);
      } catch (err) {
        delete window[cbName];
        reject(err);
      }
    });
  }

  function utf8ToBase64(text) {
    const bytes = new TextEncoder().encode(text);
    let binary = "";
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      binary += String.fromCharCode(...bytes.subarray(i, i + step));
    }
    return btoa(binary);
  }

  function base64ToUtf8(b64) {
    const cleaned = b64.replace(/\s+/g, "");
    if (!cleaned) return "";
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder("utf-8").decode(bytes);
  }

  function formatBytes(byteLength) {
    if (byteLength < 1024) return `${byteLength} B`;
    return `${(byteLength / 1024).toFixed(1)} KB`;
  }

  function showToast(message, type = "info", duration = 2800) {
    const icons = {
      success:
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
      error:
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/></svg>',
      warn:
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><path d="M12 9v4M12 17h.01"/></svg>',
      info:
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg>',
    };

    toastEl.dataset.type = type;
    toastIcon.innerHTML = icons[type] || icons.info;
    toastMessage.textContent = message;
    toastEl.hidden = false;

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, duration);
  }

  function setKernelStatus(state, label) {
    statusPill.dataset.state = state;
    statusLabel.textContent = label;
  }

  function setBusy(busy) {
    isBusy = busy;
    backBtn.disabled = busy;
    reloadBtn.disabled = busy;
    saveBtn.disabled = busy;
    restartBtn.disabled = busy || isRestarting;
  }

  function setRestarting(restarting) {
    isRestarting = restarting;
    restartBtn.disabled = isBusy || restarting;
    if (restartBtnLabel) {
      restartBtnLabel.textContent = restarting ? "重启中…" : "重启内核";
    }
  }

  function updateEditorDecorations() {
    const value = editor.value;
    const lines = value.split("\n").length;
    const nums = [];
    for (let i = 1; i <= lines; i++) {
      nums.push(i);
    }
    lineNumbers.textContent = nums.join("\n");

    const bytes = new TextEncoder().encode(value).length;
    editorStats.textContent = `${lines} 行 · ${formatBytes(bytes)}`;

    const dirty = value !== savedContent;
    dirtyBadge.hidden = !dirty;

    if (currentTarget && currentTarget.checkProxies) {
      const hasProxiesHeader = /^proxies:/m.test(value);
      if (value.trim() && !hasProxiesHeader) {
        warningText.textContent =
          "未检测到以 proxies: 开头的行，模块合并模板时将无法提取节点与规则，请保留 proxies: 字段。";
        warningBox.hidden = false;
        return;
      }
    }
    warningBox.hidden = true;
  }

  async function refreshKernelStatus() {
    if (!hasKsuBridge()) {
      setKernelStatus("preview", "预览模式");
      return;
    }
    try {
      const cmd = `pid=$(cat "${PID_FILE}" 2>/dev/null); if [ -n "$pid" ] && grep -q clash "/proc/$pid/cmdline" 2>/dev/null; then echo running; else echo stopped; fi`;
      const res = await ksuExec(cmd);
      if (res.errno === 0 && res.stdout.trim() === "running") {
        setKernelStatus("running", "内核运行中");
      } else {
        setKernelStatus("stopped", "内核未运行");
      }
    } catch {
      setKernelStatus("stopped", "状态未知");
    }
  }

  function pushViewHistory(state, hash) {
    try {
      window.history.pushState(state, "", hash);
    } catch {
      // Ignore history restrictions in constrained WebViews
    }
  }

  function showHomeView() {
    currentTarget = null;
    editorView.hidden = true;
    logView.hidden = true;
    homeView.hidden = false;
    refreshKernelStatus();
  }

  function openEditorPage(targetKey, fromHistory = false) {
    const target = TARGETS[targetKey];
    if (!target) return;
    currentTarget = target;
    editorHeading.textContent = target.title;
    editorPathBadge.textContent = target.path;
    editor.placeholder = `正在读取 ${target.path} …`;
    savedContent = "";
    editor.value = "";
    updateEditorDecorations();

    homeView.hidden = true;
    logView.hidden = true;
    editorView.hidden = false;
    if (!fromHistory) {
      pushViewHistory({ view: "editor", target: targetKey }, `#editor-${targetKey}`);
    }
    loadCurrentFile(true);
  }

  function goHome(fromPopState = false) {
    if (isBusy) {
      if (fromPopState && currentTarget) {
        pushViewHistory({ view: "editor", target: currentTarget.key }, `#editor-${currentTarget.key}`);
      }
      return;
    }
    if (currentTarget && editor.value !== savedContent) {
      const ok = window.confirm("当前有未保存的修改，确定返回主页并丢弃修改吗？");
      if (!ok) {
        if (fromPopState) {
          pushViewHistory({ view: "editor", target: currentTarget.key }, `#editor-${currentTarget.key}`);
        }
        return;
      }
    }
    if (!fromPopState && window.history.state && window.history.state.view === "editor") {
      skipNextPopConfirm = true;
      window.history.back();
      return;
    }
    showHomeView();
  }

  function updateLogTabUI() {
    logTabs.forEach((tab) => {
      const active = tab.dataset.logKey === currentLogKey;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  async function loadCurrentLog(silent = false) {
    const source = LOG_SOURCES[currentLogKey] || LOG_SOURCES.run;
    logHeading.textContent = source.title;
    logPathBadge.textContent = source.path;
    updateLogTabUI();

    if (!hasKsuBridge()) {
      logContent.textContent = source.sample;
      const lines = source.sample.trim() ? source.sample.trimEnd().split("\n").length : 0;
      logStats.textContent = `${lines} 行（预览）`;
      logContent.scrollTop = logContent.scrollHeight;
      return;
    }

    logReloadBtn.disabled = true;
    try {
      const cmd = `if [ ! -f "${source.path}" ]; then exit 2; fi; BUSYBOX=$(cat /data/adb/modules/Clash.Mihomo/busybox 2>/dev/null); if command -v base64 >/dev/null 2>&1; then tail -n 300 "${source.path}" | base64 | tr -d '\\r\\n'; elif [ -x "$BUSYBOX" ]; then "$BUSYBOX" tail -n 300 "${source.path}" | "$BUSYBOX" base64 | tr -d '\\r\\n'; else tail -n 300 "${source.path}"; fi`;
      const res = await ksuExec(cmd);
      if (res.errno === 0) {
        let text = "";
        try {
          text = base64ToUtf8(res.stdout);
        } catch {
          text = res.stdout;
        }
        const trimmed = text.trimEnd();
        logContent.textContent = trimmed || "（日志为空）";
        const lines = trimmed ? trimmed.split("\n").length : 0;
        logStats.textContent = `${lines} 行`;
        logContent.scrollTop = logContent.scrollHeight;
        if (!silent) showToast(`已刷新${source.title}`, "success", 1800);
      } else if (res.errno === 2) {
        logContent.textContent = `未找到日志文件：${source.path}`;
        logStats.textContent = "0 行";
      } else {
        logContent.textContent = `读取日志失败：${res.stderr.trim() || "请检查 Root 权限"}`;
        logStats.textContent = "读取失败";
      }
    } catch (err) {
      logContent.textContent = `读取日志异常：${err.message}`;
      logStats.textContent = "读取异常";
    } finally {
      logReloadBtn.disabled = false;
    }
  }

  function openLogPage(fromHistory = false) {
    if (!logView.hidden) {
      loadCurrentLog(false);
      return;
    }
    returnViewFromLog = !editorView.hidden ? "editor" : "home";
    homeView.hidden = true;
    editorView.hidden = true;
    logView.hidden = false;
    if (!fromHistory) {
      pushViewHistory({ view: "log", from: returnViewFromLog }, "#logs");
    }
    loadCurrentLog(true);
  }

  function closeLogPage(fromPopState = false) {
    if (!fromPopState && window.history.state && window.history.state.view === "log") {
      window.history.back();
      return;
    }
    logView.hidden = true;
    if (returnViewFromLog === "editor" && currentTarget) {
      editorView.hidden = false;
    } else {
      homeView.hidden = false;
      refreshKernelStatus();
    }
  }

  async function loadCurrentFile(silent = false) {
    if (!currentTarget) return;
    const filePath = currentTarget.path;

    if (!hasKsuBridge()) {
      savedContent = currentTarget.sample;
      editor.value = currentTarget.sample;
      updateEditorDecorations();
      if (!silent) {
        showToast("当前为浏览器预览模式，请在 KernelSU / APatch WebUI 中保存修改", "warn", 3600);
      }
      return;
    }

    setBusy(true);
    try {
      const cmd = `if [ ! -f "${filePath}" ]; then exit 2; fi; BUSYBOX=$(cat /data/adb/modules/Clash.Mihomo/busybox 2>/dev/null); if command -v base64 >/dev/null 2>&1; then base64 "${filePath}" | tr -d '\\r\\n'; elif [ -x "$BUSYBOX" ]; then "$BUSYBOX" base64 "${filePath}" | tr -d '\\r\\n'; else exit 3; fi`;
      const res = await ksuExec(cmd);
      if (res.errno === 0) {
        const decoded = base64ToUtf8(res.stdout);
        savedContent = decoded;
        editor.value = decoded;
        updateEditorDecorations();
        if (!silent) showToast(`已重新加载 ${currentTarget.title}`, "success");
      } else if (res.errno === 2) {
        savedContent = "";
        editor.value = "";
        updateEditorDecorations();
        showToast(`未找到 ${filePath}，可直接编辑并保存创建`, "warn");
      } else {
        const fallback = await ksuExec(`cat "${filePath}"`);
        if (fallback.errno === 0) {
          savedContent = fallback.stdout;
          editor.value = fallback.stdout;
          updateEditorDecorations();
          if (!silent) showToast(`已重新加载 ${currentTarget.title}`, "success");
        } else {
          showToast(`读取失败：${fallback.stderr.trim() || "请检查 Root 权限"}`, "error", 4000);
        }
      }
    } catch (err) {
      showToast(`读取异常：${err.message}`, "error", 4000);
    } finally {
      setBusy(false);
    }
  }

  async function writeTargetFile(filePath, content) {
    const normalized = content.replace(/\r\n/g, "\n");
    const b64 = utf8ToBase64(normalized);
    const tmpB64 = `${filePath}.b64.tmp`;
    const tmpFile = `${filePath}.tmp`;
    const chunkSize = 24000;

    const initRes = await ksuExec(`mkdir -p /data/clash && : > "${tmpB64}"`);
    if (initRes.errno !== 0) {
      throw new Error(initRes.stderr.trim() || "无法创建临时文件");
    }

    for (let offset = 0; offset < b64.length; offset += chunkSize) {
      const chunk = b64.slice(offset, offset + chunkSize);
      const appendRes = await ksuExec(`printf '%s' '${chunk}' >> "${tmpB64}"`);
      if (appendRes.errno !== 0) {
        await ksuExec(`rm -f "${tmpB64}"`).catch(() => {});
        throw new Error(appendRes.stderr.trim() || "写入配置分片失败");
      }
    }

    const decodeCmd = [
      `BUSYBOX=$(cat /data/adb/modules/Clash.Mihomo/busybox 2>/dev/null)`,
      `if command -v base64 >/dev/null 2>&1; then base64 -d "${tmpB64}" > "${tmpFile}"`,
      `elif [ -x "$BUSYBOX" ]; then "$BUSYBOX" base64 -d "${tmpB64}" > "${tmpFile}"`,
      `else rm -f "${tmpB64}" "${tmpFile}"; echo "未找到 base64 命令" >&2; exit 1; fi`,
      `rc=$?; rm -f "${tmpB64}"`,
      `if [ $rc -ne 0 ]; then rm -f "${tmpFile}"; exit $rc; fi`,
      `chown 1000:1000 "${tmpFile}" 2>/dev/null || true`,
      `chmod 0644 "${tmpFile}" 2>/dev/null || true`,
      `mv -f "${tmpFile}" "${filePath}"`,
    ].join("; ");

    const finalizeRes = await ksuExec(decodeCmd);
    if (finalizeRes.errno !== 0) {
      throw new Error(finalizeRes.stderr.trim() || `写入 ${filePath} 失败`);
    }

    savedContent = normalized;
    if (editor.value !== normalized) {
      editor.value = normalized;
    }
    updateEditorDecorations();
  }

  async function handleSave() {
    if (isBusy || !currentTarget) return;
    if (!hasKsuBridge()) {
      showToast("浏览器预览模式无法写入手机文件，请在 KernelSU / APatch 中打开", "warn", 3600);
      return;
    }

    setBusy(true);
    try {
      await writeTargetFile(currentTarget.path, editor.value);
      showToast(`${currentTarget.title} 已保存`, "success");
    } catch (err) {
      showToast(`保存失败：${err.message}`, "error", 4200);
    } finally {
      setBusy(false);
    }
  }

  function stopRestartPolling() {
    if (restartPollTimer) {
      clearTimeout(restartPollTimer);
      restartPollTimer = null;
    }
  }

  function pollRestartStatus(jobId, attempt = 0) {
    stopRestartPolling();
    const maxAttempts = 25;

    restartPollTimer = setTimeout(async () => {
      try {
        const res = await ksuExec(`cat "${RESTART_STATUS_FILE}" 2>/dev/null`);
        const status = res.errno === 0 ? res.stdout.trim() : "";

        if (status === `ok:${jobId}`) {
          setRestarting(false);
          await refreshKernelStatus();
          if (!logView.hidden) loadCurrentLog(true);
          showToast("Mihomo 内核重启成功", "success", 3000);
          return;
        }

        if (status === `fail:${jobId}`) {
          setRestarting(false);
          await refreshKernelStatus();
          if (!logView.hidden) loadCurrentLog(true);
          showToast("内核重启失败，可点击右上角“日志”查看详情", "error", 4800);
          return;
        }
      } catch {
        // Ignore transient poll errors and retry until timeout
      }

      if (attempt + 1 < maxAttempts) {
        pollRestartStatus(jobId, attempt + 1);
      } else {
        setRestarting(false);
        await refreshKernelStatus();
        showToast("重启脚本仍在后台执行，可点击“日志”查看进度", "warn", 4200);
      }
    }, 800);
  }

  async function handleRestartKernel() {
    if (isBusy || isRestarting) return;
    if (!hasKsuBridge()) {
      showToast("浏览器预览模式无法重启内核，请在 KernelSU / APatch 中打开", "warn", 3600);
      return;
    }

    const jobId = `${Date.now()}_${++callbackSeq}`;
    setRestarting(true);
    setKernelStatus("checking", "重启中…");

    const launchCmd = [
      `mkdir -p /data/clash/run`,
      `printf 'running:%s\\n' '${jobId}' > "${RESTART_STATUS_FILE}"`,
      `cat <<'EOF' > "${RESTART_SCRIPT_FILE}"
#!/system/bin/sh
JOB_ID="$1"
STATUS_FILE="${RESTART_STATUS_FILE}"
PID_FILE="${PID_FILE}"
/data/clash/scripts/clash.service -k >/dev/null 2>&1
/data/clash/scripts/clash.iptables -k >/dev/null 2>&1
rm -f "\${PID_FILE}"
sleep 1
if /data/clash/scripts/clash.service -s >/dev/null 2>&1 && /data/clash/scripts/clash.iptables -s >/dev/null 2>&1; then
  printf 'ok:%s\\n' "\${JOB_ID}" > "\${STATUS_FILE}"
else
  printf 'fail:%s\\n' "\${JOB_ID}" > "\${STATUS_FILE}"
fi
EOF`,
      `chmod 0755 "${RESTART_SCRIPT_FILE}"`,
      `if command -v setsid >/dev/null 2>&1; then setsid sh "${RESTART_SCRIPT_FILE}" '${jobId}' </dev/null >/dev/null 2>&1 & else nohup sh "${RESTART_SCRIPT_FILE}" '${jobId}' </dev/null >/dev/null 2>&1 & fi`,
    ].join("\n");

    try {
      const res = await ksuExec(launchCmd);
      if (res.errno === 0) {
        showToast("已提交后台重启任务，等待内核恢复…", "info", 3200);
        pollRestartStatus(jobId, 0);
      } else {
        setRestarting(false);
        await refreshKernelStatus();
        const detail = (res.stderr || res.stdout || "").trim().split("\n").pop();
        showToast(`启动重启脚本失败${detail ? `：${detail}` : ""}`, "error", 4200);
      }
    } catch (err) {
      setRestarting(false);
      await refreshKernelStatus();
      showToast(`重启异常：${err.message}`, "error", 4200);
    }
  }

  openTemplateBtn.addEventListener("click", () => openEditorPage("template"));
  openConfigBtn.addEventListener("click", () => openEditorPage("config"));
  openLogsBtn.addEventListener("click", () => openLogPage(false));
  backBtn.addEventListener("click", () => goHome(false));
  logBackBtn.addEventListener("click", () => closeLogPage(false));
  logReloadBtn.addEventListener("click", () => loadCurrentLog(false));
  logTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const nextKey = tab.dataset.logKey;
      if (!nextKey || nextKey === currentLogKey) return;
      currentLogKey = nextKey;
      loadCurrentLog(true);
    });
  });

  editor.addEventListener("input", updateEditorDecorations);
  editor.addEventListener("scroll", () => {
    lineNumbers.scrollTop = editor.scrollTop;
  });

  editor.addEventListener("keydown", (event) => {
    if (event.key === "Tab") {
      event.preventDefault();
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const value = editor.value;

      if (!event.shiftKey) {
        editor.value = `${value.slice(0, start)}  ${value.slice(end)}`;
        editor.selectionStart = editor.selectionEnd = start + 2;
      } else {
        const lineStart = value.lastIndexOf("\n", start - 1) + 1;
        if (value.slice(lineStart, lineStart + 2) === "  ") {
          editor.value = value.slice(0, lineStart) + value.slice(lineStart + 2);
          editor.selectionStart = Math.max(lineStart, start - 2);
          editor.selectionEnd = Math.max(lineStart, end - 2);
        }
      }
      updateEditorDecorations();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      handleSave();
    }
  });

  reloadBtn.addEventListener("click", () => {
    if (editor.value !== savedContent) {
      const ok = window.confirm("当前有未保存的修改，确定要重新加载并丢弃这些修改吗？");
      if (!ok) return;
    }
    loadCurrentFile(false);
    refreshKernelStatus();
  });

  saveBtn.addEventListener("click", handleSave);
  restartBtn.addEventListener("click", handleRestartKernel);

  window.addEventListener("popstate", (event) => {
    const state = event.state || { view: "home" };

    if (!logView.hidden) {
      logView.hidden = true;
      if (state.view === "editor" && currentTarget) {
        editorView.hidden = false;
      } else {
        showHomeView();
      }
      return;
    }

    if (!editorView.hidden) {
      if (skipNextPopConfirm) {
        skipNextPopConfirm = false;
        showHomeView();
        return;
      }
      goHome(true);
      return;
    }

    if (state.view === "editor" && state.target) {
      openEditorPage(state.target, true);
    } else if (state.view === "log") {
      openLogPage(true);
    }
  });

  window.addEventListener("beforeunload", (event) => {
    if (currentTarget && editor.value !== savedContent) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  try {
    window.history.replaceState({ view: "home" }, "", "#home");
  } catch {
    // Ignore history restrictions in constrained WebViews
  }

  refreshKernelStatus();
})();
