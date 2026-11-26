import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { RefProvider } from "./store";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <RefProvider>
      <App />
    </RefProvider>
  </React.StrictMode>,
);
