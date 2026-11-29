// Adapted from WF-13: Build Subtitles
export function subtitles(input, previous, searchQueries) {
  var NL = String.fromCharCode(10);
  var c = input;
  if (!c.shorts) c.shorts = [];
  function p(n, l){ var x = String(n); while (x.length < l) x = '0' + x; return x; }
  function tc(sec, sep){ var ms = Math.round(sec * 1000); var h = Math.floor(ms / 3600000); ms -= h * 3600000; var m = Math.floor(ms / 60000); ms -= m * 60000; var s = Math.floor(ms / 1000); ms -= s * 1000; return p(h, 2) + ':' + p(m, 2) + ':' + p(s, 2) + sep + p(ms, 3); }
  function wrap(text, max){ var words = text.split(' '); var lines = []; var cur = ''; words.forEach(function(w){ if ((cur + ' ' + w).trim().length > max) { if (cur) lines.push(cur); cur = w; } else { cur = (cur + ' ' + w).trim(); } }); if (cur) lines.push(cur); return lines; }
  var cues = [];
  c.storyboard.forEach(function(s){
    var t = s.narration.split('? ').join('?|').split('! ').join('!|').split('. ').join('.|');
    var sentences = t.split('|').map(function(x){ return x.trim(); }).filter(Boolean);
    var chunks = [];
    sentences.forEach(function(sn){ var ls = wrap(sn, 42); for (var i = 0; i < ls.length; i += 2) chunks.push(ls.slice(i, i + 2)); });
    var totalChars = chunks.reduce(function(a, ch){ return a + ch.join(' ').length; }, 0) || 1; var dur = s.end_sec - s.start_sec; var cursor = s.start_sec;
    chunks.forEach(function(ch, idx){ var len = ch.join(' ').length; var d = dur * len / totalChars; var end = idx === chunks.length - 1 ? s.end_sec : cursor + d; cues.push({ start: cursor, end: end, lines: ch }); cursor = end; });
  });
  var srt = cues.map(function(q, i){ return (i + 1) + NL + tc(q.start, ',') + ' --> ' + tc(q.end, ',') + NL + q.lines.join(NL); }).join(NL + NL) + NL;
  var vtt = 'WEBVTT' + NL + NL + cues.map(function(q){ return tc(q.start, '.') + ' --> ' + tc(q.end, '.') + NL + q.lines.join(NL); }).join(NL + NL) + NL;
  var transcript = c.storyboard.map(function(s){ return s.narration; }).join(NL + NL);
  var chapters = []; var lastSec = ''; c.storyboard.forEach(function(s){ if (s.section !== lastSec) { chapters.push({ section: s.section, start_time_estimated: s.start_time }); lastSec = s.section; } });
  var ctx = Object.assign({}, c);
  ctx.subtitles = { srt: srt, vtt: vtt, transcript: transcript, cue_count: cues.length, timing_source: 'ESTIMATED_FROM_SCRIPT', note: 'Timestamps are estimated from word count. After real narration audio exists, regenerate captions with speech-to-text alignment before upload.', chapters_estimated: chapters, language: c.request.language };
  return ctx;
}
