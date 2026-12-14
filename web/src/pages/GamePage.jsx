import React, { useCallback, useEffect, useMemo, useState } from "react";
import { api, ARCHIVE_BROWSE } from "../api.js";
import { navigate } from "../router.js";
import { buildPlayerIntel } from "../intel.js";
import { formatBytes, formatDateTime, gameFacts, gameTitle, notesForExport, renderMentions } from "../format.js";
import { downloadStandaloneHtml, EXPORT_OVERHEAD_BYTES } from "../map/exportHtml.js";
import PlayerRating from "../components/PlayerRating.jsx";
import { PickPlayer, PlayerBadge as DiplomacyBadge, STATUS_HINTS, STATUS_LABELS, describePair, groupTrades, useDiplomacy, verdictText } from "../components/Diplomacy.jsx";
import RenameGame from "../components/RenameGame.jsx";
import { historyText } from "../components/KnownPlayers.jsx";
import { liveThreats } from "../components/Threats.jsx";
import Workspace, { warKey } from "../components/Workspace.jsx";
import { buildGeo, hopsText } from "../components/geo.js";
import ActivityHistory from "../components/ActivityHistory.jsx";

const WINDOWS = [
  ["latest", "Latest"],
  ["1h", "1h"],
  ["6h", "6h"],
  ["32h", "32h"]
];

