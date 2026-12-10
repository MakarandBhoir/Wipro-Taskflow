"use strict";

window.TaskFlow = window.TaskFlow || {};

TaskFlow.auth = (() => {
  const form = document.getElementById("login-form");
  const login = document.getElementById("login-screen");
  const workspace = document.querySelector(".app-shell");
  const error = document.getElementById("auth-error");
  const submit = document.getElementById("login-submit");
  const logout = document.getElementById("logout");
  const listeners = new Set();
  let session = null;
  let expiryTimer;
  let busy = false;
  let baseUrl;
  let publicKey;

  const feedback = (message = "") => {
    error.textContent = message;
    error.hidden = !message;
  };

  const update = (next) => {
    clearTimeout(expiryTimer);
    session = next;
    document.querySelectorAll("dialog[open]").forEach((dialog) => dialog.close());
    form.reset();
    workspace.hidden = !session;
    login.hidden = Boolean(session);
    document.querySelector(".skip-link").hidden = !session;
    document.getElementById("account-email").textContent = session ? session.user.email : "";
    document.getElementById("toast").hidden = true;
    listeners.forEach((listener) => listener(session ? session.user : null));
    if (session) {
      expiryTimer = setTimeout(expire, Math.min(session.expiresAt - Date.now(), 2147483647));
      document.getElementById("main").focus();
    } else {
      document.getElementById("login-email").focus();
    }
  };

  const expire = () => {
    if (!session) return;
    if (Date.now() < session.expiresAt) {
      expiryTimer = setTimeout(expire, Math.min(session.expiresAt - Date.now(), 2147483647));
      return;
    }
    update(null);
    feedback("Your session has expired. Please log in again.");
  };

  const request = (endpoint, body, token) => fetch(`${baseUrl}/auth/v1/${endpoint}`, {
    method: "POST",
    headers: {
      apikey: publicKey,
      "Content-Type": "application/json",
      ...(token ? { Authorization: ["Bearer", token].join(" ") } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    credentials: "omit",
    cache: "no-store",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(15000),
  });

  try {
    const config = window.TaskFlowConfig;
    const url = new URL(config.supabaseUrl);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
        (url.pathname !== "/" && url.pathname !== "") || !config.supabasePublishableKey?.trim()) {
      throw new Error("Invalid configuration");
    }
    baseUrl = url.origin;
    publicKey = config.supabasePublishableKey.trim();
  } catch {
    submit.disabled = true;
    feedback("Login is not configured. Ask the administrator to configure Supabase in js/config.js.");
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy || !baseUrl || !form.reportValidity()) return;
    busy = true;
    submit.disabled = true;
    submit.textContent = "Logging in…";
    feedback();
    const password = document.getElementById("login-password");
    try {
      const pending = request("token?grant_type=password", {
        email: document.getElementById("login-email").value.trim(),
        password: password.value,
      });
      password.value = "";
      const response = await pending;
      if (!response.ok) {
        feedback(response.status === 400 || response.status === 401 || response.status === 422
          ? "Unable to log in. Check your email and password, and confirm your account is enabled."
          : response.status === 429
            ? "Too many login attempts. Please wait and try again."
            : "Authentication is unavailable. Please try again later.");
        return;
      }
      const data = await response.json();
      if (typeof data.access_token !== "string" || !data.access_token ||
          typeof data.user?.id !== "string" || !data.user.id ||
          typeof data.user.email !== "string" || !data.user.email ||
          !Number.isFinite(data.expires_in) || data.expires_in <= 0 ||
          data.expires_in > 2147483647 / 1000) {
        throw new Error("Invalid authentication response");
      }
      update({
        token: data.access_token,
        user: { id: data.user.id, email: data.user.email },
        expiresAt: Date.now() + data.expires_in * 1000,
      });
    } catch {
      feedback("Could not complete login. Check your connection and authentication configuration, then try again.");
    } finally {
      password.value = "";
      busy = false;
      submit.disabled = false;
      submit.textContent = "Log in";
    }
  });

  logout.addEventListener("click", async () => {
    if (busy || !session) return;
    busy = true;
    submit.disabled = true;
    const token = session.token;
    update(null);
    feedback("Signing out…");
    try {
      const response = await request("logout?scope=local", null, token);
      if (!response.ok && response.status !== 401) throw new Error("Logout failed");
      feedback("You have been logged out.");
    } catch {
      feedback("Logged out on this device, but server sign-out could not be confirmed. Your server session will expire automatically.");
    } finally {
      busy = false;
      submit.disabled = false;
    }
  });

  document.addEventListener("visibilitychange", () => { if (!document.hidden) expire(); });
  window.addEventListener("focus", expire);

  return { onChange: (listener) => listeners.add(listener) };
})();
