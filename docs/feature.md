# Feature Log

Each merged feature gets one entry here. Format: `## feature-name` → brief description → sprint.

---

## stylist-qlora-final-merged — 11.6k Merged Kaggle QLoRA Launch

`configs/stylist_finetune_kaggle_final_merged.yaml` now targets the full merged stylist SFT source (`2800` grounded GPT-OSS rows + `8800` distilled core rows) via `merged_source_gptoss_2800_core8800`, preserving all `11600` unique examples before Kaggle repackages them into fresh train/eval splits.

`tests/test_stylist_qlora_kaggle.py` adds coverage for the merged-bundle packaging path, confirms the requested three-model slate (`Qwen3-VL-8B-Instruct`, `Qwen3-VL-8B-Thinking`, `Qwen3.5-9B`), and verifies the Kaggle kernel script now imports `unsloth` before `transformers`, keeps W&B fallback via `WANDB_API_TOKEN`, and pins `transformers<5`/`huggingface_hub<1.0` while allowing the wheelhouse torch stack + post-install `bitsandbytes` repair logic for Kaggle compatibility.

Sprint 8/9 — final merged QLoRA packaging + multi-account Kaggle launch. Commit: pending

---

## stylist-grounded-pipeline — Retrieval-Grounded Stylist SFT Pipeline

`src/outfitmatch/stylist/tools.py` + `validation.py` now freeze the canonical `<tool_call>{...}</tool_call>` contract in code, parser, and tests so training data stays aligned with runtime tool parsing.

`scripts/stylist/build_grounded_scenario_bank.py` deterministically derives grounded scenario metadata from real catalog items, including seed/candidate item snapshots for `tool_calling_grounded`, `recommend_explain_grounded`, `ask_missing_info_grounded`, `no_result_or_relax_constraints`, `polite_decline_anti_hallucination`, `multi_turn_grounded`, and `body_fit_grounded`.

`scripts/stylist/generate_grounded_dialogues.py`, `judge_grounded_dialogues.py`, and `package_grounded_bundle.py` now cover the draft → deterministic judge → final bundle path. The pipeline produces `data/stylist/fine_tune/runs/stylist_grounded_v2/` artifacts and `configs/stylist_finetune_kaggle_grounded.yaml` lets `prepare_stylist_qlora_kaggle.py` package `dataset.source_mode: grounded_bundle` for Kaggle QLoRA.

Sprint 7/8 — grounded stylist data generation pipeline. Commit: pending

---

## stylist-knowledge-distill — Qwen3.5 Under-10k Dataset Bundle

`scripts/stylist/distill_stylist_dataset.py` now applies a quality gate before sampling: drop mixed-script translation artifacts, prompt-echo rows, and overlong essay answers; cap near-duplicate prompt families; then select a topic-balanced knowledge core with richer manifest diagnostics (`quality_gate`, word stats, answer-length mix, topic targets). A new CLI preset `--preset qwen35-under10k` builds the recommended 7.2k knowledge + 1.6k behavioral bundle for QLoRA on `Qwen/Qwen3.5-9B`.

`scripts/stylist/analyze_stylist_knowledge.py` generates a reproducible report with PNG charts under `docs/reports/stylist_knowledge_qwen35_under10k/` and writes the distilled artifact to `data/stylist/fine_tune/runs/stylist_distilled_qwen35_under10k/`.

Sprint 6/7 — stylist SFT dataset cleanup and distillation refresh. Commit: pending

---

## vocab — Controlled Vocabulary

`src/outfitmatch/vocab.py` — single source of truth for all enum values (OCCASION, STYLE, BODY_SHAPE, SEASON, PRICE_TIER, ITEM_CATEGORY, SKIN_TONE). Frozen sets for O(1) membership checks. Vietnamese labels in `*_LABELS_VI` dicts (display-only). `validate_enum_values()` helper used by Gemini LLM-tagging pipeline to reject stray values before writing to KB.

Sprint 0 — scaffolding. Commit: `feat: add controlled vocabulary module (vocab.py) for v3.1-lite`

---

## kb-schema — Knowledge Base Data Types

`src/outfitmatch/kb/schema.py` — `ItemRecord` (graph/item-node catalog entry with VN store block) and `OutfitRecord` (standard derived/legacy outfit shape used across retrieval, rerank, validation, and serialization). `schema_version="3.1"` for traceability. `occasion` + `style` remain primary conditioning fields; in the graph path they are derived when assembling outfits from item nodes. `gen_method` distinguishes `graph_traversal` from legacy materialized builders like FITB-beam / random-scored.

Sprint 0 — scaffolding. Commit: `feat: add kb/ module scaffold (schema + stubs for Sprint 1-4)`

---

## stylist-tools — Qwen3-VL Tool Definition + Hallucination Check

`src/outfitmatch/stylist/tools.py` — `SEARCH_OUTFITS_TOOL` dict with enum-typed parameters sourced directly from `vocab.py` (guarantees consistency with Qdrant payload indexes).

`src/outfitmatch/stylist/validation.py` — `extract_outfit_ids()` (regex `OF_\d{5,}`) and `validate_response()` for post-generation hallucination detection. Any unrecognised outfit_id blocks the response from being shown to the user.

Sprint 0 — scaffolding. Commit: `feat: add stylist/ module (tools + validation fully implemented, model stub)`

---

## quiz-rerank — Preference-Based Re-rank

`src/outfitmatch/quiz/schema.py` — `QuizAnswers` (5-question onboarding: style, occasions, favorite_colors, price_tier, height/weight), `PreferenceProfile`, `quiz_to_profile()`.

`src/outfitmatch/quiz/rerank.py` — `score_outfit_for_preference()` (additive scoring: style match +0.10/hit, occasion match +0.10/hit, color match +0.05/hit, wrong price_tier −0.10) and `rerank_by_preference()` returns sorted Top-K.

Sprint 0 — scaffolding. Commit: `feat: add quiz/ module (QuizAnswers, PreferenceProfile, preference re-rank)`

---

## quiz-sizing — Rule-Based Body → Size Suggestion

