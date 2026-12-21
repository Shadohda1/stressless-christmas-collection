// Positions align with the ornaments in the transparent 1000 × 520 scene.
const bulbs=[
  [411,380],[477,406],[564,396],[619,383],[404,319],[458,339],[542,326],[613,333],
  [446,266],[524,276],[584,261],[440,203],[505,227],[561,198],[486,166],[548,150]
]
const reflections=[[341,398],[539,413],[497,353],[447,291],[403,224],[299,302],[205,381],[699,331],[791,379]]
const flurries=[[84,328,12],[135,208,20],[209,139,11],[266,219,16],[343,93,14],[637,108,11],
  [723,189,22],[810,120,12],[838,260,15],[928,321,10],[44,146,7],[955,181,9]]
function gleam(x,y,size,kind,i) {
  return `<g transform="translate(${x} ${y}) scale(${size/40})">
    <g class="${kind} phase${i%5}"><circle r="78" fill="url(#treeGlow)"/>
    <path d="M0-47Q4-4 33 0Q4 4 0 47Q-4 4-33 0Q-4-4 0-47" fill="#fff8cf"/></g></g>`
}
export const winterScene=`<div class="winterDecor">
  <div class="winterScene" aria-hidden="true">
    <img width="900" height="468" src="./evergreen.png" alt="" draggable="false">
    <svg viewBox="0 0 1000 520" focusable="false">
      <defs>
        <radialGradient id="treeGlow">
          <stop stop-color="#fff9bb"/>
          <stop offset=".23" stop-color="#ffde6a" stop-opacity=".84"/>
          <stop offset=".52" stop-color="#ffac30" stop-opacity=".39"/>
          <stop offset="1" stop-color="#ffab21" stop-opacity="0"/>
        </radialGradient>
      </defs>
      ${bulbs.map(([x,y],i)=>gleam(x,y,25,'firelight',i*3)).join('')}
      ${reflections.map(([x,y],i)=>gleam(x,y,26,'reflection',i*2)).join('')}
      ${gleam(500,53,51,'starshine',0)}
      ${flurries.map(([x,y,r],i)=>`<g transform="translate(${x} ${y})">
        <g class="snowlight phase${i%5}"><circle r="${r*2.4}" fill="url(#treeGlow)" opacity=".32"/>
        ${i%3===0?`<circle r="${r*.37}" fill="currentColor"/>`:
          `<path transform="scale(${r/20})" fill="currentColor" d="M0-30Q4-4 22 0Q4 4 0 30Q-4 4-22 0Q-4-4 0-30"/>`}</g></g>`).join('')}
    </svg>
  </div>
  <button type="button" class="treeSwitch" data-action="treeLights" aria-label="Pause tree lights" title="Pause tree lights">
    <svg viewBox="0 0 20 20" aria-hidden="true" width="15" height="15" fill="currentColor">
      <path class="pauseSign" d="M5 4h3v12H5zm7 0h3v12h-3z"/><path class="playSign" d="M6 3l11 7-11 7z"/>
    </svg>
  </button>
</div>`
