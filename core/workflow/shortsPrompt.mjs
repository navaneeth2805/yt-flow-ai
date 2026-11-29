// Adapted from WF-13: Build Shorts Prompt
export function shortsPrompt(input, previous, searchQueries) {
  var NL = String.fromCharCode(10);
  var c = input; var r = c.request;
  var list = c.script.scenes.map(function(s){ return s.scene_number + ' | ' + s.section + ' | ' + s.narration; }).join(NL);
  var shape = '{"shorts":[{"angle":"","hook":"","source_scene_numbers":[1],"duration_class":"30-60|60-90","script":"","title":"","description":"","caption_text":"","vertical_storyboard":[{"beat":1,"visual":"","on_screen_text":"","seconds":5}],"cta":""}]}';
  var user = [
  'Task: repurpose the long-form script into 2 or 3 independent YouTube Shorts.',
  '<long_form_script>', list, '</long_form_script>',
  'Rules: each Short must communicate ONE coherent idea that works without the long video; do not simply cut arbitrary paragraphs, rewrite for a vertical, fast-paced format with a strong truthful hook in the first line; use only facts already present in the long-form script; script is spoken narration of about 75 to 150 words for 30-60 seconds or 150 to 225 words for 60-90 seconds; title at most 60 characters; vertical_storyboard has 4 to 8 beats with short on_screen_text; cta must match the channel CTA preference: ' + (c.channel.cta_preferences || 'subscribe') + '; language: ' + r.language + '.',
  'Return ONE JSON object only with this shape:', shape
  ].join(NL);
  return Object.assign({}, c, { user_prompt: user });
}
