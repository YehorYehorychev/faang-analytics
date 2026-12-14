import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Globe,
  ChevronDown,
  CircleHelp,
  Search,
  ArrowRight,
  LockKeyhole,
  ArrowUpRight,
  Activity,
  Layers,
  ChartNoAxesCombined,
  ArrowLeftRight,
  ArrowLeft,
  RefreshCw,
} from "lucide-react";
import { nickname, merge, type HistoryPage } from "./model";
import {
  initialLang,
  languages,
  translate,
  message,
  type Locale,
  type Key,
} from "./i18n";
import { Context, Loader, Dialog, request } from "./ui";
import { Portrait } from "./Portrait";
import { FeatureArt } from "./FeatureArt";
import mark from "../brand/FAANG_F.svg";
import "@fontsource-variable/inter/wght.css";
import "@fontsource/oswald/700.css";
import "./style.css";

const Dashboard = lazy(() => import("./Dashboard"));
const views = ["matches", "maps", "compare"] as const;
export type View = (typeof views)[number];
const cards = [
  { icon: ChartNoAxesCombined, key: "matches" },
  { icon: Layers, key: "maps" },
  { icon: ArrowLeftRight, key: "compare" },
] as const;
import { setInvitation } from "./ui";
const repo = "https://github.com/YehorYehorychev/faang-analytics";

