/** DEVELOPMENT-ONLY: mounts the Movement Lab "Model comparison" panel without sign-in, for screenshots and driving. */
import { createRoot } from "react-dom/client";
import "../src/styles.css";
import { ModelComparePanel } from "../src/pages/lab/ModelComparePanel.tsx";
createRoot(document.getElementById("root")!).render(<ModelComparePanel />);