`src/outfitmatch/quiz/sizing.py` — deterministic resolver mapping `(height_cm, weight_kg, gender)` to an alpha clothing size for `top`, `dress`, and `outerwear`, then intersecting with the item's real `sizes_in_stock` / `available_sizes`. Numeric bottoms and footwear stay display-only in MVP.

`src/outfitmatch/stylist/validation.py` also adds `extract_size_mentions()` and `validate_sizes()` so Qwen3-VL may present a size but cannot hallucinate one the store does not carry.

Sprint 8 — sizing support for runtime personalization. Commit: pending

---

## pipeline-v31 — v3.1-lite E2E Request/Result Types

`src/outfitmatch/pipeline.py` defines `RecommendRequest` (occasion required; everything else optional: height_cm, weight_kg, style, body_shape, skin_tone, price_max, exclude_colors, quiz_answers, image_path) and `RecommendResult` (outfits, body_shape, occasion, explanation_vi, latency_ms, suggested_sizes). `recommend_outfit()` now wires Tầng 3 graph retrieval into Tầng 4 quiz rerank + runtime size suggestion, with injectable `graph` / `seed_ids` / `qdrant_url` hooks for tests and smoke runs.

Qwen explanation generation is still deferred, so `explanation_vi` stays empty here; the retrieval/personalization path is fully runnable. See `docs/ARCHITECTURE.md §7` for the broader flow.

Sprint 5/8 — graph retrieval pipeline wire-up. Commit: pending

---

## vn-catalog-scraper — Store Catalog Collection Pipeline

`scripts/data/scrape/` — operational VN fashion catalog scraper for the Tầng 1 KB input stream. Seeds `data/cache/store_registry.db`, collects product rows into `data/custom/catalog/catalog_metadata.parquet` + `item_store_links.parquet`, and downloads local images under `data/custom/catalog/images/`.

Adapters support Shopify `/products.json`, sitemap + per-product JSON (Aristino/Haravan-style), and sitemap + HTML OpenGraph/embedded-price fallback (YODY/Canifa). Normalization validates item categories against `vocab.py`, applies price guards, preserves stable `item_id`s across re-scrapes via `(store_id, source_product_id)`, and now captures per-item `available_sizes` / `sizes_in_stock` from variant options for runtime size suggestion.

Sprint 0/1 — dataset ingestion tooling. Commit: pending

---

## scrape-batch-gate — Per-Batch Scrape Quality Gate

`scripts/data/scrape/batch_gate.py` splits each store into `--batch-size` chunks, reuses in-memory `quality.check_frames()` before merge, and quarantines only the failing batches. `scripts/data/scrape/manifest.py` records batch outcomes in `data/custom/catalog/scrape_manifest.json` so `run.py --rescrape-failed` can retry only the quality-failed chunks instead of re-scraping everything.

This keeps bad data out of the main catalog parquet, makes reruns resumable, and lets agent sessions close the loop `scrape -> quarantine -> regression test -> fix -> rerun` without manual bookkeeping.

Sprint 1 — scrape reliability / batch QA. Commit: pending

---

## catalog-quality — Scraped Catalog Validation

`scripts/data/scrape/quality.py` — CLI/reporting checks for the canonical scraper outputs: required Parquet columns, unique `item_id`, unique item-store links, valid `ITEM_CATEGORY`, non-empty titles, JSON-list colors, existing local images, catalog/link join integrity, registered `store_id`, absolute product URLs, sane prices, and sale-price consistency.

Current validated scrape: `5618` items / `5618` links across YODY, Canifa, Aristino, Huelleyrose, Dirtycoins, and Rubies. All `25` manifest batches passed with no quarantine directory. Hard errors are zero; remaining warning is `empty_description` on `556` rows, acceptable because downstream Gemini tagging can use title/image.

Sprint 1 — data QA. Commit: pending

---

## outfit-transformer-prototype — HF Checkpoint Wrapper + KB Generation Prototype

`src/outfitmatch/kb/outfit_transformer.py` — HuggingFace cache wrapper for `fkuyumcu/OutfitTransformer-labse`, config reader, and local `OutfitTransformerCIR` loader. Verified snapshot contains `config.json`, `model.py`, `pytorch_model.bin`, and `README.md`; checkpoint loads on CPU and returns a `(1, 128)` embedding for dummy features.

`src/outfitmatch/kb/embedding.py` now accepts testable encoder adapters (`encode_items` / `encode_item`). `src/outfitmatch/kb/generation.py` includes deterministic prototype generation for valid category rules: `(top + bottom + shoes)` or `(dress + shoes)`, with optional outerwear/bag/accessory and placeholder metadata ready for later OT re-scoring/tagging.

Sprint 1/3 — OT experiment scaffold. Commit: pending

---

## qdrant-index — Legacy Outfit Collection Indexing

`src/outfitmatch/kb/qdrant_index.py` creates the legacy `outfits` collection with Cosine dense vectors and payload indexes for `occasion`, `style`, `body_shapes_fit`, `price_tier`, `season`, and `has_vn_store`. `index_outfits()` infers vector dimension from populated `OutfitRecord.outfit_embedding`, validates consistent embedding shape, creates the collection on demand, and batch-upserts one Qdrant point per outfit.

This module is **no longer the primary retrieval path**. Current graph retrieval uses `src/outfitmatch/kb/graph_store.py` to index **item nodes** into Qdrant `items`, then `src/outfitmatch/retrieval.py` performs seed filtering + graph traversal. Keep `qdrant_index.py` only for legacy comparison / migration support.

Qdrant point IDs are deterministic UUID5 values derived from `outfit_id` because raw IDs like `OF_00001` are not valid Qdrant point IDs; the canonical ID remains in payload as `payload["outfit_id"]` for validation/retrieval display.

Sprint 3/5 — legacy materialized indexing implementation. Commit: pending

---

## outfit-graph-kb — Compatibility Graph Construction

`src/outfitmatch/kb/pair_scoring.py` adds a pluggable `PairScorer` protocol plus deterministic `HeuristicPairScorer` for sparse graph edge weights. `src/outfitmatch/kb/graph.py` builds canonical item-item edges only when category, gender, and formality constraints all hold, then keeps top-K neighbors per partner category.