export function App() {
  const [lang, setLang] = useState(initialLang);
  const t = translate(lang);
  const [page, setPage] = useState<HistoryPage | null>(null);
  const [info, setInfo] = useState<"help" | "privacy" | View | null>(null);
  const [mode, setMode] = useState<View>("matches");
  const [busy, setBusy] = useState<"open" | "refresh" | "more" | null>(null);
  const [error, setError] = useState<Key | null>(null);
  const [query, setQuery] = useState("");
  const [challenge, setChallenge] = useState<"required" | "wrong" | null>(null);
  const triedInvitation = useRef(false);

  const input = useRef<HTMLInputElement>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      (page ? page.player.name + " · " : "") + "FAANG Analytics · CS2";
  }, [lang, page]);
  function home() {
    controller.current?.abort();
    setBusy(null);
    setError(null);
    setPage(null);
    setMode("matches");

    window.scrollTo(0, 0);
    requestAnimationFrame(() => input.current?.focus());
  }
  useEffect(() => {
    function goBack() {
      if (page || busy) home();
    }
    window.addEventListener("popstate", goBack);
    return () => window.removeEventListener("popstate", goBack);
  });
  async function load(kind: "open" | "refresh" | "more") {
    const name = page?.player.name || nickname(query);
    if (!name) {
      setError("invalid");
      input.current?.focus();
      return;
    }
    controller.current?.abort();
    const task = new AbortController();
    controller.current = task;
    setBusy(kind);
    setError(null);
    if (kind === "open") {
      window.scrollTo(0, 0);
      void import("./Dashboard").catch(() => {});
    }
    try {
      const result = await request<HistoryPage>(
        { type: "history", name, ...(kind === "more" ? page?.next : {}) },
        task.signal,
      );
      if (task.signal.aborted) return;
      if (kind === "open" && !history.state?.faang)
        history.pushState({ faang: true }, "", "#analysis");
      setPage(page && kind === "more" ? merge(page, result) : result);
    } catch (e) {
      if (task.signal.aborted) return;
      if (e instanceof Error && e.message === "invite") {
        setChallenge(triedInvitation.current ? "wrong" : "required");
        setInvitation("");
      } else setError(message(e));
    } finally {
      if (!task.signal.aborted) setBusy(null);
    }
  }
  function start(view: View) {
    if (!nickname(query)) {
      setError("invalid");
      return;
    }
    setInfo(null);
    setMode(view);
    void load("open");
  }
  const reset = () => {
    if (history.state?.faang) history.back();
    else home();
  };
  const landing = !page && busy !== "open";
  return (
    <Context.Provider value={{ lang, t }}>
      <div className={"app " + (landing ? "landing" : "results")}>
        <header className="top">
          <div className="wrap nav">
            <button
              onClick={reset}
              className="brand"
              aria-description={t("home")}
              title={t("home")}
            >
              <img src={mark} alt="" />
              <span>FAANG</span> <b>ANALYTICS</b>
            </button>
            <nav>
              {!landing && (
                <button
                  aria-label={t("change")}
                  onClick={reset}
                  className="link"
                >
                  <ArrowLeft size={17} />
                  <span>{t("change")}</span>
                </button>
              )}
              <button
                aria-label={t("help")}
                className="link"
                onClick={() => setInfo("help")}
              >
                <CircleHelp size={17} />
                <span>{t("help")}</span>
              </button>
              <i />
              <div className="language">
                <Globe size={17} />
                {lang.toUpperCase()}
                <ChevronDown size={14} />
                <select
                  aria-label={t("language")}
                  value={lang}
                  onChange={(e) => {
                    const value = e.target.value as Locale;
                    setLang(value);
                    try {
                      localStorage.setItem("faang-language", value);
                    } catch {}
                  }}
                >
                  {Object.entries(languages).map(([id, name]) => (
                    <option value={id} key={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            </nav>
          </div>
        </header>
        {landing ? (
          <main>
            <section className="hero">
              <Portrait />
              <div className="wrap">
                <div className="intro">
                  <h1>
                    {t("title")}
                    <strong>{t("accent")}</strong>
                  </h1>
                  <p>{t("tagline")}</p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void load("open");
                    }}
                    noValidate
                  >
                    <div className="search">
                      <label>
                        <Search size={22} />
                        <input
                          autoCapitalize="none"
                          autoCorrect="off"
                          autoComplete="off"
                          spellCheck={false}
                          ref={input}
                          aria-label={t("field")}
                          placeholder={t("fieldHint")}
                          value={query}
                          maxLength={300}
                          onChange={(e) => {
                            setQuery(e.target.value);
                            setError(null);
                          }}
                        />
                      </label>
                      <button className="primary">
                        {t("search")}
                        <ArrowRight size={19} />
                      </button>
                    </div>
                    {error ? (
                      <div role="alert" className="error">
                        {t(error)}
                      </div>
                    ) : (
                      <small>
                        {mode !== "matches" ? (
                          <>
                            <Activity size={15} />
                            {t(mode)}
                            <button
                              type="button"
                              onClick={() => setMode("matches")}
                            >
                              {t("reset")}
                            </button>
                          </>
                        ) : (
                          <>
                            <LockKeyhole size={14} />
                            {t("secure")}
                          </>
                        )}
                      </small>
                    )}
                  </form>
                </div>
              </div>
            </section>
            <section className="wrap features">
              {cards.map(({ icon: Icon, key }, i) => (
                <button
                  key={key}
                  className="card"
                  onClick={() => {
                    setError(null);
                    setInfo(key);
                  }}
                >
                  <FeatureArt kind={i} />
                  <Icon className="cardIcon" size={24} />
                  <h2>{t(key)}</h2>
                  <p>{t(`${key}Desc`)}</p>
                </button>
              ))}
            </section>
          </main>
        ) : (
          <main className="wrap report">
            {page ? (
              <Suspense fallback={<Loader />}>
                <Dashboard
                  key={page.player.id}
                  data={page}
                  mode={mode}
                  setMode={setMode}
                  more={() => load("more")}
                  pending={busy !== null}
                  refresh={
                    <button
                      disabled={!!busy}
                      className="icon"
                      aria-label={t("refresh")}
                      onClick={() => load("refresh")}
                    >
                      <RefreshCw
                        size={18}
                        className={busy === "refresh" ? "spin" : ""}
                      />
                    </button>
                  }
                />
                {error && (
                  <p role="alert" className="error">
                    {t(error)}
                  </p>
                )}
              </Suspense>
            ) : (
              <Loader />
            )}
          </main>
        )}
        <footer className="wrap">
          <div>
            <span>{t("source")} · v0.1.0</span>
            <span className="muted">{t("independent")}</span>
          </div>
          <div>
            <button onClick={() => setInfo("privacy")}>{t("privacy")}</button>
            <a href={repo} target="_blank" rel="noopener noreferrer">
              GitHub
              <ArrowUpRight size={14} />
            </a>
          </div>
        </footer>
        {challenge && (
          <Dialog
            title={t("invite")}
            close={() => {
              setChallenge(null);
              triedInvitation.current = false;
            }}
          >
            <p>{t("inviteExplain")}</p>
            <form
              className="cardSearch"
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault();
                const code = String(
                  new FormData(e.currentTarget).get("invite") ?? "",
                ).trim();
                if (!/^[A-Za-z0-9_-]{1,128}$/.test(code)) {
                  setChallenge("wrong");
                  return;
                }
                setInvitation(code);
                triedInvitation.current = true;
                setChallenge(null);
                void load(page ? "refresh" : "open");
              }}
            >
              <label>
                {t("inviteCode")}
                <input
                  name="invite"
                  type="password"
                  autoFocus
                  required
                  maxLength={128}
                  spellCheck={false}
                  autoComplete="off"
                />
              </label>
              {challenge === "wrong" && (
                <div className="error" role="alert">
                  {t("inviteWrong")}
                </div>
              )}
              <button className="primary">
                {t("unlock")}
                <ArrowRight size={18} />
              </button>
            </form>
          </Dialog>
        )}
        {info && (
          <Dialog
            title={t(info)}
            close={() => {
              setInfo(null);
              setError(null);
            }}
          >
            {info === "privacy" ? (
              <p>{t("privacyText")}</p>
            ) : (
              <>
                {(info === "help" ? views : [info]).map((v) => (
                  <section className="guide" key={v}>
                    {info === "help" && <h3>{t(v)}</h3>}
                    <p>{t(`${v}Info`)}</p>
                  </section>
                ))}
                {info === "help" && (
                  <>
                    <details>
                      <summary>{t("metrics")}</summary>
                      <p>{t("formulas")}</p>
                    </details>
                    <p className="notice">
                      {t(import.meta.env.PROD ? "pilotReplay" : "replay")}
                    </p>
                  </>
                )}
                {info !== "help" && (
                  <form
                    className="cardSearch"
                    onSubmit={(e) => {
                      e.preventDefault();
                      start(info);
                    }}
                  >
                    <label>
                      {t("field")}
                      <input
                        autoFocus
                        maxLength={300}
                        autoComplete="off"
                        spellCheck={false}
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setError(null);
                        }}
                        aria-invalid={!!error}
                      />
                    </label>
                    {error && (
                      <div role="alert" className="error">
                        {t(error)}
                      </div>
                    )}
                    <button className="primary">
                      {t("search")}
                      <ArrowRight size={18} />
                    </button>
                  </form>
                )}
              </>
            )}
          </Dialog>
        )}
      </div>
    </Context.Provider>
  );
}
// Fast Refresh re-evaluates this module while a local demo may be open.
// Keep one mounted root and let React refresh its component families.
if (!import.meta.hot?.data.mounted) {
  createRoot(document.getElementById("root")!).render(<App />);
  if (import.meta.hot) import.meta.hot.data.mounted = true;
}
