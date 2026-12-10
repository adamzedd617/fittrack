/* FitTrack — local account gate: password-protected, per-user data, nothing leaves the device */
window.FitTrack = window.FitTrack || {};
(function () {
  const F = window.FitTrack;
  const USERS_KEY = 'fittrack.users';
  const SESSION_KEY = 'fittrack.session'; // sessionStorage — login ends when the tab closes
  const LEGACY_KEY = 'fittrack.v1';

  async function sha256(text) {
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    // fallback for non-secure contexts (not expected in modern browsers)
    let h = 5381;
    for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
    return 'djb2_' + h.toString(16);
  }

  const users = () => {
    try { return JSON.parse(localStorage.getItem(USERS_KEY)) || {}; } catch (e) { return {}; }
  };
  const saveUsers = (u) => localStorage.setItem(USERS_KEY, JSON.stringify(u));

  F.Auth = {
    // returns { name, displayName } or null
    current() {
      try {
        const name = sessionStorage.getItem(SESSION_KEY);
        if (!name) return null;
        const u = users()[name];
        return u ? { name, displayName: u.displayName } : null;
      } catch (e) { return null; }
    },

    async signup(displayName, password) {
      const name = displayName.trim().toLowerCase();
      if (!name) return { error: 'Enter your name.' };
      if (password.length < 4) return { error: 'Password must be at least 4 characters.' };
      const all = users();
      if (all[name]) return { error: 'That name is already taken on this device.' };
      const salt = Math.random().toString(36).slice(2, 12);
      const hash = await sha256(salt + password);
      all[name] = { displayName: displayName.trim(), salt, hash };
      saveUsers(all);
      // claim existing local data on first account, otherwise start fresh
      const dataKey = 'fittrack.user.' + name;
      if (!localStorage.getItem(dataKey) && localStorage.getItem(LEGACY_KEY)) {
        localStorage.setItem(dataKey, localStorage.getItem(LEGACY_KEY));
      }
      sessionStorage.setItem(SESSION_KEY, name);
      return { ok: true, name, displayName: all[name].displayName };
    },

    async login(displayName, password) {
      const name = displayName.trim().toLowerCase();
      const u = users()[name];
      if (!u) return { error: 'Wrong name or password.' };
      const hash = await sha256(u.salt + password);
      if (hash !== u.hash) return { error: 'Wrong name or password.' };
      sessionStorage.setItem(SESSION_KEY, name);
      return { ok: true, name, displayName: u.displayName };
    },

    logout() {
      sessionStorage.removeItem(SESSION_KEY);
    },
  };
})();
