import React from "react";

let pointerDownTarget: EventTarget | null = null;

/**
 * Returns backdrop event handlers that only trigger `onClose` when BOTH
 * pointer-down and click happen directly on the backdrop element itself.
 * Prevents modals from closing when a user starts selecting text inside an
 * input/card and releases the mouse outside the modal.
 */
export function backdropCloseHandlers(onClose: () => void) {
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      pointerDownTarget = e.target;
    },
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      const startedOnBackdrop = pointerDownTarget === e.currentTarget;
      pointerDownTarget = null;
      if (startedOnBackdrop && e.target === e.currentTarget) {
        onClose();
      }
    },
  };
}
