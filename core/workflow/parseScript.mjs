// Adapted from WF-13: Parse Script
export function parseScript(input, previous, searchQueries) {
  var NL = String.fromCharCode(10);
  function aiText(j){ if(!j) return ''; if (typeof j.text==='string') return j.text; if (j.content && j.content.length && typeof j.content[0].text==='string') return j.content.map(function(c){return c.text||'';}).join(''); if (typeof j.output==='string') return j.output; return ''; }
  function parseJson(t){ var s=String(t||''); var a=s.indexOf('{'); var z=s.lastIndexOf('}'); if(a<0||z<=a) throw new Error('INVALID_AI_JSON: no JSON object found'); try { return JSON.parse(s.slice(a,z+1)); } catch(e) { throw new Error('INVALID_AI_JSON: '+e.message); } }
  function ts(s){ var m = Math.floor(s/60); var x = s % 60; return (m<10?'0':'')+m+':'+(x<10?'0':'')+x; }
  var prev = previous;
  var raw = aiText(input).trim();
  if (raw.indexOf('~~~') === 0 || raw.indexOf('===') === 0) { raw = raw.slice(raw.indexOf(NL) + 1); }
  var fcIdx = raw.indexOf('## FACT CHECK NOTES');
  var body = fcIdx > -1 ? raw.slice(0, fcIdx) : raw;
  var notesTxt = fcIdx > -1 ? raw.slice(fcIdx + '## FACT CHECK NOTES'.length) : '';
  function stripBr(t){ var out = ''; var depth = 0; for (var i = 0; i < t.length; i++) { var ch = t.charAt(i); if (ch === '[') { depth++; continue; } if (ch === ']') { if (depth > 0) depth--; continue; } if (depth === 0) out += ch; } return out.split(' ').filter(Boolean).join(' ').trim(); }
  var title = ''; var section = ''; var sections = []; var scenes = []; var cur = null;
  body.split(NL).forEach(function(l){
    var t = l.trim(); if (!t) return;
    if (t.indexOf('## ') === 0) { section = t.slice(3).trim(); sections.push(section); cur = null; return; }
    if (t.indexOf('# ') === 0) { title = t.slice(2).trim(); return; }
    if (t.indexOf('[S') === 0 && t.indexOf(']') > 2 && !isNaN(Number(t.slice(2, t.indexOf(']'))))) { cur = { section: section, narration: t.slice(t.indexOf(']') + 1).trim() }; scenes.push(cur); return; }
    if (cur) cur.narration += ' ' + t;
  });
  var up = sections.map(function(s){ return s.toUpperCase(); });
  function has(k){ return up.some(function(s){ return s.indexOf(k) > -1; }); }
  var hasReq = has('HOOK') && has('INTRODUCTION') && has('CONCLUSION') && has('CALL TO ACTION');
  var isShort = prev.request.content_type === 'YOUTUBE_SHORT';
  if (!hasReq) throw new Error('INCOMPLETE_SCRIPT: missing one of HOOK, INTRODUCTION, CONCLUSION, CALL TO ACTION');
  if (scenes.length < (isShort ? 3 : 6)) throw new Error('INCOMPLETE_SCRIPT: only ' + scenes.length + ' scenes parsed');
  var wpm = prev.config.words_per_minute; var spw = 60 / wpm; var t0 = 0; var totalWords = 0;
  var out = scenes.map(function(s, i){
    var text = stripBr(s.narration); var words = text.split(' ').filter(Boolean).length; var dur = Math.max(3, Math.round(words * spw));
    var row = { scene_number: i + 1, section: s.section, narration: text, word_count: words, start_sec: t0, end_sec: t0 + dur, start_time: ts(t0), end_time: ts(t0 + dur) };
    t0 += dur; totalWords += words; return row;
  });
  if (totalWords < prev.target_words * 0.6) throw new Error('INCOMPLETE_SCRIPT: ' + totalWords + ' words is below 60 percent of target ' + prev.target_words);
  var notes = notesTxt.split(NL).map(function(l){ return l.trim(); }).filter(function(l){ return l.indexOf('-') === 0; }).slice(0, 40);
  var ctx = Object.assign({}, prev); delete ctx.user_prompt;
  ctx.script = { title: title, sections: sections, scenes: out, word_count: totalWords, est_seconds: t0, timing_source: 'ESTIMATED_FROM_WORD_COUNT_AT_' + wpm + '_WPM', fact_check_notes: notes, has_required_sections: hasReq, markdown: body.trim() };
  return ctx;
}
