// Standalone Neptune's Pride galaxy viewer.
//
// This file must stay dependency-free (no imports): the dashboard imports it as
// a module, and the "Download HTML" export inlines its raw source into a
// self-contained page. Everything it needs, styles included, lives here.

// Brighter takes on NP's eight player colours, so they read on a dark background.
export const NP_COLORS = ["#3b4cff", "#2fa6e6", "#5fcf24", "#f5c518", "#ec7a1c", "#e2322b", "#d23fd2", "#8340e6"];
export const NP_SHAPES = ["circle", "square", "hexagon", "triangle", "cross", "diamond", "star", "pill"];
const TECH_LABELS = {
  0: "Banking", 1: "Experimentation", 2: "Manufacturing", 3: "Range", 4: "Scanning", 5: "Weapons", 6: "Terraforming",
  banking: "Banking", research: "Experimentation", manufacturing: "Manufacturing", propulsion: "Range",
  scanning: "Scanning", weapons: "Weapons", terraforming: "Terraforming"
};

const STYLE_ID = "npmap-styles";
const STYLES = `
.npmap { position: relative; width: 100%; height: 100%; min-height: 420px; background: #0d0c24; overflow: hidden; font-family: "Segoe UI", system-ui, sans-serif; color: #e8ecff; display: flex; }
.npmap * { box-sizing: border-box; }
.npmap-side { width: 340px; max-width: 46%; flex: none; background: #1f1d4f; border-right: 1px solid #2f2c70; display: flex; flex-direction: column; overflow: hidden; z-index: 2; }
.npmap-side.collapsed { display: none; }
.npmap-head { padding: 12px 14px; background: #29266a; }
.npmap-title { font-size: 20px; color: #ffb45c; margin: 0; }
.npmap-sub { font-size: 12px; color: #a9b0e6; margin-top: 4px; }
.npmap-banner { padding: 10px 14px; background: #34318a; text-align: center; }
.npmap-banner strong { display: block; font-size: 17px; letter-spacing: .02em; }
.npmap-banner span { font-size: 13px; color: #d7dbff; }
.npmap-scroll { overflow-y: auto; flex: 1; }
.npmap-row { display: flex; align-items: center; gap: 10px; padding: 8px 12px; background: #0b0a1f; border-bottom: 1px solid #1f1d4f; cursor: pointer; width: 100%; color: inherit; border-left: 0; border-right: 0; border-top: 0; text-align: left; font: inherit; }
.npmap-row:hover, .npmap-row.active { background: #232060; }
.npmap-row .nm { flex: 1; min-width: 0; color: #ffa040; font-size: 16px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.npmap-row .vl { font-size: 13px; color: #e8ecff; white-space: nowrap; text-align: right; }
.npmap-row .vl small { display: block; color: #8e95cf; font-size: 11px; }
.npmap-row.out .nm { color: #8e7a66; }
.npmap-note { font-size: 14px; }
.npmap-detail { padding: 12px 14px; border-top: 1px solid #2f2c70; background: #18163f; max-height: 46%; overflow-y: auto; }
.npmap-detail h3 { margin: 0 0 6px; font-size: 17px; color: #ffb45c; display: flex; align-items: center; gap: 8px; }
.npmap-detail .close { margin-left: auto; background: none; border: 0; color: #a9b0e6; font-size: 18px; cursor: pointer; }
.npmap-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 12px; font-size: 13px; }
.npmap-grid span { color: #8e95cf; }
.npmap-notetext { margin-top: 8px; padding: 8px; border-radius: 6px; background: #0b0a1f; font-size: 13px; white-space: pre-wrap; }
.npmap-link { background: none; border: 0; padding: 0; color: #ffa040; cursor: pointer; font: inherit; text-decoration: underline; }
.npmap-stage { position: relative; flex: 1; min-width: 0; }
.npmap-stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: grab; }
.npmap-stage canvas.dragging { cursor: grabbing; }
.npmap-tools { position: absolute; right: 10px; top: 10px; display: flex; flex-direction: column; gap: 6px; z-index: 1; }
.npmap-tools button { width: 36px; height: 36px; border-radius: 6px; border: 0; background: #5a57c9; color: white; font-size: 18px; cursor: pointer; }
.npmap-tools button:hover { background: #6d6ae0; }
.npmap.compact { min-height: 280px; }
.npmap.compact .npmap-hint { display: none; }
.npmap.compact .npmap-tools button { width: 30px; height: 30px; font-size: 15px; }
.npmap-legend { position: absolute; left: 8px; top: 8px; display: flex; gap: 10px; flex-wrap: wrap; font-size: 12px; background: rgba(11, 10, 31, 0.75); padding: 4px 8px; border-radius: 6px; pointer-events: none; }
.npmap-legend[hidden] { display: none; }
.npmap-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 50%; margin-right: 4px; border: 2px solid; vertical-align: -1px; }
.npmap-hint { position: absolute; left: 10px; bottom: 8px; font-size: 11px; color: #8e95cf; pointer-events: none; }
@media (max-width: 720px) {
  .npmap { flex-direction: column; }
  .npmap-side { width: 100%; max-width: none; max-height: 45%; border-right: 0; border-bottom: 1px solid #2f2c70; }
  .npmap-stage { min-height: 320px; }
}
`;

function pick(object, ...keys) {
  for (const key of keys) {
    if (object && object[key] !== undefined && object[key] !== null) {
      return object[key];
    }
  }
  return undefined;
}

