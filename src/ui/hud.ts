import { ALIENS } from "../content/aliens";
import { ANSWER, MAX_MUTATION, MUTATION_KINDS } from "../content/mutations";
import { difficultyName, rulesTo } from "../content/difficulty";
import { DRILL } from "../content/economy";
import { towersOf } from "../content/builders";
import { TOWERS } from "../content/towers";
import { GENOMES, HYBRIDS } from "../content/genomes";
import { RELICS } from "../content/relics";
import { buildPrice, towerStats } from "../sim/stats";
import { phaseOf } from "../sim/alien";
import { hardshipOf } from "../sim/aliens";
import { type Game, canCallEarly, earlyBonus, sellValue, topLevel } from "../sim/game";
import { groundOf } from "../sim/ground";
import { waveOf } from "../sim/mutation";
import { depositAt, drillMaxHp, drillPrice, drillRate, repairPrice, opens } from "../sim/mining";
import type { Mission, AlienKind, Command, Drill, Genome, Point, Priority, Refusal, RelicKind, Tower, TowerKind } from "../sim/types";
import { PARTS } from "../content/parts";
import { genesOf, graftsOf } from "../sim/mutation";
import { genomeBadge, genomeSign } from "./genome";
import { alienTraits, drillText, graftText, groundText, hardshipText, mutationName, mutationParts, mutationText, partText, perMinute, specialText, targetText, towerRows } from "./facts";
import { COMPACT, touching } from "./device";
import { byKeys } from "./keys";
import type { Action, Keymap } from "./keymap";
import { patch } from "./patch";
import type { Hint } from "./guide";
import { type Box, Tour, wayOn } from "./tour";
import { damageBar, damageShares, sharesOf, towersHtml, verdictOf } from "./swarm";
import { type newsOf, mostDealt } from "../run/run";

export type Tool = TowerKind | "drill";
export const toolsOf = (mission: Pick<Mission, "builder">): Tool[] => [...towersOf(mission), "drill"];
const PRIORITIES: Priority[] = ["first", "last", "strong", "close"];
const PRIORITY_NAMES: Record<Priority, string> = { first: "First", last: "Last", strong: "Strongest", close: "Closest" };
/** What opens over the board and closes with the next press anywhere. */
const WINDOWS = ["more", "forecast", "mods"];

const REFUSALS: Record<Refusal, string> = {
  over: "The mission is over",
  "off-board": "Outside the map",
  blocked: "You can't build here",
  "not-yours": "Not available",
  occupied: "This cell is occupied",
  "no-deposit": "Drills must be placed on ore crystals",
  exhausted: "This deposit is empty",
  "no-ore": "Not enough ore",
  missing: "No longer available",
  "max-level": "Already at max level",
  intact: "Already at full HP",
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
  auto: () => void;
  /** Makes the build menu small or large. */
  slim: () => void;
  /** The panels at the top cover more than before. */
  grown: () => void;
  /** Builds on the spot a finger chose. */
  place: () => void;
  /** Shows the whole board again. */
  whole: () => void;
  /** The player has read a hint, or wants none about this. */
  heed: (hint: Hint) => void;
  skip: (hint: Hint) => void;
}

export interface Label {
  at: Point;
  text: string;
  /** It speaks of the cell the player is on. */
  near: boolean;
  below: boolean;
  /** About a cell for towers: whether it helps the one in hand. */
  boost?: "yes" | "no";
}

export interface HudState {
  tool?: Tool;
  selected?: Tower | Drill;
  paused: boolean;
  speed: number;
  quality: string;
  /** Whether waves start by themselves, and the seconds until the next one does. */
  auto: boolean;
  countdown?: number;
  sound: "off" | "low" | "on";
  /** Screen place of the cell a finger chose and that can be built on. */
  spot?: Point;
  /** What floats over the board: what each free deposit holds while a drill is being placed, and which cells make a tower better. */
  labels: Label[];
  /** What to explain now, and the place on the board it speaks of. */
  hint?: Hint;
  spotlight?: Box;
  /** Whether the view shows only a part of the board. */
  zoomed: boolean;
}

