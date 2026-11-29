// Adapted from WF-13: Parse Storyboard
export function parseBoard(input, previous, searchQueries) {
  var NL = String.fromCharCode(10);
  function aiText(j){ if(!j) return ''; if (typeof j.text==='string') return j.text; if (j.content && j.content.length && typeof j.content[0].text==='string') return j.content.map(function(c){return c.text||'';}).join(''); if (typeof j.output==='string') return j.output; return ''; }
  function parseJson(t){ var s=String(t||''); var a=s.indexOf('{'); var z=s.lastIndexOf('}'); if(a<0||z<=a) throw new Error('INVALID_AI_JSON: no JSON object found'); try { return JSON.parse(s.slice(a,z+1)); } catch(e) { throw new Error('INVALID_AI_JSON: '+e.message); } }
  function ts(s){ var m = Math.floor(s/60); var x = s % 60; return (m<10?'0':'')+m+':'+(x<10?'0':'')+x; }
  var prev = previous;
  var out = parseJson(aiText(input));
  if (!Array.isArray(out.scenes) || !out.scenes.length) throw new Error('INVALID_AI_JSON: scenes');
  var by = {}; out.scenes.forEach(function(s){ if (s && s.scene_number !== undefined) by[Number(s.scene_number)] = s; });
  var types = ['STOCK_FOOTAGE','AI_IMAGE','AI_VIDEO','SCREEN_RECORDING','CHART','ANIMATION','TEXT_OVERLAY','PRESENTER_FOOTAGE'];
  var trans = ['CUT','FADE','DISSOLVE','SLIDE','ZOOM'];
  var faceless = prev.request.video_style === 'FACELESS'; var ch = prev.channel; var rid = prev.request.request_id;
  var missing = 0; var provider = ch.image_provider || 'NONE';
  var scenes = prev.script.scenes.map(function(s){
    var v = by[s.scene_number]; var defaulted = !v || !v.visual_description || !v.asset_prompt; if (defaulted) missing++;
    v = v || {};
    var at = types.indexOf(v.asset_type) > -1 ? v.asset_type : 'STOCK_FOOTAGE'; if (faceless && at === 'PRESENTER_FOOTAGE') at = 'STOCK_FOOTAGE';
    return { scene_number: s.scene_number, section: s.section, start_time: s.start_time, end_time: s.end_time, start_sec: s.start_sec, end_sec: s.end_sec, narration: s.narration, visual_description: v.visual_description || 'DEFAULTED: ' + s.narration.slice(0, 120), camera_direction: v.camera_direction || 'static', on_screen_text: String(v.on_screen_text || '').slice(0, 60), asset_type: at, asset_prompt: v.asset_prompt || ('Illustrate: ' + s.narration.slice(0, 200)), transition: trans.indexOf(v.transition) > -1 ? v.transition : 'CUT', license_note: v.license_note || 'Verify licence before use', visual_source: defaulted ? 'DEFAULTED' : 'AI_GENERATED_PROMPT' };
  });
  var assets = scenes.map(function(s){ return { asset_id: 'AST-' + rid + '-' + s.scene_number, scene_number: s.scene_number, asset_type: s.asset_type, prompt: s.asset_prompt, provider: provider, asset_url: '', generation_status: 'PROMPT_ONLY_NOT_GENERATED', license_info: s.license_note }; });
  var nm = ch.channel_name || 'the channel';
  assets.push({ asset_id: 'AST-' + rid + '-INTRO', scene_number: 0, asset_type: 'ANIMATION', prompt: 'Intro animation, 3 to 5 seconds, for ' + nm + ', ' + (ch.thumbnail_style || 'clean, high contrast') + ' visual language, abstract original shapes, no logos of other brands.', provider: provider, asset_url: '', generation_status: 'PROMPT_ONLY_NOT_GENERATED', license_info: 'Original generation; verify provider terms' });
  assets.push({ asset_id: 'AST-' + rid + '-OUTRO', scene_number: 999, asset_type: 'ANIMATION', prompt: 'Outro animation, 5 to 8 seconds, end screen friendly layout with space for two video suggestions and a subscribe element, matching the intro style.', provider: provider, asset_url: '', generation_status: 'PROMPT_ONLY_NOT_GENERATED', license_info: 'Original generation; verify provider terms' });
  var ctx = Object.assign({}, prev); delete ctx.user_prompt;
  ctx.storyboard = scenes; ctx.asset_plan = assets; ctx.storyboard_defaulted_count = missing;
  return ctx;
}