function num(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Accepts a stored snapshot ({ data, gameName, tick, ... }) or raw
// scanning_data and returns one normalized shape. NP payloads have used both
// snake_case and camelCase field names, so every read tolerates either.
export function normalizeSnapshot(input) {
  const data = input?.data || input || {};
  const rawPlayers = data.players || {};
  const rawStars = data.stars || data.galaxy?.stars || {};
  const rawFleets = data.fleets || data.carriers || data.galaxy?.fleets || {};

  const players = Object.entries(rawPlayers).map(([key, raw]) => {
    const uid = num(pick(raw, "uid"), num(key));
    return {
      uid,
      alias: String(pick(raw, "alias", "name") ?? `Player ${uid}`),
      color: playerColor(raw, uid),
      shape: playerShape(raw, uid),
      stars: num(pick(raw, "totalStars", "total_stars")),
      ships: num(pick(raw, "totalStrength", "total_strength")),
      economy: num(pick(raw, "totalEconomy", "total_economy")),
      industry: num(pick(raw, "totalIndustry", "total_industry")),
      science: num(pick(raw, "totalScience", "total_science")),
      fleets: num(pick(raw, "totalFleets", "total_fleets", "totalCarriers")),
      vp: pick(raw, "vp", "vps", "victoryPoints", "victory_points"),
      conceded: num(pick(raw, "conceded")),
      ai: num(pick(raw, "ai")),
      tech: raw.tech || {},
      raw
    };
  });
  const playerByUid = new Map(players.map((player) => [player.uid, player]));

  const stars = Object.entries(rawStars).map(([key, raw]) => {
    const puid = num(pick(raw, "puid", "playerUid", "player_uid", "owner"), -1);
    return {
      uid: num(pick(raw, "uid"), num(key)),
      name: String(pick(raw, "n", "name") ?? `Star ${key}`),
      x: num(raw.x),
      y: num(raw.y),
      puid,
      owner: playerByUid.get(puid) || null,
      ships: pick(raw, "st", "ships", "strength"),
      economy: pick(raw, "e", "economy"),
      industry: pick(raw, "i", "industry"),
      science: pick(raw, "s", "science"),
      resources: pick(raw, "nr", "r", "resources"),
      gate: num(pick(raw, "ga", "gate")),
      visible: String(pick(raw, "v", "visible") ?? "1") !== "0",
      raw
    };
  });
  const starByUid = new Map(stars.map((star) => [star.uid, star]));

  const fleets = Object.entries(rawFleets).map(([key, raw]) => {
    const puid = num(pick(raw, "puid", "playerUid", "player_uid", "owner"), -1);
    const orders = Array.isArray(raw.o) ? raw.o : Array.isArray(raw.orders) ? raw.orders : [];
    const route = orders
      .map((order) => starByUid.get(num(Array.isArray(order) ? order[1] : order?.starId ?? order?.planetId, -9)))
      .filter(Boolean);
    return {
      uid: num(pick(raw, "uid"), num(key)),
      name: String(pick(raw, "n", "name") ?? `Fleet ${key}`),
      x: num(raw.x),
      y: num(raw.y),
      puid,
      owner: playerByUid.get(puid) || null,
      ships: pick(raw, "st", "ships", "strength"),
      orbiting: starByUid.get(num(pick(raw, "ouid", "orbiting"), -9)) || null,
      route,
      raw
    };
  });

  for (const player of players) {
    if (!player.stars) {
      player.stars = stars.filter((star) => star.puid === player.uid).length;
    }
  }

  const gameOver = pick(data, "gameOver", "game_over");
  return {
    gameName: input?.gameName || data.name || data.config?.name || "Neptune's Pride",
    gameNumber: input?.gameNumber || "",
    capturedAt: input?.capturedAt || "",
    label: input?.label || "",
    tick: num(pick(data, "tick"), num(input?.tick)),
    productionCounter: pick(data, "productionCounter", "production_counter"),
    productionRate: pick(data, "productionRate", "production_rate"),
    tickRate: pick(data, "tickRate", "tick_rate"),
    viewerUid: num(pick(data, "playerUid", "player_uid"), -1),
    gameOver: Boolean(gameOver) && gameOver !== "0",
    players,
    stars,
    fleets
  };
}

function playerColor(raw, uid) {
  const value = pick(raw, "color", "colour", "colorIndex", "color_index");
  if (typeof value === "string" && value.startsWith("#")) {
    return value;
  }
  if (value !== undefined && Number.isFinite(Number(value))) {
    return NP_COLORS[num(value) % NP_COLORS.length];
  }
  return NP_COLORS[uid % NP_COLORS.length];
}

function playerShape(raw, uid) {
  const value = pick(raw, "shape", "shapeIndex", "shape_index");
  if (typeof value === "string" && NP_SHAPES.includes(value)) {
    return value;
  }
  if (value !== undefined && Number.isFinite(Number(value))) {
    return NP_SHAPES[num(value) % NP_SHAPES.length];
  }
  return NP_SHAPES[Math.floor(uid / NP_COLORS.length) % NP_SHAPES.length];
}

// Ranks the leaderboard the way NP does: VPs when the game reports them, then
// stars, then ships.
export function rankPlayers(players) {
  return [...players].sort((left, right) =>
    num(right.vp, -1) - num(left.vp, -1) || right.stars - left.stars || right.ships - left.ships);
}

function shapePath(ctx, shape, x, y, r) {
  ctx.beginPath();
  if (shape === "square") {
    ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
  } else if (shape === "hexagon") {
    polygon(ctx, x, y, r, 6, 0);
  } else if (shape === "triangle") {
    polygon(ctx, x, y + r * 0.2, r * 1.15, 3, -Math.PI / 2);
  } else if (shape === "diamond") {
    polygon(ctx, x, y, r * 1.1, 4, -Math.PI / 2);
  } else if (shape === "star") {
    for (let index = 0; index < 10; index += 1) {
      const radius = index % 2 === 0 ? r * 1.15 : r * 0.5;
      const angle = -Math.PI / 2 + (index * Math.PI) / 5;
      ctx[index ? "lineTo" : "moveTo"](x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
    }
    ctx.closePath();
  } else if (shape === "cross") {
    const a = r * 0.38;
    const b = r;
    ctx.moveTo(x - a, y - b);
    ctx.lineTo(x + a, y - b);
    ctx.lineTo(x + a, y - a);
    ctx.lineTo(x + b, y - a);
    ctx.lineTo(x + b, y + a);
    ctx.lineTo(x + a, y + a);
    ctx.lineTo(x + a, y + b);
    ctx.lineTo(x - a, y + b);
    ctx.lineTo(x - a, y + a);
    ctx.lineTo(x - b, y + a);
    ctx.lineTo(x - b, y - a);
    ctx.lineTo(x - a, y - a);
    ctx.closePath();
  } else if (shape === "pill") {
    const w = r * 0.6;
    const h = r * 1.05;
    ctx.moveTo(x - w, y - h + w);
    ctx.arc(x, y - h + w, w, Math.PI, 0);
    ctx.lineTo(x + w, y + h - w);
    ctx.arc(x, y + h - w, w, 0, Math.PI);
    ctx.closePath();
  } else {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
}

function polygon(ctx, x, y, r, sides, rotation) {
  for (let index = 0; index < sides; index += 1) {
    const angle = rotation + (index * Math.PI * 2) / sides;
    ctx[index ? "lineTo" : "moveTo"](x + Math.cos(angle) * r, y + Math.sin(angle) * r);
  }
  ctx.closePath();
}

export function shapeSvg(shape, color, size = 22) {
  const canvasSize = size;
  const ctxPath = [];
  // Reuse the canvas path builder by recording into a fake context.
  const recorder = {
    beginPath() {},
    closePath() { ctxPath.push("Z"); },
    moveTo(x, y) { ctxPath.push(`M${x.toFixed(2)} ${y.toFixed(2)}`); },
    lineTo(x, y) { ctxPath.push(`L${x.toFixed(2)} ${y.toFixed(2)}`); },
    rect(x, y, w, h) { ctxPath.push(`M${x} ${y}h${w}v${h}h${-w}Z`); },
    arc(cx, cy, r, start, end) {
      const steps = 16;
      const sweep = end > start ? end - start : end - start + Math.PI * 2;
      for (let index = 0; index <= steps; index += 1) {
        const angle = start + (sweep * index) / steps;
        ctxPath.push(`${ctxPath.length ? "L" : "M"}${(cx + Math.cos(angle) * r).toFixed(2)} ${(cy + Math.sin(angle) * r).toFixed(2)}`);
      }
    }
  };
  const half = canvasSize / 2;
  shapePath(recorder, shape, half, half, half * 0.72);
  return `<svg width="${canvasSize}" height="${canvasSize}" viewBox="0 0 ${canvasSize} ${canvasSize}" aria-hidden="true"><path d="${ctxPath.join(" ")}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round"/></svg>`;
}

function noteIcon(note) {
  if (!note) return "";
  if (note.rating > 0) return "👍";
  if (note.rating < 0) return "👎";
  return note.note ? "📝" : "";
}

/**
 * Mounts the viewer into `container`.
 * options:
 *   notes: { [lowercased alias]: { rating, note } } shown next to players
 *   onPlayerSelect(player | null): called when a player is opened
 *   showSidebar: default true
 *   compact: small embedded map (no sidebar, no hint)
 *   relations: [{ a, b, status, allyScore, warScore }] diplomacy pairs to draw
 *              as lines between empires (toggle with the ⚭ button)
 *   highlightViewer: always outline your own empire with a thick border
 *   onPlayerSelect(player|null), onPick({ star, fleet }): selection callbacks
 *   onContextPick({ star, fleet }): right-click on a star or fleet
 */
export function mountMap(container, snapshot, options = {}) {
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = STYLES;
    document.head.appendChild(style);
  }

  let model = normalizeSnapshot(snapshot);
  let ranked = rankPlayers(model.players);
  // Stars whose owner changed since the previous frame (timeline playback).
  let changedStars = new Set();
  let notes = options.notes || {};
  let relations = options.relations || [];
  let showRelations = Boolean(options.showRelations ?? relations.length);

  container.innerHTML = `
    <div class="npmap${options.compact ? " compact" : ""}">
      <aside class="npmap-side${options.showSidebar === false || options.compact ? " collapsed" : ""}">
        <div class="npmap-head">
          <p class="npmap-title"></p>
          <div class="npmap-sub"></div>
        </div>
        <div class="npmap-banner" hidden></div>
        <div class="npmap-scroll"></div>
        <div class="npmap-detail" hidden></div>
      </aside>
      <div class="npmap-stage">
        <canvas></canvas>
        <div class="npmap-tools">
          <button type="button" data-act="side" title="Toggle leaderboard">☰</button>
          <button type="button" data-act="relations" title="Show alliances and wars">⚭</button>
          <button type="button" data-act="in" title="Zoom in">+</button>
          <button type="button" data-act="out" title="Zoom out">−</button>
          <button type="button" data-act="fit" title="Fit galaxy">⤢</button>
        </div>
        <div class="npmap-legend" hidden></div>
        <div class="npmap-hint">Drag to pan · scroll or pinch to zoom · click stars, fleets and players</div>
      </div>
    </div>`;

  const root = container.querySelector(".npmap");
  const side = root.querySelector(".npmap-side");
  const list = root.querySelector(".npmap-scroll");
  const detail = root.querySelector(".npmap-detail");
  const banner = root.querySelector(".npmap-banner");
  const stage = root.querySelector(".npmap-stage");
  const canvas = root.querySelector("canvas");
  const ctx = canvas.getContext("2d");

  function renderHeader() {
    root.querySelector(".npmap-title").textContent = model.gameName;
    const subParts = [`Tick ${model.tick}`];
    if (model.productionCounter !== undefined) subParts.push(`production counter ${model.productionCounter}`);
    if (model.capturedAt) subParts.push(`captured ${new Date(model.capturedAt).toLocaleString()}`);
    if (model.label) subParts.push(model.label);
    if (changedStars.size) subParts.push(`${changedStars.size} star${changedStars.size === 1 ? "" : "s"} changed hands`);
    root.querySelector(".npmap-sub").textContent = subParts.join(" · ");

    banner.hidden = !model.gameOver;
    if (model.gameOver) {
      const winner = ranked.find((player) => !player.conceded) || ranked[0];
      banner.innerHTML = `<strong>GAME OVER!</strong><span>${winner ? `Winner: ${escapeHtml(winner.alias)}` : "Final state"}</span>`;
    }
  }
  renderHeader();

  const view = { scale: 1, x: 0, y: 0 };
  // Star under attack (from an alert link), ringed in red.
  let markedStarUid = null;
  // Alert view: { starUid, fleetUid, label }. Everything else is dimmed and an
  // arrow is drawn from the fleet to the star.
  let threat = null;
  const selection = { star: null, fleet: null, player: null };
  // Group view (a war or a team): { uids: Set, wars: [[a, b]], allies: [[a, b]] }.
  let group = null;
  const highlightViewer = Boolean(options.highlightViewer);
  let width = 0;
  let height = 0;

  function renderList() {
    list.innerHTML = ranked.map((player) => {
      const note = notes[player.alias.toLowerCase()];
      const value = player.vp !== undefined ? `${escapeHtml(player.vp)} VPs` : `${player.stars} stars`;
      const out = player.conceded || player.ai ? " out" : "";
      return `
        <button type="button" class="npmap-row${selection.player === player ? " active" : ""}${out}" data-uid="${player.uid}">
          ${shapeSvg(player.shape, player.color, 26)}
          <span class="nm">${escapeHtml(player.alias)} <span class="npmap-note">${noteIcon(note)}</span></span>
          <span class="vl">${value}<small>${player.ships} ships</small></span>
        </button>`;
    }).join("") || `<div class="npmap-sub" style="padding:12px">No player data in this snapshot.</div>`;
    for (const button of list.querySelectorAll(".npmap-row")) {
      button.addEventListener("click", () => {
        const player = model.players.find((candidate) => String(candidate.uid) === button.dataset.uid);
        selectPlayer(selection.player === player ? null : player, true);
      });
    }
  }

  function renderDetail() {
    const { star, fleet, player } = selection;
    if (!star && !fleet && !player) {
      detail.hidden = true;
      return;
    }
    detail.hidden = false;
    let html = "";
    if (star) {
      const owner = star.owner;
      html = `
        <h3>${owner ? shapeSvg(owner.shape, owner.color, 20) : ""}${escapeHtml(star.name)}<button class="close" type="button">×</button></h3>
        <div class="npmap-grid">
          <span>Owner</span><div>${owner ? `<button class="npmap-link" data-player="${owner.uid}" type="button">${escapeHtml(owner.alias)}</button>` : "Unowned"}</div>
          <span>Ships</span><div>${star.ships ?? "?"}</div>
          <span>Economy</span><div>${star.economy ?? "?"}</div>
          <span>Industry</span><div>${star.industry ?? "?"}</div>
          <span>Science</span><div>${star.science ?? "?"}</div>
          <span>Resources</span><div>${star.resources ?? "?"}</div>
          ${star.gate ? "<span>Warp gate</span><div>Yes</div>" : ""}
          <span>Position</span><div>${star.x.toFixed(2)}, ${star.y.toFixed(2)}</div>
        </div>`;
    } else if (fleet) {
      const owner = fleet.owner;
      html = `
        <h3>${owner ? shapeSvg(owner.shape, owner.color, 20) : ""}${escapeHtml(fleet.name)}<button class="close" type="button">×</button></h3>
        <div class="npmap-grid">
          <span>Owner</span><div>${owner ? `<button class="npmap-link" data-player="${owner.uid}" type="button">${escapeHtml(owner.alias)}</button>` : "Unknown"}</div>
          <span>Ships</span><div>${fleet.ships ?? "?"}</div>
          <span>Orbiting</span><div>${fleet.orbiting ? escapeHtml(fleet.orbiting.name) : "In flight"}</div>
          <span>Route</span><div>${fleet.route.length ? fleet.route.map((item) => escapeHtml(item.name)).join(" → ") : "None"}</div>
        </div>`;
    } else if (player) {
      const note = notes[player.alias.toLowerCase()];
      const techRows = Object.entries(player.tech || {})
        .map(([key, value]) => `<span>${escapeHtml(TECH_LABELS[key] || key)}</span><div>${escapeHtml(typeof value === "object" ? value.level ?? "?" : value)}</div>`)
        .join("");
      html = `
        <h3>${shapeSvg(player.shape, player.color, 20)}${escapeHtml(player.alias)} ${noteIcon(note)}<button class="close" type="button">×</button></h3>
        <div class="npmap-grid">
          ${player.vp !== undefined ? `<span>Victory points</span><div>${escapeHtml(player.vp)}</div>` : ""}
          <span>Stars</span><div>${player.stars}</div>
          <span>Ships</span><div>${player.ships}</div>
          <span>Fleets</span><div>${player.fleets || model.fleets.filter((item) => item.puid === player.uid).length}</div>
          <span>Economy</span><div>${player.economy}</div>
          <span>Industry</span><div>${player.industry}</div>
          <span>Science</span><div>${player.science}</div>
          ${player.conceded ? "<span>Status</span><div>Conceded</div>" : player.ai ? "<span>Status</span><div>AI / inactive</div>" : ""}
          ${techRows}
        </div>
        ${note?.note ? `<div class="npmap-notetext">${escapeHtml(note.note)}</div>` : ""}`;
    }
    detail.innerHTML = html;
    detail.querySelector(".close")?.addEventListener("click", () => {
      selection.star = null;
      selection.fleet = null;
      selectPlayer(null, false);
    });
    for (const link of detail.querySelectorAll("[data-player]")) {
      link.addEventListener("click", () => {
        selectPlayer(model.players.find((candidate) => String(candidate.uid) === link.dataset.player) || null, true);
      });
    }
  }

  // For the selected player: who counts as an ally and who as an enemy,
  // taken from the diplomacy relations passed in.
  function focusGroups(player) {
    const allies = new Set();
    const enemies = new Set();
    if (player) {
      for (const pair of relations) {
        if (pair.a !== player.uid && pair.b !== player.uid) continue;
        const other = pair.a === player.uid ? pair.b : pair.a;
        if (pair.status === "allied" || pair.status === "possible_allies") allies.add(other);
        if (pair.status === "war") enemies.add(other);
      }
    }
    return { allies, enemies };
  }

  function renderLegend() {
    const legend = root.querySelector(".npmap-legend");
    const player = selection.player;
    if (!player) {
      legend.hidden = true;
      return;
    }
    const { allies, enemies } = focusGroups(player);
    legend.hidden = false;
    legend.innerHTML = `
      <span><i style="border-color:${player.color}"></i>${escapeHtml(player.alias)}</span>
      <span><i style="border-color:#69d39f"></i>allies (${allies.size})</span>
      <span><i style="border-color:#ff6b5e"></i>enemies (${enemies.size})</span>`;
  }

  const viewerStars = () => (highlightViewer ? model.stars.filter((star) => star.puid === model.viewerUid) : []);
  const territoryColor = (player) => player.color;

  function selectPlayer(player, focus) {
    if (player) {
      threat = null;
      group = null;
    }
    selection.player = player;
    if (player) {
      selection.star = null;
      selection.fleet = null;
    }
    renderList();
    renderDetail();
    renderLegend();
    if (player && focus) {
      const { allies, enemies } = focusGroups(player);
      const involved = model.stars.filter((star) => star.puid === player.uid || allies.has(star.puid) || enemies.has(star.puid));
      fitTo([...(involved.length ? involved : model.stars.filter((star) => star.puid === player.uid)), ...viewerStars()]);
    }
    draw();
    options.onPlayerSelect?.(player);
  }

  function bounds(stars) {
    if (!stars.length) return { minX: -1, minY: -1, maxX: 1, maxY: 1 };
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const star of stars) {
      minX = Math.min(minX, star.x);
      minY = Math.min(minY, star.y);
      maxX = Math.max(maxX, star.x);
      maxY = Math.max(maxY, star.y);
    }
    return { minX, minY, maxX, maxY };
  }

  // Zoom requests made before the canvas has a real size (just mounted, or in
  // a hidden panel) are remembered and applied on the first real layout.
  let pendingFit = null;
  function fitTo(stars, margin = 60) {
    if (width < 50 || height < 50) {
      pendingFit = { stars, margin };
      return;
    }
    const box = bounds(stars.length ? stars : model.stars);
    const spanX = Math.max(box.maxX - box.minX, 0.5);
    const spanY = Math.max(box.maxY - box.minY, 0.5);
    view.scale = Math.min((width - margin) / spanX, (height - margin) / spanY);
    view.scale = Math.max(4, Math.min(view.scale, 400));
    view.x = width / 2 - ((box.minX + box.maxX) / 2) * view.scale;
    view.y = height / 2 - ((box.minY + box.maxY) / 2) * view.scale;
    draw();
  }

  const toScreen = (x, y) => [x * view.scale + view.x, y * view.scale + view.y];

  function zoomAt(factor, sx, sy) {
    const next = Math.max(2, Math.min(view.scale * factor, 2000));
    const k = next / view.scale;
    view.x = sx - (sx - view.x) * k;
    view.y = sy - (sy - view.y) * k;
    view.scale = next;
    draw();
  }

  function draw() {
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0d0c24";
    ctx.fillRect(0, 0, width, height);
    drawBackdrop();

    const focus = selection.player;
    const groups = focusGroups(focus);
    const mine = (puid) => highlightViewer && puid === model.viewerUid;
    const dim = (puid) => !mine(puid) && (group
      ? !group.uids.has(puid)
      : focus && puid !== focus.uid && !groups.allies.has(puid) && !groups.enemies.has(puid));
    const routeStops = threat ? new Set(threatPath().stops.map((stop) => stop.uid)) : null;
    const dimStar = (star) => (threat ? !routeStops.has(star.uid) : dim(star.puid));
    const dimFleet = (fleet) => (threat ? fleet.uid !== threat.fleetUid : dim(fleet.puid));
    const r = Math.max(3, Math.min(view.scale * 0.09, 14));

    if (group) {
      for (const uid of group.uids) {
        const player = model.players.find((item) => item.uid === uid);
        if (player && !mine(uid)) drawTerritory(new Set([uid]), territoryColor(player));
      }
      drawGroupLines();
    } else if (focus) {
      drawTerritory(groups.enemies, "#ff6b5e");
      drawTerritory(groups.allies, "#69d39f");
      drawTerritory(new Set([focus.uid]), territoryColor(focus));
    } else if (showRelations && relations.length) {
      drawRelations(null);
    }
    const me = highlightViewer ? model.players.find((player) => player.uid === model.viewerUid) : null;
    if (me) drawTerritory(new Set([me.uid]), territoryColor(me), Math.min(6, Math.max(2.5, territoryRadius * view.scale * 0.3)), threat ? 0.03 : 0.05);

    // Fleet routes: a translucent band in the owner's colour, like NP.
    ctx.lineCap = "round";
    for (const fleet of model.fleets) {
      if (!fleet.route.length) continue;
      ctx.globalAlpha = dimFleet(fleet) ? 0.06 : 0.38;
      ctx.strokeStyle = fleet.owner?.color || "#888";
      ctx.lineWidth = Math.max(2, Math.min(r * 0.45, 6));
      ctx.beginPath();
      ctx.moveTo(...toScreen(fleet.x, fleet.y));
      for (const stop of fleet.route) ctx.lineTo(...toScreen(stop.x, stop.y));
      ctx.stroke();
    }
    ctx.lineCap = "butt";

    // Stars with a carrier in orbit glow in the owner's colour.
    const guarded = new Set(model.fleets.filter((fleet) => fleet.orbiting).map((fleet) => fleet.orbiting.uid));
    const labels = view.scale > 120;

    for (const star of model.stars) {
      const [sx, sy] = toScreen(star.x, star.y);
      if (sx < -40 || sy < -40 || sx > width + 40 || sy > height + 40) continue;
      const faded = dimStar(star);
      ctx.globalAlpha = faded ? (threat ? 0.12 : 0.18) : 1;

      if (star.gate) {
        // Warp gate: faint rings around the star.
        ctx.strokeStyle = "rgba(200, 205, 240, 0.35)";
        ctx.lineWidth = 1;
        for (const k of [1.7, 2.3, 2.9]) {
          ctx.beginPath();
          ctx.arc(sx, sy, r * k, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      if (star.owner) {
        const color = star.owner.color;
        if (guarded.has(star.uid)) {
          const glow = ctx.createRadialGradient(sx, sy, r * 0.3, sx, sy, r * 2.3);
          glow.addColorStop(0, `${color}cc`);
          glow.addColorStop(1, `${color}00`);
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(sx, sy, r * 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.lineWidth = Math.max(1.6, r * 0.24);
        ctx.strokeStyle = color;
        shapePath(ctx, star.owner.shape, sx, sy, r);
        ctx.fillStyle = guarded.has(star.uid) ? `${color}66` : "#0d0c24";
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1.3, r * 0.26), 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Unowned: a small grey ring.
        ctx.strokeStyle = "#7d82a8";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1.6, r * 0.4), 0, Math.PI * 2);
        ctx.stroke();
      }

      if (star.uid === markedStarUid) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "#ff4d4d";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(sx, sy, r * 2.8, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (changedStars.has(star.uid)) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "#ffe14d";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, r * 2.2, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (star === selection.star) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.setLineDash([0.5, 5]);
        ctx.beginPath();
        ctx.arc(sx, sy, r * 2.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineCap = "butt";
      }

      // Name with the garrison underneath, as in the game.
      if (labels || (threat && star.uid === threat.starUid)) {
        ctx.globalAlpha = faded ? (threat ? 0.1 : 0.25) : 1;
        const size = Math.min(14, 9 + view.scale / 60);
        ctx.font = `${size}px Segoe UI, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillStyle = "#eef0ff";
        ctx.fillText(star.name, sx, sy + r * 1.3 + size);
        if (star.ships !== undefined && star.ships !== null) {
          ctx.fillText(String(star.ships), sx, sy + r * 1.3 + size * 2.1);
        }
      }
    }

    // Fleets: the owner's shape with a white arrow pointing where it's going.
    for (const fleet of model.fleets) {
      const [fx, fy] = toScreen(fleet.x, fleet.y);
      if (fx < -40 || fy < -40 || fx > width + 40 || fy > height + 40) continue;
      ctx.globalAlpha = dimFleet(fleet) ? (threat ? 0.1 : 0.18) : 1;
      const offset = fleet.orbiting ? r * 0.75 : 0;
      const sx = fx + offset;
      const sy = fy + offset;
      const size = Math.max(3, r * 0.75);
      const next = fleet.route[0];
      const raw = fleet.raw || {};
      const angle = next && (next.x !== fleet.x || next.y !== fleet.y)
        ? Math.atan2(next.y - fleet.y, next.x - fleet.x)
        : raw.lx !== undefined && (raw.lx !== fleet.x || raw.ly !== fleet.y)
          ? Math.atan2(fleet.y - Number(raw.ly), fleet.x - Number(raw.lx))
          : -Math.PI / 2;
      ctx.fillStyle = "#0d0c24";
      ctx.strokeStyle = fleet.owner?.color || "#aaa";
      ctx.lineWidth = Math.max(1.4, size * 0.22);
      shapePath(ctx, fleet.owner?.shape || "circle", sx, sy, size);
      ctx.fill();
      ctx.stroke();
      if (fleet === selection.fleet) {
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.setLineDash([0.5, 4]);
        ctx.beginPath();
        ctx.arc(sx, sy, size * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineCap = "butt";
      }
      drawArrow(sx, sy, size * 0.75, angle);
      if (view.scale > 90 && fleet.ships !== undefined && !fleet.orbiting) {
        ctx.fillStyle = "#eef0ff";
        ctx.font = "11px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(String(fleet.ships), sx, sy + size + 12);
      }
    }
    ctx.globalAlpha = 1;
    if (me) drawYouLabel(me);
    if (threat) drawThreatArrow(r);
  }

  // NP-style fleet arrowhead (white, pointing along the heading).
  function drawArrow(x, y, size, angle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size * 0.8, -size * 0.65);
    ctx.lineTo(-size * 0.35, 0);
    ctx.lineTo(-size * 0.8, size * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // A faint field of background stars that drifts slowly as you pan.
  const backdrop = Array.from({ length: 220 }, (_, index) => {
    const seed = Math.sin(index * 12.9898) * 43758.5453;
    const seed2 = Math.sin(index * 78.233) * 12345.6789;
    return { u: seed - Math.floor(seed), v: seed2 - Math.floor(seed2), a: 0.15 + ((index * 37) % 50) / 100 };
  });
  function drawBackdrop() {
    const wrap = (value, size) => ((value % size) + size) % size;
    ctx.fillStyle = "#ffffff";
    for (const dot of backdrop) {
      const x = wrap(dot.u * width + view.x * 0.08, width);
      const y = wrap(dot.v * height + view.y * 0.08, height);
      ctx.globalAlpha = dot.a * 0.55;
      ctx.fillRect(x, y, 1.3, 1.3);
    }
    ctx.globalAlpha = 1;
  }

  // "YOU" tag at the centre of your own empire, so it's easy to find.
  function drawYouLabel(me) {
    const centre = centres.get(me.uid);
    if (!centre) return;
    const [x, y] = toScreen(centre.x, centre.y);
    ctx.font = "bold 12px Segoe UI, sans-serif";
    const text = "YOU";
    const textWidth = ctx.measureText(text).width;
    ctx.fillStyle = territoryColor(me);
    ctx.fillRect(x - textWidth / 2 - 6, y - 9, textWidth + 12, 18);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.fillText(text, x, y + 4);
  }

  // Centre of one empire (a uid) or of a whole side (an array of uids).
  function centreOf(who) {
    if (!Array.isArray(who)) return centres.get(who);
    const owned = model.stars.filter((star) => who.includes(star.puid));
    if (!owned.length) return null;
    return {
      x: owned.reduce((sum, star) => sum + star.x, 0) / owned.length,
      y: owned.reduce((sum, star) => sum + star.y, 0) / owned.length
    };
  }

  // War lines (red) and alliance lines (green) in a group view. Each end is a
  // player uid or an array of uids (a team, drawn from its centre).
  function drawGroupLines() {
    const line = (a, b, color, widthPx, dash) => {
      const from = centreOf(a);
      const to = centreOf(b);
      if (!from || !to) return;
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = color;
      ctx.lineWidth = widthPx;
      ctx.setLineDash(dash);
      ctx.beginPath();
      ctx.moveTo(...toScreen(from.x, from.y));
      ctx.lineTo(...toScreen(to.x, to.y));
      ctx.stroke();
    };
    for (const [a, b] of group.allies) line(a, b, "#69d39f", 2, [6, 5]);
    for (const [a, b] of group.wars) line(a, b, "#ff4d4d", 4, []);
    ctx.setLineDash([]);
    // Team centres as small rings, so a front line has visible ends.
    for (const [a, b] of group.wars) {
      for (const end of [a, b]) {
        const centre = centreOf(end);
        if (!centre) continue;
        const [x, y] = toScreen(centre.x, centre.y);
        ctx.fillStyle = "#ff4d4d";
        ctx.beginPath();
        ctx.arc(x, y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // The attacking fleet's route up to the threatened star: earlier legs as
  // numbered orange stops, the final leg as a red arrow into the ringed star.
  function threatPath() {
    const star = model.stars.find((item) => item.uid === threat.starUid);
    const fleet = model.fleets.find((item) => item.uid === threat.fleetUid);
    if (!star || !fleet) return { star, fleet, stops: star ? [star] : [] };
    const stops = [];
    for (const stop of fleet.route) {
      stops.push(stop);
      if (stop.uid === star.uid) break;
    }
    if (stops.at(-1)?.uid !== star.uid) stops.push(star);
    return { star, fleet, stops };
  }

  function drawThreatArrow(r) {
    const { star, fleet, stops } = threatPath();
    if (!star) return;
    const [tx, ty] = toScreen(star.x, star.y);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#ff4d4d";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(tx, ty, r * 2.8, 0, Math.PI * 2);
    ctx.stroke();
    if (!fleet) return;

    let [px, py] = toScreen(fleet.x, fleet.y);
    const [fx, fy] = [px, py];
    stops.forEach((stop, index) => {
      const last = index === stops.length - 1;
      let [sx, sy] = toScreen(stop.x, stop.y);
      const angle = Math.atan2(sy - py, sx - px);
      if (last) {
        sx -= Math.cos(angle) * r * 3.2;
        sy -= Math.sin(angle) * r * 3.2;
      }
      ctx.strokeStyle = last ? "#ff4d4d" : "#ffa040";
      ctx.lineWidth = last ? 2.5 : 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.setLineDash([]);
      if (last) {
        ctx.fillStyle = "#ff4d4d";
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - Math.cos(angle - 0.4) * 14, sy - Math.sin(angle - 0.4) * 14);
        ctx.lineTo(sx - Math.cos(angle + 0.4) * 14, sy - Math.sin(angle + 0.4) * 14);
        ctx.closePath();
        ctx.fill();
        if (threat.label) {
          const mx = (px + sx) / 2;
          const my = (py + sy) / 2;
          ctx.font = "bold 13px Segoe UI, sans-serif";
          const textWidth = ctx.measureText(threat.label).width;
          ctx.fillStyle = "rgba(11, 10, 31, 0.85)";
          ctx.fillRect(mx - textWidth / 2 - 6, my - 20, textWidth + 12, 20);
          ctx.fillStyle = "#ffd2cc";
          ctx.textAlign = "center";
          ctx.fillText(threat.label, mx, my - 5);
        }
      } else {
        // Numbered waypoint with its name.
        ctx.fillStyle = "#ffa040";
        ctx.beginPath();
        ctx.arc(sx, sy, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#14123a";
        ctx.font = "bold 11px Segoe UI, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(String(index + 1), sx, sy + 4);
        ctx.fillStyle = "#ffd9b3";
        ctx.font = "12px Segoe UI, sans-serif";
        ctx.fillText(stop.name, sx, sy - 13);
      }
      [px, py] = toScreen(stop.x, stop.y);
    });

    // Halo around the fleet, where the route starts.
    ctx.strokeStyle = "#ff4d4d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(fx, fy, Math.max(8, r * 1.4), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Territory outline like NP's borders: the union of a circle around each star
  // the players own. Drawn on an offscreen canvas: fill all circles, then cut
  // out slightly smaller circles, which leaves only the outer edge.
  const territoryCanvas = document.createElement("canvas");
  let territoryRadius = 0;
  function computeTerritoryRadius() {
    const stars = model.stars.slice(0, 400);
    const nearest = stars.map((star) => {
      let best = Infinity;
      for (const other of model.stars) {
        if (other === star) continue;
        const distance = Math.hypot(other.x - star.x, other.y - star.y);
        if (distance < best) best = distance;
      }
      return best;
    }).filter(Number.isFinite).sort((a, b) => a - b);
    territoryRadius = (nearest[Math.floor(nearest.length / 2)] || 0.5) * 1.3;
  }
  computeTerritoryRadius();

  function drawTerritory(uids, color, edge = 2.5, fillAlpha = 0.08) {
    if (!uids.size) return;
    const owned = model.stars.filter((star) => uids.has(star.puid));
    if (!owned.length) return;
    const dpr = window.devicePixelRatio || 1;
    territoryCanvas.width = canvas.width;
    territoryCanvas.height = canvas.height;
    const off = territoryCanvas.getContext("2d");
    off.setTransform(dpr, 0, 0, dpr, 0, 0);
    const radius = territoryRadius * view.scale;
    off.fillStyle = color;
    off.beginPath();
    for (const star of owned) {
      const [sx, sy] = toScreen(star.x, star.y);
      off.moveTo(sx + radius, sy);
      off.arc(sx, sy, radius, 0, Math.PI * 2);
    }
    off.fill();
    // Faint fill for the inside, then punch out everything but the border.
    ctx.globalAlpha = fillAlpha;
    ctx.drawImage(territoryCanvas, 0, 0, width, height);
    off.globalCompositeOperation = "destination-out";
    off.beginPath();
    for (const star of owned) {
      const [sx, sy] = toScreen(star.x, star.y);
      off.moveTo(sx + radius - edge, sy);
      off.arc(sx, sy, Math.max(radius - edge, 0), 0, Math.PI * 2);
    }
    off.fill();
    off.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 0.9;
    ctx.drawImage(territoryCanvas, 0, 0, width, height);
    ctx.globalAlpha = 1;
  }

  // Alliance (green) and war (red) lines between each empire's centre of mass.
  let centres = new Map();
  function computeCentres() {
    centres = new Map();
    for (const player of model.players) {
      const owned = model.stars.filter((star) => star.puid === player.uid);
      if (!owned.length) continue;
      centres.set(player.uid, {
        x: owned.reduce((sum, star) => sum + star.x, 0) / owned.length,
        y: owned.reduce((sum, star) => sum + star.y, 0) / owned.length
      });
    }
  }
  computeCentres();

  function drawRelations(focus) {
    for (const pair of relations) {
      const from = centres.get(pair.a);
      const to = centres.get(pair.b);
      if (!from || !to) continue;
      if (focus && pair.a !== focus.uid && pair.b !== focus.uid) continue;
      const allied = pair.status === "allied" || pair.status === "possible_allies";
      const hostile = pair.status === "war" || pair.status === "former_allies" || pair.status === "tension";
      if (!allied && !hostile) continue;
      const strength = allied ? pair.allyScore : pair.warScore;
      ctx.globalAlpha = 0.25 + strength * 0.6;
      ctx.strokeStyle = allied ? "#69d39f" : pair.status === "tension" ? "#ffc000" : "#ff6b5e";
      ctx.lineWidth = 1 + strength * 4;
      ctx.setLineDash(pair.status === "possible_allies" || pair.status === "tension" ? [6, 5] : []);
      ctx.beginPath();
      ctx.moveTo(...toScreen(from.x, from.y));
      ctx.lineTo(...toScreen(to.x, to.y));
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  function resize() {
    const rect = stage.getBoundingClientRect();
    const wasLaidOut = width >= 50 && height >= 50;
    const oldWidth = width;
    const oldHeight = height;
    width = Math.max(rect.width, 1);
    height = Math.max(rect.height, 1);
    // Keep whatever was in the middle in the middle when the panel resizes.
    if (wasLaidOut) {
      view.x += (width - oldWidth) / 2;
      view.y += (height - oldHeight) / 2;
    }
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    if (pendingFit && width >= 50 && height >= 50) {
      const { stars, margin } = pendingFit;
      pendingFit = null;
      fitTo(stars, margin);
    } else if (!wasLaidOut) {
      fitTo(model.stars);
    } else {
      draw();
    }
  }

  function hitTest(sx, sy) {
    const radius = Math.max(10, view.scale * 0.12);
    let best = null;
    let bestDistance = radius;
    for (const fleet of model.fleets) {
      if (fleet.orbiting) continue;
      const [fx, fy] = toScreen(fleet.x, fleet.y);
      const distance = Math.hypot(fx - sx, fy - sy);
      if (distance < bestDistance * 0.7) {
        best = { fleet };
        bestDistance = distance;
      }
    }
    for (const star of model.stars) {
      const [x, y] = toScreen(star.x, star.y);
      const distance = Math.hypot(x - sx, y - sy);
      if (distance < bestDistance) {
        best = { star };
        bestDistance = distance;
      }
    }
    return best;
  }

  // Pointer handling: one pointer pans, two pinch-zoom, a short tap selects.
  const pointers = new Map();
  let dragStart = null;
  let pinchStart = null;

  canvas.addEventListener("pointerdown", (event) => {
    // Only the main button pans and picks; right-click is the context pick.
    if (event.pointerType === "mouse" && event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.offsetX, y: event.offsetY });
    if (pointers.size === 1) {
      dragStart = { x: event.offsetX, y: event.offsetY, vx: view.x, vy: view.y, moved: false };
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = { distance: Math.hypot(a.x - b.x, a.y - b.y), scale: view.scale };
      dragStart = null;
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.offsetX, y: event.offsetY });
    if (pointers.size === 2 && pinchStart) {
      const [a, b] = [...pointers.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const target = pinchStart.scale * (distance / pinchStart.distance);
      zoomAt(target / view.scale, (a.x + b.x) / 2, (a.y + b.y) / 2);
    } else if (dragStart) {
      const dx = event.offsetX - dragStart.x;
      const dy = event.offsetY - dragStart.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) {
        dragStart.moved = true;
        canvas.classList.add("dragging");
      }
      view.x = dragStart.vx + dx;
      view.y = dragStart.vy + dy;
      draw();
    }
  });

  function endPointer(event) {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    canvas.classList.remove("dragging");
    if (dragStart && !dragStart.moved && event.type === "pointerup") {
      const hit = hitTest(event.offsetX, event.offsetY);
      selection.star = hit?.star || null;
      selection.fleet = hit?.fleet || null;
      if (hit) {
        selection.player = null;
        renderList();
      }
      renderDetail();
      draw();
      options.onPick?.(hit || {});
    }
    if (pointers.size < 2) pinchStart = null;
    dragStart = null;
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);

  // Right-click (or a long press on phones) on a star or fleet: hand it to
  // the page, which opens the owner's profile.
  canvas.addEventListener("contextmenu", (event) => {
    if (!options.onContextPick) return;
    event.preventDefault();
    const hit = hitTest(event.offsetX, event.offsetY);
    if (hit) options.onContextPick(hit);
  });

  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    zoomAt(Math.exp(-event.deltaY * 0.0015), event.offsetX, event.offsetY);
  }, { passive: false });

  root.querySelector(".npmap-tools").addEventListener("click", (event) => {
    const action = event.target.closest("button")?.dataset.act;
    if (action === "in") zoomAt(1.4, width / 2, height / 2);
    if (action === "out") zoomAt(1 / 1.4, width / 2, height / 2);
    if (action === "fit") fitTo(model.stars);
    if (action === "relations") {
      showRelations = !showRelations;
      draw();
    }
    if (action === "side") {
      side.classList.toggle("collapsed");
      requestAnimationFrame(resize);
    }
  });

  const observer = new ResizeObserver(() => resize());
  observer.observe(stage);
  renderList();
  resize();

  return {
    get model() {
      return model;
    },
    // Swaps in another snapshot of the same game (timeline), keeping pan/zoom
    // and the selected player, and highlighting stars that changed owner.
    setSnapshot(nextSnapshot, { markChanges = true } = {}) {
      const previousOwners = new Map(model.stars.map((star) => [star.uid, star.puid]));
      model = normalizeSnapshot(nextSnapshot);
      ranked = rankPlayers(model.players);
      changedStars = new Set(!markChanges ? [] : model.stars
        .filter((star) => previousOwners.has(star.uid) && previousOwners.get(star.uid) !== star.puid)
        .map((star) => star.uid));
      const selectedUid = selection.player?.uid;
      selection.player = model.players.find((player) => player.uid === selectedUid) || null;
      selection.star = selection.star ? model.stars.find((star) => star.uid === selection.star.uid) || null : null;
      selection.fleet = selection.fleet ? model.fleets.find((fleet) => fleet.uid === selection.fleet.uid) || null : null;
      computeCentres();
      computeTerritoryRadius();
      renderHeader();
      renderLegend();
      renderList();
      renderDetail();
      draw();
    },
    setRelations(nextRelations) {
      relations = nextRelations || [];
      renderLegend();
      if (options.showRelations === undefined) showRelations = relations.length > 0;
      draw();
    },
    setNotes(nextNotes) {
      notes = nextNotes || {};
      renderList();
      renderDetail();
    },
    // Alert view: zoom to the attacked star and the incoming fleet, select the
    // fleet so its route and details show.
    focusThreat(starUid, fleetUid, label = "") {
      const star = model.stars.find((item) => item.uid === Number(starUid));
      const fleet = model.fleets.find((item) => item.uid === Number(fleetUid));
      markedStarUid = null;
      group = null;
      threat = star ? { starUid: star.uid, fleetUid: fleet ? fleet.uid : null, label } : null;
      selection.player = null;
      selection.star = fleet ? null : star || null;
      selection.fleet = fleet || null;
      renderList();
      renderDetail();
      renderLegend();
      const points = threat ? [fleet, ...threatPath().stops].filter(Boolean) : [];
      if (points.length) fitTo(points, 140);
      draw();
    },
    // Group view for a war or a team: their territories in their own colours,
    // red lines between enemies, green between allies, everyone else dimmed.
    // wars/allies are [a, b] pairs where each end is a uid or an array of uids.
    focusGroup({ uids = [], wars = [], allies = [] }) {
      threat = null;
      markedStarUid = null;
      selection.player = null;
      selection.star = null;
      selection.fleet = null;
      group = { uids: new Set(uids.map(Number)), wars, allies };
      renderList();
      renderDetail();
      renderLegend();
      const involved = model.stars.filter((star) => group.uids.has(star.puid));
      fitTo([...involved, ...viewerStars()]);
    },
    // Back to the whole galaxy with nothing selected.
    clearFocus() {
      threat = null;
      group = null;
      markedStarUid = null;
      selection.player = null;
      selection.star = null;
      selection.fleet = null;
      renderList();
      renderDetail();
      renderLegend();
      fitTo(model.stars);
    },
    // Zoom on your own empire.
    fitViewer() {
      const mineStars = model.stars.filter((star) => star.puid === model.viewerUid);
      if (mineStars.length) fitTo(mineStars, 160);
    },
    selectPlayerByUid(uid) {
      selectPlayer(model.players.find((player) => player.uid === Number(uid)) || null, true);
    },
    selectPlayerByAlias(alias) {
      selectPlayer(model.players.find((player) => player.alias === alias) || null, true);
    },
    destroy() {
      observer.disconnect();
      container.innerHTML = "";
    }
  };
}
