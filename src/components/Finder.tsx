import { useEffect, useRef, useState, lazy, Suspense } from "react";
import { MagnifyingGlassIcon } from "@phosphor-icons/react";
const Results = lazy(() => import("./FinderResults"));
export default function Finder() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  function show() {
    dialog.current?.showModal();
    setOpen(true);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <>
      <button className="find-trigger" aria-label="Search Nupix" title="Search (Ctrl + K)" onClick={show}>
        <MagnifyingGlassIcon size={20} />
        <kbd>Ctrl K</kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Search Nupix"
        className="finder"
        onClose={(e) => {
          if (!e.currentTarget.open) setOpen(false);
        }}
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current.close();
        }}
      >
        {open && (
          <Suspense fallback="Opening search…">
            <Results close={() => dialog.current?.close()} />
          </Suspense>
        )}
      </dialog>
    </>
  );
}
