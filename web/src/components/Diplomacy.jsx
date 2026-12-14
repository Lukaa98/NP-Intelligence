import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api.js";
import { shapeSvg } from "../map/mapViewer.js";

const NP_COLORS = ["#0000ff", "#009fdf", "#40c000", "#ffc000", "#df5f00", "#c00000", "#c000c0", "#6000c0"];
const NP_SHAPES = ["circle", "square", "hexagon", "triangle", "cross", "diamond", "star", "pill"];

// Labels say how the relation was inferred, because only formal alliances in
// your own data are certain.
export const STATUS_LABELS = {
  allied: "Allied (fleets parked at each other's stars)",
  possible_allies: "Probably cooperating",
  former_allies: "Former allies",
  war: "At war",
  tension: "Tension",
  peaceful: "Not fighting · maybe a NAP"
};

export const STATUS_HINTS = {
  allied: "Near-certain: NP4 fleets fight at enemy stars, so fleets sitting at each other's stars mean a formal alliance.",
  possible_allies: "Some evidence (a fleet visit or likely tech trades), not proof of an alliance.",
  peaceful: "Weak: neighbours who never fight. Could be a non-aggression deal, or just busy elsewhere.",
  tension: "Fleets flying at each other's stars, no captures yet.",
  former_allies: "Were allied, then fought or the alliance ended.",
  war: "Stars captured between them."
};

// Clicking any player name on the game page calls this with the player's uid
// (the page opens that player's row in the player list).
export const PickPlayer = createContext(null);

// Loads diplomacy for a game and analyses any scans not processed yet.
export function useDiplomacy(gameNumber, refreshKey) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(null);
  const [notice, setNotice] = useState("");
  const analysing = useRef(false);

  const load = useCallback(async () => {
    try {
      setData(await api.diplomacy(gameNumber));
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    }
  }, [gameNumber]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  const analyse = useCallback(async () => {
    if (analysing.current) return;
    analysing.current = true;
    try {
      let remaining = data?.pendingSnapshots ?? 1;
      const total = remaining;
      while (remaining > 0) {
        const result = await api.processRelations(gameNumber);
        remaining = result.remaining;
        setProgress({ done: total - remaining, total });
        if (!result.processed) break;
      }
      await load();
    } catch (analyseError) {
      // e.g. paused to stay inside the free database limit: keep showing what we have.
      setNotice(analyseError.message);
    } finally {
      analysing.current = false;
      setProgress(null);
    }
  }, [data?.pendingSnapshots, gameNumber, load]);

  useEffect(() => {
    if (data?.pendingSnapshots > 0 && !analysing.current && !notice) analyse();
  }, [data?.pendingSnapshots, analyse, notice]);

  const players = useMemo(() => new Map((data?.players || []).map((player) => [player.uid, player])), [data]);
  return { data, error, progress, players, notice };
}

// Just the empire's colour/shape icon (for chips that are buttons themselves).
export function PlayerIcon({ player, uid, size = 16 }) {
  const color = typeof player?.color === "number" ? NP_COLORS[player.color % 8] : NP_COLORS[uid % 8];
  const shape = typeof player?.shape === "number" ? NP_SHAPES[player.shape % 8] : NP_SHAPES[Math.floor(uid / 8) % 8];
  return <span className="player-icon" dangerouslySetInnerHTML={{ __html: shapeSvg(shape, color, size) }} />;
}

export function PlayerBadge({ player, uid }) {
  const pick = useContext(PickPlayer);
  const color = typeof player?.color === "number" ? NP_COLORS[player.color % 8] : NP_COLORS[uid % 8];
  const shape = typeof player?.shape === "number" ? NP_SHAPES[player.shape % 8] : NP_SHAPES[Math.floor(uid / 8) % 8];
  const content = (
    <>
      <span dangerouslySetInnerHTML={{ __html: shapeSvg(shape, color, 18) }} />
      {player?.alias || `Player ${uid}`}
    </>
  );
  if (!pick) {
    return <span className={`player-badge${player?.conceded ? " out" : ""}`}>{content}</span>;
  }
  return (
    <button
      type="button"
      className={`player-badge link-button${player?.conceded ? " out" : ""}`}
      title="Open this player"
      onClick={(event) => {
        event.stopPropagation();
        pick(uid);
      }}
    >{content}</button>
  );
}

// One line of evidence, phrased from the focused player's point of view.
export function describePair(pair, focus, name) {
  const e = pair.evidence;
  const other = pair.a === focus ? pair.b : pair.a;
  const mine = (ab, ba) => (pair.a === focus ? [ab, ba] : [ba, ab]);
  const parts = [];
  if (pair.confirmed) parts.push("formal alliance in your game data");
  const [guestOut, guestIn] = mine(e.guestAB, e.guestBA);
  if (guestOut || guestIn) {
    parts.push(`fleets parked at each other's stars (${name(focus)} → ${name(other)}: ${guestOut} scans, back: ${guestIn})`);
  }
  const [tradeOut, tradeIn] = mine(e.tradeAB, e.tradeBA);
  if (tradeOut || tradeIn) parts.push(`tech possibly traded (score ${Math.round((tradeOut + tradeIn) * 10) / 10})`);
  const [captured, lost] = mine(e.capturesAB, e.capturesBA);
  if (captured || lost) parts.push(`stars taken: ${captured} by ${name(focus)}, ${lost} by ${name(other)}`);
  const [routeOut, routeIn] = mine(e.routeAB, e.routeBA);
  if ((routeOut || routeIn) && !pair.allied) parts.push(`fleets heading at each other (${routeOut} / ${routeIn} scans)`);
  if (e.contact && !captured && !lost) parts.push(`neighbours for ${e.contact} scans without fighting`);
  return parts.join(" · ") || "Weak signal.";
}

export function verdictText(item, name) {
  const [first, second] = item.sides;
  const who = name(item.middle);
  switch (item.verdict) {
    case "leans_first": return `${who} leans towards ${name(first.uid)}.`;
    case "leans_second": return `${who} leans towards ${name(second.uid)}.`;
    case "helping_both": return `${who} is helping both sides, maybe letting them wear each other down.`;
    case "attacking_one": {
      const victim = first.attacks ? first : second;
      return `${who} has taken stars from ${name(victim.uid)}: likely picking a side or switching.`;
    }
    case "fighting_both": return `${who} has taken stars from both: friendly on paper only.`;
    default: return `${who} is staying out of it (no tech, fleets or reinforcements seen for either).`;
  }
}

export function groupTrades(events) {
  const grouped = new Map();
  for (const event of events) {
    const detail = event.detail.replace(/ \(1 of \d+ possible sources\)$/, "");
    const key = `${event.tick}:${event.a}:${detail}`;
    const entry = grouped.get(key) || { key, tick: event.tick, receiver: event.a, detail, sources: [] };
    entry.sources.push(event.b);
    grouped.set(key, entry);
  }
  return [...grouped.values()];
}
