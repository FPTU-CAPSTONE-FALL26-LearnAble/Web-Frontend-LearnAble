/**
 * WCAG contrast of the colour tokens, in every theme a student can choose (default, dark, yellow, white).
 * Static: reads src/shared/tokens/tokens.css and Tailwind's palette, runs nothing in the app.
 *
 *   node scripts/check-contrast.mjs
 *
 * Pass/fail is WCAG 2.1 AA: text 4.5:1 (1.4.3), focus rings and control outlines 3:1 (1.4.11).
 * Each text pair also says whether it reaches 7:1 (AAA), the target tokens.css sets for itself.
 * Exits 1 when a pair fails AA.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tokensCss = readFileSync(process.env.TOKENS_CSS ?? path.join(ROOT, "src/shared/tokens/tokens.css"), "utf8");
const require = createRequire(import.meta.url);
const paletteCss = readFileSync(require.resolve("tailwindcss/theme.css"), "utf8");

// ---- Tailwind palette and brand scale: --color-<name>: <value> ----
const palette = {};
for (const m of [...paletteCss.matchAll(/(--color-[\w-]+):\s*([^;]+);/g), ...tokensCss.matchAll(/(--color-brand-\d+):\s*([^;]+);/g)]) palette[m[1]] = m[2].trim();

// ---- Theme blocks: the semantic tokens each selector sets ----
const blocks = [...tokensCss.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}@]+)\{([^{}]*)\}/g)]
  .map(([, selector, body]) => ({ selector: selector.trim(), vars: Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m => [m[1], m[2].trim()])) }));
const block = test => Object.assign({}, ...blocks.filter(b => test(b.selector)).map(b => b.vars));
const root = block(s => s.includes(":root"));
const dark = block(s => s.includes(".dark"));
const mono = block(s => s.includes(":not("));
const yellow = block(s => s.includes('"yellow"'));
const white = block(s => s.includes('"white"'));
// The dark and yellow themes are applied together with .dark; every theme but default shows code in monochrome.
const THEMES = {
  default: { ...root },
  dark: { ...root, ...dark, ...mono },
  yellow: { ...root, ...dark, ...yellow, ...mono },
  white: { ...root, ...white, ...mono },
};

// ---- Colour maths ----
const srgbDecode = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const srgbEncode = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const clamp = c => Math.min(1, Math.max(0, c));

/** A colour as gamma-encoded sRGB 0..1 plus alpha. */
function parseColor(value, vars, seen = new Set()) {
  value = value.trim();
  const v = value.match(/^var\((--[\w-]+)\)$/);
  if (v) {
    if (seen.has(v[1])) throw new Error(`circular ${v[1]}`);
    seen.add(v[1]);
    const next = vars[v[1]] ?? palette[v[1]];
    if (!next) throw new Error(`unknown ${v[1]}`);
    return parseColor(next, vars, seen);
  }
  if (value === "transparent") return { rgb: [0, 0, 0], a: 0 };
  const hex = value.match(/^#([0-9a-f]{3,8})$/i);
  if (hex) {
    let h = hex[1];
    if (h.length <= 4) h = [...h].map(c => c + c).join("");
    const n = [0, 2, 4, 6].map(i => parseInt(h.slice(i, i + 2) || "ff", 16) / 255);
    return { rgb: n.slice(0, 3), a: n[3] };
  }
  const ok = value.match(/^oklch\(\s*([\d.]+)%?\s+([\d.]+)\s+([\d.]+)/);
  if (ok) {
    const L = Number(ok[1]) / (value.includes("%") ? 100 : 1), C = Number(ok[2]), H = (Number(ok[3]) * Math.PI) / 180;
    const a = C * Math.cos(H), b = C * Math.sin(H);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
    return { rgb: lin.map(c => srgbEncode(clamp(c))), a: 1 };
  }
  const mix = value.match(/^color-mix\(in srgb,\s*(.+?)\s+([\d.]+)%,\s*transparent\)$/);
  if (mix) { const c = parseColor(mix[1], vars, seen); return { rgb: c.rgb, a: c.a * Number(mix[2]) / 100 }; }
  throw new Error(`cannot read colour "${value}"`);
}

/** Paints a translucent colour over an opaque one (in sRGB, as the browser does). */
const over = (top, under) => ({ rgb: top.rgb.map((c, i) => c * top.a + under.rgb[i] * (1 - top.a)), a: 1 });
const luminance = ({ rgb }) => { const [r, g, b] = rgb.map(srgbDecode); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (x, y) => { const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p); return (hi + 0.05) / (lo + 0.05); };
const toHex = ({ rgb }) => "#" + rgb.map(c => Math.round(c * 255).toString(16).padStart(2, "0")).join("");

// ---- What is drawn on what in the app. [foreground, background, kind, where] ----
// kind "text": 4.5:1 (AAA 7:1); "ui": 3:1, for control outlines and focus indicators.
const PAIRS = [
  ["--foreground", "--background", "text", "body text"],
  ["--card-foreground", "--card", "text", "text on cards"],
  ["--popover-foreground", "--popover", "text", "text in menus and dialogs"],
  ["--primary", "--background", "text", "primary links and text"],
  ["--primary-foreground", "--primary", "text", "primary button label"],
  ["--primary-foreground", "--primary-hover", "text", "primary button label, hovered"],
  ["--secondary-foreground", "--secondary", "text", "secondary button and header"],
  ["--muted-foreground", "--background", "text", "secondary text on the page"],
  ["--muted-foreground", "--muted", "text", "secondary text on muted fills"],
  ["--accent-foreground", "--accent", "text", "hovered menu items"],
  ["--warning-foreground", "--warning", "text", "warning message"],
  ["--success-foreground", "--success", "text", "success message"],
  ["--info-foreground", "--info", "text", "info message"],
  ["--destructive-foreground", "--destructive", "text", "destructive button label"],
  ["--destructive", "--background", "text", "error text"],
  ["--danger-foreground", "--danger", "text", "not passed / cancelled tag"],
  ["--player-accent-foreground", "--player-accent", "text", "player: Finish & submit, current question tile"],
  ["--player-accent-soft-foreground", "--player-accent-soft", "text", "player: Answered tag, selected option"],
  ["--player-flag-foreground", "--player-flag", "text", "player: flagged tag"],
  ["--player-neutral-badge-foreground", "--player-neutral-badge", "text", "player: Unattempted tag"],
  ["--foreground", "--player-table-header", "text", "player: review table header"],
  ["--player-connected", "--secondary", "text", "player: Answers saved (header)"],
  ["--code-keyword", "--background", "text", "code: keyword"],
  ["--code-string", "--background", "text", "code: string"],
  ["--code-number", "--background", "text", "code: number"],
  ["--code-function", "--background", "text", "code: function"],
  ["--code-preprocessor", "--background", "text", "code: #include"],
  ["--code-comment", "--background", "text", "code: comment"],
  ["--ring", "--background", "ui", "focus ring on the page"],
  ["--ring", "--card", "ui", "focus ring on cards"],
  ["--color-focus", "--background", "ui", "focus indicator"],
  ["--input-border", "--background", "ui", "text field outline"],
  ["--checkbox", "--background", "ui", "empty radio and checkbox outline"],
  ["--success-border", "--success", "ui", "success message edge"],
  ["--player-accent-soft-border", "--background", "ui", "player: selected option edge"],
  ["--player-selected-border", "--background", "ui", "player: current question edge"],
  ["--player-flag-border", "--background", "ui", "player: flagged tile edge"],
];
const MIN = { text: 4.5, ui: 3 };

let failures = 0;
const rows = [];
for (const [theme, vars] of Object.entries(THEMES)) {
  console.log(`\n=== ${theme} theme`);
  for (const [fgName, bgName, kind, where] of PAIRS) {
    let line;
    try {
      const page = parseColor(vars["--background"], vars);
      const bg = over(parseColor(vars[bgName] ?? palette[bgName], vars), page);
      const fgRaw = parseColor(vars[fgName] ?? palette[fgName], vars);
      // A transparent edge draws nothing: that state is shown another way (fill), so there is nothing to measure.
      if (fgRaw.a === 0) { console.log(`  -  ${where}: ${fgName} is transparent, not measured`); continue; }
      const fg = over(fgRaw, bg);
      const r = ratio(fg, bg);
      const ok = r >= MIN[kind];
      if (!ok) failures++;
      const aaa = kind === "text" ? (r >= 7 ? "  AAA" : "  (below AAA 7:1)") : "";
      line = `${ok ? "  ✓" : "  ✗"} ${r.toFixed(2).padStart(5)}:1 ${where}: ${fgName} ${toHex(fg)} on ${bgName} ${toHex(bg)} (AA needs ${MIN[kind]}:1)${aaa}`;
      rows.push({ theme, where, fg: fgName, bg: bgName, kind, ratio: Number(r.toFixed(2)), aa: ok, aaa: kind === "text" ? r >= 7 : null });
    } catch (e) {
      failures++;
      line = `  ✗ ${where}: ${e.message}`;
    }
    console.log(line);
  }
}

const aaaShort = rows.filter(r => r.aaa === false).length;
console.log(`\n${rows.length} pairs in 4 themes: ${rows.filter(r => r.aa).length} pass WCAG AA, ${failures} fail. ${aaaShort} text pairs pass AA but are below the 7:1 (AAA) target.`);
if (process.argv.includes("--json")) console.log(JSON.stringify(rows));
process.exit(failures ? 1 : 0);
