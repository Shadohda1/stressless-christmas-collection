// Linked listing snapshots checked Dec 20, 2026. A site may contain shared
// reviews or color variants. Never infer the number of distinct purchasers.
const site=(name,score,count,url,pool=name)=>({name,score,count,url,pool})
const target=(id,s,n)=>site('Target',s,n,'https://www.target.com/p/-/A-'+id)
const walmart=(id,s,n)=>site('Walmart',s,n,'https://www.walmart.com/ip/'+id)
const sources={
  'gabb':[target(92768866,4.31,483),walmart(7263269685,4.3,633)],
  'gabb-watch':[target(93287705,4.64,777),walmart(9035163450,4.7,877)],
  'pinwheel':[site('Amazon via Abunda',1.6,5,'https://www.shopabunda.com/products/genesis-4-kids-smartphone-age-8-18-first-month-free-no-activation-fees-millions-of-apps-with-1-200-safety-ratings-unlocked-customizable-controls-no-social-media','Amazon')],
  'razor-a':[target(11196127,4.6,1877),walmart(10974761,4.7,2904)],
  'razor-a2':[walmart(477575173,4.6,425),
    site('Amazon via Abunda',4.8,5882,'https://www.shopabunda.com/products/razor-a2-kick-scooter-for-kids-wheelie-bar-foldable-lightweight-front-vibration-reducing-system-adjustable-height-handlebars-c22f1a79-4ced-4e01-911c-2ddd44085c45','Amazon')],
  'razor-a3':[target(91698817,4.29,7),
    site('Best Buy',4.8,23,'https://www.bestbuy.com/product/razor-a3-kick-scooter-green/J3694GF2FP/sku/6410581/reviews')],
  'throttle':[walmart(1628116030,4.5,175)],
  '31377':[target(94756831,4.75,174),walmart(17095707289,4.7,1855)],
  '31376':[target(94756824,4.7,195),walmart(17066851877,4.7,2070)],
  '31173':[target(94152764,4.8,155),walmart(13986803808,4.7,1560)],
  '31170':[target(92538357,4.79,164),walmart(6913165061,4.7,775)],
  '31394':[walmart(18640609617,4.6,1151)],
  '60486':[target(94756852,4.75,51),walmart(17062021509,4.7,386)],
  '60512':[walmart(18681208799,4.8,258)],
  '10344':[target(92538301,4.73,268),walmart(6770012901,4.7,1120)],
  '10343':[target(92538312,4.64,438),walmart(6780503071,4.7,2874)]
}
export function combine(entries) {
  const sites=[],pools=new Set(),names=new Set()
  for(const row of entries) {
    if(!row?.pool || !row.name || pools.has(row.pool) || names.has(row.name) ||
      !Number.isFinite(row.score) || row.score<1 || row.score>5 ||
      !Number.isSafeInteger(row.count) || row.count<1) continue
    sites.push(row)
    pools.add(row.pool)
    names.add(row.name)
  }
  const total=sites.reduce((sum,r)=>sum+Math.round(r.score*100),0)
  return {sites,score:sites.length>=2?Math.round(total/sites.length)/100:null}
}
export function rating(id,brief=false) {
  const {sites,score}=combine(Object.hasOwn(sources,id)?sources[id]:[])
  if(!sites.length) return '<p class="note">No model-specific review score verified.</p>'
  const label=score===null?'Single site · '+sites[0].name+' '+sites[0].score+'/5':
    'Combined review score <b>'+score.toFixed(2)+'/5</b> · '+sites.length+' sites'
  if(brief) return '<p class="ratingBrief">'+label+'</p>'
  const caveat=id.startsWith('gabb')?'Both listings carry shared Gabb reviews. Some are incentivized.':id.startsWith('razor-')?'Listings pool colors or finishes. Scores cover the model, not just green.':
    /^\d+$/.test(id)?'Retailers can carry the same LEGO reviews.':'Check variant coverage at the source.'
  return '<details class="rating"><summary>'+label+'</summary>'+
    sites.map(r=>'<a href="'+r.url+'" rel="noopener noreferrer">'+r.name+' · '+r.score+'/5 · '+r.count.toLocaleString('en-US')+' ratings ↗</a>').join('')+
    '<p>'+(score===null?'A second review source is needed to combine scores.':'Equal average of the displayed site scores, rounded to two decimals. One score per source. Shared reviews may influence both sites, so counts are never added.')+
    ' '+caveat+' Dec 20, 2026 snapshot. Review authenticity unverified. Stars do not determine fit or safety.</p></details>'
}
