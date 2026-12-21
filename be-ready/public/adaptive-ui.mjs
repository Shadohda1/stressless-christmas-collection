import {
  estimateSources, travelInfo, compareTravel, confirmTravel, unavailable, prepOutlook, missingDetails, questionDraft
} from './adaptive.mjs'
import {schedule} from './planner.mjs'

// The host supplies the shared dialog and storage boundary. Only a confirmed
// change replaces a saved plan. All comparisons and messages stay in the view.
export function adaptiveUI({$,esc,day,time,dialog,button,note,icon,warnings,commit}) {
  let proposal=null
  function dateTime(p,epoch) {
    return day(epoch,p.zone)+' · '+time(epoch,p.zone,true)
  }
  function clock(p,epoch) {
    const date=day(epoch,p.zone)
    return (date===day(schedule(p).start,p.zone)?'':date+' ')+time(epoch,p.zone,true)
  }
  function estimateSummary(p) {
    const now=Date.now()
    const {source,current,at,failed,aged,rescheduled}=travelInfo(p,now)
    const status=[
      failed && 'You reported no update on '+dateTime(p,failed)+'. Keeping '+current+' min.',
      rescheduled && 'Timing or destination changed. Recheck this estimate.',
      (at===null || at>now) && 'No reliable check time. Check again before leaving.',
      aged && 'Estimate is at least 15 min old. Check again before leaving.'
    ].filter(Boolean).join(' ')
    return `<strong>${current} min travel${p.duration.coffee?' + '+p.duration.coffee+' min coffee stop':''}</strong>
      <small>${esc(estimateSources[source])}${at?' · '+dateTime(p,at):''}</small>
      ${status?`<small class="attention">${esc(status)}</small>`:''}`
  }
  function travelStrip(p) {
    return `<div class="travel-strip">
      <div id="travelStatus">${estimateSummary(p)}</div>
      ${button('travel',icon('sliders')+'Update travel','secondary')}
    </div>`
  }
  function travelDialog(p) {
    proposal=null
    const demo=p.source.startsWith('Fictional example ·')
    const info=travelInfo(p,Date.now())
    dialog('Check your travel time',`
      <div id="travelDialog">
        <div id="lastTravel">${estimateSummary(p)}</div>
        ${demo?`<section class="simulation">
          <h3>Morning rush</h3>
          <p class="eyebrow">Controlled simulation</p>
          <p class="small">Assume 30 min right now. For your planned departure, try the morning forecast and then the updated forecast.</p>
          <div class="actions">
            ${button('morning','Morning · 40 min',info.source==='morning'?'secondary':'primary')}
            ${button('updated','Updated · 55 min',info.source==='morning'?'primary':'secondary')}
          </div>
        </section>`:''}
        <div id="travelResult" tabindex="-1" aria-live="polite"></div>
        <form id="travelForm">
          <h3>Enter an estimate</h3>
          <p class="small">Use a value for your planned departure.${p.duration.coffee?' The '+p.duration.coffee+' min coffee stop is included separately.':''} No live traffic connection. Estimates are marked for review after 15 min.</p>
          <div class="estimate-fields">
            <label>Source<select id="travelSource">
              ${['manual','route','transit'].map(k=>`<option value="${k}">${estimateSources[k]}</option>`).join('')}
            </select></label>
            <label>Travel time<span class="unit"><input id="travelMinutes" type="number" required min="0" max="1440" inputmode="numeric" value="${p.duration.travel}"><span>min</span></span></label>
          </div>
          <div class="actions">
            <button class="primary" type="submit" data-action="compare-travel">Compare times</button>
            ${button('unavailable','Estimate unavailable')}
          </div>
        </form>
      </div>`)
    $('#popup').scrollTop=0
  }
  function clearProposal() {
    proposal=null
    $('#travelResult').replaceChildren()
  }
  function compare(p,source) {
    clearProposal()
    const result=$('#travelResult')
    try {
      const value=$('#travelMinutes').valueAsNumber
      const next=compareTravel(p,source,value,Date.now())
      proposal=next
      const {before,after,simulation,difference,travel}=next
      const earlier=difference>0
      const risk=difference-p.duration.early
      const heading=difference===0?'Keep your current times':Math.abs(difference)+' min '+(earlier?'earlier':'later')
      const when=key=>[clock(p,before[key]),clock(p,after[key])]
      const rows=[
        ['Travel',p.duration.travel+' min',travel+' min'],['Wake up',...when('wake')],['Start prep',...when('preparation')],
        ['Be ready',...when('ready')],['Leave',...when('depart')],['Arrive',...when('arrival')],['Check in by',...when('deadline')]
      ]
      const changed={...p,duration:{...p.duration,travel}}
      result.innerHTML=`
        <h3>${heading}</h3>
        <p class="small">${estimateSources[source]} · ${dateTime(p,next.at)}</p>
        ${simulation?`<p class="small">Simulated peak from ${clock(p,simulation.from)} to ${clock(p,simulation.to)}. Outside that window, allow 30 min.</p>`:''}
        <table aria-label="Schedule comparison">
          <thead><tr><th scope="col">Step</th><th scope="col">Current</th><th scope="col">Proposed</th></tr></thead>
          <tbody>${rows.map(([label,a,b])=>`<tr><th scope="row">${label}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody>
        </table>
        ${risk>0?note('Keeping the current departure would put you at the desk '+risk+' min past the deadline.'):''}
        ${warnings(changed,after)}
        <p class="small">${difference===0?'Only the estimate record will change.':'Confirm to update this plan and its in-page reminders. Change your own alarms and replace earlier calendar imports separately.'}</p>
        <div class="actions">
          ${button('apply-travel',difference===0?'Confirm estimate':'Confirm new times','primary')}
          ${button('keep-travel','Keep current plan')}
        </div>`
    } catch(error) {result.innerHTML=note(error.message)}
    result.focus({preventScroll:true})
    result.scrollIntoView({block:'nearest'})
  }

  function missing(p) {
    const gaps=missingDetails(p)
    return gaps.length ? `<p id="unresolved"><strong>Still to confirm</strong><br>${gaps.map(([,label])=>label).join(' · ')}</p>` : ''
  }
  function rehearsalStrip(p) {
    const n=missingDetails(p).length
    return `<div class="preflight">
      ${button('rehearse',icon('pin')+'Rehearse arrival')}
      <span class="small">${n?n+' details to check':'All arrival fields filled'}</span>
    </div>`
  }
  function rehearsal(p) {
    const t=schedule(p)
    const gaps=missingDetails(p)
    const steps=[
      [t.arrival,'Arrive',p.place],
      [t.parked,'Go inside',[p.entrance,p.room].filter(Boolean).join(' · ')],
      [t.deadline,'Check in by',p.instructions]
    ]
    if (p.duration.park || p.parking) steps.splice(1,0,[t.arrival,'Park',p.parking])
    dialog('Rehearse your arrival',`
      <div id="rehearsal">
        <p class="small">Picture the last steps of the trip. Confirm any details that matter for this visit.</p>
        <ol>${steps.map(([at,name,info])=>`<li><small>${clock(p,at)}</small><strong>${name}</strong><p>${esc(info||'Check with your host')}</p></li>`).join('')}</ol>
        ${missing(p)}
        ${gaps.length?`
          <label>One message for your host<textarea id="questions" rows="6" spellcheck="false">${esc(questionDraft(p))}</textarea></label>
          <p class="small">Keep the questions you need. This draft stays here and is never sent.</p>
          <div class="actions">
            ${button('copy-questions', 'Copy questions','secondary')}
            <span role="status" id="questionsStatus"></span>
          </div>`:'<p class="small">All arrival fields are filled. Check them against your plans.</p>'}
        ${button('fill-gaps','Edit details '+icon('arrow'),'primary wide')}
      </div>`)
    $('#popup').scrollTop=0
  }

  function remainingPrep(p) {
    return `<details class="prep-control">
      <summary>Can I finish in time?</summary>
      <p class="small">Enter how much preparation is left. Count the tasks you must finish first. Optional time can be deferred.</p>
      <div class="pair">
        <label>Essential<span class="unit"><input id="essential" type="number" min="0" max="1440" value="${Math.min(1440,p.duration.routine+p.duration.prep)}" inputmode="numeric"><span>min</span></span></label>
        <label>Optional<span class="unit"><input id="optional" type="number" min="0" max="1440" value="0" inputmode="numeric"><span>min</span></span></label>
      </div>
      <div id="prepLeft" aria-live="polite"></div>
      <p class="small">${p.noTravel?'This counts preparation time only.':'This check uses your saved travel and walking times.'} It leaves your plan unchanged.</p>
    </details>`
  }
  function refresh(p) {
    if (!p || !$('#prepLeft')) return
    const status=estimateSummary(p)
    for (const id of ['#travelStatus','#lastTravel']) {
      const el=$(id)
      if (el && el.innerHTML!==status) el.innerHTML=status
    }
    const region=$('#prepLeft')
    let body
    try {
      const r=prepOutlook(p,$('#essential').valueAsNumber,$('#optional').valueAsNumber,Date.now())
      if (p.noTravel) {
        const result=r.marginCore<0 ? 'Essential tasks run '+(-r.marginCore)+' min past your deadline.' :
          r.marginAll<0 ? 'Defer '+(-r.marginAll)+' min of optional tasks to meet your deadline.' :
          'Everything fits with '+r.marginAll+' min to spare.'
        region.innerHTML=`<div class="impact ${r.marginCore<0?'late':''}"><p>${r.rehearsal?'Practice from wake-up':'Starting now'} · ${clock(p,r.from)}</p><strong>${result}</strong>
          <p>With all tasks · Ready by ${clock(p,r.from+(r.essential+r.optional)*60000)}</p>
          <p>Essentials only · Ready by ${clock(p,r.from+r.essential*60000)}</p></div>`
        return
      }
      const lead=r.available<0 ? 'Departure passed '+(-r.available)+' min ago' : r.available+' min until departure'
      const advice = r.marginCore<0 ? 'Essentials alone would put you '+(-r.marginCore)+' min past the check-in deadline. Contact your host when safe.' :
        r.shortage>0 ? 'Prioritize essentials. You can still reach check-in with '+r.marginCore+' min to spare.' :
        r.defer ? 'Defer '+r.defer+' optional min to keep your planned departure.' :
        'Both groups fit. You have '+(r.available-r.essential-r.optional)+' min to spare before leaving.'
      body=`<div class="impact ${r.marginCore<0?'late':''}">
        <p>${r.rehearsal?'Practice from wake-up':'Starting now'} · ${clock(p,r.from)}</p>
        <strong>${lead}</strong>
        <p>${advice}</p>
        <p>Everything · Leave ${clock(p,r.leaveAll)} · At desk ${clock(p,r.deskAll)}</p>
        <p>Essentials only · Leave ${clock(p,r.leaveCore)} · At desk ${clock(p,r.deskCore)}</p>
      </div>`
    } catch(error) { body=note(error.message) }
    if (region.innerHTML!==body) region.innerHTML=body
  }
  function handle(action,p) {
    switch (action) {
      case 'travel': travelDialog(p); break
      case 'morning':
      case 'updated': compare(p,action); break
      case 'unavailable':
        clearProposal()
        commit(unavailable(p,Date.now()),false)
        $('#travelResult').innerHTML=note('No new estimate. Your travel time, wake-up and departure are unchanged.')
        break
      case 'apply-travel':
        try {
          const revised=confirmTravel(p,proposal,Date.now())
          proposal=null
          commit(revised,true)
        } catch(error) {
          clearProposal()
          $('#travelResult').innerHTML=note(error.message)
        }
        break
      case 'rehearse': rehearsal(p); break
      case 'copy-questions': {
        const text=$('#questions')
        const status=$('#questionsStatus')
        const select=()=>{text.select();status.textContent='Selected. Use Copy on your device.'}
        if (!navigator.clipboard?.writeText) select()
        else navigator.clipboard.writeText(text.value).then(()=>{status.textContent='Copied'},select)
        break
      }
    }
  }
  return {travelStrip,rehearsalStrip,remainingPrep,refresh,missing,handle,compare,clearProposal}
}
