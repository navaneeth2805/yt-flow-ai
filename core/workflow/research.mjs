// Adapted from WF-13: Compile Research
export function research(input, previous, searchQueries) {
  var NL = String.fromCharCode(10);
  var c = previous;
  function san(t, max){ var s = String(t == null ? '' : t); s = s.split('<').join(' ').split('>').join(' ').split(NL).join(' '); var low = s.toLowerCase(); var pats = ['ignore previous','ignore all previous','ignore the above','disregard','system prompt','you are now','new instructions','developer message','reveal your','act as ','do not follow','override']; for (var i = 0; i < pats.length; i++) { if (low.indexOf(pats[i]) > -1) return { text: '[removed: suspected prompt injection]', flagged: true }; } return { text: s.split(' ').filter(Boolean).join(' ').slice(0, max), flagged: false }; }
  var items = input.map(json => ({json})); var qitems = searchQueries.map(json => ({json}));
  var sources = []; var yt = []; var paa = []; var seen = {}; var flagged = 0; var n = 0;
  function isYt(u){ var host = u.slice(8).split('/')[0].toLowerCase(); return host === 'www.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be'; }
  items.forEach(function(it, idx){
    var j = it.json || {}; var kind = qitems[idx] ? qitems[idx].json.kind : 'general';
    var web = (j.web && j.web.results) || [];
    if (!web.length && j.url && j.title) web = [j];
    web.forEach(function(r){
      if (!r || !r.url || seen[r.url] || sources.length >= 40) return;
      var u = String(r.url); if (u.indexOf('https://') !== 0) return;
      seen[r.url] = 1; var t = san(r.title, 160); var d = san(r.description, 300); if (t.flagged || d.flagged) flagged++;
      n++; var s = { id: 'S' + n, url: u, title: t.text, snippet: d.text, age: r.page_age || r.age || null, kind: kind, retrieved_at: new Date().toISOString() };
      sources.push(s);
      if (isYt(u) && yt.length < 15) yt.push({ source_id: s.id, title: s.title, url: u, description_snippet: s.snippet, published_hint: s.age, public_view_count: null, duration: null, channel_name: null, data_note: 'Metrics not available from search results; enrich with the YouTube Data API when credentials exist' });
    });
    var vids = (j.videos && j.videos.results) || [];
    vids.forEach(function(v){
      if (!v || !v.url || seen[v.url] || yt.length >= 15) return;
      var u = String(v.url); if (u.indexOf('https://') !== 0) return; seen[v.url] = 1;
      var t = san(v.title, 160); var d = san(v.description, 300); if (t.flagged || d.flagged) flagged++;
      n++; var vid = v.video || {};
      var s = { id: 'S' + n, url: u, title: t.text, snippet: d.text, age: v.age || v.page_age || null, kind: 'video', retrieved_at: new Date().toISOString() };
      sources.push(s);
      yt.push({ source_id: s.id, title: s.title, url: u, description_snippet: s.snippet, published_hint: s.age, public_view_count: (vid.views !== undefined && vid.views !== null) ? vid.views : null, duration: vid.duration || null, channel_name: vid.creator || vid.publisher || null, data_note: 'Values copied from the search provider response only when present' });
    });
    var faq = (j.faq && j.faq.results) || [];
    faq.forEach(function(f){ if (f && f.question && paa.length < 15) paa.push(san(f.question, 200).text); });
  });
  if (sources.length < 3) throw new Error('INSUFFICIENT_RESEARCH_DATA: fewer than 3 usable search results were retrieved');
  var ctx = Object.assign({}, c, { research: { observed_at: new Date().toISOString(), sources: sources, youtube_competitors: yt, paa_questions: paa, injection_flags: flagged, data_policy: 'No trend, volume or view metrics are invented; null means not available from the source.' } });
  return ctx;
}
