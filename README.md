# YT Flow AI

YT Flow AI is a local-first YouTube production studio. Give it a topic, a channel, and a target duration. A background worker researches the topic, proposes four scored ideas, and builds a production package with a script, storyboard, thumbnail concepts, metadata, Shorts drafts, and captions. You can edit each deliverable, render an MP4, and review the final cut before authorizing a YouTube upload.

The studio runs independently of n8n. Its research queries, scoring weights, script format, and quality checks come from the original WF-13 workflow. [Workflow mapping](docs/WORKFLOW.md)

## Run locally on Windows

Install **Node.js 24 or later** and Git. For a fresh clone, run these commands in PowerShell.

```powershell
git clone https://github.com/navaneeth2805/yt-flow-ai.git
cd yt-flow-ai
Copy-Item .env.example .env
npm.cmd install
npm.cmd run dev
```

Open [localhost:3000](http://localhost:3000) and select **Create workspace**. The launcher starts the web app and background worker together. Keep PowerShell open while using the studio. Press **Ctrl+C** to stop both processes.

If port 3000 is busy, set both values below in `.env`, restart the launcher, and open [localhost:3013](http://localhost:3013).

```dotenv
PORT=3013
APP_URL=http://localhost:3013
```

Local mode stores the database and media in `.studio-data/`. Leave `DATABASE_URL` and `REDIS_URL` unset to use SQLite and the local job queue. You can create a workspace and configure channels before adding any provider keys.

## Make your first video

1. **Create a channel.** In **YouTube Channels**, set the audience, language, brand voice, and restricted topics. These become defaults for new requests.
2. **Connect research and writing.** In **Integrations**, add a Brave Search key and a key for Anthropic, OpenAI, or Gemini. Test the connections. Select the matching AI provider when creating your request.
3. **Submit a brief.** In **Video Creation Studio**, enter a topic and primary keyword. For example, request a three-minute Malayalam explainer about how the monsoon shapes daily life in Kerala. Enable **Discovery only** to review the four ideas before generating a script.
4. **Edit the package.** Check the source URLs, revise narration, inspect scene timings, and choose thumbnail and title concepts. **Automation Center** shows the active stage and lets you retry a failed job from its checkpoint.
5. **Produce the final cut.** Approve the script, upload or generate a visual for each scene, and generate voiceover. The local FFmpeg renderer combines images, audio, and captions into a landscape, vertical, or square MP4. Subtitle timing starts as a word-count estimate and can be aligned to recorded narration.
6. **Review and deliver.** Watch the MP4 in **Approval Center** and record a decision. Download the video and metadata for manual delivery, or connect the channel through Google OAuth. Direct upload requires final approval and an explicit upload confirmation. A public or scheduled public release requires an additional confirmation.

## Integrations

| Capability | Setup |
| --- | --- |
| Research and idea discovery | Brave Search and one configured text provider |
| Strategy, scripts, metadata, and Shorts | Anthropic Claude, OpenAI, or Google Gemini |
| Scene images and thumbnails | OpenAI image generation or uploaded PNG/JPEG files |
| Narration and caption alignment | OpenAI or ElevenLabs for speech. OpenAI transcription for audio-aligned captions |
| Local MP4 rendering | Install both `ffmpeg` and `ffprobe` on PATH, or set `FFMPEG_PATH` and `FFPROBE_PATH` in `.env` |
| YouTube uploads and scheduling | Enable YouTube Data API v3, set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, then connect the intended channel |

For Google OAuth, register the exact callback URL for your local port, such as `http://localhost:3013/api/oauth/callback`. Provider keys belong in **Integrations** or the server's `.env`. Git excludes `.env`, local studio data, and backups. Available settings are documented in [.env.example](.env.example).

## Development and verification

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development website and worker |
| `npm run build` followed by `npm start` | Build and run the production frontend with the API and worker |
| `npm test` | Exercise request validation, workspace access, workflow stages, failure recovery, and publishing safeguards |
| `npm run typecheck` | Check frontend TypeScript |
| `npm run test:browser` | After a production build, check workspace creation, channel setup, navigation, and mobile layout in Chrome |
| `npm run backup` | Back up the database and locally stored media |

Provider tests use fixtures. The media test renders a real MP4 when FFmpeg and ffprobe are available and reports a skip when either is missing.

## Architecture

The frontend uses Next.js App Router, React, and TypeScript. The Node.js API handles authentication, workspace access, and approval records. The worker saves completed stages so a failed provider call can be retried without repeating earlier research or generation.

| Location | Contents |
| --- | --- |
| [app](app/) and [ui](ui/) | Workspace navigation, editing, review, and publishing screens |
| [core/workflow](core/workflow/) | WF-13 prompts, scoring, parsers, subtitles, and quality rules |
| [server](server/) | API, job processing, provider integrations, media rendering, and YouTube delivery |
| [prisma](prisma/) | Relational schema and PostgreSQL migration |
| [tests](tests/) | Workflow, API, recovery, publishing, media, and browser checks |

For a PostgreSQL and Redis deployment, the [Docker Compose configuration](compose.yaml) includes the web app, worker, database migrations, and persistent volumes. Start from `.env.example`, set a stable `APP_SECRET` of at least 32 characters and a separate URL-safe `POSTGRES_PASSWORD`, and keep `PORT=3000` for the supplied port mapping. Run `docker compose up --build -d` from the repository root.
