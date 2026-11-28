import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface CreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  children: ReactNode;
}

interface CreateDialogControls {
  /** While true the dialog cannot be closed at all (a save is running, or a reason dialog is open). */
  setLocked: (locked: boolean) => void;
  /** What was typed has been saved or cleared: closing no longer asks. */
  markClean: () => void;
}

const CreateDialogContext = createContext<CreateDialogControls | null>(null);

/**
 * A form inside a CreateDialog says when the dialog must not close: while its
 * save runs, or while a reason dialog it opened is waiting. Outside a
 * CreateDialog this does nothing.
 */
export function useCreateDialogLock(locked: boolean) {
  const controls = useContext(CreateDialogContext);
  useEffect(() => {
    if (!controls) return;
    controls.setLocked(locked);
    return () => controls.setLocked(false);
  }, [controls, locked]);
}

/** `markClean` for a form that has saved (or cleared) what was typed. Null outside a CreateDialog. */
export function useCreateDialogControls(): CreateDialogControls | null {
  return useContext(CreateDialogContext);
}

/**
 * The frame of every "New ..." form on the people and class pages: the
 * project's dialog, scrolling inside itself on a short screen. The form inside
 * is the same component as before; it closes the dialog by calling its own
 * `onSuccess`.
 *
 * Closing (Aurelia ADM r2, ruling 4):
 * - a click outside never closes it;
 * - Escape or the X closes it at once when nothing was typed, and asks once
 *   ("Keep editing" focused / "Discard") when something was;
 * - while the form says it is locked (a save is running, or a reason dialog
 *   is open) it cannot be closed at all.
 * Nothing here calls the server; the form's own submit is untouched.
 */
export function CreateDialog({ open, onOpenChange, title, description, children }: CreateDialogProps) {
  const [dirty, setDirty] = useState(false);
  const [locked, setLocked] = useState(false);
  const [asking, setAsking] = useState(false);

  // A dialog opened again starts clean.
  useEffect(() => {
    if (open) {
      setDirty(false);
      setAsking(false);
    }
  }, [open]);

  const markClean = useCallback(() => setDirty(false), []);
  const controls = useMemo<CreateDialogControls>(() => ({ setLocked, markClean }), [markClean]);

  // Round 3 (review finding 16): Escape or the X on a locked dialog used to do
  // nothing and say nothing. Now a pressed close while locked is answered in
  // the header's live line.
  const [closeRefused, setCloseRefused] = useState(false);
  useEffect(() => {
    if (!locked) setCloseRefused(false);
  }, [locked]);

  const requestClose = () => {
    if (locked) {
      setCloseRefused(true);
      return;
    }
    if (dirty) {
      setAsking(true);
      return;
    }
    onOpenChange(false);
  };

  const markDirty = () => {
    if (!dirty) setDirty(true);
  };

  return (
    <CreateDialogContext.Provider value={controls}>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (next) onOpenChange(true);
          else requestClose();
        }}
      >
        <DialogContent
          className="max-w-2xl"
          onInteractOutside={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            requestClose();
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
            <p aria-live="polite" className="min-h-0 text-hec-small font-medium text-hec-ink">
              {locked && closeRefused
                ? "This form is saving, or waiting for a reason. It can be closed when that has finished."
                : ""}
            </p>
          </DialogHeader>
          {/* Any typing, ticking or choosing inside the form (portalled pickers included) marks it as typed. */}
          <div onInputCapture={markDirty} onChangeCapture={markDirty}>
            {children}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={asking} onOpenChange={(next) => { if (!next) setAsking(false); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard what you typed?</AlertDialogTitle>
            <AlertDialogDescription>
              Nothing in the "{title}" form has been saved. Discarding closes it and the typing is lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel autoFocus>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              className="bg-hec-danger-fill text-hec-on-danger hover:bg-hec-danger-fill/90"
              onClick={() => {
                setAsking(false);
                setDirty(false);
                onOpenChange(false);
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </CreateDialogContext.Provider>
  );
}
