// Adapted from WF-13: Quality Validation
export function quality(input, previous, searchQueries) {
  var NL = String.fromCharCode(10);
  var c = input; var r = c.request; var ch = c.channel; var s = c.script; var m = c.metadata;
  var checks = [];
  function add(name, status, detail){ checks.push({ check: name, status: status, detail: detail }); }
  function hasDigit(t){ for (var i = 0; i < t.length; i++) { var k = t.charCodeAt(i); if (k >= 48 && k <= 57) return true; } return false; }
  add('script_structure', s.has_required_sections ? 'PASS' : 'FAIL', s.scenes.length + ' scenes across sections: ' + s.sections.join(', '));
  var target = r.target_duration_minutes * 60; var ratio = s.est_seconds / target;
  add('duration_vs_target', Math.abs(ratio - 1) <= 0.25 ? 'PASS' : 'WARN', 'Estimated narration ' + s.est_seconds + 's vs target ' + target + 's. This is an estimate from word count, not measured audio.');
  add('storyboard_visuals', c.storyboard_defaulted_count === 0 ? 'PASS' : 'WARN', c.storyboard_defaulted_count + ' scene(s) used default visuals because the model response was incomplete');
  var bad = ['you wont believe', 'shocking', 'guaranteed', 'blow your mind', '100%', 'instantly rich', 'secret they'];
  var tIssues = []; m.titles.forEach(function(t){ var low = t.title.toLowerCase(); bad.forEach(function(b){ if (low.indexOf(b) > -1) tIssues.push(t.title + ' contains ' + b); }); var letters = t.title.split('').filter(function(x){ return x.toLowerCase() !== x.toUpperCase(); }); if (letters.length > 10 && t.title.toUpperCase() === t.title) tIssues.push(t.title + ' is ALL CAPS'); if (t.title.length > 100) tIssues.push(t.title + ' exceeds 100 characters'); });
  add('titles', tIssues.length ? 'WARN' : 'PASS', tIssues.length ? tIssues.join('; ') : m.titles.length + ' titles, recommended title is within limits');
  add('description', m.description.length <= 5000 && m.description.toLowerCase().indexOf('http') < 0 ? 'PASS' : 'WARN', 'Length ' + m.description.length + '; links must only be added by a human with real URLs');
  add('tags', m.tags_char_estimate <= 500 ? 'PASS' : 'WARN', m.tags.length + ' tags, about ' + m.tags_char_estimate + ' characters (limit 500)');
  var longText = c.thumbnails.filter(function(t){ return t.main_text.split(' ').filter(Boolean).length > 5; }).length;
  add('thumbnail_concepts', c.thumbnails.length >= 3 && longText === 0 ? 'PASS' : 'WARN', c.thumbnails.length + ' concepts (prompts only, no image generated); ' + longText + ' with more than 5 words of text');
  var hay = (s.markdown + ' ' + m.titles.map(function(t){ return t.title; }).join(' ') + ' ' + m.description).toLowerCase(); var hit = [];
  ch.restricted_topics.forEach(function(t){ if (t && hay.indexOf(t.toLowerCase()) > -1) hit.push(t); });
  add('restricted_topics', hit.length ? 'FAIL' : 'PASS', hit.length ? 'Restricted topic terms present: ' + hit.join(', ') : 'No restricted topic terms found');
  var numScenes = s.scenes.filter(function(x){ return hasDigit(x.narration); }).length;
  add('numeric_statements', numScenes ? 'WARN' : 'PASS', numScenes + ' scene(s) contain numbers; verify each against a source before publishing');
  add('fact_check_notes', s.fact_check_notes.length ? 'WARN' : 'PASS', s.fact_check_notes.length + ' claim(s) flagged for human verification');
  add('prompt_injection_scan', c.research.injection_flags ? 'WARN' : 'PASS', c.research.injection_flags + ' external text snippet(s) were removed as suspected prompt injection');
  add('media_licensing', 'WARN', 'All assets are prompts only. Licences for stock media, music and generated assets must be verified by a human.');
  add('ai_disclosure', 'WARN', 'If AI voice or realistic synthetic visuals are used, apply the YouTube altered or synthetic content disclosure and disclose AI use where required.');
  var shortWarnings=c.shorts.flatMap(x=>x.warnings||[]);
  add('shorts', shortWarnings.length?'WARN':c.shorts.length?'PASS':'INFO', shortWarnings.length?shortWarnings.join('; '):c.shorts.length?c.shorts.length+' Shorts drafted':'No Shorts generated for this request');
  var overall = checks.some(function(x){ return x.status === 'FAIL'; }) ? 'FAIL' : (checks.some(function(x){ return x.status === 'WARN'; }) ? 'PASS_WITH_WARNINGS' : 'PASS');
  var ctx = Object.assign({}, c);
  ctx.quality = { overall: overall, checks: checks, counts: { pass: checks.filter(function(x){ return x.status === 'PASS'; }).length, warn: checks.filter(function(x){ return x.status === 'WARN'; }).length, fail: checks.filter(function(x){ return x.status === 'FAIL'; }).length }, note: 'Deterministic checks plus heuristics. They flag risks for human review and do not prove accuracy or predict performance.' };
  return ctx;
}
