// A portable snapshot contains only the reviewed arrival fields.
// The app retains the original, preparation details and packing checklist.
const fields = [
  ['title','Title',true], ['appointment','Appointment',true],
  ['checkIn','Check-in',true], ['zone','Zone',true], ['place','Place',true],
  ['room','Room'], ['entrance','Entrance'], ['parking','Parking'],
  ['instructions','Instructions']
]
const unsafe = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/
export function pocketText(values) {
  if (!values || typeof values !== 'object') throw new TypeError('Missing card')
  const lines = ['Be Ready / Arrival Card','']
  for (const [key,label,required] of fields) {
    const raw = Object.hasOwn(values,key) ? values[key] : ''
    if (typeof raw !== 'string' || unsafe.test(raw)) throw new TypeError('Invalid '+label)
    const text = raw.replace(/\r\n?/g,'\n').trim()
    if (required && !text) throw new TypeError('Missing '+label)
    if (text) lines.push(label+':',...text.split('\n').map(line=>'  '+line),'')
  }
  lines.push('Saved copy. Recheck the invitation, restrictions and packing list before leaving.')
  return lines.join('\n')
}
