import { ALIENS } from "../content/aliens";
import { DRILL, SELL_SHARE } from "../content/economy";
import { TOWERS, TOWER_KINDS } from "../content/towers";
import { towerStats } from "../sim/combat";
import type { Game } from "../sim/game";
import { depositAt, drillMaxHp, drillPrice, repairPrice } from "../sim/mining";
import type { AlienKind, Command, Drill, Point, Priority, Refusal, Tower, TowerKind } from "../sim/types";

export type Tool = TowerKind | "drill";
export const TOOLS: Tool[] = [...TOWER_KINDS, "drill"];
const PRIORITIES: Priority[] = ["first", "last", "strong", "close"];

const REFUSALS: Record<Refusal, string> = {
  over: "The mission is over",
  "off-board": "Outside the board",
  blocked: "You can't build here",
  occupied: "Something already stands here",
  "no-deposit": "Drills need a deposit",
  exhausted: "This deposit is empty",
  "no-ore": "Not enough ore",
  missing: "It's gone",
  "max-level": "Already at the top level",
  intact: "Nothing to repair",
  "wave-running": "A wave is already running",
};

export interface HudActions {
  command: (c: Command) => void;
  pick: (tool: Tool | undefined) => void;
  deselect: () => void;
  pause: () => void;
  speed: () => void;
  restart: () => void;
  quality: () => void;
}

export interface HudState {
  tool?: Tool;
  selected?: Tower | Drill;
  paused: boolean;
  speed: number;
  quality: string;
}

const el = <T extends HTMLElement>(root: ParentNode, q: string) => root.querySelector<T>(q)!;
const n1 = (v: number) => String(Math.round(v * 10) / 10);

/** The interface over the board. Written once, then updated only where a text changes. */
export class Hud {
  private root: HTMLElement;
  private cache = new Map<string, string>();
  private toastTimer = 0;

