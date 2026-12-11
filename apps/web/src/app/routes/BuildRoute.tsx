import { useEffect } from "react";
import { useNavigate } from "react-router";
import { useWizard } from "@/stores/wizard.ts";

/** `/build`: switches to the build track, then shows the wizard at `/`. */
export function BuildRoute() {
  const navigate = useNavigate();
  useEffect(() => {
    useWizard.getState().setTrack("build");
    void navigate("/", { replace: true });
  }, [navigate]);
  return null;
}
