# WF-13 migration map

Original trigger, processing and failure routes. The standalone application executes the content transforms as ordinary ES modules. Database, credentials, approvals, notifications, rendering and uploading use independent services.

| Source node | Type | Outgoing routes |
|---|---|---|
| Webhook Intake | webhook | 1 → Normalize & Validate Request |
| Normalize & Validate Request | code | 1 → Check Duplicate |
| Check Duplicate | dataTable | 1 → Evaluate Gate |
| Evaluate Gate | code | 1 → Gate: Proceed? |
| Gate: Proceed? | if | 1 → Register Request / 2 → Log Rejection |
| Register Request | dataTable | 1 → Get Channel Config |
| Get Channel Config | dataTable | 1 → Build Context |
| Build Context | code | 1 → Config OK? |
| Config OK? | if | 1 → Build Search Queries / 2 → Log Rejection |
| Build Search Queries | code | 1 → Brave Web Search |
| Brave Web Search | braveSearch | 1 → Compile Research |
| Compile Research | code | 1 → Build Strategy Prompt / 2 → Log Pipeline Failure |
| Build Strategy Prompt | code | 1 → Claude: Strategy & Scoring |
| Claude: Strategy & Scoring | anthropic | 1 → Parse Strategy / 2 → Log Pipeline Failure |
| Parse Strategy | code | 1 → Prepare Idea Rows / 2 → Log Pipeline Failure |
| Prepare Idea Rows | code | 1 → Save Ideas |
| Save Ideas | dataTable | 1 → Discovery Only? |
| Discovery Only? | if | 1 → Mark Ideas Pending / 2 → Build Script Prompt |
| Mark Ideas Pending | dataTable | 1 → Prepare Idea Notification |
| Prepare Idea Notification | code | 1 → Send Idea Notification |
| Send Idea Notification | gmail | — |
| Build Script Prompt | code | 1 → Claude: Script |
| Claude: Script | anthropic | 1 → Parse Script / 2 → Log Pipeline Failure |
| Parse Script | code | 1 → Build Storyboard Prompt / 2 → Log Pipeline Failure |
| Build Storyboard Prompt | code | 1 → Claude: Storyboard |
| Claude: Storyboard | anthropic | 1 → Parse Storyboard / 2 → Log Pipeline Failure |
| Parse Storyboard | code | 1 → Build Metadata Prompt / 2 → Log Pipeline Failure |
| Build Metadata Prompt | code | 1 → Claude: Metadata & Thumbnails |
| Claude: Metadata & Thumbnails | anthropic | 1 → Parse Metadata / 2 → Log Pipeline Failure |
| Parse Metadata | code | 1 → Generate Shorts? / 2 → Log Pipeline Failure |
| Generate Shorts? | if | 1 → Build Shorts Prompt / 2 → Build Subtitles |
| Build Shorts Prompt | code | 1 → Claude: Shorts |
| Claude: Shorts | anthropic | 1 → Parse Shorts / 2 → Log Pipeline Failure |
| Parse Shorts | code | 1 → Build Subtitles / 2 → Log Pipeline Failure |
| Build Subtitles | code | 1 → Quality Validation |
| Quality Validation | code | 1 → Production Gate |
| Production Gate | code | 1 → Render Service Configured? |
| Render Service Configured? | if | 1 → Submit Render Job / 2 → Record Production Status |
| Submit Render Job | httpRequest | 1 → Record Production Status |
| Record Production Status | code | 1 → Final Package |
| Final Package | code | 1 → Prepare Package Row |
| Prepare Package Row | code | 1 → Save Package |
| Save Package | dataTable | 1 → Update Request Status |
| Update Request Status | dataTable | 1 → Record Approval Request |
| Record Approval Request | dataTable | 1 → Prepare Notification |
| Prepare Notification | code | 1 → Send Approval Notification |
| Send Approval Notification | gmail | 1 → Prepare Asset Rows |
| Prepare Asset Rows | code | 1 → Save Assets |
| Save Assets | dataTable | — |
| Log Rejection | dataTable | — |
| Manual Trigger | manualTrigger | 1 → Sample Request |
| Sample Request | code | 1 → Normalize & Validate Request |
| Queue Poll | scheduleTrigger | 1 → Get Queued Request |
| Get Queued Request | dataTable | 1 → Map Queued Row |
| Map Queued Row | code | 1 → Normalize & Validate Request |
| Log Pipeline Failure | dataTable | 1 → Mark Request Failed |
| Mark Request Failed | dataTable | — |
| Sticky Note 57 | stickyNote | — |
| Sticky Note 58 | stickyNote | — |
| Sticky Note 59 | stickyNote | — |
| Sticky Note 60 | stickyNote | — |
