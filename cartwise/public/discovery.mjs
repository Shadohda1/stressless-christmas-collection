import {parseAmount,money} from './logic.mjs'
import {esc} from './views.mjs'

const topics={birds:'Bird watching',garden:'Indoor gardening',bikes:'Mountain biking',space:'Astronomy',ocean:'Marine life',cars:'Electric cars'}
export function discover(show,room) {
  show('Explore digital books',`
    <p class="eyebrow">Apple Books · US store</p>
    <p>Check another gift idea against the <strong>${money(room)}</strong> left in your current plan. This search leaves the list unchanged.</p>
    <form id="bookForm" data-form="books">
      <div class="pair"><label>Topic<select name="subject">${Object.entries(topics).map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')}</select></label>
      <label>Price limit ($)<input name="limit" type="number" step=".01" min="0" max="99999.99" required value="${(room/100).toFixed(2)}"></label></div>
      <p class="muted">Searching shares the selected topic and your network address with Apple. Your names, plan and budget stay here.</p>
      <button class="solid">Search Apple Books</button>
    </form>
    <section id="bookHits" role="status" aria-live="polite"></section>
    <p class="note">Digital editions only. Check age suitability, device support, gifting eligibility, tax and the current price at the store. These ideas have not been vetted for a recipient.</p>`)
  const form=document.querySelector('#bookForm')
  const zone=document.querySelector('#bookHits')
  const submit=form.querySelector('button')
  let request=null
  function cancel() {
    request?.abort()
    request=null
    submit.disabled=false
    zone.replaceChildren()
  }
  form.closest('dialog').addEventListener('close',cancel,{once:true})
  form.addEventListener('input',cancel)
  form.addEventListener('submit',async e=>{
    e.preventDefault()
    e.stopPropagation()
    cancel()
    const cap=parseAmount(form.elements.limit.value)
    if(cap===null) {zone.textContent='Use a dollar amount with up to two decimal places.';return}
    const controller=new AbortController()
    request=controller
    const timer=setTimeout(()=>controller.abort(),8500)
    submit.disabled=true
    zone.textContent='Checking US listings…'
    try {
      const response=await fetch('/api/books/'+form.elements.subject.value,{
        method:'POST',headers:{'X-CartWise-Lookup':'books'},credentials:'omit',
        signal:controller.signal,cache:'no-store',redirect:'error'
      })
      if(request!==controller) return
      if(response.status===429){zone.textContent='Please wait four seconds between searches, then try again.';return}
      if(!response.ok) throw Error()
      const {books,checkedAt}=await response.json()
      if(request!==controller) return
      if(!Array.isArray(books)||books.length>40||!Number.isSafeInteger(checkedAt)||Math.abs(Date.now()-checkedAt)>60000) throw Error()
      const valid=b=>b && Number.isSafeInteger(b.id) && b.id>0 &&
        Number.isSafeInteger(b.cents) && b.cents>=0 && b.cents<=9999999 &&
        [b.title,b.author].every(v=>typeof v==='string' && v.trim() && v.length<=200)
      if(!books.every(valid)||new Set(books.map(b=>b.id)).size!==books.length) throw Error()
      const fits=books.filter(b=>b.cents<=cap).slice(0,5)
      const stamp=new Date(checkedAt).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
      zone.innerHTML='<p class="muted">Apple Books US · Checked '+esc(stamp)+'</p>'+(fits.length?fits.map(b=>`
        <article class="bookHit">
          <a rel="noopener noreferrer" href="https://books.apple.com/us/book/id${b.id}">${esc(b.title)}</a>
          <strong>${money(b.cents)}</strong><small>${esc(b.author)}</small>
          <small class="${b.cents>room?'overage':'fit'}">${b.cents>room?money(b.cents-room)+' over plan':money(room-b.cents)+' left if added'}</small>
        </article>`).join(''):'<p>No verified price within this limit in the returned sample. Try another topic or hold off.</p>')
    } catch {
      if(request===controller) zone.textContent='Apple Books is unavailable. Your plan is unchanged. Check your connection and try again.'
    } finally {
      clearTimeout(timer)
      if(request===controller){submit.disabled=false;request=null}
    }
  })
}
