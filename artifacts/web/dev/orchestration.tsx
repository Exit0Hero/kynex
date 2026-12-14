/** DEVELOPMENT-ONLY: mounts the Movement Lab "Orchestration" panel without sign-in, for driving and screenshots. */
import { createRoot } from "react-dom/client";
import "../src/styles.css";
import { OrchestrationPanel } from "../src/pages/lab/OrchestrationPanel.tsx";
createRoot(document.getElementById("root")!).render(<OrchestrationPanel />);
