/* New address: saves the practice data that the old address sends. Data already saved here is never overwritten. */
(() => {
  const OLD_ORIGINS = ["https://www.darvikstore.in", "https://darvikstore.in"];
  const DATABASES = ["typingforge-sessions", "sparowtype-progression", "sparowtype-hindi"];
  const KEY = /^(?:sparowtype|typingforge|typingmaster|keybr_)/;
  const say = (text) => { document.getElementById("status").textContent = text; };

  function saveDatabase({ name, version, stores }) {
    return new Promise((resolve, reject) => {
      const open = (wantedVersion) => {
        const request = indexedDB.open(name, wantedVersion);
        request.onupgradeneeded = () => {
          for (const store of stores)
            if (!request.result.objectStoreNames.contains(store.name)) request.result.createObjectStore(store.name, { keyPath: store.keyPath });
        };
        request.onerror = () => {
          // This site already uses a newer version of the database: keep that one.
          if (request.error?.name === "VersionError" && wantedVersion) open(undefined);
          else reject(request.error);
        };
        request.onblocked = () => reject(new Error("Another tab is using the saved history."));
        request.onsuccess = () => {
          const database = request.result;
          const known = stores.filter((store) => store.rows.length && database.objectStoreNames.contains(store.name));
          if (!known.length) { database.close(); resolve(); return; }
          const transaction = database.transaction(known.map((store) => store.name), "readwrite");
          for (const { name: storeName, keyPath, rows } of known) {
            const store = transaction.objectStore(storeName);
            for (const row of rows)
              store.getKey(row[keyPath]).onsuccess = (event) => { if (event.target.result === undefined) store.put(row); };
          }
          transaction.oncomplete = () => { database.close(); resolve(); };
          transaction.onerror = transaction.onabort = () => { database.close(); reject(transaction.error); };
        };
      };
      open(version);
    });
  }

  async function save({ storage, databases }) {
    // History first: small settings are only useful once it has arrived.
    for (const database of databases) if (DATABASES.includes(database.name)) await saveDatabase(database);
    for (const [key, value] of Object.entries(storage))
      if (KEY.test(key) && typeof value === "string" && localStorage.getItem(key) === null) localStorage.setItem(key, value);
  }

  const sender = window.opener;
  if (!sender) {
    say("Nothing to bring over. · लाने के लिए कुछ नहीं है।");
    return;
  }
  let received = false;
  window.addEventListener("message", async (event) => {
    if (!OLD_ORIGINS.includes(event.origin) || event.source !== sender || received) return;
    if (event.data?.type !== "sparowtyping-move:data") return;
    received = true;
    try {
      await save(event.data);
      sender.postMessage({ type: "sparowtyping-move:done" }, event.origin);
      const target = new URL(String(event.data.target), location.origin);
      location.replace(target.origin === location.origin ? target.href : "/");
    } catch {
      received = false;
      sender.postMessage({ type: "sparowtyping-move:failed" }, event.origin);
      say("The history could not be saved. Close other SparowTyping tabs and try again from the old page. · रिकॉर्ड सेव नहीं हुआ। बाकी टैब बंद करके फिर कोशिश करें।");
    }
  });
  // Carries no data. The sender checks this page's address before it answers.
  sender.postMessage({ type: "sparowtyping-move:ready" }, "*");
})();
