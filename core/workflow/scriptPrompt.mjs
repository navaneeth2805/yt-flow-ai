// Adapted from WF-13: Build Script Prompt
export function scriptPrompt(input, previous, searchQueries) {
  var NL = String.fromCharCode(10);
  var c = previous; var r = c.request; var ch = c.channel; var wpm = c.config.words_per_minute;
  var target = Math.round(r.target_duration_minutes * wpm);
  var digest = c.research.sources.map(function(s){ return s.id + ' | ' + s.title + ' | ' + s.url + ' | ' + (s.age || 'n/a') + ' | ' + s.snippet; }).join(NL);
  var isShort = r.content_type === 'YOUTUBE_SHORT';
  var sections = isShort ? 'HOOK, then CONTENT (2-3 beats), then CALL TO ACTION. Still include the headings ## HOOK, ## INTRODUCTION (one scene), ## SECTION 1: <title>, ## CONCLUSION and ## CALL TO ACTION.' : 'HOOK, INTRODUCTION, 3 to 6 main sections named SECTION n: <title> (depending on duration), CONCLUSION, CALL TO ACTION';
  var user = [
  'Task: write the complete spoken voiceover script for a YouTube video.',
  '<request>', JSON.stringify(r), '</request>',
  '<channel>', JSON.stringify({ channel_name: ch.channel_name, niche: ch.niche, brand_voice: ch.brand_voice, cta_preferences: ch.cta_preferences, restricted_topics: ch.restricted_topics }), '</channel>',
  '<strategy>', JSON.stringify(c.strategy), '</strategy>',
  '<sources>', digest, '</sources>',
  'Format rules: first line is # <working title>. Then use these markdown headings in order: ' + sections + '. Under every heading write narration as scene blocks, each starting on a new line with [S1], [S2], [S3] and so on in one continuous sequence. Each scene block is 20 to 60 spoken words and is a self-contained beat that can carry one visual. Narration only: no stage directions, no brackets other than the scene tags, no emojis, no markdown inside narration.',
  'Length: about ' + target + ' spoken words in total (within 12 percent), which is about ' + r.target_duration_minutes + ' minutes at ' + wpm + ' words per minute. Language: ' + r.language + '. Tone: ' + r.tone + '. Style: ' + r.video_style + (r.video_style === 'FACELESS' ? ' (never refer to an on-camera presenter)' : ' (natural first-person presenter voice)') + '.',
  'Content rules: the HOOK must be truthful and not promise more than the video delivers; the INTRODUCTION states what viewers will learn; main sections use clear explanations, relevant examples, storytelling, smooth transitions and practical insights; include natural, varied engagement moments (one viewer question, one comment prompt, at most one like or subscribe request before the final CTA) without repetition; the CONCLUSION summarises the key ideas; the CALL TO ACTION follows the channel CTA preferences and the request CTA.',
  'Integrity rules: use facts only from the sources list or widely established general knowledge; never invent statistics, dates, quotations, studies or news; do not read out URLs; speculation about the future must be clearly framed as possibility or expert-style scenario thinking, not as fact.',
  'After the script add a final heading ## FACT CHECK NOTES followed by one line per factual claim that a human should verify, formatted as - S<scene number>: <claim> | basis: <source id, GENERAL_KNOWLEDGE or NEEDS_VERIFICATION>.',
  'Output the script only.'
  ].join(NL);
  return Object.assign({}, c, { user_prompt: user, target_words: target });
}
