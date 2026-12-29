import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./app/App.tsx";
import "@fontsource/barlow-condensed/latin-900-italic.css";
import "@fontsource/barlow/latin-800.css";
import "./arena.css";
import "./experience.css";
import "./matchday.css";
import "./motion.css";
import "./pulse.css";
import "./cinema.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
