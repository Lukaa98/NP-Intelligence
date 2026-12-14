import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api.js";
import { navigate } from "../router.js";
import { mountMap } from "../map/mapViewer.js";
import { PlayerBadge, PlayerIcon, STATUS_LABELS, describePair } from "./Diplomacy.jsx";
import KnownPlayers from "./KnownPlayers.jsx";
import { OUTCOME, VERDICT, formatMinutes, liveThreats, routeText } from "./Threats.jsx";
import { hopsText } from "./geo.js";
import { openFeedback } from "./FeedbackButton.jsx";

// The game page's main view: tabs on the left (incoming attacks, wars,
// players, teams, known players), the galaxy map in the middle following
// whatever is picked, and the details on the right. Both side panels can be
// folded away or dragged wider; the layout is remembered per browser.

const LAYOUT_KEY = "np-intel:workspace";
const DEFAULT_LAYOUT = { left: 340, right: 380, leftOpen: true, rightOpen: true };
const MIN_PANEL = 240;

function loadLayout() {
  try {
    return { ...DEFAULT_LAYOUT, ...JSON.parse(localStorage.getItem(LAYOUT_KEY) || "{}") };
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export const warKey = (conflict) => `${conflict.side.join("+")}|${conflict.enemies.map((enemy) => enemy.members.join("+")).join("/")}`;
const warUids = (conflict) => [...conflict.side, ...conflict.enemies.flatMap((enemy) => enemy.members)];
const isNarrow = () => window.matchMedia("(max-width: 900px)").matches;

export default function Workspace({
  diplomacy, threats, currentTick, known, players, alive, eliminated, windows, windowKey, onWindow,
  notes, geo, mapSnapshot, latestId, selection, onSelect, renderPlayer, renderEmpire, gameNumber, asTester = false
}) {
  const [layout, setLayout] = useState(loadLayout);
  const { open: openThreats, closed: closedThreats } = useMemo(() => liveThreats(threats), [threats]);
  const conflicts = diplomacy.data?.conflicts || [];
  const teams = diplomacy.data?.teams || [];

  const [tab, setTab] = useState(() => (openThreats.length || selection?.kind === "threat" ? "incoming" : "wars"));
  const [warRange, setWarRange] = useState("near");
  const [showFinished, setShowFinished] = useState(false);
  const [playerSort, setPlayerSort] = useState("stars");
  const mapRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
    } catch {
      // Private mode: the layout just isn't remembered.
    }
  }, [layout]);

  // Wars split by distance: "near" when you or a neighbour of yours is in it.
  const wars = useMemo(() => {
    if (!geo?.hasHome) return { near: conflicts, far: [], split: false };
    const near = [];
    const far = [];
    for (const conflict of conflicts) {
      (warUids(conflict).some(geo.isNear) ? near : far).push(conflict);
    }
    const distance = (conflict) => Math.min(...warUids(conflict).map(geo.hopsTo));
    near.sort((a, b) => distance(a) - distance(b) || Number(b.active) - Number(a.active));
    return { near, far, split: true };
  }, [conflicts, geo]);

  const pick = useCallback((next) => {
    onSelect(next);
    if (isNarrow()) requestAnimationFrame(() => mapRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, [onSelect]);

  function startDrag(side, event) {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = layout[side];
    const move = (moveEvent) => {
      const delta = (moveEvent.clientX - startX) * (side === "left" ? 1 : -1);
      const max = Math.max(MIN_PANEL, window.innerWidth * 0.6);
      setLayout((current) => ({ ...current, [side]: Math.min(max, Math.max(MIN_PANEL, startWidth + delta)) }));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.classList.remove("resizing");
    };
    document.body.classList.add("resizing");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  const toggle = (key) => setLayout((current) => ({ ...current, [key]: !current[key] }));
  const mapOnly = !layout.leftOpen && !layout.rightOpen;
  const style = {
    "--ws-left": layout.leftOpen ? `${layout.left}px` : "38px",
    "--ws-right": layout.rightOpen ? `${layout.right}px` : "38px"
  };

  const tabs = [
    ["incoming", openThreats.length ? `🚨 Incoming (${openThreats.length})` : "Incoming"],
    ["wars", `⚔ Wars (${conflicts.length})`],
    ["players", `Players (${alive.length})`],
    ["teams", `Teams (${teams.length})`],
    ...(known.length ? [["known", `Known (${known.length})`]] : [])
  ];

  return (
    <section className="workspace" style={style}>
      {/* Left: lists */}
      <aside className={`ws-panel ws-left${layout.leftOpen ? "" : " folded"}`}>
        {!layout.leftOpen ? (
          <button type="button" className="ws-rail" onClick={() => toggle("leftOpen")} title="Show the lists">
            <span>▶</span><span className="ws-rail-label">Intel</span>
          </button>
        ) : (
          <>
            <div className="ws-tabs">
              {tabs.map(([key, label]) => (
                <button key={key} type="button" className={`ws-tab${tab === key ? " active" : ""}`} onClick={() => setTab(key)}>{label}</button>
              ))}
              <button type="button" className="ghost small ws-fold" onClick={() => toggle("leftOpen")} title="Fold this panel">◀</button>
            </div>
            <div className="ws-scroll">
              {tab === "incoming" && (
                <IncomingList
                  open={openThreats}
                  closed={closedThreats}
                  showFinished={showFinished}
                  onToggleFinished={() => setShowFinished((value) => !value)}
                  currentTick={currentTick}
                  selectedKey={selection?.kind === "threat" ? selection.key : null}
                  onPick={(threat) => pick({ kind: "threat", key: threat.key })}
                />
              )}
              {tab === "incoming" && asTester && (
                <div className="ws-suggest">
                  <p className="small"><strong>📧 Email alerts?</strong> We could email you the moment someone launches an attack at your stars, so you don't miss it while you're away.</p>
                  <button type="button" className="secondary small" onClick={() => openFeedback("Yes, I'd like an email when someone launches an attack at my stars.")}>I want this</button>
                </div>
              )}
              {tab === "wars" && (
                <>
                  <DiplomacyStatus diplomacy={diplomacy} />
                  {wars.split && (
                    <div className="ws-switch">
                      <button type="button" className="ghost small" disabled={warRange === "near"} onClick={() => setWarRange("near")}>◀</button>
                      <button type="button" className={`ws-switch-opt${warRange === "near" ? " active" : ""}`} onClick={() => setWarRange("near")}>Near you ({wars.near.length})</button>
                      <button type="button" className={`ws-switch-opt${warRange === "far" ? " active" : ""}`} onClick={() => setWarRange("far")}>Far away ({wars.far.length})</button>
                      <button type="button" className="ghost small" disabled={warRange === "far"} onClick={() => setWarRange("far")}>▶</button>
                    </div>
                  )}
                  {!geo && <p className="muted small">Loading the map to sort wars by distance…</p>}
                  {geo && !geo.hasHome && <p className="muted small">You have no stars in the latest scan, so wars aren't split by distance.</p>}
                  <WarList
                    conflicts={warRange === "near" || !wars.split ? wars.near : wars.far}
                    diplomacy={diplomacy}
                    geo={geo}
                    empty={!conflicts.length ? "No star captures between players recorded yet." : warRange === "near" ? "No wars involving you or your neighbours." : "No wars further away."}
                    selectedKey={selection?.kind === "war" ? selection.key : null}
                    onPick={(conflict) => pick({ kind: "war", key: warKey(conflict) })}
                  />
                </>
              )}
              {tab === "players" && (
                <PlayerList
                  alive={alive}
                  eliminated={eliminated}
                  windows={windows}
                  windowKey={windowKey}
                  onWindow={onWindow}
                  sort={playerSort}
                  onSort={setPlayerSort}
                  geo={geo}
                  diplomacy={diplomacy}
                  notes={notes}
                  selectedUid={selection?.kind === "player" ? selection.uid : null}
                  onPick={(uid) => pick({ kind: "player", uid })}
                />
              )}
              {tab === "teams" && (
                <>
                  <DiplomacyStatus diplomacy={diplomacy} />
                  <TeamList
                    teams={teams}
                    diplomacy={diplomacy}
                    selectedIndex={selection?.kind === "team" ? selection.index : null}
                    onPick={(index) => pick({ kind: "team", index })}
                  />
                </>
              )}
              {tab === "known" && <KnownPlayers players={known} bare onPick={(uid) => pick({ kind: "player", uid })} />}
            </div>
          </>
        )}
      </aside>
      <div className="ws-handle" onPointerDown={(event) => layout.leftOpen && startDrag("left", event)} />

      {/* Middle: map */}
      <div className="ws-map" ref={mapRef}>
        <WorkspaceMap
          snapshot={mapSnapshot}
          relations={diplomacy.data?.pairs || []}
          selection={selection}
          threats={threats}
          conflicts={conflicts}
          teams={teams}
          onSelect={onSelect}
        />
        <div className="ws-map-bar">
          <button type="button" className="ghost small" onClick={() => onSelect(null)} title="Whole galaxy, nothing selected">Overview</button>
          <button type="button" className="ghost small" onClick={() => setLayout((current) => ({ ...current, leftOpen: mapOnly, rightOpen: mapOnly }))}>
            {mapOnly ? "Show panels" : "⛶ Map only"}
          </button>
          {latestId && (
            <button type="button" className="ghost small" onClick={() => navigate(fullMapPath(latestId, selection, threats))}>Full map ↗</button>
          )}
        </div>
      </div>
      <div className="ws-handle" onPointerDown={(event) => layout.rightOpen && startDrag("right", event)} />

      {/* Right: details */}
      <aside className={`ws-panel ws-right${layout.rightOpen ? "" : " folded"}`}>
        {!layout.rightOpen ? (
          <button type="button" className="ws-rail" onClick={() => toggle("rightOpen")} title="Show details">
            <span>◀</span><span className="ws-rail-label">Details</span>
          </button>
        ) : (
          <>
            <div className="ws-tabs ws-right-head">
              <strong>{detailTitle(selection)}</strong>
              {selection && <button type="button" className="ghost small" onClick={() => onSelect(null)} title="Back to your empire">✕</button>}
              <button type="button" className="ghost small ws-fold" onClick={() => toggle("rightOpen")} title="Fold this panel">▶</button>
            </div>
            <div className="ws-scroll">
              <Details
                selection={selection}
                diplomacy={diplomacy}
                threats={threats}
                conflicts={conflicts}
                teams={teams}
                geo={geo}
                currentTick={currentTick}
                renderPlayer={renderPlayer}
                renderEmpire={renderEmpire}
                onPick={pick}
                gameNumber={gameNumber}
              />
            </div>
          </>
        )}
      </aside>
    </section>
  );
}

function fullMapPath(latestId, selection, threats) {
  if (selection?.kind === "player") return `/snapshot/${latestId}?player=${selection.uid}`;
  if (selection?.kind === "threat") {
    const threat = threats.find((item) => item.key === selection.key);
    if (threat?.snapshotId) return `/snapshot/${threat.snapshotId}?star=${threat.targetUid}&fleet=${threat.fleetUid}`;
  }
  return `/snapshot/${latestId}`;
}

function detailTitle(selection) {
  switch (selection?.kind) {
    case "player": return "Player";
    case "war": return "War";
    case "threat": return "Incoming attack";
    case "team": return "Team";
    case "star": return selection.fleet ? "Fleet" : "Star";
    default: return "Your empire";
  }
}

function DiplomacyStatus({ diplomacy }) {
  const { data, progress, notice, error } = diplomacy;
  if (error) return <p className="error small">{error}</p>;
  if (!data) return <p className="muted small">Loading diplomacy…</p>;
  if (notice) return <p className="muted small">⏸ {notice} {data.pendingSnapshots} scans still to analyse.</p>;
  if (progress || data.pendingSnapshots > 0) {
    return (
      <div className="progress">
        <span>Analysing stored scans… {progress ? `${progress.done}/${progress.total}` : `${data.pendingSnapshots} to go`}</span>
        <div className="bar"><div style={{ width: `${progress ? (progress.done / Math.max(progress.total, 1)) * 100 : 0}%` }} /></div>
      </div>
    );
  }
  return <p className="muted small">Based on {data.coverage.snapshotsProcessed} scans{data.coverage.latestTick ? ` up to tick ${data.coverage.latestTick}` : ""}.</p>;
}

// ---- Left panel lists ----

function IncomingList({ open, closed, showFinished, onToggleFinished, currentTick, selectedKey, onPick }) {
  const rows = [...open, ...(showFinished ? closed : [])];
  return (
    <>
      {!open.length && <p className="muted small">No enemy fleets heading at your stars right now.</p>}
      <ul className="ws-list">
        {rows.map((threat) => {
          const [verdict, tone] = VERDICT[threat.verdict] || [threat.verdict, ""];
          const remaining = Math.max(0, (threat.etaTick - currentTick) * 60);
          return (
            <li key={threat.key}>
              <button type="button" className={`ws-row ${threat.status === "open" ? "war" : ""}${selectedKey === threat.key ? " active" : ""}`} onClick={() => onPick(threat)}>
                <span className="ws-row-title">
                  <strong>{threat.ownerAlias}</strong> · {threat.ships} ships → {threat.targetName}
                </span>
                <span className="ws-row-meta">
                  {threat.status === "open"
                    ? <><span className={`pill ${tone}`}>{verdict}</span> in ~{formatMinutes(remaining)} · you have {threat.defenders}</>
                    : <span className="pill">{OUTCOME[threat.outcome] || threat.outcome}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {!!closed.length && (
        <button type="button" className="ghost small" onClick={onToggleFinished}>{showFinished ? "Hide finished" : `Show finished (${closed.length})`}</button>
      )}
    </>
  );
}

function WarList({ conflicts, diplomacy, geo, empty, selectedKey, onPick }) {
  const { players } = diplomacy;
  if (!conflicts.length) return <p className="muted small">{empty}</p>;
  const viewer = geo?.viewerUid;
  return (
    <ul className="ws-list">
      {conflicts.slice(0, 40).map((conflict) => {
        const key = warKey(conflict);
        const uids = warUids(conflict);
        const distance = geo ? Math.min(...uids.map(geo.hopsTo)) : null;
        return (
          <li key={key}>
            <div role="button" tabIndex={0} className={`ws-row war${selectedKey === key ? " active" : ""}`} onClick={() => onPick(conflict)} onKeyDown={(event) => event.key === "Enter" && onPick(conflict)}>
              <span className="ws-row-title">
                <Side uids={conflict.side} players={players} />
                <span className="versus">⚔</span>
                {conflict.enemies.map((enemy, index) => (
                  <React.Fragment key={index}>
                    {index > 0 && <span className="muted">+</span>}
                    <Side uids={enemy.members} players={players} />
                  </React.Fragment>
                ))}
              </span>
              <span className="ws-row-meta">
                {conflict.active && <span className="pill danger">active</span>}
                {uids.includes(viewer) && <span className="pill warning">you</span>}
                took {conflict.took} · lost {conflict.lost}
                {distance !== null && !uids.includes(viewer) && ` · ${hopsText(distance)}`}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function PlayerList({ alive, eliminated, windows, windowKey, onWindow, sort, onSort, geo, diplomacy, notes, selectedUid, onPick }) {
  const sorted = sort === "distance" && geo?.hasHome
    ? [...alive].sort((a, b) => geo.hopsTo(Number(a.uid)) - geo.hopsTo(Number(b.uid)))
    : alive;
  const row = (player) => {
    const uid = Number(player.uid);
    const rating = notes.byAlias[player.name.toLowerCase()]?.rating || 0;
    const activity = diplomacy.data?.activity?.[uid];
    const trend = player.tone === "danger" ? "down" : player.tone === "success" ? "up" : "";
    return (
      <li key={player.name}>
        <button type="button" className={`ws-row player${selectedUid === uid ? " active" : ""}`} title={player.quickSummary} onClick={() => onPick(uid)}>
          <span className="ws-row-title">
            <PlayerIcon player={diplomacy.players.get(uid)} uid={uid} />
            <span className="pchip-name">{player.name}</span>
            {rating > 0 && <span className="small">👍</span>}
            {rating < 0 && <span className="small">👎</span>}
            {activity?.status === "ai" && <span className="small" title="AI-controlled or conceded">🤖</span>}
            {activity?.status === "afk" && <span className="small" title="No manual actions for 48h+">💤</span>}
            {trend && <span className={`trend ${trend}`}>{trend === "down" ? "▼" : "▲"}</span>}
          </span>
          <span className="ws-row-meta">
            {player.stars}★ · {player.ships} ships{geo?.hasHome && ` · ${hopsText(geo.hopsTo(uid))}`}
          </span>
        </button>
      </li>
    );
  };
  return (
    <>
      <div className="ws-toolbar">
        <span className="muted small">changes over</span>
        {windows.map(([key, label]) => (
          <button key={key} type="button" className={`ghost small${windowKey === key ? " active" : ""}`} onClick={() => onWindow(key)}>{label}</button>
        ))}
      </div>
      {geo?.hasHome && (
        <div className="ws-toolbar">
          <span className="muted small">sort by</span>
          <button type="button" className={`ghost small${sort === "stars" ? " active" : ""}`} onClick={() => onSort("stars")}>stars</button>
          <button type="button" className={`ghost small${sort === "distance" ? " active" : ""}`} onClick={() => onSort("distance")}>distance from you</button>
        </div>
      )}
      {!alive.length && <p className="muted small">No intel yet for this game.</p>}
      <ul className="ws-list">{sorted.map(row)}</ul>
      {!!eliminated.length && (
        <details className="eliminated">
          <summary>Eliminated or empty ({eliminated.length})</summary>
          <ul className="ws-list">{eliminated.map(row)}</ul>
        </details>
      )}
    </>
  );
}

function TeamList({ teams, diplomacy, selectedIndex, onPick }) {
  const { players, data } = diplomacy;
  if (!teams.length) return <p className="muted small">No alliances detected yet. They show up once allied fleets visit each other's stars or trade tech.</p>;
  return (
    <ul className="ws-list">
      {teams.map((team, index) => (
        <li key={index}>
          <div role="button" tabIndex={0} className={`ws-row allied${selectedIndex === index ? " active" : ""}${team.members.includes(data?.viewerUid) ? " mine" : ""}`} onClick={() => onPick(index)} onKeyDown={(event) => event.key === "Enter" && onPick(index)}>
            <span className="ws-row-title">
              {team.members.map((uid) => <PlayerBadge key={uid} player={players.get(uid)} uid={uid} />)}
            </span>
            <span className="ws-row-meta">
              {team.members.includes(data?.viewerUid) && <span className="pill warning">your team</span>}
              {team.stars} stars · {team.ships.toLocaleString()} ships · {Math.round(team.confidence * 100)}% confident
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

// One side of a war: a single player, or a detected team shown as "A & B".
function Side({ uids, players }) {
  return (
    <span className={`side${uids.length > 1 ? " team" : ""}`}>
      {uids.map((uid, index) => (
        <React.Fragment key={uid}>
          {index > 0 && <span className="muted">&</span>}
          <PlayerBadge player={players.get(uid)} uid={uid} />
        </React.Fragment>
      ))}
    </span>
  );
}

// ---- Right panel ----

function Details({ selection, diplomacy, threats, conflicts, teams, geo, currentTick, renderPlayer, renderEmpire, onPick }) {
  if (!selection) return renderEmpire();
  if (selection.kind === "player") return renderPlayer(selection.uid);
  if (selection.kind === "threat") {
    const threat = threats.find((item) => item.key === selection.key);
    return threat ? <ThreatDetail threat={threat} currentTick={currentTick} diplomacy={diplomacy} geo={geo} /> : <p className="muted small">This alert is gone.</p>;
  }
  if (selection.kind === "war") {
    const conflict = conflicts.find((item) => warKey(item) === selection.key);
    return conflict ? <WarDetail conflict={conflict} diplomacy={diplomacy} geo={geo} /> : <p className="muted small">This war is no longer listed.</p>;
  }
  if (selection.kind === "team") {
    const team = teams[selection.index];
    return team ? <TeamDetail team={team} diplomacy={diplomacy} geo={geo} conflicts={conflicts} onPick={onPick} /> : <p className="muted small">This team is no longer listed.</p>;
  }
  if (selection.kind === "star") return <StarDetail selection={selection} diplomacy={diplomacy} geo={geo} />;
  return null;
}

function PlayerLine({ uid, diplomacy, geo, extra = null }) {
  const player = diplomacy.players.get(uid);
  return (
    <li className="ws-member">
      <PlayerBadge player={player} uid={uid} />
      <span className="muted small">
        {player?.totalStars ?? "?"}★ · {Number(player?.totalStrength || 0).toLocaleString()} ships
        {geo?.hasHome && ` · ${hopsText(geo.hopsTo(uid))}`}
      </span>
      {extra}
    </li>
  );
}

function WarDetail({ conflict, diplomacy, geo }) {
  const { players, data } = diplomacy;
  const name = (uid) => players.get(uid)?.alias || `Player ${uid}`;
  const enemyUids = conflict.enemies.flatMap((enemy) => enemy.members);
  const pairs = (data?.pairs || []).filter((pair) =>
    (conflict.side.includes(pair.a) && enemyUids.includes(pair.b)) || (conflict.side.includes(pair.b) && enemyUids.includes(pair.a)));
  return (
    <div className="ws-detail">
      <p className="ws-big">
        {conflict.side.length > 1 ? "This team" : name(conflict.side[0])} took <strong>{conflict.took}</strong> · lost <strong>{conflict.lost}</strong>
        {conflict.active ? <span className="pill danger">active</span> : <span className="pill">quiet</span>}
      </p>
      {conflict.lastTick >= 0 && <p className="muted small">Last capture at tick {conflict.lastTick}.</p>}
      <h4>Side</h4>
      <ul className="ws-members">{conflict.side.map((uid) => <PlayerLine key={uid} uid={uid} diplomacy={diplomacy} geo={geo} />)}</ul>
      {conflict.enemies.map((enemy, index) => (
        <React.Fragment key={index}>
          <h4>vs {conflict.enemies.length > 1 ? `front ${index + 1}` : "enemy"}</h4>
          <ul className="ws-members">{enemy.members.map((uid) => <PlayerLine key={uid} uid={uid} diplomacy={diplomacy} geo={geo} />)}</ul>
          <p className="muted small">
            took {enemy.took}, lost {enemy.lost}
            {enemy.active ? " · active" : ` · quiet since tick ${enemy.lastTick}`}
          </p>
        </React.Fragment>
      ))}
      {!!pairs.length && (
        <details className="why">
          <summary>Evidence</summary>
          <ul className="relation-list compact">
            {pairs.map((pair) => (
              <li key={`${pair.a}:${pair.b}`} className={pair.status}>
                <div className="meta"><strong>{name(pair.a)} – {name(pair.b)}</strong> ({STATUS_LABELS[pair.status]}): {describePair(pair, pair.a, name)}</div>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="muted small">On the map: every empire in the war outlined in its own colour, a red line per front between the sides' centres, your empire outlined thick with a YOU tag.</p>
    </div>
  );
}

function TeamDetail({ team, diplomacy, geo, conflicts, onPick }) {
  const wars = conflicts.filter((conflict) => warUids(conflict).some((uid) => team.members.includes(uid)));
  const name = (uid) => diplomacy.players.get(uid)?.alias || `Player ${uid}`;
  return (
    <div className="ws-detail">
      <p className="ws-big">Team of {team.members.length} <span className={`pill ${team.confidence >= 0.8 ? "success" : ""}`}>{Math.round(team.confidence * 100)}% confident</span></p>
      <p className="muted small">{team.stars} stars · {team.ships.toLocaleString()} ships · {team.links} of {team.members.length * (team.members.length - 1) / 2} pairs directly linked</p>
      <ul className="ws-members">{team.members.map((uid) => <PlayerLine key={uid} uid={uid} diplomacy={diplomacy} geo={geo} />)}</ul>
      {!!wars.length && (
        <>
          <h4>Their wars</h4>
          <ul className="ws-list">
            {wars.map((conflict) => (
              <li key={warKey(conflict)}>
                <button type="button" className="ws-row war" onClick={() => onPick({ kind: "war", key: warKey(conflict) })}>
                  <span className="ws-row-title">{conflict.side.map(name).join(" & ")} ⚔ {conflict.enemies.map((enemy) => enemy.members.map(name).join(" & ")).join(" + ")}</span>
                  <span className="ws-row-meta">took {conflict.took} · lost {conflict.lost}{conflict.active ? " · active" : ""}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function ThreatDetail({ threat, currentTick, diplomacy, geo }) {
  const remaining = Math.max(0, (threat.etaTick - currentTick) * 60);
  const arrival = new Date(Date.now() + remaining * 60 * 1000);
  const [verdict, tone] = VERDICT[threat.verdict] || [threat.verdict, ""];
  return (
    <div className="ws-detail">
      <p className="ws-big"><strong>{threat.ships} ships → {threat.targetName}</strong></p>
      {threat.status === "open"
        ? <p><span className={`pill ${tone}`}>{verdict}</span> you have {threat.defenders} ships there</p>
        : <p><span className="pill">{OUTCOME[threat.outcome] || threat.outcome}</span></p>}
      <ul className="ws-members"><PlayerLine uid={threat.ownerUid} diplomacy={diplomacy} geo={geo} /></ul>
      <h4>Route</h4>
      <p className="small">{routeText(threat)}</p>
      <h4>Timing</h4>
      <p className="small">
        {threat.status === "open"
          ? <>Arrives tick {threat.etaTick}, in ~{formatMinutes(remaining)} ({arrival.toLocaleString([], remaining > 20 * 60 ? { weekday: "short", hour: "2-digit", minute: "2-digit" } : { hour: "2-digit", minute: "2-digit" })}).</>
          : <>Target tick {threat.etaTick}.</>}
        {" "}First seen tick {threat.firstTick}.
      </p>
    </div>
  );
}

function StarDetail({ selection, diplomacy, geo }) {
  const item = selection.star || selection.fleet;
  if (!item) return null;
  const owner = item.puid >= 0 ? item.puid : null;
  return (
    <div className="ws-detail">
      <p className="ws-big"><strong>{item.name}</strong></p>
      {owner !== null ? <ul className="ws-members"><PlayerLine uid={owner} diplomacy={diplomacy} geo={geo} /></ul> : <p className="muted small">Unowned</p>}
      {selection.star && !item.visible && <p className="muted small">Outside your scanning range, so ships and infrastructure aren't known.</p>}
      <dl className="ws-grid">
        <dt>Ships</dt><dd>{item.ships ?? "?"}</dd>
        {selection.star && <><dt>Economy</dt><dd>{item.economy ?? "?"}</dd><dt>Industry</dt><dd>{item.industry ?? "?"}</dd><dt>Science</dt><dd>{item.science ?? "?"}</dd><dt>Resources</dt><dd>{item.resources ?? "?"}</dd></>}
        {selection.fleet && <><dt>Orbiting</dt><dd>{item.orbiting?.name || "In flight"}</dd><dt>Route</dt><dd>{item.route?.map((stop) => stop.name).join(" → ") || "None"}</dd></>}
      </dl>
      {owner !== null && <p className="muted small">Tip: right-click a star or fleet on the map to open its owner's profile.</p>}
    </div>
  );
}

// ---- Centre map ----

const snapshotCache = new Map();
function loadSnapshot(id) {
  if (!snapshotCache.has(id)) snapshotCache.set(id, api.snapshot(id));
  return snapshotCache.get(id);
}

function WorkspaceMap({ snapshot, relations, selection, threats, conflicts, teams, onSelect }) {
  const hostRef = useRef(null);
  const viewerRef = useRef(null);
  // Which scan the map shows: the latest, or an alert's own scan.
  const shownRef = useRef(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    if (!snapshot || !hostRef.current) return undefined;
    viewerRef.current = mountMap(hostRef.current, snapshot, {
      showSidebar: false,
      highlightViewer: true,
      relations,
      showRelations: false,
      onPick: ({ star, fleet }) => {
        if (star || fleet) onSelectRef.current({ kind: "star", star: star || null, fleet: fleet || null });
      },
      // Right-click: the owner's profile (an unowned star just shows itself).
      onContextPick: ({ star, fleet }) => {
        const owner = (star || fleet)?.puid;
        if (owner >= 0) onSelectRef.current({ kind: "player", uid: owner });
        else if (star) onSelectRef.current({ kind: "star", star, fleet: null });
      }
    });
    shownRef.current = snapshot.id;
    return () => {
      viewerRef.current?.destroy();
      viewerRef.current = null;
    };
    // Later changes are applied below without remounting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot]);

  useEffect(() => {
    viewerRef.current?.setRelations(relations);
  }, [relations, snapshot]);

  // Follow the selection.
  const threat = selection?.kind === "threat" ? threats.find((item) => item.key === selection.key) : null;
  const conflict = selection?.kind === "war" ? conflicts.find((item) => warKey(item) === selection.key) : null;
  const team = selection?.kind === "team" ? teams[selection.index] : null;
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !snapshot) return undefined;
    let cancelled = false;
    const show = async (id) => {
      if (shownRef.current === id) return;
      const next = id === snapshot.id ? snapshot : await loadSnapshot(id);
      if (cancelled) return;
      viewer.setSnapshot(next, { markChanges: false });
      shownRef.current = id;
    };
    (async () => {
      try {
        if (selection?.kind === "star") return;
        if (threat) {
          await show(threat.snapshotId || snapshot.id);
          if (!cancelled) viewer.focusThreat(threat.targetUid, threat.fleetUid, `${threat.ships} ships`);
          return;
        }
        await show(snapshot.id);
        if (cancelled) return;
        if (selection?.kind === "player") viewer.selectPlayerByUid(selection.uid);
        else if (conflict) {
          // One red line per front, between the centres of the two sides.
          const wars = conflict.enemies.map((enemy) => [conflict.side, enemy.members]);
          viewer.focusGroup({ uids: warUids(conflict), wars, allies: [] });
        } else if (team) {
          viewer.focusGroup({ uids: team.members, wars: [], allies: [] });
        } else viewer.clearFocus();
      } catch {
        // Couldn't load the alert's scan: the latest map stays.
      }
    })();
    return () => {
      cancelled = true;
    };
    // Only a new pick (or a new scan) moves the map; list refreshes don't.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot, selection, threat?.key, conflict && warKey(conflict), team?.members.join()]);

  if (!snapshot) return <div className="ws-map-host loading"><p className="muted">Loading map…</p></div>;
  return <div className="ws-map-host" ref={hostRef} />;
}
