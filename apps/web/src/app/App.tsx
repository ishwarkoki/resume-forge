import { ShieldCheck } from "lucide-react";
import { Route, Routes } from "react-router";
import { GuidePage } from "@/features/guide/components/GuidePage.tsx";
import { Header } from "./components/Header.tsx";
import { BuildRoute } from "./routes/BuildRoute.tsx";
import { WizardPage } from "./routes/WizardPage.tsx";

function PrivacyFooter() {
  return (
    <footer className="mt-auto border-t border-slate-200 py-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
      <p className="mx-auto flex max-w-3xl items-center justify-center gap-2 px-4">
        <ShieldCheck className="size-4 shrink-0 text-emerald-600" aria-hidden="true" />
        Your resume, notes and key never leave your browser except to the AI provider you choose.
      </p>
    </footer>
  );
}

export function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <Routes>
        <Route path="/" element={<WizardPage />} />
        <Route
          path="/guide"
          element={
            <>
              <Header />
              <main className="w-full px-4 py-8 sm:px-6">
                <GuidePage />
              </main>
            </>
          }
        />
        <Route path="/build" element={<BuildRoute />} />
        <Route path="*" element={<WizardPage />} />
      </Routes>
      <PrivacyFooter />
    </div>
  );
}
