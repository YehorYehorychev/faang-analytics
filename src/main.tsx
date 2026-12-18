import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Globe,
  ChevronDown,
  CircleHelp,
  Search,
  ArrowRight,
  FileVideo,
  Link2,
  Gauge,
  ArrowUpRight,
  Activity,
  Layers,
  ChartNoAxesCombined,
  ArrowLeftRight,
  ArrowLeft,
  RefreshCw,
  Route,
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
import { version } from "../package.json";
import { FeatureArt } from "./FeatureArt";
import mark from "../brand/FAANG_F.svg";
import "@fontsource-variable/onest/wght.css";
import "@fontsource-variable/exo-2/wght.css";
import "@fontsource-variable/exo-2/wght-italic.css";
import "./style.css";

import { roomId, type LobbyData } from "./lobby";
const Lobby = lazy(() => import("./MatchRoom"));
const Tactics = lazy(() => import("./replay/Tactics"));
const Dashboard = lazy(() => import("./Dashboard"));
const views = ["matches", "maps", "insights", "compare"] as const;
export type View = (typeof views)[number];
const cards = [
  { icon: ChartNoAxesCombined, key: "matches" },
  { icon: Layers, key: "maps" },
  { icon: ArrowLeftRight, key: "compare" },
] as const;
import { setInvitation } from "./ui";
function DiscordLink({
  label,
  compact = false,
}: {
  label: string;
  compact?: boolean;
}) {
  return (
    <a
      className={compact ? "community link" : "community inviteLink"}
      href="https://discord.gg/KYRpfEwwQy"
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      title={label}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          d="M8.1 3.7a18 18 0 0 0-4.7 1.5C1.2 8.6.2 12.5.4 16.8a20 20 0 0 0 5.9 3.1l1.2-2-2-1 .6-.4a14 14 0 0 0 11.8 0l.6.4-2 1 1.2 2a20 20 0 0 0 5.9-3.1c.2-4.3-.8-8.2-3-11.6a18 18 0 0 0-4.7-1.5l-.7 1.4a18 18 0 0 0-6.4 0zM6 12.1a2.1 2.4 0 1 0 4.2 0 2.1 2.4 0 1 0-4.2 0m7.8 0a2.1 2.4 0 1 0 4.2 0 2.1 2.4 0 1 0-4.2 0"
        />
      </svg>
      <span>{compact ? "Discord" : label}</span>
      {!compact && <ArrowUpRight size={15} aria-hidden="true" />}
    </a>
  );
}
const repo = "https://github.com/YehorYehorychev/faang-analytics";

