// js/logger.js
// Lightweight on-page logger to capture runtime errors and console messages.
const containerId = "onpage-console-log";

function createContainer() {
  if (document.getElementById(containerId)) return;
  const el = document.createElement("div");
  el.id = containerId;
  el.style.position = "fixed";
  el.style.right = "12px";
  el.style.bottom = "12px";
  el.style.width = "360px";
  el.style.maxHeight = "45vh";
  el.style.overflow = "auto";
  el.style.background = "rgba(0,0,0,0.85)";
  el.style.color = "#fff";
  el.style.fontSize = "12px";
  el.style.lineHeight = "1.2";
  el.style.padding = "8px";
  el.style.borderRadius = "6px";
  el.style.zIndex = "99999";
  el.style.boxShadow = "0 6px 18px rgba(0,0,0,0.4)";

  const header = document.createElement("div");
  header.style.display = "flex";
  header.style.justifyContent = "space-between";
  header.style.alignItems = "center";
  header.style.marginBottom = "6px";

  const title = document.createElement("strong");
  title.textContent = "Client Logs";
  title.style.fontSize = "12px";

  const clearBtn = document.createElement("button");
  clearBtn.textContent = "Clear";
  clearBtn.style.background = "transparent";
  clearBtn.style.color = "#fff";
  clearBtn.style.border = "1px solid rgba(255,255,255,0.2)";
  clearBtn.style.padding = "2px 6px";
  clearBtn.style.borderRadius = "4px";
  clearBtn.style.cursor = "pointer";
  clearBtn.addEventListener("click", () => {
    const body = document.getElementById(containerId + "-body");
    if (body) body.innerHTML = "";
  });

  header.appendChild(title);
  header.appendChild(clearBtn);
  el.appendChild(header);

  const body = document.createElement("div");
  body.id = containerId + "-body";
  el.appendChild(body);

  document.body.appendChild(el);
}

function appendLog(level, msg) {
  try {
    createContainer();
    const body = document.getElementById(containerId + "-body");
    if (!body) return;
    const line = document.createElement("div");
    line.style.marginBottom = "6px";
    line.style.whiteSpace = "pre-wrap";
    line.style.fontFamily = "monospace";
    if (level === "error") line.style.color = "#ffb3b3";
    else if (level === "warn") line.style.color = "#ffe6b3";
    else line.style.color = "#e6f7ff";
    const time = new Date().toLocaleTimeString();
    line.textContent = `[${time}] ${level.toUpperCase()}: ${msg}`;
    body.insertBefore(line, body.firstChild);
  } catch (e) {
    // silently ignore
  }
}

// Override console methods to also append to on-page log
["log", "info", "warn", "error"].forEach((method) => {
  const original = console[method];
  console[method] = function (...args) {
    try {
      const text = args
        .map((a) => (typeof a === "string" ? a : JSON.stringify(a)))
        .join(" ");
      appendLog(method, text);
    } catch (e) {
      // ignore
    }
    original.apply(console, args);
  };
});

// Capture uncaught errors
window.addEventListener("error", (evt) => {
  const message = `${evt.message} at ${evt.filename}:${evt.lineno}:${evt.colno}`;
  appendLog("error", message);
});

// Capture unhandled promise rejections
window.addEventListener("unhandledrejection", (evt) => {
  const reason = evt.reason;
  const text =
    typeof reason === "string"
      ? reason
      : reason && reason.stack
        ? reason.stack
        : JSON.stringify(reason);
  appendLog("error", `UnhandledRejection: ${text}`);
});

// expose a simple API
export function logClient(level, message) {
  appendLog(level || "log", message || "");
}

// auto-init when module is loaded
if (typeof document !== "undefined") {
  // Defer creation until DOM ready
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", createContainer);
  } else {
    createContainer();
  }
}

// also expose to window
window.logClient = logClient;