/** What the run tells the interface about a mission. */
export interface HudRun {
  /** The first mission: hints lead through it, and no wave starts by itself. */
  guide?: boolean;
  /** Whether another mission follows in which the swarm answers. */
  learns?: boolean;
  difficulty?: number;
  /** What the swarm grew for this mission. */
  news?: ReturnType<typeof newsOf>;
  relics?: RelicKind[];
}

const el = <T extends HTMLElement>(root: ParentNode, q: string) => root.querySelector<T>(q)!;

/** The interface over the board. Written once, then updated only where a text changes. */
const END_DELAY = 1100;

export class Hud {
  private root: HTMLElement;
  private cache = new Map<string, string>();
  private toastTimer = 0;
  private tour: Tour;
  private watch: ResizeObserver;
  private hint?: Hint;

  constructor(host: HTMLElement, private game: Game, private keymap: Keymap, actions: HudActions, private icon: (tool: Tool) => string, private run: HudRun) {
    this.root = document.createElement("div");
    const mods = this.modsHtml();
    this.root.className = "hud";
    this.root.innerHTML = `
      <div class="labels"></div>
      <header class="top">
        <div class="panel stats">
          <div class="stat ore" title="Ore: used to build and upgrade towers and drills"><i></i><b data-t="ore"></b><span>Ore</span></div>
          <div class="stat core" title="Core HP: the run ends at 0"><i></i><b data-t="core"></b><span>Core</span></div>
        </div>
        <div class="panel wave" data-a="forecast">
          <div class="wave-head"><b data-t="wave"></b><span data-t="phase"></span></div>
          <div class="next"><div class="forecast" data-h="forecast"></div>
          <p class="coming special"></p>
          <div class="swarm-now">${MUTATION_KINDS.filter((k) => game.mission.swarm?.[k]).map((k) => {
            const level = game.mission.swarm![k]!;
            const [effect, ...rest] = mutationParts(k, level);
            return `<span title="${mutationText(k, level)} (${mutationName(k, level)})">${effect}<small>${[...rest, mutationName(k, level)].join(" · ")}</small></span>`;
          }).join("")}</div>
          <div class="learns" data-h="learns"></div></div>
          <div class="learning" title="Damage dealt in this mission. Aliens become resistant to the type you use most."></div>
        </div>
        <div class="panel controls">
          <button data-a="pause" data-key="pause" title="Pause"></button>
          <button data-a="speed" data-key="speed" title="Game speed"></button>
          <button data-a="more" class="more" aria-label="Modifiers, sound, graphics and menu">☰</button>
          <button data-a="whole" class="whole" aria-label="Show the whole board">⤢</button>
          <div class="extras">
            ${mods ? '<button data-a="mods" data-key="mods" title="Active mutations and relics">Modifiers</button>' : ""}
            ${run.guide ? "" : '<button data-a="auto" data-key="auto" title="The next wave starts 5 seconds after the last one is cleared">Auto-start</button>'}
            <button data-a="sound" title="Sound"></button>
            <button data-a="quality" title="Graphics quality"></button>
            <button data-a="menu" title="Main menu. Your progress is saved">Menu</button>
          </div>
        </div>
      </header>
      <div class="panel boss" hidden><div><b data-t="boss"></b><span data-t="boss-phase"></span></div><p class="guard"></p><i></i></div>
      <aside class="panel card" hidden></aside>
      <div class="floats"></div>
      <button class="confirm" data-a="place" aria-label="Build here" hidden>✓</button>
      <div class="panel guide" hidden></div>
      <div class="panel guide news">${this.newsHtml()}</div>
      <div class="panel mods">${mods}</div>
      <div class="toast" role="status"></div>
      <footer class="bottom">
        <div class="panel tools">${toolsOf(game.mission).map((t, i) => {
          const genome = t === "drill" ? undefined : game.mission.hybrids?.[t];
          const name = t === "drill" ? "Drill" : genome ? HYBRIDS[t][genome].name : TOWERS[t].name;
          const role = t === "drill" ? "Mines ore during waves. Place it on an ore crystal" : TOWERS[t].role;
          const verdict = t === "drill" ? undefined : verdictOf(game.mission, t);
          const mark = t === "drill" ? '<em class="mark good">+Ore</em>' : verdict ? `<em class="mark ${verdict.factor < 1 ? "bad" : "good"}">${verdict.short}</em>` : "";
          return `<button class="tool ${t}" data-tool="${t}" title="${name}: ${role}${verdict ? `. ${verdict.text}` : ""}">${mark}<kbd data-kbd="tool${i + 1}"></kbd><img src="${icon(t)}" alt="">${genome ? genomeBadge(genome) : ""}<span>${name}</span><small>${t === "drill" ? "Drill" : TOWERS[t].name}</small><b data-t="price-${t}"></b></button>`;
        }).join("")}<button class="fold" data-a="slim"></button></div>
        <button class="go" data-a="wave"><span data-t="go"></span><kbd data-kbd="wave"></kbd></button>
      </footer>
      <div class="turn"><svg viewBox="0 0 48 48" aria-hidden="true"><rect x="15" y="5" width="18" height="34" rx="3"/><path d="M8 30a18 18 0 0 0 16 15l-4-4m4 4-4 3"/></svg><p>Rotate your phone to play</p><button class="go plain" data-a="menu">Menu</button></div>
      <div class="end" hidden><div class="panel"><h1 data-t="end-title"></h1><p data-t="end-text"></p><div class="end-acts"><button class="go" data-a="next">Continue</button></div></div></div>`;
    host.append(this.root);
    for (const b of this.root.querySelectorAll<HTMLElement>("[data-key]")) this.titles.set(b, b.title);
    this.keys();
    const news = el(this.root, ".news");
    news.hidden = !news.innerHTML;
    this.tour = new Tour(this.root, this.root, { next: actions.heed, skip: actions.skip });
    addEventListener("pointerdown", this.read, true);
    this.watch = new ResizeObserver(() => !COMPACT.matches && !this.root.hidden && this.reach() > this.head.top && actions.grown());
    this.watch.observe(el(this.root, ".top"));
    this.root.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("button, .wave");
      // Small windows of the compact layout close with the next press anywhere.
      for (const open of WINDOWS) this.root.classList.toggle(`show-${open}`, b?.dataset.a === open && !this.root.classList.contains(`show-${open}`));
      if (!b) return;
      b.blur();
      const { tool, a, id, priority } = b.dataset;
      if (tool) {
        if (touching() && this.tool !== tool) this.toast(b.title);
        return actions.pick(this.tool === tool ? undefined : (tool as Tool));
      }
      if (a === "wave") return actions.command({ type: "wave" });
      if (a === "pause" || a === "speed" || a === "next" || a === "quality" || a === "auto" || a === "slim" || a === "sound" || a === "menu" || a === "place" || a === "whole") return actions[a]();
      if (a === "heed") return actions.heed(this.hint!);
      if (a === "close") return actions.deselect();
      if (a === "upgrade" || a === "sell" || a === "repair") return actions.command({ type: a, id: Number(id) });
      // Pressing the current one steps on: phones show only that button.
      const next = PRIORITIES[(PRIORITIES.indexOf(priority as Priority) + 1) % PRIORITIES.length];
      if (priority) actions.command({ type: "priority", id: Number(id), priority: b.classList.contains("on") ? next : (priority as Priority) });
    });
  }

  private titles = new Map<HTMLElement, string>();
  /** Writes the keys onto the buttons, also after the player has changed them. */
  keys() {
    const { label } = this.keymap;
    for (const [b, text] of this.titles) b.title = `${text} (${label(b.dataset.key as Action)})`;
    for (const k of this.root.querySelectorAll<HTMLElement>("[data-kbd]")) k.textContent = label(k.dataset.kbd as Action);
    this.slim(this.root.classList.contains("slim"));
    // The card of a tower names its keys as well.
    this.cache.delete("card");
  }

  /** Presses a button on the card of what is selected, when it is there. */
  press(what: "upgrade" | "sell" | "repair" | "priority") {
    this.root.querySelector<HTMLElement>(`.card ${what === "priority" ? "[data-priority].on" : `[data-a="${what}"]`}`)?.click();
  }

  /** The news go with the first thing the player does and stay away, so they never cover the board while building. */
  private read = (e?: Event) => {
    // A press on a hint is about the hint.
    if ((e?.target as Element | undefined)?.closest?.(".lesson, .guide:not(.news)")) return;
    el(this.root, ".news").hidden = true;
  };
  private tool: Tool | undefined;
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
    patch(target, value);
  }

  /** What is new about the swarm here; everything else is in the panel of the modifiers. */
  private newsHtml() {
    const { learned, wild } = this.run.news ?? {};
    const { swarm } = this.game.mission;
    const lines = [...new Set([learned, wild])].map((k) => (k && swarm?.[k] ? `<p>${mutationText(k, swarm[k])}</p>` : "")).join("");
    return lines && `<h3>New alien mutations</h3>${lines}`;
  }

  /** Everything that changes this mission: mutations of the aliens, mutated towers, relics. Empty groups are left out. */
  private modsHtml() {
    const { swarm = {}, hybrids = {}, parts = {}, specials = [] } = this.game.mission;
    const group = (title: string, items: string[], after = "") => (items.length ? `<section><h3>${title}</h3><ul>${items.join("")}</ul>${after}</section>` : "");
    const { difficulty = 0 } = this.run;
    const aliens =
      group(difficultyName(difficulty), rulesTo(difficulty).map((text) => `<li><b>${text}</b></li>`)) +
      group(
        "Aliens",
        MUTATION_KINDS.filter((k) => swarm[k]).map((k) => `<li><b>${mutationText(k, swarm[k]!)}</b><small>${mutationName(k, swarm[k]!)}</small></li>`),
        towersHtml(this.game.mission, this.icon)
      ) +
      group("Special waves", specials.map((w) => `<li><b>${specialText(w)}</b></li>`));
    return (
      (aliens && `<div>${aliens}</div>`) +
      group("Towers", towersOf(this.game.mission).filter((k) => hybrids[k] || parts[k]?.length).map((k) => {
        const grafts = graftsOf(this.game.mission, k);
        return `<li class="hybrid"><img src="${this.icon(k)}" alt=""><b>${grafts[0]?.name ?? TOWERS[k].name}${genesOf(this.game.mission, k).second ? " · mutation II" : ""}</b>${[...grafts.map(graftText), ...(parts[k] ?? []).map((p) => `${PARTS[p].name}: ${partText(p)}`)].map((t) => `<small>${t}</small>`).join("")}</li>`;
      })) +
      group("Relics", (this.run.relics ?? []).map((r) => `<li><b>${RELICS[r].name}</b><small>${RELICS[r].text}</small></li>`))
    );
  }

  refuse(reason: Refusal) {
    this.toast(REFUSALS[reason], true);
  }

  toast(text: string, bad = false, ms = 1800) {
    const t = el(this.root, ".toast");
    t.textContent = text;
    t.className = `toast show${bad ? " bad" : ""}`;
    clearTimeout(this.toastTimer);
    if (ms < Infinity) this.toastTimer = window.setTimeout(() => this.quiet(), ms);
  }

  /** Takes the message away. */
  quiet() {
    clearTimeout(this.toastTimer);
    el(this.root, ".toast").className = "toast";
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
    const { waves, specials = [] } = this.game.mission;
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
        ? `${s.status === "wave" ? "<em>Next</em>" : ""}${specials.some((w) => w.wave === s.wave) ? '<em class="special">Special wave</em>' : ""}${[...count].map(([k, c]) => `<span class="alien ${k}">${c}× ${ALIENS[k].name}${alienTraits(ALIENS[k]).map((t) => `<small>${t}</small>`).join("")}</span>`).join("")}`
        : "<em>Last wave</em>",
    );
    const coming = specials.filter((w) => w.wave > s.wave);
    this.html("coming", el(this.root, ".coming"), coming.map(specialText).join(" · "));
    for (const t of toolsOf(this.game.mission)) {
      const price = t === "drill" ? drillPrice(s) : buildPrice(this.game.mission, t);
      this.text(`price-${t}`, String(price));
      const b = el(this.root, `[data-tool="${t}"]`);
      b.classList.toggle("active", v.tool === t);
      b.classList.toggle("poor", s.ore < price);
    }
    const go = el<HTMLButtonElement>(this.root, "footer .go");
    const early = canCallEarly(this.game.mission, s);
    go.disabled = s.status !== "ready" && !early;
    go.classList.toggle("early", early);
    this.text("go", early ? `Next wave +${earlyBonus(s.wave)} ore` : s.status !== "ready" ? "Wave running" : v.countdown === undefined ? "Start wave" : `Next wave in ${v.countdown}`);
    this.root.querySelector('[data-a="auto"]')?.classList.toggle("active", v.auto);
    this.html("pause", el(this.root, '[data-a="pause"]'), v.paused ? "▶" : "❚❚");
    el(this.root, '[data-a="pause"]').classList.toggle("active", v.paused);
    this.html("speed", el(this.root, '[data-a="speed"]'), `${v.speed}×`);
    this.html("quality", el(this.root, '[data-a="quality"]'), `Graphics ${v.quality}`);
    this.html("sound", el(this.root, '[data-a="sound"]'), `Sound ${v.sound}`);
    this.advise(v);
    if (v.tool || v.selected || s.wave || s.towers.length || s.drills.length) this.read();
    this.learning();
    this.labels(v.labels);
    const boss = s.aliens.find((a) => ALIENS[a.kind].phases);
    const bar = el(this.root, ".boss");
    bar.hidden = !boss;
    if (boss) {
      const { name, phases } = ALIENS[boss.kind];
      this.text("boss", name);
      this.text("boss-phase", `Phase ${phases!.indexOf(phaseOf(boss)!) + 1} of ${phases!.length}`);
      const guard = el(bar, ".guard");
      guard.hidden = !boss.guard;
      if (boss.guard) this.html("guard", guard, `Resistant to <b class="dmg ${boss.guard}">${boss.guard} damage</b>`);
      bar.style.setProperty("--below", `${Math.round(el(this.root, ".wave").getBoundingClientRect().bottom) + 10}px`);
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
    const end = el(this.root, ".end");
    const opens = over && end.hidden;
    end.hidden = !over;
    if (over) {
      this.text("end-title", s.status === "won" ? "Mission complete" : "Core destroyed");
      this.text("end-text", `${s.kills} aliens killed · ${s.mined} ore mined`);
      if (opens && byKeys()) el(end, ".go").focus();
    }
  }

  /** The text stands next to a field while there is time to read; on the board and during a wave it stays at its place, so it covers nothing. */
  private advise({ hint, spotlight, tool }: HudState) {
    this.hint = hint;
    // An open window is read alone: the hint waits until it is closed. The forecast is a window only on phones held sideways.
    if (WINDOWS.some((w) => (w !== "forecast" || COMPACT.matches) && this.root.classList.contains(`show-${w}`))) hint = undefined;
    // Whoever holds a tool is busy with that.
    const busy = !!tool && !!hint?.at;
    const calm = this.game.state.status === "ready" && !busy;
    const field = !!hint?.at;
    const beside = this.tour.show(hint, { spot: spotlight, beside: field && calm, dark: !calm ? "none" : field ? "full" : "half" });
    const text = el(this.root, ".guide");
    text.hidden = !hint || beside;
    if (hint) this.html("guide", text, `${hint.text}${hint.next ? `<button class="go" data-a="heed">${wayOn(hint)}</button>` : ""}`);
    text.classList.toggle("asks", !!hint?.next);
    // The same news twice, or two texts at once, are one too many.
    const news = el(this.root, ".news");
    if (hint?.topic === "resist") news.hidden = true;
    news.classList.toggle("later", !!this.hint);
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
    const had = this.game.mission.swarm?.[kind] ?? 0;
    const level = Math.min(MAX_MUTATION, had + 1);
    const shares = sharesOf(dealt);
    this.html(
      "learns",
      el(this.root, ".learns"),
      `${damageShares(shares)}Most damage: <b class="dmg ${top}">${top}</b>. Aliens ${level === had ? `already have max ${top} resistance` : `gain ${top} resistance next mission`}.`
    );
    this.html("learning", bar, damageBar(shares));
  }

  private labels(labels: Label[]) {
    const host = el(this.root, ".labels");
    // Beside the columns of the compact layout, never below them.
    const { left = 0, right = 0 } = (labels.length && this.insets()) || {};
    while (host.children.length > labels.length) host.lastChild!.remove();
    labels.forEach(({ at, text, near, below, boost }, i) => {
      const label = (host.children[i] ?? host.appendChild(document.createElement("span"))) as HTMLElement;
      if (label.textContent !== text) label.textContent = text;
      label.className = `${near ? "near" : ""}${boost ? ` boost ${boost}` : ""}`;
      const half = label.offsetWidth / 2;
      const x = Math.max(left + half, Math.min(innerWidth - right - half, at.x));
      label.style.transform = `translate(${Math.round(x)}px, ${Math.round(at.y)}px) translate(-50%, ${below ? 0 : -100}%)`;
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
    let cellNote = "";
    if ("kind" in unit) {
      const def = TOWERS[unit.kind];
      const hardship = hardshipOf(this.game, unit);
      /** Dust takes from the range, also after an upgrade. */
      const statsAt = (level: number) => {
        const stats = towerStats(mission, { ...unit, level });
        return { ...stats, range: stats.range * (1 - hardship.dust) };
      };
      const now = statsAt(unit.level);
      const up = unit.level < top ? statsAt(unit.level + 1) : undefined;
      const genome = mission.hybrids?.[unit.kind];
      const { second, twin } = genesOf(mission, unit.kind);
      const [graft, other] = graftsOf(mission, unit.kind);
      title = graft?.name ?? def.name;
      sub = `${def.type ? `<span class="type ${def.type}">${def.type} damage</span> · ` : ""}${targetText(def)}${unit.stunned ? " · stunned" : hardshipText(hardship).map((t) => ` · ${t}`).join("")}`;
      const note = (g: Genome, text: string) => `<p class="graft" style="--g:${GENOMES[g].color}">${genomeSign(g)}${text}</p>`;
      if (graft) graftNote = note(genome!, `${second ? "Mutation II: " : ""}${graftText(graft)}`) + (other ? note(twin!, graftText(other)) : "");
      const fitted = mission.parts?.[unit.kind];
      if (fitted?.length) graftNote += `<p class="fitted">${fitted.map((p) => PARTS[p].name).join(", ")}</p>`;
      const ground = groundOf(mission, unit);
      if (ground) cellNote = `<p class="cell${ground.helps ? "" : " idle"}">${groundText(ground, mission.mods)}</p>`;
      cost = up?.cost;
      const verdict = verdictOf(mission, unit.kind, unit);
      if (verdict) verdictNote = `<p class="verdict ${verdict.factor < 1 ? "bad" : "good"}">${verdict.text}</p>`;
      const later = new Map(up ? towerRows(up, verdict?.factor, unit.links?.length) : []);
      const current = towerRows(now, verdict?.factor, unit.links?.length);
      rows =
        current.map(([label, value]) => row(label, value, later.get(label))).join("") +
        [...later].filter(([label]) => !current.some(([l]) => l === label)).map(([label, value]) => row(label, "0", value)).join("") +
        row("Kills", String(unit.kills));
      if (!["frost", "mines", "pull", "stasis"].includes(now.attack.kind))
        extra += `<div class="seg" role="group" aria-label="Target priority" title="Target priority (${this.keymap.html("priority")})">${PRIORITIES.map((p) => `<button data-priority="${p}" data-id="${unit.id}" class="${unit.priority === p ? "on" : ""}">${PRIORITY_NAMES[p]}</button>`).join("")}</div>`;
    } else {
      const deposit = depositAt(state, unit.x, unit.y)!;
      const up = unit.level < top ? DRILL[unit.level] : undefined;
      title = "Drill";
      const more = up ? opens(mission, deposit, unit.level + 1) : 0;
      const digs = deposit.left > 0 || !!mission.mods?.seep;
      const rate = (level: number) => String(perMinute(drillRate(mission, level) * (deposit.left ? 1 : (mission.mods?.seep ?? 0))));
      sub = !digs && more ? "Deposit is empty: upgrade to mine deeper" : drillText(state.status === "wave", digs);
      cost = up?.cost;
      rows =
        row("Ore per minute", rate(unit.level), up && rate(unit.level + 1)) +
        row("Ore left", `${deposit.left}/${deposit.total}`, more ? `+${more}` : undefined) +
        row("HP", `${Math.max(0, unit.hp)}/${drillMaxHp(mission, unit)}`, up && String(drillMaxHp(mission, { ...unit, level: unit.level + 1 })));
      if (unit.hp < drillMaxHp(mission, unit))
        extra = `<button class="act" data-a="repair" data-id="${unit.id}" title="Repair (${this.keymap.html("repair")})">Repair <b>${repairPrice(mission, unit)}</b></button>`;
    }
    this.html(
      "card",
      card,
      `<div class="card-head"><h2>${title}</h2><span class="pips">${pips}</span><button data-a="close" aria-label="Close">✕</button></div>
       <p>${sub}</p><div class="values">${verdictNote}${cellNote}<ul>${rows}</ul>${graftNote}</div>${extra}
       <div class="acts">${cost === undefined ? `<span class="max">Max level</span>` : `<button class="act main${state.ore < cost ? " poor" : ""}" data-a="upgrade" data-id="${unit.id}" title="Upgrade (${this.keymap.html("upgrade")})">Upgrade <b>${cost}</b></button>`}
       <button class="act" data-a="sell" data-id="${unit.id}" title="Sell (${this.keymap.html("sell")})">Sell <b>+${sellValue(mission, unit)}</b></button></div>`,
    );
  }

  /** Closes what was opened over the board. */
  fold() {
    this.root.classList.remove(...WINDOWS.map((w) => `show-${w}`));
  }

  /** Opens or closes the list of everything that changes the rules here. */
  modifiers() {
    this.root.classList.toggle("show-mods");
  }

  /** What the two columns of the compact layout take from the board, a small gap included. */
  insets() {
    if (!COMPACT.matches || this.root.hidden) return undefined;
    const left = el(this.root, ".top").getBoundingClientRect();
    const right = el(this.root, ".bottom").getBoundingClientRect();
    return { left: left.right + 3, right: innerWidth - right.left + 3, top: right.top, bottom: innerHeight - right.bottom };
  }

  /** Pixels that the panels at the top and the build menu cover, with a small gap; none where they stand beside the board. */
  covered() {
    if (COMPACT.matches || this.root.hidden) return { top: 0, bottom: 0 };
    // The panels are as high as what the next wave brings. The board makes room for the highest so far, so it does not move with every wave.
    const screen = `${innerWidth} ${innerHeight}`;
    if (this.head.screen !== screen) this.head = { screen, top: 0 };
    this.head.top = Math.max(this.head.top, this.reach());
    return { top: this.head.top, bottom: innerHeight - el(this.root, ".bottom").getBoundingClientRect().top + 4 };
  }
  private head = { screen: "", top: 0 };
  /** Lower edge of the panels at the top, with room for the lines about the damage that come with the first hit. */
  private reach() {
    const later = this.run.learns && el(this.root, ".learning").hidden ? 54 : 0;
    const bottom = (q: string) => el(this.root, q).getBoundingClientRect().bottom;
    return Math.ceil(Math.max(bottom(".stats"), bottom(".controls"), bottom(".wave") + later)) + 4;
  }

  /** A small build menu shows pictures and prices only. Phones held sideways have it beside the board, always at one size. */
  slim(on: boolean) {
    this.root.classList.toggle("slim", on);
    const b = el(this.root, ".fold");
    b.textContent = on ? "▴" : "▾";
    b.title = `${on ? "Expand" : "Minimize"} build menu (${this.keymap.label("slim")})`;
    b.ariaLabel = b.title;
    b.ariaExpanded = String(!on);
  }

  hide(hidden: boolean) {
    this.root.hidden = hidden;
  }

  get hidden() {
    return !!this.root.hidden;
  }

  dispose() {
    removeEventListener("pointerdown", this.read, true);
    this.tour.dispose();
    this.watch.disconnect();
    this.root.remove();
  }
}
