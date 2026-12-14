export const VERDICT = {
  undefended: ["undefended", "danger"],
  likely_falls: ["likely to fall", "danger"],
  likely_holds: ["should hold", "success"]
};
export const OUTCOME = { fell: "star fell", held: "attack held / landed", gone: "turned away or left view" };

// "now at Azmidiske → Alula → Alchiba → Lucida (your star, stop 3)"
export function routeText(threat) {
  const stops = (threat.route || []).map((stop) => stop.name);
  if (!stops.length) stops.push(threat.targetName);
  const start = threat.origin ? `${threat.origin.at ? "now at" : "now near"} ${threat.origin.name} → ` : "";
  const last = stops.length > 1 ? `your star, stop ${stops.length}` : "your star";
  return `${start}${[...stops.slice(0, -1), `${stops.at(-1)} (${last})`].join(" → ")}`;
}

export function formatMinutes(minutes) {
  if (minutes <= 0) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
}

// Open alerts worth showing (not mere "heading" notices, not a token fleet
// against a big garrison) and finished ones.
export function liveThreats(threats) {
  return {
    open: threats.filter((threat) => threat.status === "open" && threat.kind !== "heading" && !(threat.defenders > 0 && threat.ships < threat.defenders * 0.05)),
    closed: threats.filter((threat) => threat.status !== "open" && threat.kind !== "heading")
  };
}
