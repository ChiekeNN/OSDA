# OSDA News publishing (file-based, no database)

The news archive is stored in `src/data/news.json`. The website imports that file to render the home-page news panel, the archive and each full article page. New issues are appended, so previous stories remain available.

## Schedule

`.github/workflows/publish-news.yml` runs every Monday. GitHub Actions schedules use UTC, so the workflow starts at 05:00 UTC (06:00 in Lagos) to leave a buffer for aggregation, writing, building and Vercel deployment before the intended 07:00 WAT publication. Each run collects reporting published during the previous Monday-to-Sunday week and creates a new edition of up to 20 stories (up to five per category). GitHub's scheduler and deployment completion are best-effort and can be delayed; it cannot promise an exact-to-the-minute live switch.

The workflow only publishes from the `main` branch. It gathers candidate reporting from Bing News RSS searches and direct publisher feeds, follows the direct publisher links, and verifies that each page was published in the previous week and has enough article text, a matching headline, and a usable real photograph. It then creates up to 20 original full-length articles (up to five each for Enugu & Region, Nigeria, Africa and World) and downloads each selected report's lead photo. Photos are stored locally with the archive, the production build is verified, and the update is committed.

The home page shows only the newest edition (at most 20 stories). When a new Monday edition is published, the previous edition automatically leaves the home page but remains in the archive and at its existing article URLs. The workflow does not delete old articles or images. If a category has too few usable reports or photos, the run stops rather than publishing an incomplete edition. The connected Vercel Git integration should deploy the new commit. An optional `VERCEL_DEPLOY_HOOK_URL` Actions secret can be configured as an additional deployment trigger.

`NEWS_DRY_RUN=1 npm run news:publish` performs source collection and validation without calling the writing service or changing any files. This is useful for checking feed availability and candidate quality before enabling a schedule. `NEWS_EDITION_DATE=YYYY-MM-DD` can be used with the dry run to inspect the previous-week window for a specific Monday edition. The workflow's manual dispatch also accepts a dry-run option and an optional edition date.

Reader-facing article text does not include external reporting links. Articles are newly written, not verbatim copies. Photo captions include image credits; source URLs remain in non-rendered article metadata. The workflow uses source-page metadata to select photos but cannot automatically determine copyright permissions, so image-use rights and any attribution conditions must be reviewed for the chosen sources before production publishing.

## Required setup before the first scheduled issue

1. Merge the news feature and workflow into `main` before Monday, November 2, 2026.
2. In the GitHub repository, open **Settings → Secrets and variables → Actions → New repository secret** and add `OPENAI_API_KEY`. Do not put the key in source files or share it in chat. The workflow uses `gpt-4o-mini` for article writing; there is no image-generation API call.
3. Confirm the GitHub Actions workflow is enabled and that the repository permits the workflow's `GITHUB_TOKEN` to write contents. If `main` is protected from bot commits, the scheduled workflow will need an approved automation-write rule or a separate publish branch/PR process.
4. Optional: run the workflow manually from the Actions tab after adding the key to confirm that an edition publishes successfully before relying on the schedule. To test source collection without writing articles, choose the dry-run option. A real manual run on a non-Monday will use the previous Monday-to-Sunday window relative to the current Lagos date.
5. Confirm Vercel's Git integration deploys commits made by GitHub Actions. If it does not, create a Vercel Deploy Hook and add its URL as the `VERCEL_DEPLOY_HOOK_URL` repository secret.

## No-database tradeoff

This uses the repository as the content store. Each issue creates a Git commit and a Vercel production build; readers continue to see the current site while the replacement is built. The archive and change history remain in Git. There is no database or admin dashboard, and article edits are made by changing the JSON content.
