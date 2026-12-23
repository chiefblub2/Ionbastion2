import { ALIENS } from "../content/aliens";
import { ANSWER, MAX_MUTATION, MUTATIONS, MUTATION_KINDS } from "../content/mutations";
import { DRILL } from "../content/economy";
import { TOWERS, TOWER_KINDS } from "../content/towers";
import { GENOMES, HYBRIDS } from "../content/genomes";
import { phaseOf } from "../sim/aliens";
import { towerStats } from "../sim/combat";
import { type Game, sellValue, topLevel } from "../sim/game";
import { waveOf } from "../sim/mutation";
import { depositAt, drillMaxHp, drillPrice, drillRate, repairPrice, opens } from "../sim/mining";
import type { AlienKind, Command, Drill, MutationKind, Point, Priority, Refusal, Tower, TowerKind } from "../sim/types";
import { alienTraits, drillText, graftText, mutationText, perMinute, roman, targetText, towerRows } from "./facts";
import { COMPACT, touching } from "./device";
import { type Hint, type Seen, guideOf } from "./guide";
import { damageBar, sharesOf, towersHtml, verdictOf } from "./swarm";
import { type newsOf, mostDealt } from "../run/run";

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
  /** Leaves an ended mission. */
  next: () => void;
  menu: () => void;
  sound: () => void;
  quality: () => void;
  /** Builds on the spot a finger chose. */
  place: () => void;
  /** Shows the whole board again. */
  whole: () => void;
}

export interface HudState {
  tool?: Tool;
  selected?: Tower | Drill;
  paused: boolean;
  speed: number;
  quality: string;
  sound: "off" | "low" | "on";
  /** Screen place of the cell a finger chose and that can be built on. */
  spot?: Point;
  /** What floats over the board: what each free deposit holds while a drill is being placed. */
  labels: { at: Point; text: string; near: boolean; below: boolean }[];
  /** Whether the view shows only a part of the board. */
  zoomed: boolean;
}

/** What the run tells the interface about a mission. */
export interface HudRun {
  /** The first mission: hints lead through it. */
  guide?: boolean;
  /** Whether another mission follows in which the swarm answers. */
  learns?: boolean;
  /** What the swarm grew for this mission. */
  news?: ReturnType<typeof newsOf>;
}

const el = <T extends HTMLElement>(root: ParentNode, q: string) => root.querySelector<T>(q)!;

/** The interface over the board. Written once, then updated only where a text changes. */
const END_DELAY = 1100;

export class Hud {
  private root: HTMLElement;
  private cache = new Map<string, string>();
  private toastTimer = 0;

