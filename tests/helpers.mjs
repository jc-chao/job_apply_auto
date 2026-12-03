// Loads the extension's plain (non-module) scripts into a jsdom window the
// same way the real browser does: as classic scripts that attach their
// top-level function/const declarations to the global object. No changes to
// extension/*.js are needed or made for testing.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXT_DIR = path.resolve(__dirname, "..", "extension");

function readExt(file) {
  return fs.readFileSync(path.join(EXT_DIR, file), "utf8");
}

export function loadFieldMap() {
  const dom = new JSDOM("<!doctype html><body></body>", { runScripts: "dangerously" });
  dom.window.eval(readExt("field-map.js"));
  return dom.window;
}

// Mimics popup.js injecting field-map.js then content.js into a single
// frame, with chrome.storage/runtime stubbed the way the real extension
// APIs behave. Returns once content.js's fillForm() has posted its result.
export async function runContentScript(bodyHtml, { profile, learnedFields = {}, settings = { recordModeEnabled: true }, url = "https://job-boards.greenhouse.io/embed/job_app" } = {}) {
  const dom = new JSDOM(`<!doctype html><body>${bodyHtml}</body>`, { runScripts: "dangerously", url });

  const store = { profile, learnedFields, settings };
  const sentMessages = [];
  const storageSetCalls = [];

  dom.window.chrome = {
    storage: {
      local: {
        get: async (keys) => {
          const result = {};
          for (const k of keys) result[k] = store[k];
          return result;
        },
        set: async (obj) => {
          storageSetCalls.push(obj);
          Object.assign(store, obj);
        },
      },
    },
    runtime: {
      sendMessage: (msg) => sentMessages.push(msg),
    },
  };

  for (const file of ["field-map.js", "content.js"]) {
    const script = dom.window.document.createElement("script");
    script.textContent = readExt(file);
    dom.window.document.head.appendChild(script);
  }

  await new Promise((resolve, reject) => {
    const deadline = Date.now() + 2000;
    const check = () => {
      if (sentMessages.length) return resolve();
      if (Date.now() > deadline) return reject(new Error("fillForm() never posted a result"));
      setTimeout(check, 5);
    };
    check();
  });

  return { window: dom.window, document: dom.window.document, sentMessages, store, storageSetCalls };
}

// Re-runs field-map.js + content.js in an existing window the way a second
// "Fill this page" click does: as classic <script>s sharing one global
// lexical scope, so a redeclared top-level `const` throws exactly as in
// Chrome. (window.eval would hide that: eval code gets its own let/const
// scope.) Returns the errors reported while running them.
export async function reinjectContentScript(window) {
  const errors = [];
  const onError = (e) => {
    e.preventDefault();
    errors.push(e.message);
  };
  window.addEventListener("error", onError);
  for (const file of ["field-map.js", "content.js"]) {
    const script = window.document.createElement("script");
    script.textContent = readExt(file);
    window.document.head.appendChild(script);
  }
  await new Promise((r) => setTimeout(r, 20));
  window.removeEventListener("error", onError);
  return errors;
}
