// Adapted from WF-13: Parse Metadata
export function parseMetadata(input, previous, searchQueries) {
  var NL = String.fromCharCode(10);
  function aiText(j){ if(!j) return ''; if (typeof j.text==='string') return j.text; if (j.content && j.content.length && typeof j.content[0].text==='string') return j.content.map(function(c){return c.text||'';}).join(''); if (typeof j.output==='string') return j.output; return ''; }
  function parseJson(t){ var s=String(t||''); var a=s.indexOf('{'); var z=s.lastIndexOf('}'); if(a<0||z<=a) throw new Error('INVALID_AI_JSON: no JSON object found'); try { return JSON.parse(s.slice(a,z+1)); } catch(e) { throw new Error('INVALID_AI_JSON: '+e.message); } }
  function ts(s){ var m = Math.floor(s/60); var x = s % 60; return (m<10?'0':'')+m+':'+(x<10?'0':'')+x; }
  var prev = previous;
  var out = parseJson(aiText(input));
  var titles = (Array.isArray(out.titles) ? out.titles : []).filter(function(t){ return t && t.title; }).map(function(t){ return { title: String(t.title).trim().slice(0, 100), style: t.style || 'EDUCATIONAL', reason: t.reason || '' }; });
  if (titles.length < 5) throw new Error('INVALID_AI_JSON: fewer than 5 titles');
  var rec = String(out.recommended_title || '').trim();
  if (!titles.some(function(t){ return t.title === rec; })) rec = titles[0].title;
  var thumbs = (Array.isArray(out.thumbnails) ? out.thumbnails : []).filter(function(t){ return t && t.image_prompt; }).slice(0, 5);
  if (thumbs.length < 3) throw new Error('INVALID_AI_JSON: fewer than 3 thumbnail concepts');
  thumbs = thumbs.map(function(t, i){ return { concept_id: 'THUMB-' + (i + 1), concept_name: t.concept_name || ('Concept ' + (i + 1)), main_subject: t.main_subject || '', background: t.background || '', composition: t.composition || '', facial_expression: prev.request.video_style === 'FACELESS' ? '' : (t.facial_expression || ''), main_text: String(t.main_text || '').slice(0, 40), typography_style: t.typography_style || '', color_direction: t.color_direction || '', visual_hierarchy: t.visual_hierarchy || '', image_prompt: t.image_prompt, generation_status: 'PROMPT_ONLY_NOT_GENERATED' }; });
  function hashtag(h){ var s = String(h).split(' ').map(function(w){ return w.replace(/[^\p{L}\p{N}\p{M}_]/gu, ''); }).join(''); return s ? '#' + s : ''; }
  var tagSeen = {}; var hashes = [];
  ((out.hashtags && out.hashtags.topic) || []).concat((out.hashtags && out.hashtags.brand) || []).forEach(function(h){ var x = hashtag(h); if (x && !tagSeen[x.toLowerCase()] && hashes.length < 5) { tagSeen[x.toLowerCase()] = 1; hashes.push(x); } });
  var tg = out.tags || {}; var all = [].concat(tg.primary || [], tg.secondary || [], tg.long_tail || []);
  var tags = []; var total = 0; var seen2 = {};
  all.forEach(function(t){ var x = String(t || '').trim(); if (!x || x.indexOf('<') > -1 || x.indexOf('>') > -1 || seen2[x.toLowerCase()]) return; var cost = x.length + (x.indexOf(' ') > -1 ? 2 : 0) + 1; if (total + cost > 450) return; seen2[x.toLowerCase()] = 1; total += cost; tags.push(x); });
  var d = out.description || {}; var parts = [];
  if (d.summary) parts.push(String(d.summary).trim());
  if (d.overview) parts.push(String(d.overview).trim());
  var topics = (Array.isArray(d.main_topics) ? d.main_topics : []).filter(Boolean).slice(0, 8);
  if (topics.length) parts.push('In this video:' + NL + topics.map(function(t){ return '- ' + t; }).join(NL));
  if (d.cta_text) parts.push(String(d.cta_text).trim());
  if (d.channel_info_line) parts.push(String(d.channel_info_line).trim());
  (Array.isArray(d.disclosures) ? d.disclosures : []).filter(Boolean).forEach(function(x){ parts.push(String(x).trim()); });
  if (hashes.length) parts.push(hashes.slice(0, 3).join(' '));
  var vo = out.voiceover || {};
  var ctx = Object.assign({}, prev); delete ctx.user_prompt;
  ctx.metadata = { titles: titles, recommended_title: rec, description: parts.join(NL + NL).slice(0, 4900), description_notes: 'No timestamps or links were generated. Add real chapter timestamps and links after the final edit.', tags: tags, tags_char_estimate: total, hashtags: hashes, category_hint: (prev.channel.content_categories && prev.channel.content_categories[0]) || '', primary_keyword: prev.request.primary_keyword };
  ctx.thumbnails = thumbs;
  ctx.voiceover = { recommended_voice_profile: vo.recommended_voice_profile || '', pace_wpm: Number(vo.pace_wpm) || prev.config.words_per_minute, tone: vo.tone || prev.request.tone, pronunciation_notes: Array.isArray(vo.pronunciation_notes) ? vo.pronunciation_notes.slice(0, 20) : [], consistency_notes: vo.consistency_notes || '', language: prev.request.language, tts_provider: prev.channel.tts_provider, audio_status: 'NOT_GENERATED' };
  return ctx;
}
