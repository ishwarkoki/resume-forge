import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button.tsx";
import { Tooltip } from "@/components/ui/tooltip.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog.tsx";
import { STORAGE_KEYS, safeRemove } from "@/lib/storage.ts";
import { useBuild } from "@/stores/build.ts";
import { useSettings } from "@/stores/settings.ts";
import { useWizard } from "@/stores/wizard.ts";

function clearAllData(): void {
  useWizard.getState().reset();
  useBuild.getState().reset();
  useSettings.getState().resetAll();
  safeRemove("local", STORAGE_KEYS.wizard);
  safeRemove("local", STORAGE_KEYS.build);
  safeRemove("local", STORAGE_KEYS.apiKey);
  safeRemove("session", STORAGE_KEYS.apiKey);
}

export function ClearDataDialog() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Tooltip content="Clear all data">
        <DialogTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Clear all data"
            className="hover:bg-red-500/10 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </Button>
        </DialogTrigger>
      </Tooltip>
      <DialogContent>
        <DialogTitle>Clear all data?</DialogTitle>
        <DialogDescription>
          This removes your resume, job description, answers, generated documents and API key from
          this browser. It cannot be undone.
        </DialogDescription>
        <div className="mt-5 flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="secondary">Cancel</Button>
          </DialogClose>
          <Button
            variant="danger"
            onClick={() => {
              clearAllData();
              setOpen(false);
              toast.success("All local data cleared.");
            }}
          >
            Clear everything
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
