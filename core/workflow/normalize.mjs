// Adapted from WF-13: Normalize & Validate Request
export function normalize(input, previous, searchQueries) {
  var src = input;
  var b = (src.body && typeof src.body === 'object') ? src.body : src;
  function clean(v, max){ var s = String(v == null ? '' : v).split('').map(function(c){ return c.charCodeAt(0) < 32 ? ' ' : c; }).join(''); return s.split(' ').filter(Boolean).join(' ').trim().slice(0, max || 300); }
  var errors = [];
  var discovery = b.discovery_only === true || String(b.discovery_only).toLowerCase() === 'true';
  var topic = clean(b.topic, 200);
  var primary = clean(b.primary_keyword, 100);
  var channelId = clean(b.channel_id, 60);
  var types = ['LONG_FORM','YOUTUBE_SHORT','EDUCATIONAL','TUTORIAL','PRODUCT_REVIEW','EXPLAINER','DOCUMENTARY','STORYTELLING','NEWS_COMMENTARY','LISTICLE'];
  var ctype = clean(b.content_type || 'LONG_FORM', 40).toUpperCase();
  var dur = Number(b.target_duration_minutes || (ctype === 'YOUTUBE_SHORT' ? 1 : 8));
  var style = clean(b.video_style || 'FACELESS', 30).toUpperCase();
  var mode = clean(b.publishing_mode || 'DRAFT', 20).toUpperCase();
  if (!topic && !discovery) errors.push('MISSING_TOPIC');
  if (!primary && topic) primary = topic.toLowerCase();
  if (!primary) errors.push('MISSING_PRIMARY_KEYWORD');
  if (!channelId) errors.push('MISSING_CHANNEL_ID');
  if (types.indexOf(ctype) < 0) errors.push('INVALID_CONTENT_TYPE');
  if (ctype === 'YOUTUBE_SHORT') { if (!(dur >= 0.25 && dur <= 3)) errors.push('INVALID_DURATION'); } else if (!(dur >= 2 && dur <= 30)) errors.push('INVALID_DURATION_2_TO_30_MINUTES');
  if (['FACELESS','PRESENTER_LED'].indexOf(style) < 0) errors.push('INVALID_VIDEO_STYLE');
  if (['DRAFT','SCHEDULED','PUBLISH'].indexOf(mode) < 0) errors.push('INVALID_PUBLISHING_MODE');
  var all = [topic, primary, clean(b.tone, 100), clean(b.cta, 150), clean(b.target_audience, 200)].join(' ').toLowerCase();
  var pats = ['ignore previous','ignore all previous','ignore the above','disregard','system prompt','you are now','new instructions','developer message','reveal your','do not follow','override'];
  for (var i = 0; i < pats.length; i++) { if (all.indexOf(pats[i]) > -1) { errors.push('SUSPECTED_PROMPT_INJECTION'); break; } }
  var requestId = clean(b.request_id, 40) || (crypto.randomUUID());
  var dedupe = [channelId, primary.toLowerCase(), topic.toLowerCase(), ctype].join('|');
  return { valid: errors.length === 0, errors: errors, request: { request_id: requestId, dedupe_key: dedupe, channel_id: channelId, topic: topic, primary_keyword: primary, content_type: ctype, target_duration_minutes: dur, language: clean(b.language || '', 40), target_audience: clean(b.target_audience, 200), video_style: style, tone: clean(b.tone, 100), target_country: clean(b.target_country, 60), cta: clean(b.cta, 150), publishing_mode: mode, discovery_only: discovery, generate_shorts: b.generate_shorts === false ? false : true, source: clean(src.source_trigger || b.source || 'api', 30) } };
}
