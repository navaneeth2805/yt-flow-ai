// Adapted from WF-13: Parse Shorts
export function parseShorts(input, previous, searchQueries) {
  var NL = String.fromCharCode(10);
  function aiText(j){ if(!j) return ''; if (typeof j.text==='string') return j.text; if (j.content && j.content.length && typeof j.content[0].text==='string') return j.content.map(function(c){return c.text||'';}).join(''); if (typeof j.output==='string') return j.output; return ''; }
  function parseJson(t){ var s=String(t||''); var a=s.indexOf('{'); var z=s.lastIndexOf('}'); if(a<0||z<=a) throw new Error('INVALID_AI_JSON: no JSON object found'); try { return JSON.parse(s.slice(a,z+1)); } catch(e) { throw new Error('INVALID_AI_JSON: '+e.message); } }
  function ts(s){ var m = Math.floor(s/60); var x = s % 60; return (m<10?'0':'')+m+':'+(x<10?'0':'')+x; }
  var prev = previous;
  var out = parseJson(aiText(input));
  if (!Array.isArray(out.shorts) || !out.shorts.length) throw new Error('INVALID_AI_JSON: shorts');
  var wpm = prev.config.words_per_minute; var rid = prev.request.request_id; var valid = {}; prev.script.scenes.forEach(function(s){ valid[s.scene_number] = 1; });
  var shorts = out.shorts.slice(0, 3).map(function(s, i){
    var words = String(s.script || '').split(' ').filter(Boolean).length; var est = Math.round(words * 60 / wpm);
    var warn = []; if (est < 20 || est > 95) warn.push('Estimated narration ' + est + 's is outside the 20-95s Shorts range');
    if (!s.hook || !s.script) warn.push('Missing hook or script');
    return { short_id: 'SHORT-' + rid + '-' + (i + 1), angle: s.angle || '', hook: s.hook || '', source_scene_numbers: (Array.isArray(s.source_scene_numbers) ? s.source_scene_numbers : []).filter(function(n){ return valid[Number(n)]; }), duration_class: s.duration_class || '', script: s.script || '', est_seconds: est, title: String(s.title || '').slice(0, 100), description: s.description || '', caption_text: s.caption_text || '', vertical_storyboard: Array.isArray(s.vertical_storyboard) ? s.vertical_storyboard.slice(0, 10) : [], cta: s.cta || '', warnings: warn, status: 'DRAFT' };
  });
  var ctx = Object.assign({}, prev); delete ctx.user_prompt; ctx.shorts = shorts;
  return ctx;
}