`src/outfitmatch/kb/graph_store.py` persists `data/custom/graph/item_edges.parquet`, loads an in-memory `OutfitGraph` adjacency (`neighbors()` / `edge_weight()` / `item()`), and indexes item nodes into Qdrant `items` with filterable payload fields for future seed-node retrieval. Operational CLI: `uv run python -m scripts.data.kb.build_graph` (`--incremental`, `--no-qdrant`, `--limit-per-category`).

Current adult-catalog graph artifact (`men|women|unisex`): `4694` item nodes loaded from catalog and `316559` canonical edges in `data/custom/graph/item_edges.parquet`. Historical full graph grading baseline remains `catalog_coverage=0.7069`, `coherence_violations=0`, `fitb_recall@5=0.9813`, `n_assembled=7350`, `item_reuse_p95=27`.

Sprint 1/3 — Graph KB construction + storage. Commit: pending

---

## graph-retrieval — Seed Filter + Clique Traversal + Derived OutfitRecord

`src/outfitmatch/retrieval.py` replaces materialized-outfit lookup with Tầng 3 graph retrieval: filter anchor `top` / `dress` items on Qdrant `items` by formality→occasion, stock, and store availability; fall back to a direct graph scan when Qdrant seeds are unavailable; then assemble clique-safe outfits via `src/outfitmatch/kb/traversal.py`.

`src/outfitmatch/kb/tagging.py` now implements Gemini/item semantic tagging for the graph path: validate enum-constrained `body_shapes_fit` / `season`, preserve free-form `colors`, cache responses with `diskcache`, and mutate `ItemRecord`s in place. The v2 stage-tagging gate rejects incomplete main-garment payloads so note-only/collapsed local-model outputs are retried instead of being written as complete tags. Operational CLI: `uv run python -m scripts.data.kb.tag_items` writes validated tags and colors back into `data/custom/catalog/catalog_metadata.parquet`.

`src/outfitmatch/kb/assemble_record.py` converts assembled item sets back into standard `OutfitRecord`s by deriving `occasion` from formality, `style` from store `style_tags`, and `color_palette` from item colors. Outfit `body_shapes_fit` / `season` now derive deterministically from primary garments (`dress`, `top`, `bottom`, `outerwear`): prefer shared tags, fall back to the union when needed, preserve canonical vocab order, and ignore accessory-driven body-shape pollution.
`src/outfitmatch/kb/traversal.py` treats `dress` and `top+bottom` as valid clothing cores; `shoes` remain an optional-but-preferred completion item so the graph can return usable outfits even while shoe coverage is sparse.
`scripts/data/kb/audit_outfit_tags.py` audits derived `OutfitRecord` metadata read-only from graph traversal outputs, validates enum/core-shape integrity, distinguishes invalid cores from shoeless-but-valid outfits (`missing_recommended_shoes`), and writes CSV/JSON reports under `data/reports/outfit_tagging_quality/`. Current audits: item tagging quality has `5618/5618` non-empty tagged items, `0` pending empty, `0` invalid rows; outfit tagging quality has `824/824` valid core outfits, `816` complete-with-shoes, `8` shoeless valid cores, `0` invalid rows, `0` high-severity flags.

Smoke E2E on the real graph: `uv run python -c "from outfitmatch.kb.catalog import load_catalog_items; from outfitmatch.kb.graph_store import load_graph; from outfitmatch.retrieval import search_outfits; from outfitmatch.pipeline import RecommendRequest; from scripts.data.scrape.base import CATALOG_DIR; items=load_catalog_items(CATALOG_DIR/'catalog_metadata.parquet', CATALOG_DIR/'item_store_links.parquet'); graph=load_graph(items=items); seeds=[it.item_id for it in items if it.category in ('top','dress')][:200]; recs=search_outfits(RecommendRequest(occasion='office'), graph=graph, seed_ids=seeds, top_n=10); print('outfits:', len(recs)); print('sample cats:', [[item.category for item in rec.items] for rec in recs[:3]])"`.

Sprint 2/3 — Graph traversal retrieval + pipeline integration; item semantic tagging follow-up implemented for graph KB. Commit: pending

---

## graph-grading — Coverage / Coherence / FITB Recall for Graph KB

`src/outfitmatch/metrics/retrieval.py` adds generic `recall_at_k()` plus graph-native `fitb_recall_at_k()`: mask one item from an assembled outfit, rank clique-valid completions by mean edge weight, and measure top-K recovery. `src/outfitmatch/kb/graph_eval.py` replaces materialized-KB diversity grading with `GraphReport` (`catalog_coverage`, `coherence_violations`, degree stats, reuse p95).

Operational CLI: `uv run python -m scripts.data.kb.eval_graph --seeds 0 --occasion office` for full-sweep grading, or `--seeds 300` for a quick sanity sweep. Current graph artifact has `4694` adult nodes and `316559` edges; historical full-sweep grading baseline is `catalog_coverage=0.7069`, `coherence_violations=0`, `fitb_recall@5=0.9813`, `n_assembled=7350`, `item_reuse_p95=27`. Occasion ablation (`office`) drops coverage to `0.3613`; greedy traversal (`beam=1`) drops coverage to `0.6451`.

Sprint 3/3 — Graph-native grading + ablation harness. Commit: pending

---

## outfit-combination-build — Deterministic Outfit Combination Output

`src/outfitmatch/kb/catalog.py` loads validated scraper Parquet files into `ItemRecord`s and samples each category across its price range to avoid overfitting to early-scraped stores. `src/outfitmatch/kb/scoring.py` now has a deterministic `HeuristicOutfitScorer` baseline plus generic `rescore_outfits()`; later OT-labse scorer adapters can use the same interface.

`src/outfitmatch/kb/build_outfits.py` mixes FITB-beam and random-scored candidates, re-scores, renumbers `OF_00001...`, and writes Parquet-friendly rows. Operational CLI: `uv run python -m scripts.data.kb.generate_outfits --n-outfits 1000 --limit-per-category 60`.

Current generated output: `data/custom/outfits/generated_outfits.parquet` with `1000` valid outfits (`700` FITB-beam / `300` random-scored), `1000` unique item combinations, score range `0.60–0.98`, zero invalid category-rule combinations, zero mixed-gender outfits, and zero formality-clash outfits. Price-tier balancing now targets affordable users by default (`budget=0.20`, `mid=0.50`, `premium=0.30`) and the latest build hit the target exactly (`max_price_tier_deviation=0.0000`).