  constructor(host: HTMLElement, private game: Game, actions: HudActions, private icon: (tool: Tool) => string, private run: HudRun) {
    this.root = document.createElement("div");
    this.root.className = "hud";
    this.root.innerHTML = `
      <div class="labels"></div>
      <header class="top">
        <div class="panel stats">
          <div class="stat ore" title="Ore: pays for everything on this map"><i></i><b data-t="ore"></b><span>Ore</span></div>
          <div class="stat core" title="Ion Core: at 0 the run ends"><i></i><b data-t="core"></b><span>Core</span></div>
        </div>
        <div class="panel wave" data-a="forecast">
          <div class="wave-head"><b data-t="wave"></b><span data-t="phase"></span></div>
          <div class="next"><div class="forecast" data-h="forecast"></div>
          <div class="swarm-now">${MUTATION_KINDS.filter((k) => game.mission.swarm?.[k]).map((k) => `<span title="${mutationText(k, game.mission.swarm![k]!)}">${MUTATIONS[k].name} ${roman(game.mission.swarm![k]!)}<small>${mutationText(k, game.mission.swarm![k]!)}</small></span>`).join("")}</div>
          <p class="learns" data-h="learns"></p></div>
          <div class="learning" title="The swarm adapts to the damage type that hurts it most. This bar shows what you have dealt so far."></div>
        </div>
        <div class="panel controls">
          <button data-a="pause" title="Pause (Space)"></button>
          <button data-a="speed" title="Game speed (X)"></button>
          <button data-a="more" class="more" aria-label="Sound, graphics and menu">☰</button>
          <button data-a="whole" class="whole" aria-label="Show the whole board">⤢</button>
          <div class="extras">
            <button data-a="sound" title="Sound"></button>
            <button data-a="quality" title="Graphics quality"></button>
            <button data-a="menu" title="Back to the menu; the mission is kept">Menu</button>
          </div>
        </div>
      </header>
      <div class="panel boss" hidden><div><b data-t="boss"></b><span data-t="boss-phase"></span></div><i></i></div>
      <aside class="panel card" hidden></aside>
      <div class="floats"></div>
      <button class="confirm" data-a="place" aria-label="Build here" hidden>✓</button>
      <div class="panel guide" hidden></div>
      <div class="panel guide news" hidden>${this.newsHtml()}</div>
      <div class="toast" role="status"></div>
      <footer class="bottom">
        <div class="panel tools">${TOOLS.map((t, i) => {
          const genome = t === "drill" ? undefined : game.mission.hybrids?.[t];
          const name = t === "drill" ? "Drill" : genome ? HYBRIDS[t][genome].name : TOWERS[t].name;
          const role = t === "drill" ? "Digs ore on a deposit while a wave runs" : TOWERS[t].role;
          const verdict = t === "drill" ? undefined : verdictOf(game.mission, t);
          const mark = t === "drill" ? '<em class="mark good">+Ore</em>' : verdict ? `<em class="mark ${verdict.factor < 1 ? "bad" : "good"}">${verdict.short}</em>` : "";
          return `<button class="tool ${t}" data-tool="${t}" title="${role}${verdict ? `. ${verdict.text}` : ""}">${mark}<kbd>${i + 1}</kbd><img src="${icon(t)}" alt=""><span>${name}</span><b data-t="price-${t}"></b></button>`;
        }).join("")}</div>
        <button class="go" data-a="wave"><span data-t="go"></span><kbd>N</kbd></button>
      </footer>
      <div class="turn"><svg viewBox="0 0 48 48" aria-hidden="true"><rect x="15" y="5" width="18" height="34" rx="3"/><path d="M8 30a18 18 0 0 0 16 15l-4-4m4 4-4 3"/></svg><p>Turn your phone sideways to play</p><button class="go plain" data-a="menu">Menu</button></div>
      <div class="end" hidden><div class="panel"><h1 data-t="end-title"></h1><p data-t="end-text"></p><div class="end-acts"><button class="go" data-a="next">Continue</button></div></div></div>`;
    host.append(this.root);
    this.root.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("button, .wave");
      // Small windows of the compact layout close with the next press anywhere.
      for (const open of ["more", "forecast"]) this.root.classList.toggle(`show-${open}`, b?.dataset.a === open && !this.root.classList.contains(`show-${open}`));
      if (!b) return;
      b.blur();
      const { tool, a, id, priority } = b.dataset;
      if (tool) {
        if (touching() && this.tool !== tool) this.toast(b.title);
        return actions.pick(this.tool === tool ? undefined : (tool as Tool));
      }
      if (a === "wave") return actions.command({ type: "wave" });
      if (a === "pause" || a === "speed" || a === "next" || a === "quality" || a === "sound" || a === "menu" || a === "place" || a === "whole") return actions[a]();
      if (a === "close") return actions.deselect();
      if (a === "upgrade" || a === "sell" || a === "repair") return actions.command({ type: a, id: Number(id) });
      // Pressing the current one steps on: phones show only that button.
      const next = PRIORITIES[(PRIORITIES.indexOf(priority as Priority) + 1) % PRIORITIES.length];
      if (priority) actions.command({ type: "priority", id: Number(id), priority: b.classList.contains("on") ? next : (priority as Priority) });
    });
  }

  private tool: Tool | undefined;
  private seen: Seen = { selected: false };
  /** When the result appears: the last death may be watched first. A mission loaded after its end shows it at once. */
  private endAt?: number;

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

  /** What is new about the swarm here, and what that means for the towers. */
  private newsHtml() {
    const { news = {} } = this.run;
    const { swarm } = this.game.mission;
    const line = (k: MutationKind | undefined, why: string) => (k && swarm?.[k] ? `<p><b>${MUTATIONS[k].name} ${roman(swarm[k])}</b> ${why}: ${mutationText(k, swarm[k])}</p>` : "");
    const lines = line(news.learned, `Its answer to your ${news.learned && MUTATIONS[news.learned].resists} damage`) + (news.wild === news.learned ? "" : line(news.wild, "Grows wild here"));
    return lines && `<h3>The swarm has changed</h3>${lines}${towersHtml(this.game.mission, this.icon)}`;
  }

  refuse(reason: Refusal) {
    this.toast(REFUSALS[reason], true);
  }

  toast(text: string, bad = false, ms = 1800) {
    const t = el(this.root, ".toast");
    t.textContent = text;
    t.className = `toast show${bad ? " bad" : ""}`;
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => (t.className = "toast"), ms);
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
    this.text("core", `${s.core}/${this.game.mission.core}`);
    this.text("wave", `Wave ${Math.max(1, Math.min(s.wave + (s.status === "ready" ? 1 : 0), waves.length))}/${waves.length}`);
    this.text("phase", s.status === "wave" ? `${s.aliens.length + s.spawns.length} left` : "incoming");
    const next = waves[s.wave] && waveOf(this.game.mission, s.wave);
    const count = new Map<AlienKind, number>();
    for (const g of next ?? []) count.set(g.alien, (count.get(g.alien) ?? 0) + g.count);
    this.html(
      "forecast",
      el(this.root, ".forecast"),
      count.size
        ? `${s.status === "wave" ? "<em>Next</em>" : ""}${[...count].map(([k, c]) => `<span class="alien ${k}">${c}× ${ALIENS[k].name}${alienTraits(ALIENS[k]).map((t) => `<small>${t}</small>`).join("")}</span>`).join("")}`
        : "<em>Last wave</em>",
    );
    for (const t of TOOLS) {
      const price = t === "drill" ? drillPrice(s) : towerStats(this.game.mission, { kind: t, level: 1, x: 0, y: 0 }).cost;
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
    this.html("sound", el(this.root, '[data-a="sound"]'), `Sound ${v.sound}`);
    if (v.selected && "kind" in v.selected) this.seen.selected = true;
    this.seen.tool = v.tool;
    const hint: Hint | undefined = this.run.guide ? guideOf(s, this.seen, touching()) : undefined;
    el(this.root, ".guide").hidden = !hint;
    if (hint) this.html("guide", el(this.root, ".guide"), hint.text);
    for (const t of ["railgun", "drill"] as const) el(this.root, `[data-tool="${t}"]`).classList.toggle("hinted", hint?.at === t && !v.tool);
    go.classList.toggle("hinted", hint?.at === "wave");
    // Whoever builds has read it; it must not cover the board then.
    el(this.root, ".news").hidden = s.wave > 0 || !!v.tool || !!v.selected || !el(this.root, ".news").innerHTML;
    this.learning();
    this.labels(v.labels);
    const boss = s.aliens.find((a) => ALIENS[a.kind].phases);
    const bar = el(this.root, ".boss");
    bar.hidden = !boss;
    if (boss) {
      const { name, phases } = ALIENS[boss.kind];
      this.text("boss", name);
      this.text("boss-phase", `Phase ${phases!.indexOf(phaseOf(boss)!) + 1} of ${phases!.length}`);
      el(bar, "i").style.setProperty("--share", String(Math.max(0, boss.hp / boss.maxHp)));
    }
    this.card(v.selected);
    this.root.classList.toggle("has-card", !!v.selected);
    this.root.classList.toggle("zoomed", v.zoomed);
    const ok = el(this.root, ".confirm");
    ok.hidden = !v.spot;
    if (v.spot) {
      ok.style.left = `${v.spot.x}px`;
      // Above the finger, or below it at the upper edge, where the hints are.
      ok.style.top = `${v.spot.y > 150 ? v.spot.y - 62 : v.spot.y + 62}px`;
    }
    const ended = s.status === "won" || s.status === "lost";
    if (!ended) this.endAt = Infinity;
    else if (this.endAt === Infinity) this.endAt = performance.now() + END_DELAY;
    const over = ended && performance.now() >= (this.endAt ?? 0);
    el(this.root, ".end").hidden = !over;
    if (over) {
      this.text("end-title", s.status === "won" ? `${this.game.mission.name} holds` : "Core lost");
      this.text("end-text", `${s.kills} aliens killed · ${s.mined} ore mined`);
    }
  }

  /** Which damage the swarm is learning to resist. */
  private learning() {
    const { dealt } = this.game.state;
    const top = mostDealt(dealt);
    const bar = el(this.root, ".learning");
    bar.hidden = !this.run.learns || !dealt[top];
    el(this.root, ".learns").hidden = bar.hidden;
    if (bar.hidden) return;
    const kind = ANSWER[top];
    const level = Math.min(MAX_MUTATION, (this.game.mission.swarm?.[kind] ?? 0) + 1);
    this.html("learns", el(this.root, ".learns"), `Learning from your <b class="dmg ${top}">${top}</b> damage: ${MUTATIONS[kind].name} ${roman(level)} next mission`);
    this.html("learning", bar, damageBar(sharesOf(dealt)));
  }

  private labels(labels: HudState["labels"]) {
    const host = el(this.root, ".labels");
    while (host.children.length > labels.length) host.lastChild!.remove();
    labels.forEach(({ at, text, near, below }, i) => {
      const label = (host.children[i] ?? host.appendChild(document.createElement("span"))) as HTMLElement;
      if (label.textContent !== text) label.textContent = text;
      label.className = near ? "near" : "";
      label.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(-50%, ${below ? 0 : -100}%)`;
    });
  }

  private card(unit: Tower | Drill | undefined) {
    const card = el(this.root, ".card");
    card.hidden = !unit;
    if (!unit) return;
    const { state, mission } = this.game;
    const row = (label: string, now: string, next?: string) => `<li><span>${label}</span><b>${now}</b>${next && next !== now ? `<em>${next}</em>` : ""}</li>`;
    const top = topLevel(mission);
    const pips = Array.from({ length: top }, (_, i) => i + 1).map((i) => `<i class="${i <= unit.level ? "on" : ""}"></i>`).join("");
    let title: string;
    let sub: string;
    let rows: string;
    let cost: number | undefined;
    let extra = "";
    let graftNote = "";
    let verdictNote = "";
    if ("kind" in unit) {
      const def = TOWERS[unit.kind];
      const now = towerStats(mission, unit);
      const up = unit.level < top ? towerStats(mission, { ...unit, level: unit.level + 1 }) : undefined;
      const genome = mission.hybrids?.[unit.kind];
      const graft = genome && HYBRIDS[unit.kind][genome];
      title = graft?.name ?? def.name;
      sub = `${def.type ? `<span class="type ${def.type}">${def.type}</span> ` : ""}${targetText(def)}${unit.stunned ? " · silenced" : ""}`;
      if (graft) graftNote = `<p class="graft" style="--g:${GENOMES[genome].color}">${graftText(graft)}</p>`;
      cost = up?.cost;
      const verdict = verdictOf(mission, unit.kind);
      if (verdict) verdictNote = `<p class="verdict ${verdict.factor < 1 ? "bad" : "good"}">${verdict.text}</p>`;
      const later = new Map(up ? towerRows(up, verdict?.factor) : []);
      const current = towerRows(now, verdict?.factor);
      rows =
        current.map(([label, value]) => row(label, value, later.get(label))).join("") +
        [...later].filter(([label]) => !current.some(([l]) => l === label)).map(([label, value]) => row(label, "0", value)).join("") +
        row("Kills", String(unit.kills));
      if (now.attack.kind !== "frost") extra += `<div class="seg" role="group" aria-label="Target priority">${PRIORITIES.map((p) => `<button data-priority="${p}" data-id="${unit.id}" class="${unit.priority === p ? "on" : ""}">${p}</button>`).join("")}</div>`;
    } else {
      const deposit = depositAt(state, unit.x, unit.y)!;
      const up = unit.level < top ? DRILL[unit.level] : undefined;
      title = "Drill";
      const more = up ? opens(mission, deposit, unit.level + 1) : 0;
      const digs = deposit.left > 0 || !!mission.mods?.seep;
      const rate = (level: number) => String(perMinute(drillRate(mission, level) * (deposit.left ? 1 : (mission.mods?.seep ?? 0))));
      sub = !digs && more ? "This deposit is empty: upgrade to dig deeper" : drillText(state.status === "wave", digs);
      cost = up?.cost;
      rows =
        row("Ore per minute", rate(unit.level), up && rate(unit.level + 1)) +
        row("Ore left", `${deposit.left}/${deposit.total}`, more ? `+${more}` : undefined) +
        row("Hull", `${Math.max(0, unit.hp)}/${drillMaxHp(mission, unit)}`, up && String(drillMaxHp(mission, { ...unit, level: unit.level + 1 })));
      if (unit.hp < drillMaxHp(mission, unit)) extra = `<button class="act" data-a="repair" data-id="${unit.id}">Repair <b>${repairPrice(mission, unit)}</b></button>`;
    }
    this.html(
      "card",
      card,
      `<div class="card-head"><h2>${title}</h2><span class="pips">${pips}</span><button data-a="close" aria-label="Close">✕</button></div>
       <p>${sub}</p><div class="values">${verdictNote}<ul>${rows}</ul>${graftNote}</div>${extra}
       <div class="acts">${cost === undefined ? `<span class="max">Top level</span>` : `<button class="act main${state.ore < cost ? " poor" : ""}" data-a="upgrade" data-id="${unit.id}">Upgrade <b>${cost}</b></button>`}
       <button class="act" data-a="sell" data-id="${unit.id}">Sell <b>+${sellValue(mission, unit.spent)}</b></button></div>`,
    );
  }

  /** Closes what was opened over the board. */
  fold() {
    this.root.classList.remove("show-more", "show-forecast");
  }

  /** Where the interface covers the sides of the board. */
  insets() {
    const tight = COMPACT.matches && !this.root.hidden;
    if (!tight) return { left: 0, right: 0, tight };
    return { left: el(this.root, ".top").getBoundingClientRect().right, right: innerWidth - el(this.root, ".bottom").getBoundingClientRect().left, tight };
  }

  hide(hidden: boolean) {
    this.root.hidden = hidden;
  }

  get hidden() {
    return !!this.root.hidden;
  }

  dispose() {
    this.root.remove();
  }
}
