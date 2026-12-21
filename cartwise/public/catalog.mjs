// US manufacturer listings checked Dec 20, 2026. All amounts are integer US cents.
// These are research snapshots. Sellers determine the final price and delivery date.
export const checked = '2026-12-20';
const link = (label, url) => ({label, url});
const lego = 'https://www.lego.com/en-us/';
function kit(id, name, slug, kind, age, pieces, cents, keywords, summary, warning, features, shipsBy = null) {
  const url = lego + 'product/' + slug + '-' + id;
  return {
    id, name, brand: 'LEGO', kind, age, maxAge: null, cents, initial: cents, year: cents,
    pieces, tags: [...new Set([...keywords.split(' '), 'building', 'lego', kind])],
    summary, catch: warning, plan: 'No service plan required.', url, shipsBy, features,
    sources: [link('LEGO US listing', url), link('LEGO US returns', lego+'page/returns'),
      link('CPSC toy guidance', 'https://www.cpsc.gov/Safety-Education/Safety-Education-Centers/Toys'),
      link('Check recalls by model', 'https://www.cpsc.gov/Recalls')]
  };
}
const rebuild = 'The three models share bricks. Only one can be built at a time.';
const animal = (id, name, slug, age, pieces, cents, keys, summary, extra = []) =>
  kit(id, name, slug, 'animal', age, pieces, cents, 'animals wildlife nature creative '+keys, summary, rebuild, ['rebuildable','display',...extra]);
