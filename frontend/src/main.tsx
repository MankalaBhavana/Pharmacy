import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { RefProvider } from "./store";
import "./styles.css";

// Disable mouse-wheel value stepping on all number inputs across all modules
window.addEventListener(
  "wheel",
  () => {
    const active = document.activeElement;
    if (active instanceof HTMLInputElement && active.type === "number") {
      active.blur();
    }
  },
  { passive: true },
);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RefProvider>
      <App />
    </RefProvider>
  </React.StrictMode>,
);
