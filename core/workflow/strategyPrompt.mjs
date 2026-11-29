// Adapted from WF-13: Build Strategy Prompt
export function strategyPrompt(input, previous, searchQueries) {
  var NL = String.fromCharCode(10);
  var c = input; var r = c.request; var ch = c.channel;
  var digest = c.research.sources.map(function(s){ return s.id + ' | ' + s.title + ' | ' + s.url + ' | ' + (s.age || 'n/a') + ' | ' + s.snippet; }).join(NL);
  var comp = c.research.youtube_competitors.map(function(v){ return v.source_id + ' | ' + v.title + ' | ' + v.url + ' | views: ' + (v.public_view_count === null ? 'n/a' : v.public_view_count) + ' | ' + v.description_snippet; }).join(NL);
  var shape = '{"ideas":[{"topic":"","content_category":"","search_intent":"INFORMATIONAL|COMMERCIAL|NAVIGATIONAL|TRANSACTIONAL|ENTERTAINMENT","audience":"","trend_status":"EMERGING|EVERGREEN|ESTABLISHED|DECLINING|UNKNOWN","trend_basis":"","source_ids":["S1"],"recommended_format":"","scores":{"audience_relevance":0,"topic_relevance":0,"search_intent_alignment":0,"channel_fit":0,"originality_potential":0,"production_feasibility":0},"score_evidence":{"audience_relevance":"","topic_relevance":"","search_intent_alignment":"","channel_fit":"","originality_potential":"","production_feasibility":""}}],"strategy":{"main_objective":"","target_audience":"","viewer_problem":"","main_message":"","unique_angle":"","key_takeaways":[""],"suggested_duration_minutes":0,"recommended_format":"","opening_hook_strategy":"","cta_strategy":"","supporting_source_ids":["S1"]},"keyword_research":[{"keyword":"","type":"PRIMARY|SECONDARY|LONG_TAIL|QUESTION","search_intent":"","basis":"SOURCE|CHANNEL_CONFIG|AI_SUGGESTION"}],"competitor_analysis":{"themes":[""],"title_patterns":[""],"formats":[""],"audience_questions":[""],"content_gaps":[""],"caveats":""}}';
  var user = [
  'Task: (A) propose 4 candidate YouTube video ideas for this channel and score each on six dimensions from 0 to 100; the FIRST idea must be the requested topic when a topic is given. (B) Write the content strategy brief for the requested topic. (C) Summarise competitor patterns and gaps.',
  '<request>', JSON.stringify(r), '</request>',
  '<channel>', JSON.stringify(ch), '</channel>',
  '<sources>', digest, '</sources>',
  '<competitor_videos>', comp || 'none retrieved', '</competitor_videos>',
  '<observed_related_questions>', c.research.paa_questions.join(NL) || 'none', '</observed_related_questions>',
  'Rules: score only from the supplied request, channel and sources; put a short evidence note per dimension; trend_status must be UNKNOWN unless supported by source ages or snippets, and trend_basis must say what supports it; never state search volumes, view predictions or ranking promises; competitor analysis may only describe patterns visible in the supplied data and must not copy their titles or angles; the unique angle must be original; supporting_source_ids and source_ids must come from the sources list; suggested_duration_minutes should respect the requested duration of ' + r.target_duration_minutes + ' minutes.',
  'Return ONE JSON object only with this shape:', shape
  ].join(NL);
  return Object.assign({}, c, { user_prompt: user });
}
