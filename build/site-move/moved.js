/* Old address: reads the practice data saved in this browser and hands it to the new address. */
(() => {
  const NEW_ORIGIN = "https://sparowtyping.com";
  const DATABASES = ["typingforge-sessions", "sparowtype-progression", "sparowtype-hindi"];
  const KEY = /^(?:sparowtype|typingforge|typingmaster|keybr_)/;
  // Settings the app writes by itself. On their own they are not worth asking about.
  const TRIVIAL = /^sparowtype(?:\.opening|:auth-changed)/;
  const byId = (id) => document.getElementById(id);
  const say = (text) => { byId("status").textContent = text; };

  const wanted = new URLSearchParams(location.search).get("to") || "/";
  const target = new URL(/^\/(?![/\\])/.test(wanted) ? wanted : "/", NEW_ORIGIN).href;

  function readStorage() {
    const items = {};
    try {
      for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index);
        if (key && KEY.test(key)) items[key] = localStorage.getItem(key);
      }
    } catch { /* Storage is blocked, so nothing was saved either. */ }
    return items;
  }
  function readDatabase(name) {
    return new Promise((resolve) => {
      let request;
      try { request = indexedDB.open(name); } catch { resolve(null); return; }
      // The database does not exist: cancel, so that no empty one is left behind.
      request.onupgradeneeded = () => request.transaction.abort();
      request.onerror = () => resolve(null);
      request.onsuccess = () => {
        const database = request.result;
        const stores = [];
        const names = [...database.objectStoreNames];
        if (!names.length) { database.close(); resolve(null); return; }
        const transaction = database.transaction(names, "readonly");
        for (const storeName of names) {
          const store = transaction.objectStore(storeName);
          const entry = { name: storeName, keyPath: store.keyPath, rows: [] };
          stores.push(entry);
          store.getAll().onsuccess = (event) => { entry.rows = event.target.result; };
        }
        transaction.oncomplete = () => { database.close(); resolve({ name, version: database.version, stores }); };
        transaction.onerror = transaction.onabort = () => { database.close(); resolve(null); };
      };
    });
  }
  /** The old app files and worker are no longer needed. The saved history itself is kept here. */
  async function retire() {
    try {
      for (const name of await caches.keys()) if (name.startsWith("sparowtype-public-")) await caches.delete(name);
      for (const registration of await navigator.serviceWorker.getRegistrations()) await registration.unregister();
    } catch { /* The next visit tries again. */ }
  }

  async function start() {
    const storage = readStorage();
    const databases = (await Promise.all(DATABASES.map(readDatabase))).filter(Boolean);
    const rows = databases.some((database) => database.stores.some((store) => store.rows.length));
    if (!rows && Object.keys(storage).every((key) => TRIVIAL.test(key))) {
      await retire();
      location.replace(target);
      return;
    }
    const button = byId("move");
    let receiver = null;
    window.addEventListener("message", async (event) => {
      if (event.origin !== NEW_ORIGIN || !receiver || event.source !== receiver) return;
      if (event.data?.type === "sparowtyping-move:ready")
        receiver.postMessage({ type: "sparowtyping-move:data", target, storage, databases }, NEW_ORIGIN);
      if (event.data?.type === "sparowtyping-move:done") {
        await retire();
        byId("offer").hidden = true;
        say("Done. Your history is on sparowtyping.com. You can close this tab. · हो गया। अब आप यह टैब बंद कर सकते हैं।");
      }
      if (event.data?.type === "sparowtyping-move:failed") {
        button.disabled = false;
        say("The history could not be saved there. Nothing was removed here, so you can try again. · रिकॉर्ड नहीं जा सका। यहाँ सब सुरक्षित है, फिर कोशिश करें।");
      }
    });
    button.addEventListener("click", () => {
      receiver = window.open(`${NEW_ORIGIN}/welcome-back.html`, "_blank");
      if (!receiver) { say("Your browser blocked the new tab. Allow it and press the button again. · ब्राउज़र ने नया टैब रोक दिया।"); return; }
      button.disabled = true;
      say("Moving your history… · रिकॉर्ड जा रहा है…");
      setTimeout(() => { button.disabled = false; }, 15000);
    });
    byId("skip").href = target;
    byId("offer").hidden = false;
  }
  void start();
})();
