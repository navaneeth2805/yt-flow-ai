// Adapted from WF-13: Build Search Queries
export function queries(input, previous, searchQueries) {
  var c = previous; var r = c.request;
  var map = { 'india': 'IN', 'united states': 'US', 'usa': 'US', 'united kingdom': 'GB', 'uk': 'GB', 'canada': 'CA', 'australia': 'AU', 'germany': 'DE', 'france': 'FR', 'spain': 'ES', 'italy': 'IT', 'japan': 'JP', 'brazil': 'BR' };
  var cc = map[String(r.target_country).toLowerCase()] || 'ALL';
  var langs = { english: 'en', hindi: 'hi', spanish: 'es', french: 'fr', german: 'de', malayalam: 'ml', tamil: 'ta', telugu: 'te', italian: 'it', portuguese: 'pt-br' };
  var lc = langs[String(r.language).toLowerCase()] || 'en';
  var k = r.primary_keyword;
  var qs = [ { kind: 'primary', query: k, freshness: '' }, { kind: 'videos', query: 'site:youtube.com ' + k, freshness: '' }, { kind: 'questions', query: 'what is ' + k + ' questions people ask', freshness: '' }, { kind: 'recent', query: k + ' latest developments', freshness: 'pm' }, { kind: 'evergreen', query: k + ' explained guide', freshness: 'py' } ];
  return qs.map(function(q){ return { query: q.query.slice(0, 380), kind: q.kind, freshness: q.freshness, country_code: cc, search_lang: lc }; });
}
