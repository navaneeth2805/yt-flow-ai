CREATE TABLE IF NOT EXISTS "Workspace" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "name" TEXT NOT NULL,
  "created" TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS "User" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "workspace" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "email" TEXT NOT NULL UNIQUE,
  "password" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "created" TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS "Session" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "expires" TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS "Channel" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "workspace" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS "VideoRequest" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "workspace" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "channel" TEXT NOT NULL REFERENCES "Channel"("id") ON DELETE CASCADE,
  "topic" TEXT NOT NULL,
  "dedupe" TEXT,
  "status" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL,
  "updated" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "VideoRequest_workspace_dedupe_key" ON "VideoRequest" ("workspace", "dedupe");
CREATE INDEX IF NOT EXISTS "VideoRequest_workspace_updated_idx" ON "VideoRequest" ("workspace", "updated");
CREATE TABLE IF NOT EXISTS "ScriptVersion" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "version" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS "ProductionJob" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "workspace" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "kind" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "step" TEXT NOT NULL,
  "args" JSONB NOT NULL,
  "attempts" INTEGER NOT NULL,
  "lease" TEXT,
  "error" TEXT,
  "created" TEXT NOT NULL,
  "updated" TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS "ProductionJob_status_created_idx" ON "ProductionJob" ("status", "created");
CREATE INDEX IF NOT EXISTS "ProductionJob_project_status_idx" ON "ProductionJob" ("project", "status");
CREATE TABLE IF NOT EXISTS "Approval" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "actor" TEXT NOT NULL,
  "decision" TEXT NOT NULL,
  "note" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "created" TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS "ReviewToken" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "version" INTEGER NOT NULL,
  "expires" TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS "MediaAsset" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "kind" TEXT NOT NULL,
  "mime" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "bytes" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS "MediaAsset_project_kind_idx" ON "MediaAsset" ("project", "kind");
CREATE TABLE IF NOT EXISTS "ChannelIntegration" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "channel" TEXT NOT NULL REFERENCES "Channel"("id") ON DELETE CASCADE,
  "provider" TEXT NOT NULL,
  "secret" TEXT NOT NULL,
  "updated" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ChannelIntegration_channel_provider_key" ON "ChannelIntegration" ("channel", "provider");
CREATE TABLE IF NOT EXISTS "OAuthState" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "channel" TEXT NOT NULL REFERENCES "Channel"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "expires" TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS "JobExecution" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "workspace" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "project" TEXT,
  "actor" TEXT NOT NULL,
  "event" TEXT NOT NULL,
  "detail" TEXT NOT NULL,
  "created" TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS "JobExecution_workspace_created_idx" ON "JobExecution" ("workspace", "created");
CREATE TABLE IF NOT EXISTS "PublishingJob" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "actor" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "session" TEXT,
  "offset" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS "PublishedVideo" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS "ContentSchedule" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "at" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "created" TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS "Integration" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "workspace" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "provider" TEXT NOT NULL,
  "secret" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "updated" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "Integration_workspace_provider_key" ON "Integration" ("workspace", "provider");
CREATE TABLE IF NOT EXISTS "Automation" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "workspace" TEXT NOT NULL REFERENCES "Workspace"("id") ON DELETE CASCADE,
  "channel" TEXT NOT NULL REFERENCES "Channel"("id") ON DELETE CASCADE,
  "at" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS "VideoIdea" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "VideoIdea_project_ordinal_key" ON "VideoIdea" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "ResearchSource" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ResearchSource_project_ordinal_key" ON "ResearchSource" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "ContentStrategy" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ContentStrategy_project_ordinal_key" ON "ContentStrategy" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "KeywordResearch" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "KeywordResearch_project_ordinal_key" ON "KeywordResearch" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "CompetitorAnalysis" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "CompetitorAnalysis_project_ordinal_key" ON "CompetitorAnalysis" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "Script" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "Script_project_ordinal_key" ON "Script" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "ScriptScene" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ScriptScene_project_ordinal_key" ON "ScriptScene" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "Storyboard" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "Storyboard_project_ordinal_key" ON "Storyboard" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "StoryboardScene" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "StoryboardScene_project_ordinal_key" ON "StoryboardScene" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "Thumbnail" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "Thumbnail_project_ordinal_key" ON "Thumbnail" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "Voiceover" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "Voiceover_project_ordinal_key" ON "Voiceover" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "ShortVideo" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ShortVideo_project_ordinal_key" ON "ShortVideo" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "Subtitle" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "Subtitle_project_ordinal_key" ON "Subtitle" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "VideoPackage" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "VideoPackage_project_ordinal_key" ON "VideoPackage" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "QualityCheck" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "QualityCheck_project_ordinal_key" ON "QualityCheck" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "Notification" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "Notification_project_ordinal_key" ON "Notification" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "ErrorLog" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "project" TEXT NOT NULL REFERENCES "VideoRequest"("id") ON DELETE CASCADE,
  "ordinal" INTEGER NOT NULL,
  "data" JSONB NOT NULL,
  "created" TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS "ErrorLog_project_ordinal_idx" ON "ErrorLog" ("project", "ordinal");
CREATE TABLE IF NOT EXISTS "AnalyticsSnapshot" ("id" TEXT PRIMARY KEY NOT NULL,"channel" TEXT NOT NULL REFERENCES "Channel"("id") ON DELETE CASCADE,"data" JSONB NOT NULL,"created" TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS "AnalyticsSnapshot_channel_created_idx" ON "AnalyticsSnapshot" ("channel","created");
CREATE UNIQUE INDEX IF NOT EXISTS "one_live_job" ON "ProductionJob" ("project") WHERE "status" IN ('QUEUED','RUNNING');
