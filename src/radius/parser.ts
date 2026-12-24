export type RadiusModelRow = {
  modelId: string;
  model: string;
  lab: string;
  free: boolean;
  priceInput: number;
  priceOutput: number;
  priceCachedRead: number | null;
  priceCachedWrite: number | null;
  usedForTraining: boolean | null;
  maxRetentionDays: number | null;
  notes?: string;
};

const FN = "parseRadiusPricingJson";

type Tier = {
  suffix: string;
  priceInput: number;
  priceOutput: number;
  priceCachedRead: number | null;
  priceCachedWrite: number | null;
};

type ParsedTier = {
  inputTokensAbove: number;
  priceInput: number;
  priceOutput: number;
  priceCachedRead: number | null;
  priceCachedWrite: number | null;
};

type DataPolicy = {
  usedForTraining: boolean | null;
  maxRetentionDays: number | null;
};

export function parseRadiusPricingJson(text: string): RadiusModelRow[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`${FN}: invalid JSON (${detail})`);
  }

  if (
    !isRecord(parsed) ||
    parsed.ok !== true ||
    parsed.currency !== "USD" ||
    !Array.isArray(parsed.models)
  ) {
    throw new Error(
      `${FN}: pricing payload not found (expected JSON {ok:true, currency:"USD", models:[...]}) -- API structure may have changed`,
    );
  }
  if (parsed.models.length === 0) {
    throw new Error(`${FN}: no model rows found -- API structure may have changed`);
  }

  const rows = parsed.models.flatMap((entry, index) => parseEntry(entry, index));
  if (rows.length === 0) {
    throw new Error(`${FN}: no chat model rows found -- API structure may have changed`);
  }
  return rows;
}

function parseEntry(entry: unknown, index: number): RadiusModelRow[] {
  if (!isRecord(entry)) {
    throw new Error(`${FN}: models[${index}] is not an object`);
  }
  const modelId = expectString(entry.id, `models[${index}].id`);
  const name = expectString(entry.name, `models[${index}].name`);
  const where = `models[${index}] "${name}" (${modelId})`;

  const type = expectString(entry.type, `${where}.type`);
  // Radius also lists image generation and classifier models. Only chat models are scored here.
  if (type !== "chat") return [];

  const lab = expectString(entry.lab, `${where}.lab`);
  if (typeof entry.free !== "boolean") {
    throw new Error(`${FN}: ${where}.free is not a boolean`);
  }

  const tiers = parseCostTiers(entry.cost, where);
  const discountNote = parseDiscountNote(entry.discount, where);
  const policy = parseDataPolicy(entry.data_policy, where);

  return tiers.map((tier) => {
    const row: RadiusModelRow = {
      modelId,
      model: `${name}${tier.suffix}`,
      lab,
      free: entry.free as boolean,
      priceInput: tier.priceInput,
      priceOutput: tier.priceOutput,
      priceCachedRead: tier.priceCachedRead,
      priceCachedWrite: tier.priceCachedWrite,
      usedForTraining: policy.usedForTraining,
      maxRetentionDays: policy.maxRetentionDays,
    };
    if (discountNote) row.notes = discountNote;
    return row;
  });
}

function parseCostTiers(value: unknown, where: string): Tier[] {
  if (!isRecord(value)) {
    throw new Error(`${FN}: ${where} is missing cost -- API structure may have changed`);
  }
  assertOnlyKeys(value, ["input", "output", "cacheRead", "cacheWrite", "tiers"], `${where}.cost`);

  const baseInput = expectPrice(value.input, `${where}.cost.input`);
  const baseOutput = expectPrice(value.output, `${where}.cost.output`);
  const baseCachedRead = readOptionalPrice(value.cacheRead, `${where}.cost.cacheRead`);
  const baseCachedWrite = readOptionalPrice(value.cacheWrite, `${where}.cost.cacheWrite`);

  if (value.tiers === undefined || value.tiers === null) {
    return [
      {
        suffix: "",
        priceInput: baseInput,
        priceOutput: baseOutput,
        priceCachedRead: baseCachedRead,
        priceCachedWrite: baseCachedWrite,
      },
    ];
  }
  if (!Array.isArray(value.tiers)) {
    throw new Error(`${FN}: ${where}.cost.tiers is not an array`);
  }
  if (value.tiers.length === 0) {
    return [
      {
        suffix: "",
        priceInput: baseInput,
        priceOutput: baseOutput,
        priceCachedRead: baseCachedRead,
        priceCachedWrite: baseCachedWrite,
      },
    ];
  }

  const parsedTiers: ParsedTier[] = value.tiers.map((item, i) => {
    const at = `${where}.cost.tiers[${i}]`;
    if (!isRecord(item)) throw new Error(`${FN}: ${at} is not an object`);
    assertOnlyKeys(item, ["inputTokensAbove", "input", "output", "cacheRead", "cacheWrite"], at);
    const threshold = item.inputTokensAbove;
    if (typeof threshold !== "number" || !Number.isInteger(threshold) || threshold <= 0) {
      throw new Error(`${FN}: ${at}.inputTokensAbove is not a positive integer`);
    }
    return {
      inputTokensAbove: threshold,
      priceInput: expectPrice(item.input, `${at}.input`),
      priceOutput: expectPrice(item.output, `${at}.output`),
      priceCachedRead: readOptionalPrice(item.cacheRead, `${at}.cacheRead`),
      priceCachedWrite: readOptionalPrice(item.cacheWrite, `${at}.cacheWrite`),
    };
  });

  const thresholds = parsedTiers.map((tier) => tier.inputTokensAbove);
  if (new Set(thresholds).size !== thresholds.length) {
    throw new Error(`${FN}: ${where}.cost.tiers has duplicate inputTokensAbove thresholds`);
  }

  const sorted = [...parsedTiers].sort((a, b) => a.inputTokensAbove - b.inputTokensAbove);
  const tiers: Tier[] = [
    {
      suffix: ` (≤ ${formatTokens(sorted[0]!.inputTokensAbove)} tokens)`,
      priceInput: baseInput,
      priceOutput: baseOutput,
      priceCachedRead: baseCachedRead,
      priceCachedWrite: baseCachedWrite,
    },
  ];

  for (let i = 0; i < sorted.length; i++) {
    const current = sorted[i]!;
    const next = sorted[i + 1];
    const above = `> ${formatTokens(current.inputTokensAbove)}`;
    const suffix =
      next === undefined
        ? ` (${above} tokens)`
        : ` (${above} and ≤ ${formatTokens(next.inputTokensAbove)} tokens)`;
    tiers.push({
      suffix,
      priceInput: current.priceInput,
      priceOutput: current.priceOutput,
      priceCachedRead: current.priceCachedRead,
      priceCachedWrite: current.priceCachedWrite,
    });
  }

  return tiers;
}