export default function GamePage({ gameNumber, threatKey = null, notes, asTester = false }) {
  const [game, setGame] = useState(null);
  const [intel, setIntel] = useState(null);
  const [snapshots, setSnapshots] = useState([]);
  const [windowKey, setWindowKey] = useState("latest");
  // What the workspace shows: { kind: "player" | "war" | "threat" | "team" | "star", ... } or null.
  const [selection, setSelection] = useState(threatKey ? { kind: "threat", key: threatKey } : null);
  const [showAllSnapshots, setShowAllSnapshots] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [diplomacyKey, setDiplomacyKey] = useState(0);
  // Latest full scan, for the map in the middle.
  const [mapSnapshot, setMapSnapshot] = useState(null);
  const [known, setKnown] = useState([]);
  const [threats, setThreats] = useState([]);

  useEffect(() => {
    const load = () => api.threats(gameNumber).then(setThreats).catch(() => {});
    load();
    // Keep the alert list fresh while the page is open (scans run every 10 min).
    const timer = setInterval(load, 2 * 60 * 1000);
    return () => clearInterval(timer);
  }, [gameNumber, diplomacyKey]);

  useEffect(() => {
    api.knownPlayers(gameNumber).then(setKnown).catch(() => setKnown([]));
  }, [gameNumber, notes.list]);

  const loadGame = useCallback(async () => {
    const games = await api.listGames();
    setGame(games.find((item) => item.gameNumber === gameNumber) || null);
  }, [gameNumber]);

  const loadSnapshots = useCallback(async () => {
    setSnapshots(await api.snapshots(gameNumber, { limit: 300 }));
  }, [gameNumber]);

  const loadIntel = useCallback(async () => {
    setIntel(await api.intel(gameNumber, windowKey));
  }, [gameNumber, windowKey]);

  useEffect(() => {
    Promise.all([loadGame(), loadSnapshots()]).catch((error) => setStatus(error.message));
  }, [loadGame, loadSnapshots]);

  useEffect(() => {
    loadIntel().catch((error) => setStatus(error.message));
  }, [loadIntel]);

  async function run(label, action) {
    setBusy(true);
    setStatus(`${label}…`);
    try {
      const message = await action();
      setStatus(message || `${label} done.`);
    } catch (error) {
      setStatus(error.message);
    } finally {
      setBusy(false);
    }
  }

  const diplomacy = useDiplomacy(gameNumber, diplomacyKey);
  const gameContext = { gameNumber, gameName: gameTitle(game, gameNumber) };
  const players = useMemo(() => intel ? buildPlayerIntel(intel.summary || {}, intel.events || []) : [], [intel]);
  const captures = snapshots.filter((snapshot) => snapshot.pinned);
  const history = showAllSnapshots ? snapshots : snapshots.slice(0, 3);
  const latest = snapshots[0];
  useEffect(() => {
    if (!latest || mapSnapshot?.id === latest.id) return;
    api.snapshot(latest.id).then(setMapSnapshot).catch(() => {});
  }, [latest, mapSnapshot?.id]);
  const geo = useMemo(() => buildGeo(mapSnapshot), [mapSnapshot]);
  useEffect(() => {
    if (threatKey) setSelection({ kind: "threat", key: threatKey });
  }, [threatKey]);

  const alive = players.filter((player) => player.stars > 0 || player.ships > 0);
  const eliminated = players.filter((player) => player.stars === 0 && player.ships === 0);

  // Any player name on the page shows that player in the workspace.
  const openPlayer = useCallback((uid) => {
    if (uid === null || uid === undefined) return;
    setSelection({ kind: "player", uid: Number(uid) });
    api.track("player_panel");
  }, []);

  const renderPlayer = (uid) => {
    const player = players.find((item) => Number(item.uid) === uid);
    if (!player) return <p className="muted small">No intel for this player in the selected window.</p>;
    return (
      <PlayerDetail
        player={player}
        notes={notes}
        gameContext={gameContext}
        diplomacy={diplomacy}
        geo={geo}
        history={known.find((item) => item.alias === player.name)}
      />
    );
  };

  const renderEmpire = () => (
    <MyEmpire players={players} diplomacy={diplomacy} geo={geo} threats={threats} onSelect={setSelection} />
  );

  async function download(snapshotId) {
    await run("Building HTML", async () => {
      const [snapshot, diplomacy] = await Promise.all([api.snapshot(snapshotId), api.diplomacy(gameNumber).catch(() => null)]);
      downloadStandaloneHtml(snapshot, notesForExport(notes), diplomacy?.pairs || []);
      return "Downloaded a standalone HTML copy. It opens offline in any browser.";
    });
  }

  return (
    <PickPlayer.Provider value={openPlayer}>
      <section className="hero card">
        <div>
          <p className="eyebrow"><a href="#/">Games</a> / #{game?.npNumber || gameNumber}</p>
          <div className="name-row">
            <h1>{gameTitle(game, gameNumber)}</h1>
            {game && <RenameGame game={game} onRenamed={setGame} />}
          </div>
          {game && <p className="muted small">{gameFacts(game)}</p>}
          <p className="muted">
            Tick {game?.lastTick ?? "?"} · new tick seen {formatDateTime(game?.lastSyncAt)}
            {game?.finishedAt && " · game finished"}
            {game?.archivedAt && (game.owner === "admin" ? " · deleted (history kept)" : " · deleted")}
            {game && game.owner !== "admin" && (game.finishedAt || game.archivedAt) && " · erased 24 hours after it ended"}
            {game?.exportedAt && <> · full replay <a href={`${ARCHIVE_BROWSE}/${gameNumber}`} target="_blank" rel="noreferrer">archived on GitHub</a></>}
          </p>
          {game?.keyStatus === "needs_fresh_key" && <p className="error small">Last scan failed: {game.keyStatusMessage}</p>}
        </div>
        <div className="actions wrap">
          {latest && <button type="button" className="secondary" onClick={() => navigate(`/snapshot/${latest.id}`)}>View latest map</button>}
          <button type="button" className="primary" disabled={busy} onClick={() => run("Capturing current state", async () => {
            const payload = await api.captureGame(gameNumber);
            navigate(`/snapshot/${payload.snapshot.id}`);
            return payload.fromHistory ? `NP did not answer (${payload.scanError}); pinned the latest stored snapshot instead.` : "";
          })}>Capture state</button>
          {!game?.archivedAt && <button type="button" className="secondary" disabled={busy} onClick={() => run("Scanning", async () => {
            const payload = await api.scanGame(gameNumber);
            await Promise.all([loadGame(), loadSnapshots(), loadIntel()]);
            setDiplomacyKey((value) => value + 1);
            return payload.unchanged
              ? `No new tick yet (still tick ${payload.snapshot.tick}).`
              : `Scanned. Latest tick ${payload.snapshot.tick}.`;
          })}>Scan now</button>}
          {game && (game.archivedAt ? (
            <button type="button" className="ghost" disabled={busy} onClick={() => run("Restoring", async () => {
              await api.restoreGame(gameNumber);
              await loadGame();
              return "Game is tracked again.";
            })}>Restore</button>
          ) : (
            <button type="button" className="ghost danger-text" disabled={busy} onClick={() => run("Deleting", async () => {
              await api.archiveGame(gameNumber);
              await loadGame();
              return "Moved to Deleted games. History is kept.";
            })}>Delete</button>
          ))}
        </div>
      </section>

      {status && <p className="status banner">{status}</p>}

      <Workspace
        gameNumber={gameNumber}
        diplomacy={diplomacy}
        threats={threats}
        currentTick={game?.lastTick ?? 0}
        known={known}
        players={players}
        alive={alive}
        eliminated={eliminated}
        windows={WINDOWS}
        windowKey={windowKey}
        onWindow={setWindowKey}
        notes={notes}
        geo={geo}
        mapSnapshot={mapSnapshot}
        latestId={latest?.id}
        selection={selection}
        onSelect={setSelection}
        renderPlayer={renderPlayer}
        renderEmpire={renderEmpire}
        asTester={asTester}
      />

      <details className="card fold">
        <summary><h2>Captures <span className="muted">({captures.length})</span></h2></summary>
        <span className="muted small">Pinned snapshots. They're kept permanently and open as an interactive map.</span>
        {!captures.length ? (
          <p className="muted">No captures yet. “Capture state” saves the current galaxy, and the final state is captured automatically when the game ends.</p>
        ) : (
          <div className="snapshot-list">
            {captures.map((snapshot) => (
              <SnapshotRow key={snapshot.id} snapshot={snapshot} onDownload={download} onPinToggle={async () => {
                await run("Unpinning", async () => {
                  await api.unpinSnapshot(snapshot.id);
                  await loadSnapshots();
                  return "Capture unpinned (snapshot still in history).";
                });
              }} />
            ))}
          </div>
        )}
      </details>

      <details className="card fold">
        <summary className="section-head">
          <h2>Snapshot history <span className="muted">({snapshots.length} · {formatBytes(snapshots.reduce((sum, item) => sum + (item.sizeBytes || 0), 0))} stored)</span></h2>
          {snapshots.length > 3 && (
            <button type="button" className="ghost" onClick={(event) => { event.preventDefault(); setShowAllSnapshots((value) => !value); }}>
              {showAllSnapshots ? "Show fewer" : "Show all"}
            </button>
          )}
        </summary>
        {!history.length ? <p className="muted">No snapshots stored.</p> : (
          <div className="snapshot-list">
            {history.map((snapshot) => (
              <SnapshotRow key={snapshot.id} snapshot={snapshot} onDownload={download} onPinToggle={async () => {
                await run(snapshot.pinned ? "Unpinning" : "Pinning", async () => {
                  if (snapshot.pinned) {
                    await api.unpinSnapshot(snapshot.id);
                  } else {
                    await api.pinSnapshot(snapshot.id, "Manual capture");
                  }
                  await loadSnapshots();
                  return snapshot.pinned ? "Unpinned." : "Pinned as a capture.";
                });
              }} />
            ))}
          </div>
        )}
      </details>

      {intel?.fetchHealth && <FetchHealth health={intel.fetchHealth} />}
    </PickPlayer.Provider>
  );
}

