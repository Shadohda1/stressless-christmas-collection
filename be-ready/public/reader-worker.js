// One worker per image. The caller terminates it on success, cancel or timeout.
// No file, path, URL or user-supplied string is passed to the resource loader.
importScripts('./reader-core.js')
async function asset(path) {
  const response=await fetch(path,{credentials:'omit',redirect:'error',mode:'same-origin'})
  if (!response.ok) throw Error()
  return new Uint8Array(await response.arrayBuffer())
}
onmessage=async ({data:{pixels,width,height}})=>{
  try {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width<=0 || height<=0 ||
        width>4096 || height>4096 || width*height>4000000 || !(pixels instanceof Uint8Array) ||
        pixels.length!==width*height) throw Error()
    const [wasmBinary,english]=await Promise.all([asset('./reader-core.wasm'),asset('./eng.traineddata')])
    const core=await TesseractCore({wasmBinary,print:()=>{},printErr:()=>{}})
    core.FS.writeFile('/eng.traineddata',english)
    const api=new core.TessBaseAPI()
    if (api.Init(null,'eng',1)!==0) throw Error()
    const addr=core._malloc(pixels.length)
    if (!addr) throw Error()
    core.HEAPU8.set(pixels,addr)
    api.SetImage(addr,width,height,1,width)
    api.SetPageSegMode(6) // single block, including short lines in email
    const text=api.GetUTF8Text()
    const confidence=api.MeanTextConf()
    api.End()
    core.destroy(api)
    core._free(addr)
    postMessage({text,confidence})
  } catch {
    postMessage({failed:true})
  }
}
