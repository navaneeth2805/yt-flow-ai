// Adapted from WF-13: Parse Strategy
export function parseStrategy(input, previous, searchQueries) {
  var NL = String.fromCharCode(10);
  function aiText(j){ if(!j) return ''; if (typeof j.text==='string') return j.text; if (j.content && j.content.length && typeof j.content[0].text==='string') return j.content.map(function(c){return c.text||'';}).join(''); if (typeof j.output==='string') return j.output; return ''; }
  function parseJson(t){ var s=String(t||''); var a=s.indexOf('{'); var z=s.lastIndexOf('}'); if(a<0||z<=a) throw new Error('INVALID_AI_JSON: no JSON object found'); try { return JSON.parse(s.slice(a,z+1)); } catch(e) { throw new Error('INVALID_AI_JSON: '+e.message); } }
  function ts(s){ var m = Math.floor(s/60); var x = s % 60; return (m<10?'0':'')+m+':'+(x<10?'0':'')+x; }
  var prev = previous;
  var out = parseJson(aiText(input));
  if (!Array.isArray(out.ideas) || out.ideas.length !== 4) throw new Error('INVALID_AI_JSON: ideas');
  if (!out.strategy || !out.strategy.main_message) throw new Error('INVALID_AI_JSON: strategy.main_message');
  var W = { audience_relevance: 0.25, topic_relevance: 0.20, search_intent_alignment: 0.20, channel_fit: 0.15, originality_potential: 0.10, production_feasibility: 0.10 };
  var srcIds = {}; prev.research.sources.forEach(function(s){ srcIds[s.id] = s; });
  var req = prev.request;
  var cx = 1; if (req.video_style === 'PRESENTER_LED') cx += 1; if (req.target_duration_minutes > 15) cx += 1; if (['DOCUMENTARY','TUTORIAL','PRODUCT_REVIEW'].indexOf(req.content_type) > -1) cx += 1;
  var complexity = cx <= 1 ? 'LOW' : (cx === 2 ? 'MEDIUM' : 'HIGH');
  var today = new Date().toISOString().slice(0, 10);
  var ideas = out.ideas.slice(0, 4).map(function(it, i){
    var sc = it.scores || {}; var total = 0; var dims = {};
    Object.keys(W).forEach(function(k){ var v = Number(sc[k]); if (isNaN(v)) v = 0; v = Math.max(0, Math.min(100, Math.round(v))); dims[k] = v; total += v * W[k]; });
    total = Math.round(total);
    var ids = (Array.isArray(it.source_ids) ? it.source_ids : []).filter(function(id){ return srcIds[id]; });
    var trend = ['EMERGING','EVERGREEN','ESTABLISHED','DECLINING','UNKNOWN'].indexOf(it.trend_status) > -1 ? it.trend_status : 'UNKNOWN';
    if (!ids.length && trend !== 'UNKNOWN') trend = 'UNKNOWN';
    return { idea_id: 'IDEA-' + req.request_id + '-' + (i + 1), topic: String(it.topic || '').slice(0, 200), content_category: it.content_category || '', search_intent: it.search_intent || 'INFORMATIONAL', audience: it.audience || req.target_audience, trend_status: trend, trend_basis: it.trend_basis || '', source_urls: ids.map(function(id){ return srcIds[id].url; }), research_timestamp: today, score: total, priority: total >= 75 ? 'HIGH' : (total >= 55 ? 'MEDIUM' : 'LOW'), dimension_scores: dims, reasoning: it.score_evidence || {}, recommended_format: it.recommended_format || req.content_type, production_complexity: complexity };
  });
  var strategy = out.strategy; strategy.supporting_source_ids = (Array.isArray(strategy.supporting_source_ids) ? strategy.supporting_source_ids : []).filter(function(id){ return srcIds[id]; });
  var ctx = Object.assign({}, prev); delete ctx.user_prompt;
  ctx.ideas = ideas; ctx.strategy = strategy; ctx.keyword_research = Array.isArray(out.keyword_research) ? out.keyword_research.slice(0, 30) : []; ctx.competitor_analysis = out.competitor_analysis || {};
  ctx.scoring_note = 'Deterministic weighted score: audience 25%, topic 20%, search intent 20%, channel fit 15%, originality 10%, feasibility 10%. Sub-scores are AI-assessed from supplied sources; the total does not predict views.';
  return ctx;
}
