"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useEffect, useRef, type ReactNode } from "react";

/** A panel over the page, for the owner tools: centred on a computer, rising from the bottom edge on a phone. */
export function SheetFrame({ title, onClose, onSubmit, footer, children }: { title: string; onClose(): void; onSubmit?(): void; footer: ReactNode; children: ReactNode }) {
  const popup = useRef<HTMLDivElement>(null);

  // A phone's keyboard slides over the bottom of the page without telling the layout.
  // Measure how much it hides, so the panel can sit on top of the keyboard instead of under it.
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const fit = () => {
      const hidden = view.scale > 1.01 ? 0 : Math.max(0, document.documentElement.clientHeight - (view.offsetTop + view.height));
      popup.current?.style.setProperty("--keyboard", `${Math.round(hidden)}px`);
    };
    const first = requestAnimationFrame(fit);
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      cancelAnimationFrame(first);
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
    };
  }, []);

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="sheet-backdrop" />
        <Dialog.Popup className="sheet" ref={popup}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onSubmit?.();
            }}
          >
            <Dialog.Title className="sheet-title">{title}</Dialog.Title>
            <div className="sheet-body">{children}</div>
            <div className="sheet-foot">{footer}</div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** What a save is doing right now, or why the last one did not work. */
export function SaveState({ progress, failure }: { progress: string | null; failure: string | null }) {
  return (
    <>
      {progress && (
        <p className="progress" role="status">
          <span className="spin" aria-hidden="true" />
          {progress}
        </p>
      )}
      {failure && (
        <p className="error" role="alert">
          {failure} You can try again.
        </p>
      )}
    </>
  );
}

export const explain = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");
