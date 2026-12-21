// US listing snapshots, in cents. Keep non-rideable sets out of this search.
export const rides=[
  {id:'razor-a', name:'Razor A kick scooter',kind:'scooter',color:'Green',age:5,weight:143,cents:2799,
    store:'Target',url:'https://www.target.com/p/-/A-11196127',
    reason:'An adjustable handlebar, a folding frame and a heel brake keep this a simple first two-wheeler.',
    catch:'Several Target shoppers reported damaged boxes or visible gift packaging. Inspect parts and plan discreet pickup. One reviewer found the fit small.',
    terms:'Target lists a 90-day return window and a six-month limited warranty. Confirm dates and exclusions.'},
  {id:'razor-a2',name:'Razor A2 kick scooter',kind:'scooter',color:'Green',age:5,weight:143,cents:3998,
    store:'Walmart',url:'https://www.walmart.com/ip/477575173',
    maker:'https://razor.com/product/a2-scooter/',
    reason:'A folding frame with front suspension for vibration and a rear fender brake.',
    catch:'The title says green but the specification list omits it. Check the selected variant and seller. Customer ratings span colors.',
    terms:'Walmart lists 90-day returns. Verify the seller, warranty and return conditions.'},
  {id:'razor-a3',name:'Razor A3 125 kick scooter',kind:'scooter',color:'Green',age:5,weight:143,cents:5499,
    store:'Target',url:'https://www.target.com/p/-/A-91698817',
    maker:'https://razor.com/product/a3-scooter/',
    reason:'Larger wheels, front suspension and an adjustable folding handlebar.',
    catch:'Despite “125” in the title, Target specifies 120 mm wheels. Some reviewers praised handling. The Target sample is small and includes Razor reviews.',
    terms:'Use Razor’s lower 143 lb limit. Verify returns and warranty with the seller.'},
  {id:'throttle',name:'Dynacraft Magna Throttle 20″',kind:'bike',color:'Green / black',age:7,maxAge:10,cents:null,
    store:'Walmart',url:'https://www.walmart.com/ip/1628116030',
    catch:'No price or availability confirmed. The listing mixes several age ranges and both 16″ and 20″ descriptions. Verify wheel size and the stated 48–53″ fit.'}
]
export const isRide = text=>/\b(?:ride[ -]?ons?|riding|ride|bicycles?|bikes?|scooters?|razor|bmx)\b/i.test(text) &&
  !/\b(?:lego|building set)\b/i.test(text)
export function rideQuery(text,profile=null) {
  const bikes=/\b(?:bikes?|bicycles?|bmx)\b/i.test(text)
  const scooters=/\b(?:scooters?|razor)\b/i.test(text)
  const age=text.match(/\b(?:age[d]? +(\d{1,3})|(\d{1,3})[ -]*(?:years?|yrs?|yo)\b)/i)
  const limit=text.match(/(?:\$|under\s+)(\d{1,5}(?:\.\d{1,2})?)\b/)
  const colors=text.match(/\b(green|blue|red|yellow|black|white|pink|orange|purple)\b/i)
  return {age:profile?.age??age?.[1]??age?.[2]??'',budget:profile?profile.cap/100:limit?.[1]??'',
    color:profile?.color || colors?.[0] || '',
    kind:bikes===scooters?'any':bikes?'bike':'scooter',
    powered:!/\b(?:non[ -]?electric|no electric)\b/i.test(text) && /\b(electric|motorized|powered|e-bike|e-scooter)\b/i.test(text)}
}
export function compareRides({age,cap,color,kind,weight,gear=0,powered=false}) {
  if(!Number.isInteger(age)||age<0||age>120||!Number.isInteger(cap)||cap<0||
    !Number.isInteger(gear)||gear<0||!['any','bike','scooter'].includes(kind)||
    (weight!=null && (!Number.isFinite(weight)||weight<=0))) throw new RangeError('Check rider details')
  const matches=[],excluded=[]
  for(const item of rides) {
    const why=[]
    if(kind!=='any'&&item.kind!==kind) why.push('Different ride type')
    if(powered) why.push('No motor')
    if(age<item.age||age>(item.maxAge??Infinity)) why.push('Outside age guidance')
    if(weight!=null && (!item.weight||weight>item.weight)) why.push('Weight limit exceeded or unknown')
    if(item.cents===null) why.push(item.catch)
    else if(item.cents+gear>=cap) why.push('Not below budget with your extras')
    if(why.length) excluded.push({item,why})
    else matches.push({item,match:!!color && item.color.toLowerCase().split(' / ').includes(color.toLowerCase()),
      room:cap-item.cents-gear})
  }
  matches.sort((a,b)=>Number(b.match)-Number(a.match)||a.item.cents-b.item.cents)
  return {matches,excluded}
}
