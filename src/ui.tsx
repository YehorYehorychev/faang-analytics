import { createContext, useContext, useEffect, useRef } from "react";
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
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useUI();
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      aria-labelledby="dialog-title"
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="panel">
        <header>
          <h2 id="dialog-title">{title}</h2>
          <button onClick={close} aria-label={t("close")} className="icon">
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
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
      {Array.from({ length: small ? 3 : 7 }, (_, i) => (
        <div key={i} className="shimmer" />
      ))}
      <div className="flight">
        <img src={mark} width={small ? 90 : 114} alt="" />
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
