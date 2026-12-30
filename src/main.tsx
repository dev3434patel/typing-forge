// First import: installs crypto.randomUUID on plain-HTTP network addresses before other modules run.
import "./lib/random-uuid-polyfill";
import "./lib/translate-guard";
// Before the page tidies its own storage, so that the account can tell that from somebody's change.
import "./account/early";
import { createRoot } from "react-dom/client";
import ApplicationRoot from "./ApplicationRoot.tsx";
import { startPwaDocumentLifetime } from "./lib/pwa";

startPwaDocumentLifetime();
createRoot(document.getElementById("root")!).render(<ApplicationRoot />);
