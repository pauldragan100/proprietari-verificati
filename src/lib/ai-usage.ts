import "server-only";
import { sql } from "./db";
import { costUsd, dailyBudgetUsd } from "./agent-rules";

type ApiUsage = {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

/** Notează costul unui apel AI (pentru plafonul zilnic și pentru a vedea cât costă fiecare funcție). */
export async function recordUsage(feature: string, userId: string | null, model: string, u: ApiUsage) {
  const n = {
    input: u.input_tokens ?? 0,
    output: u.output_tokens ?? 0,
    cacheRead: u.cache_read_input_tokens ?? 0,
    cacheWrite: u.cache_creation_input_tokens ?? 0,
  };
  await sql`
    insert into ai_usage (feature, user_id, model, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_usd)
    values (${feature}, ${userId}, ${model}, ${n.input}, ${n.output}, ${n.cacheRead}, ${n.cacheWrite}, ${costUsd(model, n)})`;
}

/** Cât s-a cheltuit pe AI în ultimele 24 de ore, în dolari. */
export async function spentLastDay(): Promise<number> {
  const [{ s }] = await sql<{ s: string | null }[]>`select sum(cost_usd)::text as s from ai_usage where created_at > now() - interval '1 day'`;
  return Number(s ?? 0);
}

/** Adevărat cât timp costul pe ultimele 24 de ore e sub plafon (AI_DAILY_BUDGET_USD). */
export async function withinBudget(): Promise<boolean> {
  return (await spentLastDay()) < dailyBudgetUsd();
}
