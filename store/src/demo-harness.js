// Stands in for the chrome.* APIs so the real extension/content.js and
// popup/options pages can run in plain file:// pages for store screenshots.
// Each page sets window.DEMO = { profile, learned: [{labelText, attrText, value}] }
// before loading this file.
(function () {
  const demo = window.DEMO ?? {};
  const listeners = [];
  const store = () => {
    const learnedFields = {};
    for (const l of demo.learned ?? []) {
      // fieldSignature() comes from field-map.js, loaded before any get() call.
      learnedFields[location.hostname] ??= {};
      learnedFields[location.hostname][fieldSignature(l)] = l.value;
    }
    return { profile: demo.profile, settings: { recordModeEnabled: true }, learnedFields: demo.learnedFields ?? learnedFields };
  };
  window.chrome = {
    storage: {
      local: {
        get: async (keys) => {
          const all = store();
          return Object.fromEntries([].concat(keys).map((k) => [k, all[k]]));
        },
        set: async () => {},
      },
    },
    runtime: {
      // A demo form page forwards its fill result to the popup iframe.
      sendMessage: (msg) => document.querySelector("iframe.popup")?.contentWindow.postMessage(msg, "*"),
      onMessage: { addListener: (fn) => listeners.push(fn) },
      openOptionsPage: () => {},
    },
    permissions: { request: async () => true },
    tabs: { query: async () => [{ id: 1 }] },
    scripting: { executeScript: async () => {} },
  };
  window.addEventListener("message", (e) => listeners.forEach((fn) => fn(e.data)));
})();