const devices = [
  {
    id: 'pinwheel', brand: 'Pinwheel', name: 'Genesis 4', kind: 'phone', age: 8, maxAge: 14,
    cents: 5900, annual: 28499, initial: 5900+7999, year: 5900+4*7999, tags: ['calling','phone','gps','schedules','school'],
    summary: 'Pinwheel lists Genesis in its 8–14 stage. The Caregiver-Managed Safelist limits calls and texts to approved contacts.',
    catch: 'The $59 phone requires a new qualifying subscription. Browser off by default. Verify coverage, activation fees and emergency dialing before relying on it.',
    plan: 'Sale through Dec 25 at 11:59 PM CST while supplies last. Normally $119. Wireless and controls renew at $79.99 per prepaid quarter. A prepaid year at $284.99 brings year one to $343.99.',
    url: 'https://www.pinwheel.com/phones/genesis-4', features: ['calls','cellular','controls','gps'],
    review: 'One verified customer on the Genesis 4 listing reported inaccurate location tracking. One account cannot establish a recurring fault. Test location updates at familiar places.',
    sources: [link('Customer review · Nov 30 experience','https://www.trustpilot.com/review/pinwheel.com/product/genesis-4-6aee4dcce5f12c714cb9e40d'),link('Age guidance','https://www.pinwheel.com/stages'),
      link('Contact controls','https://support.pinwheel.com/hc/en-us/articles/15506772306715-Contact-Safelist-levels-and-what-they-mean'),
      link('Prepaid refund limits','https://support.pinwheel.com/hc/en-us/articles/4406771339675-Can-I-get-a-refund-For-our-US-UK-Australia-and-Canada-customers')]
  },
  {
    id: 'bark', brand: 'Bark', name: 'Bark Phone Starter', kind: 'phone', age: null,
    cents: 26000, initial: 26000+2900, year: 26000+12*2900, tags: ['phone','calling','gps','monitoring','school'],
    summary: 'Starter requires approved contacts. GPS, monitored texts and emergency calling. No browser, app store, games or voicemail.',
    catch: 'Marketed to younger children without a verified minimum age here. Contact rules have emergency and short-code exceptions.',
    plan: 'Use BIGDEAL for the listed $260 device price ($360 regular), plus Starter at $29 per month. Recheck the code at checkout.',
    url: 'https://www.bark.us/bark-phone/', features: ['calls','cellular','controls','gps','no browser','911'],
    review: 'Gadget Review found praise for contact controls and repeated complaints about setup and handset size. Its summary mixes plans and includes affiliate links. Frequency on Starter is unknown.',
    sources: [link('Editorial review · Oct 2026','https://www.gadgetreview.com/bark-phone-review'),link('Bark pricing','https://support.bark.us/en/articles/13460996-pricing'),
      link('Approvals','https://support.bark.us/en/articles/13461107-manage-the-contacts-on-their-bark-phone'),
      link('Exceptions','https://support.bark.us/en/articles/13461381-unapproved-numbers-can-call-or-text-the-bark-phone'),
      link('Emergency calling','https://www.bark.us/product-update/911-alert/')]
  },
  {
    id: 'gabb', brand: 'Gabb', name: 'Gabb Phone 4', kind: 'phone', age: 9, maxAge: 16,
    cents: 19999, initial: 19999+3000+3899+593, year: 19999+3000+12*(3899+593),
    tags: ['phone','calling','gps','teen','school'],
    summary: 'Standalone phone with parent-managed calls and texts when configured. No browser or social media.',
    catch: 'Gabb positions this phone for ages 9–16. Enable parent controls during setup. Check eligibility for promotional pricing.',
    plan: 'New-customer offer $199.99 ($249.99 regular). $30 activation plus $38.99 per month without a contract and $5.93 in listed monthly fees. Other plans have different terms.',
    url: 'https://gabb.com/product/gabb-phone-4/', features: ['calls','cellular','controls','gps','no browser','911'],
    sources: [link('Age guidance','https://gabb.com/gabb-phone/'),
      link('Managed calling','https://gabb.com/support/en/articles/11145944-how-to-set-up-your-new-gabb-phone-4-or-4-pro'),
      link('Service terms','https://gabb.com/support/en/articles/11164548-gabb-service-plans-and-family-rates'),
      link('Emergency calling','https://gabb.com/blog/emergency-phone-for-child/')]
  },
  {
    id: 'bark-watch', brand: 'Bark', name: 'Bark Watch', kind: 'watch', age: null,
    cents: 23800, initial: 23800+1500, year: 23800+12*1500, tags: ['wearable','watch','gps','calling'],
    summary: 'A wearable with its own LTE number, GPS and text monitoring. Enable contact approvals in settings.',
    catch: 'The child must confirm a direct 911 call. Verify age fit, wrist size and coverage. This is a watch.',
    plan: 'BIGDEAL lists the watch at $238 ($288 regular), plus $15 per month. Check the code at checkout.',
    url: 'https://www.bark.us/bark-watch/', features: ['calls','cellular','controls','gps','no browser','911'],
    sources: [link('Contact controls and emergency dialing','https://support.bark.us/en/articles/13461157-manage-the-contacts-on-their-bark-watch'),
      link('Coverage','https://www.bark.us/learn/bark-wireless-coverage/')]
  },
  {
    id: 'gabb-watch', brand: 'Gabb', name: 'Gabb Watch 3e', kind: 'watch', age: 5, maxAge: 12,
    cents: 14999, initial: 14999+3000+1899+173, year: 14999+3000+12*(1899+173), tags: ['wearable','watch','gps','calling'],
    summary: 'Standalone number with approved contacts and GPS. Manufacturer age range 5–12.',
    catch: 'Cannot call 911. SOS reaches a designated adult. This is a watch.',
    plan: 'New-customer offer $149.99 ($229.99 regular), $30 activation, $18.99 per month without a contract and $1.73 listed monthly fees.',
    url: 'https://gabb.com/product/gabb-watch-3/', features: ['calls','cellular','controls','gps'],
    sources: [link('Age guidance','https://gabb.com/gabb-watch/'),
      link('SOS limitations','https://gabb.com/blog/emergency-phone-for-child/'),
      link('Service terms','https://gabb.com/support/en/articles/11164548-gabb-service-plans-and-family-rates')]
  }
];
export const products = [
  animal('31377','Turtle with a Water Lily Flower','turtle-with-a-water-lily-flower',7,124,999,'turtle pond frog reptile water chameleon','Build a turtle with a moving head and mouth, a chameleon or a frog.',['moving parts']),
  animal('31376','Cute Hamster with a Flower','cute-hamster-with-a-flower',7,166,999,'hamster pets hedgehog eagle birds flowers','Choose a posable hamster, a hedgehog or an eagle with an egg and nest.',['moving parts']),
  animal('31173','Tropical Toucan','wild-animals-tropical-toucan',7,225,1799,'birds tropical toucan butterfly ocean fish','Choose a toucan with watermelon, a butterfly or a tropical fish on a rotating stand.',['moving parts']),
  animal('31170','Pink Flamingo','wild-animals-pink-flamingo',8,288,2499,'birds flamingo tropical pink water axolotl','Build a flamingo, a cockatoo with a rotating head or an axolotl.',['moving parts']),
  animal('31394','Red Panda','cute-animals-red-panda',8,297,2999,'panda forest owl birds flowers fish butterfly','Choose a red panda with flowers, an owl with a snail or a clownfish.'),
  kit('60486','EV Supercar','ev-supercar', 'vehicle',5,109,999,'cars racing vehicles speed driver','Build the car and driver together and open the rear hatch.','The battery pack is pretend. Do not expect a powered or remote-controlled car.',['together','moving parts']),
  kit('60512','Mountain Bike Adventure Van','mountain-bike-adventure-van','vehicle',7,260,1999,'vehicles cars bikes biking cycling van outdoors adventure camping','A sliding door, folding rack, two riders and two mountain bikes.','One playset. The van and bikes can be displayed together.',['together','moving parts']),
  kit('10344','Lucky Bamboo','lucky-bamboo','botanical',18,325,2999,'plants gardening green nature bamboo decor flowers','Three stems in a pot with pebbles and a plinth.','Allow over 11 inches of vertical display space.',['together','display']),
  kit('10343','Mini Orchid','mini-orchid','botanical',18,274,2999,'plants gardening nature flowers orchid decor','Five peach blooms plus buds in one pot.','Backordered when checked. Listed ship-by Jan 3, 2027, with no guaranteed arrival date.',['display'],'2027-01-03'),
  ...devices.map(d => ({maxAge: null, pieces: null, shipsBy: null, ...d, sources:[link(d.brand+' US listing',d.url),...d.sources]}))
];
