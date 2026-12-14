// Only the local app has the native calendar bridge. Plain file previews use their own storage.
const host=window as any
const key='my-calendar-v1'
let data:Record<string,any>
export function initStorage(){
  const native=host.webkit?.messageHandlers?.journal
  if(native && !host.localSeed) throw Error('未载入本地日历')
  const raw=host.localSeed ? new TextDecoder().decode(Uint8Array.from(atob(host.localSeed), c=>c.charCodeAt(0))) : localStorage.getItem(key)
  data=raw ? JSON.parse(raw) : {version:1,events:[],favorites:[]}
  host.localSnapshot=()=>JSON.stringify(data)
}
export const storage={
  async get(k:string){return data[k]},
  async list(prefix:string){return Object.keys(data).filter(k=>k.startsWith(prefix))},
  async set(k:string,v:any){
    const previous = data[k]
    data[k]=v
    const raw=JSON.stringify(data)
    const native=host.webkit?.messageHandlers?.journal
    try {
      if(native) await native.postMessage(raw)
      else localStorage.setItem(key,raw)
    } catch(err) {
      // The thought editor keeps its draft open for retry. A later snapshot
      // must not silently commit a failed edit or deletion.
      if(k==='thoughts' && data[k]===v) data[k]=previous
      if(k==='favorites'||k==='events') window.alert('修改尚未写入磁盘，请检查存储空间后再次保存。')
      throw err
    }
  }
}
