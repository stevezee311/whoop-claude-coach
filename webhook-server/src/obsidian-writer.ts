// Generates a daily Markdown note and writes to Obsidian vault
import { writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import type { DailyBundle } from "./whoop-client";
import type { Cycle, Recovery, Sleep, Workout } from "./types";

const VAULT_PATH = process.env.OBSIDIAN_VAULT_PATH!;
const WHOOP_DIR = process.env.OBSIDIAN_WHOOP_DIR || "Health/Whoop";

// ----- formatters -----
const msToHM = (ms: number | undefined): string => {
  if (!ms) return "—";
  const total = Math.floor(ms / 1000 / 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h}h ${m}m`;
};

const msToH = (ms: number | undefined): string => {
  if (!ms) return "—";
  return (ms / 1000 / 60 / 60).toFixed(2);
};

const fmt = (n: number | undefined, digits = 1): string =>
  n === undefined || n === null ? "—" : n.toFixed(digits);

const recoveryBand = (score: number | undefined): string => {
  if (score === undefined) return "UNKNOWN";
  if (score >= 67) return "🟢 GREEN";
  if (score >= 34) return "🟡 YELLOW";
  return "🔴 RED";
};

// ----- Markdown builder -----
function buildFrontmatter(b: DailyBundle): string {
  const r = b.recovery?.score;
  const s = b.sleep?.score;
  const c = b.cycle?.score;
  return [
    "---",
    `date: ${b.date}`,
    `tags: [whoop, health/daily]`,
    `recovery_score: ${fmt(r?.recovery_score, 0)}`,
    `hrv_ms: ${fmt(r?.hrv_rmssd_milli, 1)}`,
    `rhr_bpm: ${fmt(r?.resting_heart_rate, 0)}`,
    `sleep_performance_pct: ${fmt(s?.sleep_performance_percentage, 0)}`,
    `sleep_hours: ${
      s
        ? msToH(
            s.stage_summary.total_in_bed_time_milli -
              s.stage_summary.total_awake_time_milli
          )
        : "—"
    }`,
    `strain: ${fmt(c?.strain, 1)}`,
    `kcal: ${c ? Math.round(c.kilojoule / 4.184) : "—"}`,
    "---",
    "",
  ].join("\n");
}

function buildRecoverySection(r: Recovery | undefined): string {
  if (!r?.score) return "## Recovery\n\n_Pending_\n";
  const s = r.score;
  return [
    "## Recovery",
    "",
    `- **Score**: **${s.recovery_score}%** ${recoveryBand(s.recovery_score)}`,
    `- **HRV (RMSSD)**: ${fmt(s.hrv_rmssd_milli, 1)} ms`,
    `- **Resting HR**: ${fmt(s.resting_heart_rate, 0)} bpm`,
    s.spo2_percentage ? `- **SpO₂**: ${fmt(s.spo2_percentage, 1)}%` : "",
    s.skin_temp_celsius ? `- **Skin temp**: ${fmt(s.skin_temp_celsius, 1)}°C` : "",
    "",
  ]
    .filter(Boolean)
    .join("\n");
}

function buildSleepSection(s: Sleep | undefined): string {
  if (!s?.score) return "## Sleep\n\n_Pending_\n";
  const sc = s.score;
  const stg = sc.stage_summary;
  const asleep = stg.total_in_bed_time_milli - stg.total_awake_time_milli;
  return [
    "## Sleep",
    "",
    `- **Performance**: **${fmt(sc.sleep_performance_percentage, 0)}%**`,
    `- **Efficiency**: ${fmt(sc.sleep_efficiency_percentage, 0)}%`,
    `- **Consistency**: ${fmt(sc.sleep_consistency_percentage, 0)}%`,
    `- **In bed**: ${msToHM(stg.total_in_bed_time_milli)} · **Asleep**: ${msToHM(asleep)}`,
    `- **REM**: ${msToHM(stg.total_rem_sleep_time_milli)} · **SWS**: ${msToHM(
      stg.total_slow_wave_sleep_time_milli
    )} · **Light**: ${msToHM(stg.total_light_sleep_time_milli)}`,
    `- **Disturbances**: ${stg.disturbance_count} · **Cycles**: ${stg.sleep_cycle_count}`,
    `- **Respiratory rate**: ${fmt(sc.respiratory_rate, 1)} rpm`,
    `- **Sleep debt**: ${msToHM(sc.sleep_needed.need_from_sleep_debt_milli)}`,
    "",
  ].join("\n");
}

function buildStrainSection(c: Cycle | undefined, workouts: Workout[]): string {
  const lines = ["## Strain & Activity", ""];
  if (c?.score) {
    lines.push(`- **Day strain**: **${fmt(c.score.strain, 1)}** / 21`);
    lines.push(`- **Avg HR**: ${c.score.average_heart_rate} · **Max HR**: ${c.score.max_heart_rate}`);
    lines.push(`- **Calories**: ~${Math.round(c.score.kilojoule / 4.184)} kcal`);
    lines.push("");
  }
  if (workouts.length > 0) {
    lines.push("### Workouts");
    lines.push("");
    lines.push("| Sport | Start | Duration | Strain | Avg HR | Max HR | kcal |");
    lines.push("|---|---|---|---|---|---|---|");
    for (const w of workouts) {
      if (!w.score) continue;
      const dur = msToHM(new Date(w.end).getTime() - new Date(w.start).getTime());
      const startTime = new Date(w.start).toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
      lines.push(
        `| ${w.sport_name} | ${startTime} | ${dur} | ${fmt(w.score.strain, 1)} | ${w.score.average_heart_rate} | ${w.score.max_heart_rate} | ${Math.round(w.score.kilojoule / 4.184)} |`
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}

function buildCoachPrompts(b: DailyBundle): string {
  return [
    "## 🧠 Claude 教练触发区",
    "",
    "> 在 Claude 里直接引用这份 note，用下面任意触发词：",
    ">",
    "> - `今日训练` / `morning report` — 晨间 Green/Yellow/Red 判读",
    "> - `晚间日报` / `evening report` — 今日复盘 + 明日预案",
    "> - `周复盘` / `weekly review` — 7 天趋势（让 Claude 读最近 7 篇 daily note）",
    "",
    "## 📝 手动补记",
    "",
    "### 训练执行",
    "- 计划动作：",
    "- 实际完成：",
    "- 主观强度 (RPE 1-10)：",
    "",
    "### 饮食",
    "- 热量估算：",
    "- 蛋白 / 碳水 / 脂肪 (g)：",
    "- 备注：",
    "",
    "### 主观状态",
    "- 精力 (1-5)：",
    "- 压力 (1-5)：",
    "- 情绪：",
    "",
  ].join("\n");
}

// ----- Public API -----
export async function writeDailyNote(bundle: DailyBundle): Promise<string> {
  const dir = join(VAULT_PATH, WHOOP_DIR);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

  const filename = `${bundle.date}.md`;
  const path = join(dir, filename);

  // 如果文件已存在，保留用户手动补记的部分（"## 📝 手动补记" 之后的内容）
  let existingManual = "";
  if (existsSync(path)) {
    const current = readFileSync(path, "utf8");
    const marker = "## 📝 手动补记";
    const idx = current.indexOf(marker);
    if (idx !== -1) existingManual = current.slice(idx);
  }

  const content = [
    buildFrontmatter(bundle),
    `# ${bundle.date} · Whoop Daily`,
    "",
    buildRecoverySection(bundle.recovery),
    buildSleepSection(bundle.sleep),
    buildStrainSection(bundle.cycle, bundle.workouts),
    existingManual || buildCoachPrompts(bundle),
  ].join("\n");

  writeFileSync(path, content, "utf8");
  console.log(`[obsidian] Wrote ${path}`);
  return path;
}
