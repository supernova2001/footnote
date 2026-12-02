# Deploying Footnote for free

Footnote runs on free tiers: the API on Render, the web app on Vercel, data on MongoDB Atlas (M0)
and Pinecone (Starter). The only running cost is model usage. With the `openai` preset it is a
fraction of a cent per question, and `DAILY_BUDGET_USD` caps it per day.

| Piece | Service | Free-tier behaviour to know |
|---|---|---|
| API (FastAPI, agents, MCP) | Render, free web service | Sleeps after about 15 minutes idle; the first request then takes up to a minute |
| Web app (Next.js) | Vercel, Hobby plan | For personal, non-commercial projects |
| Documents, drafts, checkpoints, cost ledger | MongoDB Atlas, M0 | 512 MB storage |
| Search index | Pinecone, Starter | A monthly allowance of embedding tokens and rerank requests (check Pinecone's rate-limit docs). When reranking is unavailable, search keeps the hybrid order instead of failing |
| Models | OpenAI | Capped daily by `DAILY_BUDGET_USD`; also set a monthly limit in the OpenAI dashboard |

## 1. Prepare the data (once, from your machine)

Run these from `backend/` with your `.env` filled in (`FOOTNOTE_STORAGE=cloud`, MongoDB and Pinecone keys).

**Load the historical collection** (Wikipedia biographies, Project Gutenberg books, Europe PMC papers).
Wikipedia requires a contact in the User-Agent, so set `FOOTNOTE_FETCH_CONTACT` to the project's URL first.

```bash
uv run footnote ingest
```

Embedding is paced to stay under Pinecone's per-minute limit, so this can take a while. If it stops on
an error, run it again: documents already indexed are skipped, and unfinished ones are retried. The
full collection uses a large share of the Starter plan's monthly embedding allowance, so run it once.

**Optional: import contemporary research papers** from a researcher-profile export held in MongoDB.
Researchers are imported by name only.

```bash
uv run footnote import-researchers --source-db <export-database> --apply
```

Check the result: `uv run footnote-api`, then open `http://localhost:8000/api/health`; `corpus` shows
the document and passage counts.

## 2. Open MongoDB Atlas to the API

Render's free plan has no fixed outbound IP addresses, so in Atlas go to **Network Access → Add IP
Address → Allow access from anywhere** (`0.0.0.0/0`). Compensate by using a database user that has
`readWrite` on the `footnote` database only, with a long random password.

## 3. Deploy the API on Render

1. Sign in to Render with GitHub, then choose **New → Blueprint** and select this repository. Render
   reads `render.yaml`.
2. Fill in the values it asks for:
   - `OPENAI_API_KEY`, `MONGODB_URI`, `PINECONE_API_KEY`
   - `CORS_ORIGINS`: `["http://localhost:3000"]` for now; it is replaced in step 5
   - `MCP_ALLOWED_HOSTS`: `["footnote-api.onrender.com"]` (use the host Render actually assigns)
3. Apply, and wait for the first build. Then open `https://<your-api-host>/api/health`: it should show
   `"status": "ok"`, `"offline": false` and the corpus counts.

## 4. Deploy the web app on Vercel

1. Sign in to Vercel with GitHub, choose **Add New → Project**, and import this repository.
2. Set **Root Directory** to `frontend`. Vercel detects Next.js.
3. Add the environment variable `NEXT_PUBLIC_API_URL` = `https://<your-api-host>` (no trailing slash).
   It is built into the app, so redeploy the web app whenever it changes.
4. Deploy, and note the address Vercel gives the app.

## 5. Connect them

In Render, open the service's **Environment** and set `CORS_ORIGINS` to
`["https://<your-vercel-domain>"]`. Saving redeploys the API.

Vercel also gives every deployment its own address (`footnote-<id>-<team>.vercel.app`). To let those
call the API too, set `CORS_ORIGIN_REGEX` to a pattern anchored to your own Vercel team, as `render.yaml`
does: `^https://footnote-[a-z0-9-]+-<team>\.vercel\.app$`. Share the production domain, though:
deployment addresses ask visitors to log in to Vercel unless you turn off Deployment Protection.

## 6. Check it works

- The home page loads, and the health banner shows the live corpus.
- Each example question returns a cited answer; the Mars question is declined as out of scope.
- **Write**: a grade 8 article on any scholar drafts, then waits for review.
- **Data** shows the document and passage counts.
- MCP: `claude mcp add --transport http footnote https://<your-api-host>/mcp` lists Footnote's tools.

If the first request is slow, the API was asleep; it stays awake while it is being used.

## Updating

Pushing to `main` redeploys both services: Render through `autoDeploy`, Vercel through its GitHub
integration.
