import { mkdirSync } from "node:fs";
import { PARTS, SLOTS, partsFor } from "../src/content/parts";
import { builderOf } from "../src/content/builders";
import { TOWER_KINDS } from "../src/content/towers";
import type { Showcase } from "../src/render/showcase";
import type { Run } from "../src/run/run";
import { homeRun } from "../src/run/sample";
import type { Genes } from "../src/sim/mutation";
import type { PartId, TowerKind } from "../src/sim/types";
import { experienced, launch } from "./browser";

/** Pictures of towers with every part into `shots/parts-<tower>.png`, one row per level (`npm run dev` running): `-- mortar arc 1 3` picks towers and levels, `spore` adds that genome, `all` shows sets of three. */
type Hook = { __xeno: { go: (run: Run) => void; exhibit: () => Showcase } };
const args = process.argv.slice(2);
const kinds = TOWER_KINDS.filter((k) => args.includes(k));
const levels = args.map(Number).filter(Boolean);
const genome = (["chitin", "spore", "synapse"] as const).find((g) => args.includes(g));
const [W, H] = [300, 260];
const browser = await launch();
mkdirSync("shots", { recursive: true });
await Promise.all(
  (kinds.length ? kinds : TOWER_KINDS).map(async (kind: TowerKind) => {
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    await experienced(page);
    page.on("pageerror", (e) => console.log("page error", e.message));
    await page.goto("http://localhost:4180/?quality=medium", { timeout: 60000 });
    await page.waitForFunction("window.__xeno", null, { timeout: 60000 });
    await page.evaluate((run) => {
      (window as never as Hook).__xeno.go(run);
      document.querySelector<HTMLElement>('[data-a="shop"]')!.click();
      const shop = (window as never as Hook).__xeno.exhibit() as unknown as { room: () => undefined; frame: Showcase["render"]; render: () => void };
      shop.room = () => undefined;
      // Only the pictures below are drawn.
      shop.frame = shop.render;
      shop.render = () => {};
    }, homeRun(5, { builder: builderOf(kind) }));
    const one = SLOTS.flatMap((s) => partsFor(kind, s).map((p) => [p]));
    const sets: PartId[][] = args.includes("all") ? Array.from({ length: 6 }, (_, i) => SLOTS.map((s) => partsFor(kind, s)[i % partsFor(kind, s).length])) : [[], ...one];
    const rows = levels.length ? levels : [1, 3];
    const pictures: string[][] = [];
    for (const level of rows) {
      const row: string[] = [];
      for (const parts of sets) {
        const genes: Genes = { parts, ...(genome && { genome }) };
        row.push(
          await page.evaluate(({ kind, level, genes }) => {
            const shop = (window as never as Hook).__xeno.exhibit() as unknown as { frame: Showcase["render"]; show: Showcase["show"]; yaw: number; now: unknown };
            shop.now = undefined;
            shop.show({ kind, level, genes });
            shop.yaw = 0.62;
            // Shadows are drawn with every second picture.
            for (let i = 0; i < 2; i++) shop.frame.call(shop, 0.001);
            return [...document.querySelectorAll("canvas")].find((c) => c.width > 100)!.toDataURL("image/jpeg", 0.92);
          }, { kind, level, genes }),
        );
      }
      pictures.push(row);
    }
    await page.setViewportSize({ width: W * sets.length, height: (H + 22) * rows.length });
    await page.setContent(`<body style="margin:0;background:#0a1114;color:#dfe;font:15px sans-serif">${pictures.map((row, r) => `<div style="display:flex">${row.map((src, i) => `<div style="width:${W}px;height:${H + 22}px"><img src="${src}" width="${W}" height="${H}"><br>${sets[i].map((p) => PARTS[p].name).join(" + ") || "plain"} · ${rows[r]}</div>`).join("")}</div>`).join("")}`);
    await page.screenshot({ path: `shots/parts-${kind}.png` });
    console.log(`shots/parts-${kind}.png`);
    await page.close();
  }),
);
await browser.close();
