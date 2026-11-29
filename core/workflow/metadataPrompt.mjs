// Adapted from WF-13: Build Metadata Prompt
export function metadataPrompt(input, previous, searchQueries) {
  var NL = String.fromCharCode(10);
  var c = input; var r = c.request; var ch = c.channel;
  var narration = c.script.scenes.map(function(s){ return s.narration; }).join(' ');
  var shape = '{"titles":[{"title":"","style":"EDUCATIONAL|CURIOSITY|HOW_TO|LIST|QUESTION|DIRECT","reason":""}],"recommended_title":"","description":{"summary":"","overview":"","main_topics":[""],"cta_text":"","channel_info_line":"","disclosures":[""]},"tags":{"primary":[""],"secondary":[""],"long_tail":[""]},"hashtags":{"topic":[""],"brand":[""]},"thumbnails":[{"concept_name":"","main_subject":"","background":"","composition":"","facial_expression":"","main_text":"","typography_style":"","color_direction":"","visual_hierarchy":"","image_prompt":""}],"voiceover":{"recommended_voice_profile":"","pace_wpm":150,"tone":"","pronunciation_notes":[{"term":"","guidance":""}],"consistency_notes":""}}';
  var user = [
  'Task: create the publishing metadata, thumbnail concepts and voiceover preparation for this video.',
  '<request>', JSON.stringify(r), '</request>',
  '<channel>', JSON.stringify({ channel_name: ch.channel_name, channel_url: ch.channel_url, niche: ch.niche, brand_voice: ch.brand_voice, thumbnail_style: ch.thumbnail_style, channel_keywords: ch.channel_keywords, cta_preferences: ch.cta_preferences }), '</channel>',
  '<strategy>', JSON.stringify(c.strategy), '</strategy>',
  '<keywords>', JSON.stringify(c.keyword_research), '</keywords>',
  '<script_title>', c.script.title, '</script_title>',
  '<script_narration>', narration, '</script_narration>',
  'Rules: at least 5 distinct title alternatives, each at most 70 characters where possible and never above 100, including the primary keyword naturally when relevant, clearly stating the viewer benefit, matching the channel tone, and avoiding misleading clickbait, ALL CAPS shouting, false urgency and guaranteed outcomes; recommended_title must be one of the titles. Description: factual summary of what the video actually covers; do NOT include timestamps, URLs or links (they are added by humans after the final edit); channel_info_line only uses the channel name and niche supplied; disclosures list required notes such as AI assistance only when relevant. Tags: relevant only, no angle brackets, no promises of discovery; hashtags: single words or camel case without spaces. Thumbnails: at least 3 clearly different concepts; main_text at most 4 words; strong contrast, one focal point, mobile readable, no misleading imagery, no real people or brand logos; facial_expression is an empty string for faceless channels; image_prompt is a complete standalone image generation prompt. Voiceover: pronunciation_notes only for terms that actually appear in the script.',
  'Return ONE JSON object only with this shape:', shape
  ].join(NL);
  return Object.assign({}, c, { user_prompt: user });
}
