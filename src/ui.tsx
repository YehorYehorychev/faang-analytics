import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
} from "react";
import { ChevronDown, X } from "lucide-react";
import mark from "../brand/FAANG_F.svg";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { translate, type Locale } from "./i18n";
export const Context = createContext({
  lang: "en" as Locale,
  t: translate("en"),
});
export const useUI = () => useContext(Context);
// Keep the native picker for touch, keyboard and assistive technology.
export function Dropdown(props: ComponentPropsWithoutRef<"select">) {
  return (
    <span className="dropdown">
      <select {...props} />
      <ChevronDown size={16} aria-hidden="true" />
    </span>
  );
}

// Close while the element is still mounted so the browser restores focus
// to the opener. This also works when import progress replaces the score sheet.
export function useModal() {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return ref;
}

export function Dialog({
  title,
  children,
  close,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  const ref = useModal();
  const id = useId();
  const { t } = useUI();
  return (
    <dialog
      className={wide ? "wide" : ""}
      aria-labelledby={id}
      ref={ref}
      onCancel={(e) => {
        // File pickers also bubble a cancel event through their parent dialog.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="panel">
        <header>
          <h2 id={id}>{title}</h2>
          <button onClick={close} aria-label={t("close")} className="icon">
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export function PendingRows() {
  const { t } = useUI();
  return (
    <div className="pendingRows" role="status" aria-label={t("loading")}>
      {[0, 1, 2].map((n) => (
        <div className="shimmer" key={n} aria-hidden="true" />
      ))}
    </div>
  );
}
export function Loader({ small = false }: { small?: boolean }) {
  const { t } = useUI();
  return (
    <div
      className={"loader" + (small ? " small" : "")}
      role="status"
      aria-label={t("loading")}
    >
      <div className="flight" aria-hidden="true">
        <div className="brandMotion">
          <img src={mark} width="128" height="128" alt="" />
          <span />
        </div>
      </div>
    </div>
  );
}
// The invite stays in this page's memory and goes to our same-origin endpoint only.
let invite = "";
export function setInvitation(value: string) {
  invite = value;
}
export async function request<R>(
  data: object,
  signal: AbortSignal,
): Promise<R> {
  const result = await fetch("/api/faceit", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(invite ? { "X-FAANG-Invite": invite } : {}),
    },
    redirect: "error",
    body: JSON.stringify(data),
    signal: AbortSignal.any([signal, AbortSignal.timeout(16000)]),
  });
  if (result.status === 429) throw Error("limit");
  const json = await result.json();
  if (!result.ok) throw Error(json.error);
  return json;
}