Sprint 1/3 — KB combination prototype. Commit: pending

---

## stylist-fashion-eval — Fashion-Knowledge & Fashion-Logic Benchmark (rule-based)

`src/outfitmatch/stylist/fashion_eval.py` — a reproducible, LLM-judge-free benchmark for the stylist's *core* capability: **tri thức thời trang** (fashion knowledge) and **logic thời trang** (fashion reasoning). Every score is computed by parsing the model's free-text / tool-call output against rule-based ground truth derived from `vocab.py` — no LLM judge, fully deterministic.

Two families, six item banks:

* **Knowledge** — `OCCASION_FORMALITY_ITEMS` (occasion → appropriate formality via `formalities_for_occasion`), `BODY_SHAPE_ADVICE_ITEMS` (curated styling-do / styling-don't cues per body shape), `SEASON_ADVICE_ITEMS` (curated fabric/layering cues per season).
* **Logic** — `COHERENCE_ITEMS` (judge outfit coherence by `FORMALITY_TOLERANCE`), `ASK_BACK_ITEMS` (abstain / ask-back when required `occasion` slot is missing instead of hallucinating a tool call), `TOOL_CALL_DERIVATION_ITEMS` (derive schema-valid `search_outfits` call from a complete profile; hallucinated enum zeroes the score).

Scorers: `score_occasion_formality`, `score_body_shape_advice`, `score_season_advice`, `score_coherence_judgment` (+`detect_verdict`), `score_ask_back`, `score_tool_call_derivation`. `evaluate_fashion_dataset()` mirrors `stylist.benchmark.evaluate_dataset` (same `generate_fn` adapter contract) and aggregates per-task `mean_score` + overall.

`tests/test_stylist_fashion_eval.py` — 34 tests, 98% coverage. Sprint 9 — stylist core-capability benchmark (branch `feat/benchmark`). Commit: pending

---

## vision-tagging-eval — How Well Qwen3-VL Reads Clothing Photos

Decides whether the team's model may fill in the closet form. **Result: not yet**, so the website has no button for it.

Score on 2026-12-26: base `qwen3-vl:8b-instruct-q4_K_M` (no LoRA) on 98 catalog photos labelled by one person.

| | Round 1 | Round 2, with the labelling guide in the prompt | Website's own guess from the full product name | Target |
|---|---|---|---|---|
| Category | 84.7% | 85.7% | - | 90% |
| Category, bags counted as accessories as in the closet | 90.8% | 91.8% (85-96%) | 95.9% | - |
| Formality | 63.3% | 66.3% (57-75%) | 65.3% | 75% |
| Formality at most one step off | 96.9% | 99.0% | - | - |
| Main color, either name accepted for in-between shades | 85.4% | 85.4% | - | - |

About 12 s per photo on a laptop. Round 2 uses the same photos, so it may be slightly flattering; the prompt was changed once and not tuned further. A name says more than the photo, so reading photos would only help with items that have no name, and then only for the category. Shop photos on models are the usual cause of category mistakes. Labels are not tracked by Git.

- `src/outfitmatch/stylist/vision_eval.py`: the prompt, strict reading of the answer (values outside `vocab.py` count as wrong) and the scores for category, formality and main color with a 95% range. Targets: category 90%, formality 75%.
- `scripts/stylist/eval_vision_tagging.py sheet` picks about 100 catalog photos spread over the categories. The catalog's own values are only suggestions: they come from product titles, so a person has to check each row.
- An optional `color_also` column lists other right answers for shades between two colors.
- `... run --model <name> --base-url <url>` asks any OpenAI-compatible server (Ollama on this computer, or vLLM for the LoRA) and writes `data/eval/vision_tagging/report_<name>.json`. The folder is not tracked by Git.

Trial run on 2026-12-26 (not a score): base `qwen3-vl:8b-instruct-q4_K_M` in Ollama on a laptop with 4 GB of graphics memory and 16 GB of RAM. Four simple drawings (bag, trousers, dress, top) all came back as valid JSON with the expected category and color. The first took 45 s including loading, the others 12 to 15 s. About a quarter of the model fitted on the graphics card, and free RAM fell to 0.8 GB, so close other programs before a long run. The LoRA has not been tried.

Tests: `tests/test_vision_eval.py`. Commit: `8d77174`

---

## wardrobe-photo-tag — Endpoint That Reads One Clothing Photo (Off)

`POST /api/wardrobe/tag` takes one picture as the request body and returns `category` and `formality`; `GET` says whether it is on and whether photos leave the server. Nothing on the website calls it until a model passes the evaluation above.

- Off unless `VISION_MODEL` and `VISION_API_BASE` are set (see `.env.example`). The chat provider's settings are never used, so photos cannot reach a provider chosen for text.
- Photos are re-encoded to at most 768 px, which drops hidden data such as location. They are not stored or logged.
- Limits: 4 MB, 40 megapixels, JPEG/PNG/WebP, 10 photos a minute and 300 a day per server process (several processes each have their own count).
- Code: `stylist/vision.py` (shared with the evaluation, so what is measured is what runs), `server/routes/wardrobe.py`. Tests: `tests/test_vision.py`. Commit: `39d99f4`

---

## outfit-situation — Describe Where You Are Going

On the outfits page a sentence such as "Tối mai đi đám cưới, trời se lạnh" sets the occasion, the weather, layers and any closet item named in full. The filters show what was understood and can be changed. It works from word lists on the device (`web/src/lib/wardrobe/situation.ts`), in Vietnamese with or without accents and in English; nothing is sent. When a sentence names two occasions, the first one counts. Wishes such as "kín đáo" are not understood. Tests: `situation.test.ts`. Commit: `51ecedc`

The plan form uses the same reading for a whole schedule (`web/src/lib/wardrobe/schedule.ts`): "Thứ 2 đến thứ 6 đi làm, thứ 7 đi đám cưới" fills in each day. It knows weekdays, ranges, today and tomorrow, the weekend, dates such as 2/1, "ngày 2" (second day of a trip, a date at home) and a number of days up to 14. A day whose text it cannot read keeps the usual guess. Tests: `schedule.test.ts`. Commit: `4f379ff`

---

## unknown-price — YODY's 49,000 VND

1,110 of 2,301 YODY items cost exactly 49,000 VND in the catalog, blazers and leather shoes included. The collector read the number correctly: YODY's own pages show it for products that are sold out. The collector also marked every item as in stock. In a sample of 90 YODY links (2026-12-26), 65 pages were gone, 22 were sold out and 3 still had stock; all 14 reachable 49,000 VND pages were sold out.

- **Reading**: `UNRELIABLE_PRICES` in `kb/price_audit.py` turns that price into 0, meaning unknown, while the catalog is loaded. The shared parquet files are unchanged.
- **Hiding**: those items also count as out of stock, so they are in no suggestion, chat answer or shopping list. 6,253 items are left. Of 18 combinations of occasion and men/women, only weddings have fewer than 5 outfits under a budget; men's weddings have none under 500,000 VND.
- **Showing**: chat and results say "Chưa rõ giá", or "Từ 446,000 VND (2 món chưa rõ giá)" for an outfit. With a budget, outfits with an unknown price are left out.
- **Collecting**: `sitemap.py` now reads the stock and price of each size, so sold-out YODY items are marked as such the next time the shop is collected. Remove the `UNRELIABLE_PRICES` entry after that.
- **Still open**: other YODY prices may be out of date and many links are dead; that needs a new collection.

Tests: `tests/kb/test_price_audit.py`, `tests/test_retrieval.py`, `tests/data/scrape/test_sitemap.py`, `tests/test_stylist_guardrails.py`, `web/src/lib/price.test.ts`. Commit: `9774a67`

---

## chat-wearer — Men's or Women's Clothes in the Chat

"Mình là nữ, tìm đồ đi làm" used to return men's outfits: the search tool has no gender argument, so only the quiz counted. `stylist/wearer.py` now reads it from the user's messages with word rules, latest message first, and it counts more than the quiz. "Đi chơi với bạn trai", "nữ tính", "Việt Nam" and "nam nay" are not mistaken for a gender. If it is still unknown, results from the quick reply end with a question about it. The tool format is unchanged, because the LoRA was trained on it. A `gender` argument that the model adds by itself is dropped; it used to end the chat with an error. Tests: `tests/test_stylist_wearer.py`, `tests/test_stylist_guardrails.py`. Commit: `e433a90`

---

## local-ai — AI on Your Own Computer

AI features run on the user's computer and only while they have it switched on. No paid AI service is called. With the AI off, the buttons are not shown and everything else works as before, which is also the case on the public website.

**Switch on:** double-click `start-ai.cmd`, or run `.venv/Scripts/python.exe scripts/serve_local_ai.py`. It starts Ollama, the API and the website, all reachable from this computer only. **Ctrl+C** stops what it started and frees the memory. It needs Ollama and `qwen3-vl:8b-instruct-q4_K_M` (models are kept in `D:/Models/ollama` unless `OLLAMA_MODELS` says otherwise).

- **"AI nhận xét"** on an outfit card says what works or what to change for the occasion and the weather.
- **"AI giải thích thêm"** under an item to buy explains the verdict. The verdict itself (worth buying, think it over, not needed yet) comes from `verdictOf` in `web/src/lib/wardrobe/worth.ts` and is shown with the AI off too.
- **Chat** uses the same model. It only reads the request, about 30 tokens; the list of outfits comes from the catalog data (`StylistService.stream_fn`). The model used to copy that list at 5 tokens a second. Questions without a search are kept to a few sentences and shown while they are written. Other settings of Ollama (shorter context, compressed cache) made no difference on this laptop.

Rules decide and the model only words the result: left alone, it recommended a third similar polo and called a thick sweater cool in hot weather. `find_problems` in `stylist/advice.py` finds what is too warm, too thin, too casual or too dressy. The text can still be wrong, and the page says so.

- API: `GET` and `POST /api/wardrobe/advice` (SSE: `text`, then `done` or `error`). Only names, types, formality and warmth are sent, never photos. An address on another computer is refused, and the start script empties every paid key for its run.
- Speed on a laptop with an RTX 3050 (4 GB): first words after about 1 s, a whole review in 7-14 s, plus about 12 s to load the model the first time. The chat finds outfits in 5-10 s (it was 98-147 s, see below).
- Tests: `tests/test_advice.py`, `tests/test_serve_local_ai.py`, `web/src/lib/local-ai.test.ts`. Commit: `5cb5cd1`

---

## web-personal-fit — Gender, Body Shape, Product Photos and Catalog-Only Chat

Recommendations now respect gender: `QuizAnswers.gender` / `RecommendRequest.gender` filter seeds and every added item (`men`/`women` also allow `unisex`; no choice means everything except `kid`). `body_shape` is applied in `retrieval.py`. `assemble_record.py` writes a deterministic Vietnamese explanation.

`src/outfitmatch/server/routes/images.py` serves catalog photos at `GET /api/images/{item_id}`; the results and chat pages show them through `product-image.tsx`. When no LLM is configured but the graph is loaded, the stylist runs in `catalog_only` mode instead of returning 503.

Tests: `tests/test_personal_fit_and_images.py`. Verified with a synthetic catalog only; re-check with the real catalog. Commit: pending

---

## web-closet-indexeddb — IndexedDB Closet, Item Editing and Search

`web/src/lib/closet-db.ts` stores closet items, folders and photos in IndexedDB (`stylese-closet`), with photos kept apart from item data. `web/src/lib/closet.ts` keeps the React hooks and syncs open tabs. On first load the old `stylese-closet-v1` / `stylese-closet-folders-v1` localStorage data is copied over in one transaction; the old copy stays as a backup, minus items the user deletes later.

The closet page can edit an item (name, folder, type, color, photo) and search by name, color, type or folder, with or without Vietnamese accents.

Tests: `web/src/lib/closet.test.ts`, run with `npm test` in `web/` (Vitest, not in CI yet). Commit: pending

---

## web-closet-photos-backup — Photo Shrinking and Closet Backup

`web/src/lib/image.ts` shrinks each added photo to 1200 px on its longest side and re-encodes it (WebP, or JPEG where WebP cannot be written), which also drops EXIF data such as location. The 1 MB limit is gone; source files may be up to 40 MB.

`web/src/app/closet/backup.tsx` exports the closet with its photos to one JSON file and imports it again. Importing only adds missing items: current items are never changed or removed, folders with the same name are merged, and a failed import adds nothing. Both buttons first open a short guide (`backup-guide.tsx`): what the file holds and how to keep it safe, or which file works and what importing changes.

Tests: `web/src/lib/closet.test.ts`. Commit: pending

---

## web-closet-outfits — Outfits From the User's Own Closet

`/closet/outfits` combines the closet into outfits for an occasion, weather and layer choice, optionally built around chosen items. Results come in three tiers, relative to the best outfit in that closet. Everything runs in the browser; no closet data is sent anywhere.

- `web/src/lib/wardrobe/` holds the matcher, ported from "Every outfit you own" by Javier Recio (MIT, see `THIRD_PARTY_NOTICES.md`). With the Vietnam rules off it reproduces the original on 279 recorded cases; `node scripts/matcher-golden.mjs` in `web/` rebuilds that fixture.
- `tuning.ts` holds every weight. The occasion targets and Stylese rules (heat, rain, formality gap, patterns, layer color) are estimates and have not been checked against rated outfits.
- `attributes.ts` guesses color, formality, warmth and accessory type from Vietnamese or English item names. The item form can override each guess and mark an item as in the wash; the backup file keeps these fields.
- Patterns and layer color (`score.ts`, `localPenalty`): each patterned piece after the first costs more than a whole tier, so two never rank with the best plain outfits, and top-to-bottom color counts half when one of them is patterned. A layer loses points when its color clashes with the clothes under it; the original only compares top and bottom. Patterns are read from item names ("kẻ", "hoa", "striped") and can be corrected in the item form (`patterned`, also in backups).
- Pattern from the photo (`lib/pattern.ts`): runs in the browser together with the cutout, without an AI model. A pattern changes color all over the item, a printed picture only in a few places. The user's answer wins, then a word in the name ("kẻ", "trơn"), then the photo. Stored photos are only read again when their item is edited.
  - Checked on 2026-12-26 with catalog photos labelled by eye by Claude; repeating patterns count, one printed picture does not. On 136 photos of a single item that were not used to set the threshold: 16 of 17 patterned found, 2 of 119 plain ones wrongly marked. Slightly flattering, because the fallback to the middle of the photo was chosen after seeing this group. On the 128 photos used for tuning: 11 of 19 found, 0 of 109 wrong. Very fine or faint patterns are missed.
  - On worn or close-up photos it is much weaker: 28 of 41 found, 15 of 114 wrong, because skin, hair and other clothes are measured too. Not checked on real phone photos.
- `edit.ts` and `look-editor.tsx` change an outfit piece by piece. Every item of the right type is offered, those that suit the rest first; the user's choice is never rejected. Shuffle goes through the other outfits that contain the pieces marked as kept, best first.
- Saved outfits and the wear log (one outfit per local day) are the `looks` and `wears` stores of the closet database and are part of the backup file. An outfit is identified by its clothes, not its shoes or accessories. Items deleted later are reported on the card.
- Each outfit is drawn as one layered picture. `flat-lay.ts` places the pieces exactly where the original does (checked on 1,500 random outfits); `look-board.tsx` draws them. Items without a photo use a drawing in their color. When a clothing photo still has its background, that outfit is shown side by side instead, because the photo would hide the clothes under it. The shape of a photo is stored as `aspectRatio`.
- Many photos at once (`photo-uploader.tsx`): pick them or drop them anywhere on the closet page. Each is shrunk and cut out one at a time, with the pixel work in `cutout.worker.ts`. `photo-details.ts` guesses the name, category and color from the file name, the shape and the average color. Nothing is stored until the user has checked the list and saved it.
- Top × bottom table (`wardrobe/grid.ts`, `closet/outfits/outfit-grid.tsx`): one cell per pair with its tier, the most useful pieces first. Layers are left out unless it is cold or a jacket was chosen. A cell opens the outfit editor.
- Inspiration board (`/explore`, `explore/inspo.tsx`): the user picks, drops or pastes pictures. A board screenshot is cut into its pictures on the device (`lib/pins.ts`), copies are skipped, and nothing is fetched from Pinterest. Opening a picture ranks closet outfits by two colors guessed from it, which the user can change (`wardrobe/rebuild.ts`, rules only, no AI). Pictures are in the `pins` store (database version 5) and in the backup file.
- Pinterest viewer (`/explore`, `explore/pinterest-viewer.tsx`): shows one public pin or board from a pasted full link, with Pinterest's own widget. For viewing only: nothing is saved, and outfits are not matched to it. Nothing loads from Pinterest until the user presses Show. The widget script runs in a sandboxed frame without access to the closet stored in the browser (`lib/pinterest.ts`); do not add `allow-same-origin` to it. Short `pin.it` links are not supported.
- Rating page (`/closet/rate`): shows up to 100 outfits one at a time, to answer "wear" or "not wear". `rating.ts` picks them evenly over occasions, weather and the three tiers; the same closet gives everyone the same list, and the matcher's score stays hidden. Answers are kept per person in the `ratings` store with a copy of each piece as the matcher saw it, go along in closet backups, and export as JSON (for tuning) or CSV. Weights in `tuning.ts` are unchanged.
- "Move to" on an item card (`move-to.tsx`) can also name a new folder and move the item there. A name already in use moves it to that folder.
- Item names stay on one line so a row of cards lines up (`running-text.tsx`). A longer name runs round in a continuous loop on hover or keyboard focus, or after a tap until the next tap; with reduced motion it wraps instead.
- Outfit ideas (`wardrobe/ideas.ts`): outfits that differ only in look-alike pieces show as one card with a button to go through them, and equally good shoes take turns. This runs after the matcher, so its scores and the rating page are unchanged.
- Closet gaps (`wardrobe/fit.ts`): when no outfit suits the occasion (bands from `vocab.py`) or is warm enough, the page says so and lists the kinds of pieces that would help.
- Deleting an item needs no confirmation: `undo-remove.tsx` offers Undo until the page is left, for several deletes in a row. `restoreItem` puts back the same item, photos and position.
- The item form reads a color from the photo when neither the name nor the color field gives one. A fabric such as "jean" only hints at a color, so the photo wins over it (`namesColor`).
- Hidden outfits (`hidden` store, database version 3) are left out of suggestions on both pages, with undo right after hiding and a Hidden view to bring them back. Hiding does not remove a saved copy.
- Items worn in the last seven days, not counting today, rank lower (`wear.ts`).
- Home shows "What to wear today" (`components/today-look.tsx`): the outfit marked for today, or a suggestion for the chosen occasion and weather. It replaced the empty news block.

Tests: `web/src/lib/closet.test.ts`, `web/src/lib/wardrobe/*.test.ts`, including a check that occasions and formalities equal `vocab.py`. Commit: pending

---

## web-closet-taste — Quiz Answers in the Closet Matcher

- `web/src/lib/wardrobe/taste.ts` adds up to 0.5 points for a favorite color (one piece is enough) and a favorite style. That is less than the gap between two tiers, so the occasion and weather still decide. No outfit is added or removed.
- Colors are compared by their nearest name. Distance alone confused black with navy.
- Styles used: minimalist, elegant, casual, sporty, streetwear (hoods only). Korean, vintage and feminine cannot be read from a closet item and are ignored.
- Used in Outfits, the top by bottom table, the look editor's shuffle and "What to wear today". Plans, shopping advice and the rating page leave it out.

Tests: `web/src/lib/wardrobe/taste.test.ts`. Commit: `06ec380`

---

## closet-fit — "Does It Suit My Closet?" on Recommended Items

- Every item on `/results` and in chat outfit cards has a button that tries it against the closet: new outfits (an estimate), look-alikes already owned, and up to three looks. It is the same answer as in the To buy tab (`closet/shopping/piece-worth.tsx`).
- `/api/recommend` and the chat's `outfit_cards` now send `wardrobe` with each item (`wardrobe_dict` in `kb/wardrobe_adapter.py`). `web/src/lib/wardrobe/shop-piece.ts` turns that into a closet piece. Chats saved before this change have no `wardrobe`, so the title is read instead.
- The check runs in the browser; pressing the button sends nothing. It uses the item's main color and names it, or says that the shop gives no color.

Checked on localhost with made-up items only. Tests: `web/src/lib/wardrobe/shop-piece.test.ts`, `tests/test_personal_fit_and_images.py`. Commit: `a46e5f8`

---

## shop-finds — Real Items in the To Buy Tab

- "Find in shops" on a suggested or hand-written piece opens up to 6 items, those that suit the closet best first, with current price, store, sizes in stock, the size closest to the user's, and a link to the shop.
- `web/src/lib/wardrobe/shop-search.ts` builds the request. It sends the kind, color, cut, formality and warmth of the piece, whom it is for, a price limit, and height and weight from the quiz. It never sends the piece's name, a photo or the closet, and nothing is sent before the button is pressed.
- `web/src/lib/wardrobe/shop-fit.ts` tries the 24 closest items against the closet on the device. Each item shows which owned clothes it goes with, the occasions it opens, or the owned piece it resembles. Look-alikes of owned pieces go after new ones, unless a second one was asked for; items with no size left go last. The order uses the matching rules, so it is an estimate, and the outfit rules see kind, color, warmth and formality, not the cut.
- Each garment shows its cut (slim, regular, loose) or that the shop does not state one. The "Fit" setting, or a cut in the name of the piece, puts that cut first, then items that do not say, then other cuts. It never hides anything.
- Explore (`explore/pin-shop.tsx`, `pin-shop.ts`): a saved picture offers a search for a top, trousers, a skirt or a dress in its two colors (no skirts or dresses when the profile says men). The garments in the picture are not recognized: only its colors, the chosen occasion and weather, and the profile settings are used. Changing a color closes the results, so nothing is sent until the button is pressed again.
- What a plan or the outfit page says is missing can be searched too: `needPiece` in `gaps.ts` picks the common piece for that need that adds most to the closet. The note on the outfit page links to `/closet/shopping?need=...`.
- Gender and price limit start from the quiz answers. Changing them in the tab does not change the profile.
- The panel says which filter left nothing, when only other colors were left, and when the server has no catalog (503).
- Accessories other than bags have no button: the catalog does not tell a belt from a scarf.

Checked on localhost on 2026-12-26 with the real catalog and made-up closets: trying 24 items takes under 0.4 s with 23 pieces; larger closets were not measured. Some catalog items have no photo file on this computer and show two letters instead. Shop links were not opened. Tests: `web/src/lib/wardrobe/{shop-search,shop-fit}.test.ts`. Commit: `ed0aef5`

---

## catalog-match — Real Items for a Missing Piece

- `src/outfitmatch/kb/wardrobe_adapter.py` describes a catalog item in the closet's terms: color names to hex, title to type and warmth (corrected by the season tag), bags as accessories. The word lists live in `web/src/lib/wardrobe/attributes.ts` and are exported to `wardrobe_rules.json`. After changing them run `npx vitest run rules-export -u` in `web/`; shared examples check that both sides agree.
- `src/outfitmatch/catalog_match.py` filters by category, stock, wearer, kind, formality within one step, and current price. It then ranks by color, formality, warmth and price; items whose sizes are all gone come last. Wear sized by age (4-5, 8-9) is never offered to adults, even when the catalog calls it unisex. Underwear, loungewear and dresses filed under another category are left out by their titles. It never substitutes another kind: `emptied_by` names the filter that left nothing, and `color_matched: false` says that only other colors were left.
- `POST /api/catalog/match` accepts attributes only and refuses unknown fields, so photos, item names and the closet cannot be sent by mistake.
- Kinds that are never mixed up: shorts, skirts and sandals; for outerwear blazer, sweatshirt, knitwear and jacket; for tops only knitwear; for shoes heels, boots, loafers, mules, flats, sneakers and dress shoes. They are read from the name with `SEARCH_KINDS` in `attributes.ts`. When a shoe's name does not say its kind, it only shows in searches without one.
- The proposed `ITEM_SUBTYPE` list is not approved, so `vocab.py` is unchanged and tops such as polo and T-shirt are told apart only by formality and whether they can be worn open.
- Wearer: `unisex` in the parquet also means "could not tell", so `load_catalog_items` reads those items again with `infer_gender`. Libé, Marc and Dottie count as women's shops, camisoles, crop tops and peplums as women's, and "Việt Nam" or "nam châm" no longer reads as "men". About 460 of 7817 items change, 445 of them from the three shops. The parquet files are unchanged. `drop_gender_clashes` leaves out the edges between men's and women's items that the older edge file still holds; the app and `eval_graph` both use it. Full-sweep catalog coverage stayed at 0.514, which was already below the 0.60 target.
- Cut: `read_cut` finds it in the title, else in the description, with the `cuts` word list from `attributes.ts` and `CUT` in `vocab.py`. Parts about sleeves, size charts or clothes to wear with the item are skipped. 48% of garments state one. In a sample of 60 read from descriptions, checked by eye on 2026-12-27, one was doubtful ("slightly oversized"). It ranks and never filters.
- `several_colors` marks products sold in more than one color: the catalog has one photo per product, so it may show another color than the one that matched.

Checked with the real catalog (`Nhimhocai/stylese-vn-fashion-v2`, 7817 items, 7363 in stock): about 2 s for the first search of a category, 5-20 ms after. A search for a knitted top also looks among the 114 knits that the catalog files under outerwear; the data itself is unchanged. Known gaps: no women's loafers in the catalog; 1662 YODY items are marked in stock with no size left. The To buy tab calls it (see `shop-finds`). Tests: `tests/test_catalog_match.py`, `tests/kb/test_wardrobe_adapter.py`, `web/src/lib/wardrobe/rules-export.test.ts`. Commit: `957f94e`, `4deb728`

---

## vocab-web-export — One Vocabulary for Python and the Website

`scripts/export_vocab_ts.py` writes `web/src/lib/vocab.generated.ts` from `vocab.py`. `tests/test_export_vocab_ts.py` fails when the file is out of date. `WEATHER`, `WARMTH` and `WARDROBE_CONTEXT` are for the personal closet only. Commit: `af05d6b`

---

## web-closet-plan-shopping — Plans, Shopping List, Sample Closet and Guide

Four parts of the closet that work from rules only, on the device, with no AI and no store catalog.

- Plans (`/closet/plan`, `wardrobe/planner.ts`): an outfit for each of 1–14 days. A trip reuses pieces to pack light; days at home vary them and avoid what was worn lately. The user sets the weather and what each day is for, can swap or edit any day, and ticks off a packing list for trips. Days without an outfit and repeated outfits are reported.
- To buy (`/closet/shopping`): an item the user is considering is tried against the closet (`wardrobe/worth.ts`): estimated new outfits, close matches already owned, occasions it opens, three example outfits. "I bought it" moves it to the closet. The list below gathers what upcoming plans lack, 15 common basics ranked by the outfits they would add (`wardrobe/gaps.ts`), and entries typed by hand. The basics are worked out one at a time so the page stays responsive.
- Sample closet (`lib/sample-closet.ts`): 23 made-up items without photos, offered while the closet is empty. Their ids start with `sample-`, so removing them leaves the user's own items alone.
- Guide (`/closet/guide`): steps and common questions.
- The outfit editor can try another set of accessories or take them all off. Home shows today's planned outfit before a new suggestion.
- Stores `wishes`, `plans` and `shop` (database version 6) are part of the backup file.

Not included: real products, prices and sizes from the catalog, and AI opinions. Tests: `web/src/lib/wardrobe/{planner,worth}.test.ts`, `web/src/lib/closet.test.ts`. Commit: pending

---

## web-closet-cutout — Background Removal for Closet Photos

Adding a photo removes its background in the browser; nothing is uploaded and no model is downloaded. The item form previews the result, and a checkbox switches back to the photo. Photos already in the closet can be cut out by editing the item.

- `web/src/lib/cutout.ts` is ported from "Every outfit you own" by Javier Recio and gives the same pixels as the original function on the test pictures. It spreads inwards from the border by color, so it needs a plain ground in another color. On a busy or unevenly lit ground it changes nothing and `segment.ts` takes over. Deep shadows and ground enclosed by the item (inside a bag handle) stay.
- `web/src/lib/pale.ts` repairs items in nearly the color of a plain ground, such as a white shirt on a light wall. `cutOut` takes a difference under 20 (RGB distance) for ground, and such fabric is often closer than that, so it was torn or not cut at all. This pass allows only the difference the ground itself shows and does not let the ground in through narrow gaps in the outline. Its result is used only when the first cutout lost fabric or failed; otherwise the pixels stay the same.
  - Compared by eye on 2026-12-26 on 720 catalog photos, old against new: 231 changed, 51 of them were not cut before. The fabric came back on nearly all torn single items. Of these photos, 150 were first tried after the thresholds were set; one threshold (`MIN_EVEN`) was changed afterwards.
  - Known limits: on photos of a person, a pale glow of the wall can stay around the body, and a white shirt can keep holes. A shirt in exactly the color of the wall is still not cut. The median time per photo rose from about 65 to 155 ms on a laptop. Not tried on real phone photos.
  - Photos already in the closet are not cut again by themselves: edit the item, untick "Remove background" and tick it again.
- `web/src/lib/segment.ts` handles ordinary photos: dark corners, a creased sheet, tiles, a wooden floor of one tone. It learns the ground colors from the edge of the photo, corrects for uneven light, and separates item and ground in a few rounds (about half a second). When the two look too much alike, the photo is used as it is. Known limit: on a floor of clearly different colors, or a patterned rug, some of the floor can stay on the item; the user can switch the cutout off in the preview.
- `removeBackground` in `web/src/lib/image.ts` also trims the empty space around the item.
- The full photo is kept as `originalImageId` next to the cutout and is part of the backup file. This about doubles the storage a photo takes.

Checked in the browser with drawn test photos and outside it with catalog photos, not yet with real phone photos. Tests: `web/src/lib/cutout.test.ts`, `web/src/lib/pale.test.ts`, `web/src/lib/closet.test.ts`. Commit: pending
