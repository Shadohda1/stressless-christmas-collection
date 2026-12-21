import {screenshotSize, normalizeScan} from './scan-size.mjs'

const badImage='Select a PNG or JPEG screenshot. Crop to the details of one commitment.'
const unavailable='The local reader is unavailable. Try reopening while connected, paste the text or plan it yourself.'

// Inspect encoded dimensions before asking the browser to allocate a bitmap.
export function imageSize(bytes) {
  const b=new DataView(bytes)
  if (b.byteLength>=24 && b.getUint32(0)===0x89504e47 && b.getUint32(4)===0x0d0a1a0a &&
      b.getUint32(8)===13 && b.getUint32(12)===0x49484452)
    return {width:b.getUint32(16),height:b.getUint32(20)}
  if (b.byteLength>=4 && b.getUint16(0)===0xffd8) {
    let i=2
    while (i+9<b.byteLength && b.getUint8(i)===255) {
      if (b.getUint8(i+1)===255) { i++; continue }
      const tag=b.getUint8(i+1), n=b.getUint16(i+2)
      if (tag===0xda || tag===0xd9 || n<2 || i+2+n>b.byteLength) break
      if ([0xc0,0xc1,0xc2].includes(tag) && n>=8)
        return {width:b.getUint16(i+7),height:b.getUint16(i+5)}
      i+=2+n
    }
  }
  throw Error(badImage)
}

async function prepare(file,signal) {
  if (!file.size || file.size>10*1024*1024) throw Error('Choose a nonempty image up to 10 MB.')
  const dimensions=imageSize(await file.arrayBuffer())
  screenshotSize(dimensions.width,dimensions.height)
  signal.throwIfAborted()
  const image=await createImageBitmap(file).catch(()=>{throw Error(badImage)})
  try {
    signal.throwIfAborted()
    const {width,height}=screenshotSize(image.width,image.height)
    const canvas=document.createElement('canvas')
    canvas.width=width
    canvas.height=height
    const ctx=canvas.getContext('2d',{alpha:false})
    ctx.fillStyle='white'
    ctx.fillRect(0,0,width,height)
    ctx.drawImage(image,0,0,width,height)
    const rgba=ctx.getImageData(0,0,width,height).data
    canvas.width=0
    const pixels=new Uint8Array(width*height)
    let sum=0
    for (let i=0,j=0;i<rgba.length;i+=4,j++) {
      pixels[j]=(77*rgba[i]+150*rgba[i+1]+29*rgba[i+2])>>8
      sum+=pixels[j]
    }
    // Invert dark-mode email screenshots so dark letters sit on a light field.
    if (sum/pixels.length<120) for (let j=0;j<pixels.length;j++) pixels[j]=255-pixels[j]
    return {width,height,pixels}
  } finally {image.close()}
}

export async function readScreenshot(file, signal) {
  if (!window.Worker || !window.WebAssembly || !window.createImageBitmap) throw Error(unavailable)
  const data=await prepare(file,signal)
  signal.throwIfAborted()
  let worker
  try { worker=new Worker('./reader-worker.js') } catch { throw Error(unavailable) }
  let timer,cancel
  try {
    const result=await new Promise((resolve,reject)=>{
      cancel=()=>reject(Error('Reading stopped.'))
      signal.addEventListener('abort',cancel,{once:true})
      timer=setTimeout(()=>reject(Error('Reading took too long. Try a smaller crop or paste the text.')),45000)
      worker.onerror=e=>{e.preventDefault(); reject(Error(unavailable))}
      worker.onmessage=({data})=>data.failed ? reject(Error(unavailable)) : resolve(data)
      worker.postMessage(data,[data.pixels.buffer])
    })
    const text=normalizeScan(result.text)
    if (!/[a-z]{3}/i.test(text)) throw Error('No clear English text found. Try a closer crop or paste the email.')
    return {text,uncertain:result.confidence<80}
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort',cancel)
    worker.terminate()
  }
}

// Own one intake view. A late worker response must never replace newer edits.
export function setupReader(form,limit,isFrozen) {
  const find=selector=>form.querySelector(selector)
  const source=find('#source'), input=find('#photo'), status=find('#scanStatus')
  const clear=find('#cancelScan'), error=find('#intakeError'), zone=find('#readPhoto')
  let running
  function busy(value) {
    form.setAttribute('aria-busy',String(value))
    for (const item of form.querySelectorAll('button,input')) {
      if (item!==clear && !isFrozen()) item.disabled=value
    }
    clear.hidden=!value
  }
  async function read(file) {
    if (running || !file || isFrozen()) return
    const controller=new AbortController()
    running=controller
    error.replaceChildren()
    status.textContent='Reading on this device…'
    busy(true)
    try {
      const result=await readScreenshot(file,controller.signal)
      if (controller.signal.aborted || !form.isConnected || isFrozen()) return
      const next=source.value+(source.value.trim()?'\n':'')+result.text
      if (next.length>limit) throw Error('That would exceed 50,000 characters. Crop the image or shorten the text.')
      source.value=next
      source.dataset.scanned='true'
      status.textContent=(result.uncertain?'Some text may be unclear. ':'Screenshot read. ')+
        'Check the text below, especially times and restrictions. Remove unrelated details before saving.'
      source.focus()
    } catch (e) {
      if (controller.signal.aborted || !form.isConnected || isFrozen()) return
      status.textContent=''
      const warning=document.createElement('p')
      warning.className='warning'
      warning.textContent=(e.name==='Error'?e.message:'Could not read this image.')+' You can still paste the text.'
      error.replaceChildren(warning)
    } finally {
      if (running===controller) {running=null;busy(false)}
    }
  }
  zone.onclick=()=>input.click()
  input.onchange=()=>{
    const file=input.files[0]
    input.value=''
    read(file)
  }
  form.addEventListener('paste',event=>{
    const file=event.clipboardData?.files[0]
    if (file?.type.startsWith('image/')) {event.preventDefault();read(file)}
  })
  form.addEventListener('dragover',event=>{
    if (event.dataTransfer.types.includes('Files')) event.preventDefault()
  })
  form.addEventListener('drop',event=>{
    if (event.dataTransfer.files.length) {
      event.preventDefault()
      read(event.dataTransfer.files[0])
    }
  })
  function stop() {
    if (!running) return
    running.abort()
    running=null
    busy(false)
    status.textContent='Reading stopped. Your text is unchanged.'
  }
  clear.onclick=()=>{stop();zone.focus()}
  return {stop}
}
