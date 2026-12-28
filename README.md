# Agentic Onion Sellers

Choose a best onion seller for you.

Pricing comes from machine-readable sources, in this order:

1. ClinePass https://docs.cline.bot/getting-started/clinepass.md (markdown)
2. Cloudflare Workers AI https://developers.cloudflare.com/workers-ai/platform/pricing/index.md (markdown)
3. GitHub Copilot https://raw.githubusercontent.com/github/docs/main/data/tables/copilot/models-and-pricing.yml (YAML)
4. Grok Build https://docs.grok.com/build/agents-window/models-and-pricing.md (markdown)
5. LLM Gateway https://api.llmgateway.io/v1/models (JSON)
6. Mistral Vibe https://docs.mistral.ai/inference/pricing.md (markdown)
7. OpenCode Go https://opencode.ai/inference/go/v1/models (JSON)
8. OpenCode Zen https://opencode.ai/zen/v1/models (JSON)
9. OpenRouter https://openrouter.ai/api/v1/models (JSON)
10. Radius https://radius.earendil.com/v1/model-pricing (JSON)
11. Vercel AI Gateway https://ai-gateway.vercel.sh/v1/models (JSON)

Ratings combine those prices with [LiveBench](https://livebench.ai/) results. `config/categories.json` documents the formula and the weights.

There are two pages. `site/index.html` shows the ratings, including an orchestrator and worker pair. `site/prices.html` lists every offer, rated or not.

Both read provider names, documentation links and refresh status from `data/sources.json`. Register providers in `src/pricing/sources.ts` with a `docsUrl` in their source definition. A cached source predates the run. Both pages flag data older than 36 hours.

## Licensing

LiveBench publishes its leaderboard results and release files under [CC BY 4.0](https://github.com/LiveBench/LiveBench#readme), including for derived indexes. Keep the credit and the links in the page footer.

Do not use Artificial Analysis data here. Its [Data Platform Terms](https://artificialanalysiscdn.com/legal/ProDataPlatformTerms.pdf) (v1.1, section 2.5) forbid using the data in a public product for ranking or choosing models without written consent, even if no numbers are shown. Check the licence of the results, not only of the code, before you add another benchmark.

## Matching models

Each run matches provider model names to LiveBench ids by name. Word order, vendor prefixes and qualifiers in parentheses are ignored. When a provider uses another name, add it to `config/model-aliases.json`. Batch prices are ignored, because an interactive agent cannot use them.

LiveBench has no documented API. `src/livebench/fetch.ts` finds the newest release in the site's script. If that fails, the run keeps the previous release and the page marks it as cached.

## Parser repair

Pricing parsers (`src/<provider>/parser.ts`) are written and repaired by a [Pi](https://github.com/badlogic/pi-mono) coding agent through the Pi SDK (`@earendil-works/pi-coding-agent`), not by hand. When a parser throws, `src/pricing/repair-parser.ts` hands the downloaded page to Pi:

1. The downloaded source is saved to `data/<provider>/source.<ext>` (`json`, `yaml`, `md` or `html`, per the source's `format`). Pi is told to rewrite only that provider's `parser.ts` against it, following the row contract in the provider's `source.ts`, and to run lint and format.
2. The pipeline re-imports the rewritten parser and validates the rows itself: at least one row, and every row has a model name plus numeric input/output prices. If validation fails, the error goes back to Pi, for up to 3 attempts.
3. On success the pricing file is written as usual. Review the parser change (`git diff src/`) and commit it.

Repair is off by default and never runs in the daily workflow:

- `PARSER_REPAIR=1` in `.env` turns it on. It is ignored whenever `CI` or `GITHUB_ACTIONS` is set (unless `PARSER_REPAIR_ALLOW_CI=1`, which only `repair.yml` sets), so in the daily workflow a broken parser just fails the run.
- `npm run repair -- <source-id> [--attempts N] [--force]` refreshes one source and runs this repair loop on it alone, without the rest of the pipeline (and turns repair on if `PARSER_REPAIR` is unset). `--attempts` overrides the default of 3; `--force` hands the parser to Pi even when it does not throw.
- Repair output is one line per Pi tool call plus a trimmed line per assistant message; set `PARSER_REPAIR_VERBOSE=1` to stream Pi's full text instead.
- `PI_REPAIR_PROVIDER` and `PI_REPAIR_MODEL` pick the Pi model (`opencode-go` / `glm-5.3-flash` in `.env.example`).
- Credentials come from Pi, not this project: run `npx pi` and `/login`, or set the provider's API key env var (`OPENCODE_API_KEY` for `opencode-go`).

The parsers for all six sources need to be (re)written after the source switch to JSON/YAML/markdown; Grok Build and OpenRouter start as a stub that throws. Run `npm start` locally once with `PARSER_REPAIR=1` to have Pi dispatch one agent per provider and generate them. The daily workflow fails until those generated parsers are committed.

## Automation

`.github/workflows/daily.yml` refreshes pricing and ratings every day at 05:17 UTC (or on demand from the Actions tab):

- Results go to the orphan `data` branch: `latest/` holds the current ratings, provider pricing and LiveBench release, and `history/YYYY-MM-DD/` keeps one snapshot per day.
- `site/` is published with the latest data to https://kuzniai.github.io/onion-sellers/. `pages.yml` copies data files by name, so nothing else on the branch is published.
- If a pricing parser fails or a source download errors, the run fails before anything is committed or published, so the site keeps showing the last successful run untouched. Parser repair never runs in this workflow.

`.github/workflows/verify.yml` runs `vp check`, `vp test` and a smoke test of the pipeline and both pages on pull requests (or on demand), using the [verification skill](.claude/skills/verify-onion-sellers/SKILL.md). It downloads pricing and LiveBench live, so an outage can fail it. Screenshots and logs are uploaded as the `verify-evidence` artifact.

`.github/workflows/repair.yml` starts when the daily run fails. It finds the `[<id>] parser failed` lines in the failed run's log, runs `npm run repair -- <id>` for each source (skipping any with an open `parser-repair/<id>` PR), and opens a PR per repaired parser. Pi runs in a job with a read-only token that is never saved to disk; a separate job pushes the branch and opens the PR. It can also be run by hand from the Actions tab for one source, optionally with `force`. It needs the `OPENCODE_API_KEY` secret (or the key for the provider set in the `PI_REPAIR_PROVIDER` / `PI_REPAIR_MODEL` repository variables) and **Settings → Actions → General → Allow GitHub Actions to create and approve pull requests**.

One-time setup:

1. Settings → Pages → Source: **GitHub Actions**.
2. Run the workflow once by hand.

The workflow declares its own `contents: write` and `pages: write` permissions, so the repository's default workflow permissions can stay read-only.

GitHub disables scheduled workflows in public repositories after 60 days without activity; re-enable it in the Actions tab if that happens.
