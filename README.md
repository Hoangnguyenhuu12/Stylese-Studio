<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.webp">
  <img src="docs/assets/banner-light.webp" alt="Stylese Studio. Dress better, with fresh inspiration." width="100%">
</picture>

**An AI stylist and digital wardrobe for Vietnam, inspired by Asian fashion.**

[Live site](https://stylese-studio.vercel.app) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Documentation](#documentation)

</div>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/outfits-dark.webp">
  <img src="docs/assets/outfits-light.webp" alt="Outfits built from a sample closet, laid out as layered pictures" width="100%">
</picture>

## Highlights

- **Your closet, in your browser.** Add many photos at once; backgrounds are removed on your device. Folders, search, undo, and a backup file you can export and import.
- **Outfits from what you own.** Pick an occasion and the weather. Rules for color, warmth, and formality combine your clothes, with adjustments for Vietnam's heat and rain.
- **Fewer, better ideas.** Near-identical outfits share one card, and equally good shoes take turns.
- **Honest when something is missing.** If nothing suits the occasion or the cold, Stylese says so and names the kind of piece that would help.
- **Learns from your week.** Save outfits, mark what you wore today, and hide what you dislike. Recently worn pieces step back for a few days.
- **AI stylist and shop catalog.** Chat with a fine-tuned Qwen3-VL model and get outfits from Vietnamese stores. This part needs the backend.

Available in Vietnamese and English, in light and dark themes, on desktop and mobile.

| | |
| :---: | :---: |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/home-dark.webp"><img src="docs/assets/home-light.webp" alt="Home page"></picture><br>**Home** | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/today-dark.webp"><img src="docs/assets/today-light.webp" alt="Outfit suggestion for today"></picture><br>**What to wear today** |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/closet-dark.webp"><img src="docs/assets/closet-light.webp" alt="Closet folder with item cards"></picture><br>**Closet** | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/assets/missing-dark.webp"><img src="docs/assets/missing-light.webp" alt="Note about pieces missing from the closet"></picture><br>**What your closet is missing** |

<sub>Screenshots use a sample closet with drawn garments.</sub>

## Quick start

### Web app only

The closet, outfit matcher, and rating page run entirely in the browser. You need [Node.js](https://nodejs.org) 20.9 or later.

```bash
git clone https://github.com/Hoangnguyenhuu12/Stylese-Studio.git
cd Stylese-Studio/web
npm install
npm run dev
```

Open [localhost:3000](http://localhost:3000). On Windows PowerShell, use `npm.cmd` if `npm` is blocked.

### With AI on your own computer (Windows)

After the setup below, double-click `start-ai.cmd`. It starts the website, the API and a Qwen3-VL model in [Ollama](https://ollama.com); press Ctrl+C to switch all of it off. No paid AI service is used. The AI buttons are only shown while it runs. See `local-ai` in [`docs/feature.md`](docs/feature.md).

### With the AI stylist and catalog

You also need Python 3.13, [uv](https://docs.astral.sh/uv/), and access to the gated dataset `Nhat-Quang/VN_Fashion_data`. From the repository root:

```bash
uv sync --group dev
cp .env.example .env                    # then set HF_TOKEN and a stylist provider
uv run python scripts/setup_data.py     # downloads the catalog
uv run python scripts/serve.py          # API on localhost:8000
```

| Stylist mode | Needs |
| --- | --- |
| Local `Qwen3-VL-8B` + LoRA | NVIDIA GPU with at least 8 GB of VRAM |
| Gemini or an OpenAI-compatible API | An API key |
| Your own model on Kaggle or Colab | A notebook with a GPU |

The [setup guide](docs/SETUP_GUIDE.md) covers each mode and common problems. Without the catalog, the API starts but cannot recommend outfits; check `/api/health`.

## How it works

Stylese has two independent ways to build an outfit:

| | From your closet | From the shop catalog |
| --- | --- | --- |
| **Runs** | In the browser | On the FastAPI backend |
| **Method** | Rule-based scoring | Item-compatibility graph and an AI stylist |
| **Your data** | Closet and photos stay on your device | Closet details are sent only if you turn on "Include my closet" in chat |

The catalog side has four layers:

1. **Knowledge base:** store items, tags, and embeddings become a graph of what goes together.
2. **Stylist:** Qwen3-VL-8B with LoRA understands the request and calls the search tool.
3. **Retrieval:** Qdrant finds a starting piece, then the graph completes the outfit.
4. **Personalization:** a five-question quiz reranks the results and suggests sizes.

| Recorded catalog snapshot | |
| --- | ---: |
| Items | 5,618 |
| Graph edges | 316,559 |
| Coherence violations | 0 |
| FITB Recall@5 | ≈ 0.98 |

**Built with** Next.js 16, React 19, TypeScript, Tailwind CSS 4, FastAPI, Qdrant, and Qwen3-VL. The Python package keeps its original name, `outfitmatch`.

## Project structure

```text
web/                 Next.js app
  src/app/           Pages: home, explore, chat, closet, profile, quiz
  src/lib/wardrobe/  Outfit matcher: scoring, grouping, closet gaps
src/outfitmatch/     Python package: knowledge base, retrieval, stylist, quiz, API
scripts/             Scraping, graph building, training, and setup
tests/               Python tests
docs/                Guides, plans, and reports
```

## Checks

```bash
cd web && npm test && npm run lint && npm run build     # web app
make test-fast && make lint                             # Python, from the root
```

## Documentation

| Document | What it covers |
| --- | --- |
| [Setup guide](docs/SETUP_GUIDE.md) | Installation, stylist modes, troubleshooting |
| [Features](docs/feature.md) | What each feature does and where its code lives |
| [Design](DESIGN.md) | Colors, type, and component rules |
| [System architecture](docs/ARCHITECTURE.md) | Modules, data flow, and schema |
| [Architecture and roadmap](Kien_truc_v3.1.md) | The canonical project plan |
| [Experiment guide](docs/EXPERIMENT_GUIDE.md) | Evaluation and ablations |

## Team

| Member | Responsibility |
| --- | --- |
| Nhật Quang | Data and knowledge base |
| Đình Lộc | Model and stylist |
| Hữu Hoàng | Retrieval, quiz, UI, and API |

## Credits and license

Based on "Every outfit you own" by Javier Recio, Systemized Flow ([systemizedflow.com](https://systemizedflow.com)). This covers the closet outfit matcher, garment drawings, layered outfit pictures, and background removal. See the [third-party notices](THIRD_PARTY_NOTICES.md).

Stylese Studio is released under the [MIT License](LICENSE).
