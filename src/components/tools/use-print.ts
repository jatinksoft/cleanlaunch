"use client";

import { useEffect, useRef } from "react";

/** Prints one report as a document. Its element carries `data-report`: globals.css hides everything around it. */
export function usePrint(name: string) {
  const root = useRef<HTMLDivElement>(null);
  // Closed lists don't print, so open them for the printer and close them again.
  useEffect(() => {
    let opened: HTMLDetailsElement[] = [];
    const title = document.title;
    const before = () => {
      opened = [...(root.current?.querySelectorAll<HTMLDetailsElement>("details:not([open])") ?? [])];
      for (const d of opened) d.open = true;
    };
    const after = () => {
      for (const d of opened) d.open = false;
      opened = [];
      document.title = title;
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
  const print = () => {
    document.title = name; // browsers use it as the file name
    window.print();
  };
  return { root, print };
}
