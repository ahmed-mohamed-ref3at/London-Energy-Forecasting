import React from "react";
import ReactDOM from "react-dom/client";
import { App } from "./App";
import "@ui-assets/icons/hindcast-icon-tokens.css";
import "./styles/app.css";
import "./styles/hindcast-theme.css";
import "./studio.css";
import "./styles/themes.css";
import "./styles/design-system.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