function parseDiscountNote(value: unknown, where: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  const at = `${where}.discount`;
  if (!isRecord(value)) throw new Error(`${FN}: ${at} is not an object`);
  assertOnlyKeys(value, ["percent", "ends_at", "list_cost"], at);

  const percent = expectPrice(value.percent, `${at}.percent`);
  if (percent <= 0) throw new Error(`${FN}: ${at}.percent must be positive`);
  const endsAt = expectString(value.ends_at, `${at}.ends_at`);

  if (!isRecord(value.list_cost)) {
    throw new Error(`${FN}: ${at}.list_cost is not an object`);
  }
  assertOnlyKeys(
    value.list_cost,
    ["input", "output", "cacheRead", "cacheWrite"],
    `${at}.list_cost`,
  );
  const listInput = expectPrice(value.list_cost.input, `${at}.list_cost.input`);
  const listOutput = expectPrice(value.list_cost.output, `${at}.list_cost.output`);
  readOptionalPrice(value.list_cost.cacheRead, `${at}.list_cost.cacheRead`);
  readOptionalPrice(value.list_cost.cacheWrite, `${at}.list_cost.cacheWrite`);

  return `${percent}% discount until ${endsAt} (list $${listInput}/$${listOutput} per 1M)`;
}

function parseDataPolicy(value: unknown, where: string): DataPolicy {
  if (value === undefined || value === null) {
    return { usedForTraining: null, maxRetentionDays: null };
  }
  const at = `${where}.data_policy`;
  if (!isRecord(value)) throw new Error(`${FN}: ${at} is not an object`);
  assertOnlyKeys(value, ["used_for_training", "max_retention_days"], at);

  let usedForTraining: boolean | null = null;
  if (value.used_for_training !== undefined && value.used_for_training !== null) {
    if (typeof value.used_for_training !== "boolean") {
      throw new Error(`${FN}: ${at}.used_for_training is not a boolean`);
    }
    usedForTraining = value.used_for_training;
  }

  let maxRetentionDays: number | null = null;
  if (value.max_retention_days !== undefined && value.max_retention_days !== null) {
    if (
      typeof value.max_retention_days !== "number" ||
      !Number.isInteger(value.max_retention_days) ||
      value.max_retention_days < 0
    ) {
      throw new Error(`${FN}: ${at}.max_retention_days is not a non-negative integer`);
    }
    maxRetentionDays = value.max_retention_days;
  }

  return { usedForTraining, maxRetentionDays };
}

function formatTokens(tokens: number): string {
  if (tokens >= 1_000_000 && tokens % 1_000_000 === 0) return `${tokens / 1_000_000}M`;
  if (tokens >= 1_000 && tokens % 1_000 === 0) return `${tokens / 1_000}K`;
  return String(tokens);
}

function expectString(value: unknown, where: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`${FN}: ${where} is missing or not a non-empty string`);
  }
  return value;
}

function expectPrice(value: unknown, where: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new Error(`${FN}: ${where} is missing or not a non-negative finite number`);
  }
  return value;
}

function readOptionalPrice(value: unknown, where: string): number | null {
  if (value === undefined || value === null) return null;
  return expectPrice(value, where);
}

function assertOnlyKeys(record: Record<string, unknown>, allowed: string[], where: string): void {
  const extra = Object.keys(record).filter((key) => !allowed.includes(key));
  if (extra.length > 0) {
    throw new Error(`${FN}: ${where} has unexpected fields: ${extra.join(", ")}`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