  constructor(host: HTMLElement, private game: Game, actions: HudActions, icons: Map<string, string>) {
    this.root = document.createElement("div");
    this.root.className = "hud";
    this.root.innerHTML = `
      <header class="top">
        <div class="panel stats">
          <div class="stat ore" title="Ore: pays for everything on this map"><i></i><b data-t="ore"></b><span>Ore</span></div>
          <div class="stat xenite" title="Xenite: stays with your run"><i></i><b data-t="xenite"></b><span>Xenite</span></div>
          <div class="stat core" title="Ion Core: at 0 the run ends"><i></i><b data-t="core"></b><span>Core</span></div>
        </div>
        <div class="panel wave">
          <div class="wave-head"><b data-t="wave"></b><span data-t="phase"></span></div>
          <div class="forecast" data-h="forecast"></div>
        </div>
        <div class="panel controls">
          <button data-a="pause" title="Pause (Space)"></button>
          <button data-a="speed" title="Game speed (X)"></button>
          <button data-a="quality" title="Graphics quality"></button>
        </div>
      </header>
      <aside class="panel card" hidden></aside>
      <div class="floats"></div>
      <div class="toast" role="status"></div>
      <footer class="bottom">
        <div class="panel tools">${TOOLS.map((t, i) => {
          const name = t === "drill" ? "Drill" : TOWERS[t].name;
          const role = t === "drill" ? "Mines ore and Xenite during waves" : TOWERS[t].role;
          return `<button class="tool" data-tool="${t}" title="${role}"><kbd>${i + 1}</kbd><img src="${icons.get(t)}" alt=""><span>${name}</span><b data-t="price-${t}"></b></button>`;
        }).join("")}</div>
        <button class="go" data-a="wave"><span data-t="go"></span><kbd>N</kbd></button>
      </footer>
      <div class="end" hidden><div class="panel"><h1 data-t="end-title"></h1><p data-t="end-text"></p><button class="go" data-a="restart">Play again</button></div></div>`;
    host.append(this.root);
    this.root.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("button");
      if (!b) return;
      b.blur();
      const { tool, a, id, priority } = b.dataset;
      if (tool) return actions.pick(this.tool === tool ? undefined : (tool as Tool));
      if (a === "wave") return actions.command({ type: "wave" });
      if (a === "pause" || a === "speed" || a === "restart" || a === "quality") return actions[a]();
      if (a === "close") return actions.deselect();
      if (a === "upgrade" || a === "sell" || a === "repair") return actions.command({ type: a, id: Number(id) });
      if (priority) actions.command({ type: "priority", id: Number(id), priority: priority as Priority });
    });
  }

  private tool: Tool | undefined;

  private text(key: string, value: string) {
    if (this.cache.get(key) === value) return;
    this.cache.set(key, value);
    el(this.root, `[data-t="${key}"]`).textContent = value;
  }

  private html(key: string, target: HTMLElement, value: string) {
    if (this.cache.get(key) === value) return;
    this.cache.set(key, value);
    target.innerHTML = value;
  }

  refuse(reason: Refusal) {
    this.toast(REFUSALS[reason], true);
  }

  toast(text: string, bad = false) {
    const t = el(this.root, ".toast");
    t.textContent = text;
    t.className = `toast show${bad ? " bad" : ""}`;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (t.className = "toast"), 1800);
  }

  float(at: Point, text: string, kind: string) {
    const f = document.createElement("span");
    f.className = `float ${kind}`;
    f.textContent = text;
    f.style.left = `${at.x}px`;
    f.style.top = `${at.y}px`;
    el(this.root, ".floats").append(f);
    f.addEventListener("animationend", () => f.remove());
  }

  update(v: HudState) {
    const s = this.game.state;
    const { waves } = this.game.mission;
    this.tool = v.tool;
    this.text("ore", String(s.ore));
    this.text("xenite", String(s.xenite));
    this.text("core", `${s.core}/${this.game.mission.core}`);
    this.text("wave", `Wave ${Math.max(1, Math.min(s.wave + (s.status === "ready" ? 1 : 0), waves.length))}/${waves.length}`);
    this.text("phase", s.status === "wave" ? `${s.aliens.length + s.spawns.length} left` : "incoming");
    const next = waves[s.status === "ready" ? s.wave : s.wave];
    const count = new Map<AlienKind, number>();
    for (const g of next ?? []) count.set(g.alien, (count.get(g.alien) ?? 0) + g.count);
    this.html(
      "forecast",
      el(this.root, ".forecast"),
      count.size
        ? `${s.status === "wave" ? "<em>Next</em>" : ""}${[...count].map(([k, c]) => `<span class="alien ${k}">${c}× ${ALIENS[k].name}${ALIENS[k].bite ? "<small>bites drills</small>" : ""}</span>`).join("")}`
        : "<em>Last wave</em>",
    );
    for (const t of TOOLS) {
      const price = t === "drill" ? drillPrice(s) : TOWERS[t].levels[0].cost;
      this.text(`price-${t}`, String(price));
      const b = el(this.root, `[data-tool="${t}"]`);
      b.classList.toggle("active", v.tool === t);
      b.classList.toggle("poor", s.ore < price);
    }
    const go = el<HTMLButtonElement>(this.root, "footer .go");
    go.disabled = s.status !== "ready";
    this.text("go", s.status === "ready" ? "Start wave" : "Wave running");
    this.html("pause", el(this.root, '[data-a="pause"]'), v.paused ? "▶" : "❚❚");
    el(this.root, '[data-a="pause"]').classList.toggle("active", v.paused);
    this.html("speed", el(this.root, '[data-a="speed"]'), `${v.speed}×`);
    this.html("quality", el(this.root, '[data-a="quality"]'), v.quality);
    this.card(v.selected);
    const over = s.status === "won" || s.status === "lost";
    el(this.root, ".end").hidden = !over;
    if (over) {
      this.text("end-title", s.status === "won" ? "Landfall holds" : "Core lost");
      this.text("end-text", `${s.kills} aliens killed · ${s.mined} ore mined · ${s.xenite} Xenite secured`);
    }
  }

  private card(unit: Tower | Drill | undefined) {
    const card = el(this.root, ".card");
    card.hidden = !unit;
    if (!unit) return;
    const { state, mission } = this.game;
    const row = (label: string, now: string, next?: string) => `<li><span>${label}</span><b>${now}</b>${next && next !== now ? `<em>${next}</em>` : ""}</li>`;
    const pips = [1, 2, 3].map((i) => `<i class="${i <= unit.level ? "on" : ""}"></i>`).join("");
    let title: string;
    let sub: string;
    let rows: string;
    let cost: number | undefined;
    let extra = "";
    if ("kind" in unit) {
      const def = TOWERS[unit.kind];
      const now = towerStats(mission.map, unit);
      const up = def.levels[unit.level] ? towerStats(mission.map, { ...unit, level: unit.level + 1 }) : undefined;
      title = def.name;
      sub = `<span class="type ${def.type}">${def.type}</span> hits ${def.targets.join(" and ")}`;
      cost = up?.cost;
      rows =
        row("Damage", n1(now.damage), up && n1(up.damage)) +
        row("Range", n1(now.range), up && n1(up.range)) +
        row("Every", `${n1(now.interval)} s`, up && `${n1(up.interval)} s`) +
        (now.attack.kind === "shell" && (!up || up.attack.kind === "shell") ? row("Blast radius", n1(now.attack.radius), up?.attack.kind === "shell" ? n1(up.attack.radius) : undefined) : "") +
        (up?.attack.kind === "rail" && up.attack.pierce ? row("Pierces", "0", String(up.attack.pierce)) : now.attack.kind === "rail" && now.attack.pierce ? row("Pierces", String(now.attack.pierce)) : "") +
        row("Kills", String(unit.kills));
      extra = `<div class="seg" role="group" aria-label="Target priority">${PRIORITIES.map((p) => `<button data-priority="${p}" data-id="${unit.id}" class="${unit.priority === p ? "on" : ""}">${p}</button>`).join("")}</div>`;
    } else {
      const deposit = depositAt(state, unit.x, unit.y)!;
      const now = DRILL[unit.level - 1];
      const up = DRILL[unit.level];
      title = "Drill";
      sub = `<span class="type ${deposit.kind}">${deposit.kind}</span> ${deposit.left} of ${deposit.total} left`;
      cost = up?.cost;
      rows = row("Hull", `${Math.max(0, unit.hp)}/${drillMaxHp(unit)}`, up && String(up.hp)) + row("Speed", `${Math.round(now.rate * 100)}%`, up && `${Math.round(up.rate * 100)}%`);
      if (unit.hp < drillMaxHp(unit)) extra = `<button class="act" data-a="repair" data-id="${unit.id}">Repair <b>${repairPrice(unit)}</b></button>`;
    }
    this.html(
      "card",
      card,
      `<div class="card-head"><h2>${title}</h2><span class="pips">${pips}</span><button data-a="close" aria-label="Close">✕</button></div>
       <p>${sub}</p><ul>${rows}</ul>${extra}
       <div class="acts">${cost === undefined ? `<span class="max">Top level</span>` : `<button class="act main${state.ore < cost ? " poor" : ""}" data-a="upgrade" data-id="${unit.id}">Upgrade <b>${cost}</b></button>`}
       <button class="act" data-a="sell" data-id="${unit.id}">Sell <b>+${Math.floor(unit.spent * SELL_SHARE)}</b></button></div>`,
    );
  }

  dispose() {
    this.root.remove();
  }
}
