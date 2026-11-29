// Adapted from WF-13: Build Storyboard Prompt
export function boardPrompt(input, previous, searchQueries) {
  var NL = String.fromCharCode(10);
  var c = input; var r = c.request; var ch = c.channel;
  var list = c.script.scenes.map(function(s){ return s.scene_number + ' | ' + s.section + ' | ' + s.start_time + '-' + s.end_time + ' | ' + s.narration; }).join(NL);
  var shape = '{"scenes":[{"scene_number":1,"visual_description":"","camera_direction":"","on_screen_text":"","asset_type":"STOCK_FOOTAGE|AI_IMAGE|AI_VIDEO|SCREEN_RECORDING|CHART|ANIMATION|TEXT_OVERLAY|PRESENTER_FOOTAGE","asset_prompt":"","transition":"CUT|FADE|DISSOLVE|SLIDE|ZOOM","license_note":""}]}';
  var user = [
  'Task: create the visual storyboard for this video. Return exactly one entry for every scene number listed.',
  '<style>', 'Video style: ' + r.video_style + '; thumbnail and brand style: ' + (ch.thumbnail_style || 'clean and high contrast') + '; channel voice: ' + (ch.brand_voice || ''), '</style>',
  '<scenes>', list, '</scenes>',
  'Rules: visuals must illustrate the narration without adding new factual claims or numbers; asset_prompt must be a detailed, original, self-contained generation or search prompt (subject, setting, lighting, framing, mood, motion); do not depict real identifiable people, brands, logos, copyrighted characters or trademarked products; for a CHART use only data stated in the narration and otherwise choose a different asset type; on_screen_text is at most 6 words or an empty string; camera_direction is a short move such as slow zoom in, pan left, static, push in; vary asset types sensibly for pacing; ' + (r.video_style === 'FACELESS' ? 'never use PRESENTER_FOOTAGE; ' : 'use PRESENTER_FOOTAGE for hook, transitions and calls to action; ') + 'license_note states what licence or provenance check is needed before use.',
  'Return ONE JSON object only with this shape:', shape
  ].join(NL);
  return Object.assign({}, c, { user_prompt: user });
}
