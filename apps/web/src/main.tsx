import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "@/app/App.tsx";
import { AppProviders } from "@/app/providers/AppProviders.tsx";
import "@/styles/index.css";

const el = document.getElementById("root");
if (!el) throw new Error("Root element missing");

createRoot(el).render(
  <StrictMode>
    <BrowserRouter>
      <AppProviders>
        <App />
      </AppProviders>
    </BrowserRouter>
  </StrictMode>,
);