export function App() {
  const [forecast, showForecast] = useState(
    () => location.hash === "#forecast",
  );
  const [link, setLink] = useState("");
  const lobbyField = useRef<HTMLInputElement>(null);
  const [room, setRoom] = useState<LobbyData | null>(null);
  const [planning, plan] = useState(false);
  const [lang, setLang] = useState(initialLang);
  const t = translate(lang);
  const [page, setPage] = useState<HistoryPage | null>(null);
  const [info, setInfo] = useState<
    "help" | "privacy" | "demoStart" | View | null
  >(null);
  const [mode, setMode] = useState<View>("matches");
  const [busy, setBusy] = useState<"open" | "refresh" | "more" | null>(null);
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [error, setError] = useState<Key | null>(null);
  const [query, setQuery] = useState("");
  const [challenge, setChallenge] = useState<"required" | "wrong" | null>(null);
  const triedInvitation = useRef(false);

  const input = useRef<HTMLInputElement>(null);
  const report = useRef<HTMLElement>(null);
  const target = room?.id ?? (forecast ? undefined : page?.player.id);
  useEffect(() => {
    if (forecast && !room && !busy && !challenge)
      lobbyField.current?.focus({ preventScroll: true });
  }, [forecast, room, busy, challenge]);
  useEffect(() => {
    if (target) report.current?.focus({ preventScroll: true });
  }, [target]);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      (room || forecast
        ? t("matchForecast") + " · "
        : page
          ? page.player.name + " · "
          : "") + "FAANG Analytics · CS2";
  }, [lang, page, room, forecast]);
  function home() {
    controller.current?.abort();
    setBusy(null);
    setError(null);
    showForecast(false);
    setLink("");
    setPage(null);
    setRoom(null);
    setMode("matches");

    window.scrollTo(0, 0);
    requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }
  function enterForecast() {
    controller.current?.abort();
    setBusy(null);
    setError(null);
    if (!page) setMode("matches");
    setLink(!forecast && !room && !page && roomId(query) ? query : "");
    setRoom(null);
    showForecast(true);
    window.scrollTo(0, 0);
  }
  function openForecast() {
    if (forecast && !room) {
      lobbyField.current?.focus();
      return;
    }
    if (!forecast) {
      if (room) history.replaceState({ forecast: true }, "", "#forecast");
      else history.pushState({ forecast: true }, "", "#forecast");
    }
    enterForecast();
  }
  useEffect(() => {
    function goBack() {
      if (location.hash === "#forecast" && !forecast) {
        enterForecast();
        return;
      }
      // Back on a sheet should return to the underlying view, keeping both demos.
      const modal = Array.from(document.querySelectorAll("dialog[open]")).at(
        -1,
      );
      if (modal && (forecast || ((page || room) && !history.state?.faang))) {
        if (forecast) history.pushState({ forecast: true }, "", "#forecast");
        else
          history.pushState({ faang: true }, "", room ? "#lobby" : "#analysis");
        modal.dispatchEvent(new Event("cancel", { cancelable: true }));
        return;
      }
      if (forecast) {
        controller.current?.abort();
        setChallenge(null);
        setBusy(null);
        setError(null);
        showForecast(false);
        setRoom(null);
        if (!page || location.hash !== "#analysis") home();
        return;
      }
      if (page || room || busy) home();
    }
    window.addEventListener("popstate", goBack);
    return () => window.removeEventListener("popstate", goBack);
  });
  async function load(kind: "open" | "refresh" | "more") {
    const name = page?.player.name || nickname(query);
    const match = forecast ? roomId(link) : page ? "" : roomId(query);
    if (forecast && !match) {
      setError("invalidRoom");
      lobbyField.current?.focus();
      return;
    }
    if (!match && !name) {
      setError("invalid");
      input.current?.focus();
      return;
    }
    controller.current?.abort();
    const task = new AbortController();
    controller.current = task;
    setBusy(kind);
    setRefreshFailed(false);
    setError(null);
    if (kind === "open") {
      window.scrollTo(0, 0);
      void (match ? import("./MatchRoom") : import("./Dashboard")).catch(
        () => {},
      );
    }
    try {
      if (match) {
        const data = await request<LobbyData>(
          { type: "lobby", match },
          task.signal,
        );
        if (task.signal.aborted) return;
        if (!forecast && kind === "open" && !history.state?.faang)
          history.pushState({ faang: true }, "", "#lobby");
        setRoom(data);
        return;
      }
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
      } else {
        setRefreshFailed(kind === "refresh");
        setError(message(e));
        if (kind === "open" && !forecast)
          requestAnimationFrame(() =>
            input.current?.focus({ preventScroll: true }),
          );
      }
    } finally {
      if (!task.signal.aborted) setBusy(null);
    }
  }
  function start(view: View | "demoStart") {
    if (view === "demoStart" && (!nickname(query) || roomId(query))) {
      setError("profileOnly");
      return;
    }
    if (!nickname(query) && !roomId(query)) {
      setError("invalid");
      return;
    }
    setInfo(null);
    setMode(view === "demoStart" || roomId(query) ? "matches" : view);
    void load("open");
  }
  const reset = () => {
    if (history.state?.faang || history.state?.forecast) history.back();
    else {
      if (forecast)
        history.replaceState(null, "", location.pathname + location.search);
      home();
    }
  };
  const landing = !forecast && !page && !room && busy !== "open";
  const inForecast = forecast || !!room;
  const inStats = !!page && !inForecast;
  const homeLabel = forecast && page ? t("backStats") : t("home");
  const searchLabel = room ? t("otherRoom") : t("change");
  function focusReport() {
    report.current?.focus();
    window.scrollTo(0, 0);
  }
  function openStats() {
    if (inStats) return focusReport();
    if (inForecast) {
      if (!page && roomId(query)) setQuery("");
      reset();
      return;
    }
    input.current?.focus();
    input.current?.select();
  }
  return (
    <Context.Provider value={{ lang, t }}>
      <div className={"app " + (landing ? "landing" : "results")}>
        <header className="top">
          <div className="wrap nav">
            <button
              onClick={reset}
              className="brand"
              aria-label={"FAANG Analytics · " + homeLabel}
              title={homeLabel}
            >
              <img src={mark} alt="" />
              <span>FAANG</span> <b>ANALYTICS</b>
            </button>
            <nav>
              {!landing && (room || !forecast || !page) && (
                <button
                  aria-label={searchLabel}
                  title={searchLabel}
                  onClick={room ? openForecast : reset}
                  className="link"
                >
                  <ArrowLeft size={17} aria-hidden="true" />
                  <span>{searchLabel}</span>
                </button>
              )}
              <div className="sectionNav">
                <button
                  className="statsNav"
                  aria-current={inStats ? "page" : undefined}
                  disabled={busy === "open"}
                  onClick={openStats}
                >
                  <ChartNoAxesCombined size={18} aria-hidden="true" />
                  {t("statsNav")}
                </button>
                <button
                  className="forecastNav"
                  aria-current={inForecast ? "page" : undefined}
                  disabled={busy === "open"}
                  onClick={room ? focusReport : openForecast}
                >
                  <Gauge size={18} aria-hidden="true" />
                  {t("matchForecast")}
                </button>
              </div>
              <button
                className="link tacticOpen"
                title={t("tactics")}
                aria-label={t("tactics")}
                onClick={() => plan(true)}
              >
                <Route size={18} />
                <span>{t("tactics")}</span>
              </button>
              <DiscordLink label={t("joinServer")} compact />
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
                {lang === "uk" ? "UA" : lang.toUpperCase()}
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
              <Portrait suspended={planning} />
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
                          aria-invalid={error === "invalid"}
                          aria-describedby={
                            error && !info ? "search-error" : undefined
                          }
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
                        {t(roomId(query) ? "prediction" : "search")}
                        <ArrowRight size={19} />
                      </button>
                    </div>
                    {error && !info && (
                      <div role="alert" id="search-error" className="error">
                        {t(error)}
                      </div>
                    )}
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
                        <span className="searchRoutes">
                          <button
                            className="demoShortcut"
                            type="button"
                            onClick={() => {
                              setError(null);
                              setInfo("demoStart");
                            }}
                          >
                            <FileVideo size={17} aria-hidden="true" />
                            {t("demoStart")}
                          </button>
                          <button
                            className="roomShortcut"
                            type="button"
                            onClick={openForecast}
                          >
                            <Link2 size={16} aria-hidden="true" />
                            {t("forecastShortcut")}
                          </button>
                        </span>
                      )}
                    </small>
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
            <div className="wrap strategyRow">
              <button className="tacticOpen" onClick={() => plan(true)}>
                <Route size={22} />
                <span>
                  <b>{t("tactics")}</b>
                  <small>{t("tacticIntro")}</small>
                </span>
                <ArrowRight size={18} />
              </button>
            </div>
          </main>
        ) : (
          <main
            className="wrap report"
            ref={report}
            tabIndex={-1}
            aria-label={
              forecast || room
                ? t("matchForecast")
                : (page?.player.name ?? t("loading"))
            }
            aria-busy={!!busy}
          >
            {refreshFailed && error && (
              <p className="error" role="alert">
                {t(error)}
              </p>
            )}
            {forecast && !room && busy !== "open" && (
              <section className="forecastEntry">
                <div className="forecastKicker">
                  <Gauge size={21} /> FACEIT · CS2 · 5v5
                </div>
                <h1>{t("matchForecast")}</h1>
                <p>{t("forecastLead")}</p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void load("open");
                  }}
                  noValidate
                >
                  <label htmlFor="roomLink">{t("lobbyInput")}</label>
                  <div className="entryLine">
                    <div>
                      <Link2 size={18} aria-hidden="true" />
                      <input
                        ref={lobbyField}
                        id="roomLink"
                        type="text"
                        inputMode="url"
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        maxLength={300}
                        placeholder="faceit.com/…/cs2/room/…"
                        value={link}
                        aria-describedby={error ? "roomError" : undefined}
                        aria-invalid={error === "invalidRoom"}
                        onChange={(e) => {
                          setLink(e.target.value);
                          setError(null);
                        }}
                      />
                    </div>
                    <button className="primary">
                      {t("forecastGo")} <ArrowRight size={18} />
                    </button>
                  </div>
                  {error && (
                    <div role="alert" id="roomError" className="error">
                      {t(error)}
                    </div>
                  )}
                </form>
                <dl>
                  <div>
                    <dt>FACEIT</dt>
                    <dd>{t("officialOdds")}</dd>
                  </div>
                  <div>
                    <dt>FAANG · β</dt>
                    <dd>{t("ownOdds")}</dd>
                  </div>
                </dl>
              </section>
            )}
            {room && (
              <Suspense fallback={<Loader />}>
                <Lobby
                  key={room.id}
                  data={room}
                  busy={!!busy}
                  refresh={() => load("refresh")}
                />
              </Suspense>
            )}
            {page && (
              <div hidden={forecast}>
                <Suspense fallback={<Loader />}>
                  <Dashboard
                    key={page.player.id}
                    data={page}
                    mode={mode}
                    setMode={setMode}
                    more={() => load("more")}
                    pending={busy === "open" ? null : busy}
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
                  {!refreshFailed && !forecast && error && (
                    <p role="alert" className="error">
                      {t(error)}
                    </p>
                  )}
                </Suspense>
              </div>
            )}
            {busy === "open" && <Loader />}
          </main>
        )}
        <footer className="wrap">
          <div>
            <span className="releaseStamp">
              {t("source")} · v{version}
            </span>
            <span className="byline" lang="en">
              <i
                className="uaFlag"
                role="img"
                aria-label="Ukraine"
                title="Ukraine"
              />
              Made by Team_InVis1ble
            </span>
          </div>
          <DiscordLink label={t("joinServer")} />
          <div>
            <button onClick={() => setInfo("privacy")}>{t("privacy")}</button>
            <a href={repo} target="_blank" rel="noopener noreferrer">
              GitHub
              <ArrowUpRight size={14} />
            </a>
          </div>
        </footer>
        {planning && (
          <Dialog wide title={t("tactics")} close={() => plan(false)}>
            <Suspense fallback={<Loader />}>
              <Tactics />
            </Suspense>
          </Dialog>
        )}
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
                void load(room || (page && !forecast) ? "refresh" : "open");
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
                {info === "demoStart" ? (
                  <ol className="demoSteps">
                    {(["demoFind", "demoLoad", "demoWatch"] as const).map(
                      (key) => (
                        <li key={key}>{t(key)}</li>
                      ),
                    )}
                  </ol>
                ) : (
                  (info === "help" ? views : [info]).map((v) => (
                    <section className="guide" key={v}>
                      {info === "help" && <h3>{t(v)}</h3>}
                      <p>{t(`${v}Info`)}</p>
                    </section>
                  ))
                )}
                {info === "help" && (
                  <>
                    <section className="guide">
                      <h3>{t("prediction")}</h3>
                      <p>{t("roomHint")}</p>
                    </section>
                    <section className="guide">
                      <h3>{t("tactics")}</h3>
                      <p>{t("tacticIntro")}</p>
                    </section>
                    <details>
                      <summary>{t("metrics")}</summary>
                      <p>{t("formulas")}</p>
                    </details>
                    <section className="guide">
                      <h3>{t("demoStart")}</h3>
                      <p>
                        {t("demoFind")} {t("demoLoad")} {t("demoWatch")}
                      </p>
                    </section>
                    <p className="notice">{t("replay")}</p>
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
                      {t(info === "demoStart" ? "demoProfile" : "field")}
                      <input
                        autoFocus
                        autoCapitalize="none"
                        autoCorrect="off"
                        maxLength={300}
                        autoComplete="off"
                        spellCheck={false}
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setError(null);
                        }}
                        aria-invalid={
                          error === "invalid" || error === "profileOnly"
                        }
                        aria-describedby={error ? "card-error" : undefined}
                      />
                    </label>
                    {error && (
                      <div role="alert" id="card-error" className="error">
                        {t(error)}
                      </div>
                    )}
                    <button className="primary">
                      {t(
                        info === "demoStart"
                          ? "demoLaunch"
                          : roomId(query)
                            ? "prediction"
                            : "search",
                      )}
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
