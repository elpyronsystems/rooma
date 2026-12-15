import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./i18n";
import { startErrorReporter } from "./utils/errorReporter";
import { App } from "./App";
import "./index.css";

startErrorReporter();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