// Everything about one player, opened directly under their row: stats, your
// note, diplomatic relations, recent changes and possible tech trades.
const RELATION_ORDER = { allied: 0, possible_allies: 1, war: 2, former_allies: 3, tension: 4, peaceful: 5 };

const SUMMARY_GROUPS = [
  ["war", "⚔ At war with"],
  ["allied", "🤝 Allied with"],
  ["possible_allies", "Probably cooperating with"],
  ["peaceful", "Not fighting (maybe a NAP)"],
  ["tension", "Fleets heading at"],
  ["former_allies", "Former allies"]
];

function PlayerDetail({ player, notes, gameContext, diplomacy, geo, history }) {
  const note = notes.byAlias[player.name.toLowerCase()]?.note;
  const uid = Number(player.uid);
  const data = diplomacy.data;
  const name = (other) => diplomacy.players.get(other)?.alias || `Player ${other}`;
  const relations = (data?.pairs || [])
    .filter((pair) => pair.a === uid || pair.b === uid)
    .sort((x, y) => (RELATION_ORDER[x.status] ?? 9) - (RELATION_ORDER[y.status] ?? 9) || y.allyScore + y.warScore - (x.allyScore + x.warScore));
  const team = data?.teams.find((item) => item.members.includes(uid));
  const middle = (data?.middlemen || []).filter((item) => item.middle === uid);
  const trades = groupTrades((data?.events || []).filter((event) => event.kind === "tech_trade" && (event.a === uid || event.b === uid))).slice(0, 6);

  return (
    <div className="player-panel">
      <div className="panel-head">
        <h3><BadgeFor uid={uid} diplomacy={diplomacy} /></h3>
        <PlayerRating alias={player.name} notes={notes} game={gameContext} compact />
      </div>
      <p className="muted small">
        {player.stars} stars · {player.ships} ships · Eco {player.economy} · Ind {player.industry} · Sci {player.science}
        {player.stars === 0 && " · no stars left"}
        {team && ` · in a likely team of ${team.members.length}`}
        {geo?.hasHome && uid !== geo.viewerUid && ` · ${hopsText(geo.hopsTo(uid))}`}
      </p>
      {note && <p className="note-text">📝 {note}</p>}
      <ActivityLine activity={data?.activity?.[uid]} gameNumber={gameContext.gameNumber} uid={uid} />
      {!!history?.games.length && (
        <div className="summary-line history">
          <span className="summary-label">Your history with them</span>
          <span className="summary-names">
            {history.games.map((item) => (
              <span key={item.gameNumber}><a href={`#/game/${item.gameNumber}`}>{item.title}</a>: {historyText(item)}</span>
            ))}
          </span>
        </div>
      )}

      {!data ? <p className="muted small">Loading relations…</p> : !relations.length ? <p className="muted small">No relations recorded yet.</p> : (
        <div className="summary-lines">
          {SUMMARY_GROUPS.map(([status, label]) => {
            const others = relations.filter((pair) => pair.status === status).map((pair) => (pair.a === uid ? pair.b : pair.a));
            if (!others.length) return null;
            return (
              <div key={status} className={`summary-line ${status}`}>
                <span className="summary-label">{label}</span>
                <span className="summary-names">{others.map((other) => <BadgeFor key={other} uid={other} diplomacy={diplomacy} />)}</span>
              </div>
            );
          })}
        </div>
      )}

      {!!relations.length && (
      <details className="why">
        <summary>Why? Evidence for each relation</summary>
        <ul className="relation-list compact">
          {relations.slice(0, 15).map((pair) => {
            const other = pair.a === uid ? pair.b : pair.a;
            return (
              <li key={`${pair.a}:${pair.b}`} className={pair.status}>
                <div className="relation-head">
                  <BadgeFor uid={other} diplomacy={diplomacy} />
                  <span className={`status ${pair.status}`} title={pair.confirmed ? "From your own game data." : STATUS_HINTS[pair.status]}>
                    {pair.confirmed ? "Allied (formal, certain)" : STATUS_LABELS[pair.status]}
                  </span>
                  {team && !team.members.includes(other) && ["allied", "possible_allies"].includes(pair.status) && <span className="pill">⚠ outside their team</span>}
                  {pair.warActive && <span className="pill danger">active</span>}
                </div>
                <div className="meta">{describePair(pair, uid, name)}</div>
              </li>
            );
          })}
        </ul>
      </details>
      )}

      {!!middle.length && (
        <>
          <h4>Caught in the middle</h4>
          <ul className="relation-list compact">
            {middle.map((item) => (
              <li key={`${item.sides[0].uid}:${item.sides[1].uid}`} className="trade">
                <div className="meta">{verdictText(item, name)} ({name(item.sides[0].uid)} ⚔ {name(item.sides[1].uid)})</div>
              </li>
            ))}
          </ul>
        </>
      )}

      <h4>Recent changes</h4>
      {!player.details.length ? <p className="muted small">No meaningful changes in this window.</p> : (
        <ul className="event-list">
          {player.details.map((item, index) => (
            <li key={index} className={item.tone}>
              <strong><Mentions text={item.title} /></strong>
              <span><Mentions text={item.detail} /></span>
            </li>
          ))}
        </ul>
      )}

      {!!trades.length && (
        <>
          <h4>Possible tech trades <span className="muted small">(about a coin flip each)</span></h4>
          <ul className="relation-list compact">
            {trades.map((trade) => (
              <li key={trade.key} className="trade">
                <div className="meta">
                  tick {trade.tick}: {trade.receiver === uid ? "got" : `${name(trade.receiver)} got`} {trade.detail}
                  {" "}— likely from {trade.sources.map(name).join(" or ")}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

const ACTIVITY_LABELS = {
  active: ["Active", "success"],
  possibly_afk: ["Possibly AFK", "warning"],
  afk: ["AFK", "danger"],
  ai: ["AI / out", "danger"],
  unknown: ["Activity unknown", ""]
};

function ActivityMarker({ activity }) {
  if (!activity) return null;
  if (activity.status === "ai") return <span className="small" title="AI-controlled or conceded">🤖</span>;
  if (activity.status === "afk") return <span className="small" title="No manual actions for 48h+">💤</span>;
  if (activity.status === "possibly_afk") return <span className="small dim" title="No manual actions in the last 24h">💤</span>;
  return null;
}

function hoursAgo(ticks) {
  if (ticks === null || ticks === undefined) return null;
  return ticks <= 1 ? "within the last hour" : ticks < 48 ? `~${ticks}h ago` : `~${Math.round(ticks / 24)} days ago`;
}

// Is this player at the keyboard? Only counts things a human must do:
// buying infrastructure, building carriers, giving fleets new orders
// (visible fleets only) and capturing stars. Ship growth and research are
// automatic, so they don't count.
function ActivityLine({ activity, gameNumber, uid }) {
  const [showHistory, setShowHistory] = useState(false);
  useEffect(() => setShowHistory(false), [uid]);
  if (!activity) return null;
  const [label, tone] = ACTIVITY_LABELS[activity.status] || [activity.status, ""];
  const window = activity.status === "active" ? activity.day : activity.twoDays;
  const parts = [];
  if (window.infra) parts.push(`bought ${window.infra} infra`);
  if (window.carriers) parts.push(`built ${window.carriers} carrier${window.carriers === 1 ? "" : "s"}`);
  if (window.orders) parts.push(`${window.orders} new fleet order${window.orders === 1 ? "" : "s"}`);
  if (window.captures) parts.push(`took ${window.captures} star${window.captures === 1 ? "" : "s"}`);
  const last = hoursAgo(activity.ticksSinceAction);

  let detail;
  if (activity.status === "ai") detail = "NP has the AI playing for them (inactive or conceded).";
  else if (activity.status === "unknown") detail = `Not enough history yet (${activity.observedTicks}h of scans; needs ~12h).`;
  else if (activity.status === "active") detail = `Last 24h: ${parts.join(", ")}.${last ? ` Last action ${last}.` : ""}`;
  else if (activity.status === "possibly_afk") detail = `No manual actions in the last 24h.${last ? ` Last action ${last}.` : ` None seen in ${activity.observedTicks}h of scans.`}`;
  else detail = `No manual actions for 48h+.${last ? ` Last action ${last}.` : ` None seen in ${activity.observedTicks}h of scans.`}`;

  return (
    <div className={`summary-line activity ${activity.status}`}>
      <span className="summary-label"><span className={`pill ${tone}`}>{label}</span></span>
      <span className="small" title="Counts only human actions: buying infrastructure, building carriers, new fleet orders (fleets in your scanning range) and captures. Ship growth and research happen on their own.">{detail}</span>
      <button type="button" className="ghost small history-toggle" onClick={() => setShowHistory(!showHistory)}>
        History {showHistory ? "▴" : "▾"}
      </button>
      {showHistory && <ActivityHistory gameNumber={gameNumber} uid={uid} />}
    </div>
  );
}

function BadgeFor({ uid, diplomacy }) {
  const player = diplomacy.players.get(uid);
  return <DiplomacyBadge player={player} uid={uid} />;
}

function SnapshotRow({ snapshot, onDownload, onPinToggle }) {
  return (
    <div className="snapshot-row">
      <div>
        <div className="name">
          Tick {snapshot.tick}
          {snapshot.label && <span className="pill">{snapshot.label}</span>}
        </div>
        <div className="meta">
          {formatDateTime(snapshot.capturedAt)} · {snapshot.source}
          {snapshot.sizeBytes ? ` · ${formatBytes(snapshot.sizeBytes)} stored · HTML ≈ ${formatBytes(snapshot.sizeBytes + EXPORT_OVERHEAD_BYTES)}` : ""}
        </div>
      </div>
      <div className="actions">
        <button type="button" className="secondary" onClick={() => navigate(`/snapshot/${snapshot.id}`)}>View map</button>
        <button type="button" className="ghost" onClick={() => onDownload(snapshot.id)}>Download HTML</button>
        <button type="button" className="ghost" onClick={onPinToggle} title={snapshot.pinned ? "Unpin" : "Pin as capture"}>
          {snapshot.pinned ? "★ Pinned" : "☆ Pin"}
        </button>
      </div>
    </div>
  );
}

function FetchHealth({ health }) {
  const outage = health.activeOutage;
  return (
    <details className="card fold" open={Boolean(outage)}>
      <summary className="section-head">
        <h2>Fetch health</h2>
        <span className={`pill ${outage ? "danger" : "success"}`}>{outage ? "Outage" : "Healthy"}</span>
      </summary>
      <p className="muted small">
        Last success {formatDateTime(health.latestSuccessAt)}
        {outage && ` · failing since ${formatDateTime(outage.startedAt)} (${outage.attemptsMissed} attempts)`}
        {!!health.failuresLast24h && ` · ${health.failuresLast24h} failures in 24h`}
      </p>
      {!!health.recentFailures?.length && (
        <ul className="event-list">
          {health.recentFailures.map((failure) => (
            <li key={failure.attemptedAt} className="danger">
              <strong>{formatDateTime(failure.attemptedAt)}</strong>
              <span>{failure.errorMessage || "Fetch failed"} · {failure.source}</span>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

// Right panel when nothing is picked: you, what's coming at you, your wars
// and your closest neighbours.
function MyEmpire({ players, diplomacy, geo, threats, onSelect }) {
  const data = diplomacy.data;
  const viewerUid = data?.viewerUid ?? geo?.viewerUid;
  const me = players.find((player) => Number(player.uid) === viewerUid);
  const { open } = liveThreats(threats);
  const myWars = (data?.conflicts || []).filter((conflict) =>
    [...conflict.side, ...conflict.enemies.flatMap((enemy) => enemy.members)].includes(viewerUid));
  const name = (uid) => diplomacy.players.get(uid)?.alias || `Player ${uid}`;
  const relationTo = (uid) => (data?.pairs || []).find((pair) => (pair.a === viewerUid && pair.b === uid) || (pair.b === viewerUid && pair.a === uid));
  const neighbours = geo?.hasHome
    ? [...geo.hops.entries()]
      .filter(([uid]) => diplomacy.players.get(uid) && !diplomacy.players.get(uid).conceded)
      .sort((a, b) => a[1] - b[1])
      .slice(0, 8)
    : [];

  if (viewerUid === undefined || viewerUid < 0) {
    return <p className="muted small">Pick an alert, a war or a player on the left to see the details here.</p>;
  }
  return (
    <div className="ws-detail">
      <div className="panel-head"><h3><BadgeFor uid={viewerUid} diplomacy={diplomacy} /></h3></div>
      {me && <p className="muted small">{me.stars} stars · {me.ships} ships · Eco {me.economy} · Ind {me.industry} · Sci {me.science}</p>}
      <p className="muted small">Your empire is outlined thick on the map, with a YOU tag.</p>

      <h4>Incoming</h4>
      {!open.length ? <p className="muted small">Nothing heading at your stars.</p> : (
        <ul className="ws-list">
          {open.slice(0, 5).map((threat) => (
            <li key={threat.key}>
              <button type="button" className="ws-row war" onClick={() => onSelect({ kind: "threat", key: threat.key })}>
                <span className="ws-row-title"><strong>{threat.ownerAlias}</strong> · {threat.ships} ships → {threat.targetName}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <h4>Your wars</h4>
      {!myWars.length ? <p className="muted small">No star captures between you and anyone yet.</p> : (
        <ul className="ws-list">
          {myWars.map((conflict) => (
            <li key={warKey(conflict)}>
              <button type="button" className="ws-row war" onClick={() => onSelect({ kind: "war", key: warKey(conflict) })}>
                <span className="ws-row-title">{conflict.side.map(name).join(" & ")} ⚔ {conflict.enemies.map((enemy) => enemy.members.map(name).join(" & ")).join(" + ")}</span>
                <span className="ws-row-meta">took {conflict.took} · lost {conflict.lost}{conflict.active ? " · active" : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <h4>Closest neighbours</h4>
      {!geo ? <p className="muted small">Loading map…</p> : !neighbours.length ? <p className="muted small">No neighbours found in the latest scan.</p> : (
        <ul className="ws-members">
          {neighbours.map(([uid, hops]) => {
            const pair = relationTo(uid);
            return (
              <li key={uid} className="ws-member">
                <BadgeFor uid={uid} diplomacy={diplomacy} />
                <span className="muted small">{hopsText(hops)}</span>
                {pair && <span className={`status ${pair.status}`}>{STATUS_LABELS[pair.status]?.split(" (")[0]}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Mentions({ text }) {
  return renderMentions(text).map((part) => part.mention
    ? <span key={part.key} className="mention">{part.mention}</span>
    : <React.Fragment key={part.key}>{part.text}</React.Fragment>);
}
