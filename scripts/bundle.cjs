const fs=require('node:fs'),path=require('node:path')
const esbuild=require('esbuild')
const out=process.argv[2]||'.build/web'
fs.mkdirSync(path.join(out,'photos'),{recursive:true})
fs.mkdirSync('content/photos',{recursive:true})
const ids=fs.readdirSync('content/photos').filter(f=>/^[\w-]+\.jpg$/.test(f)).map(f=>f.slice(0,-4))
fs.writeFileSync('src/local-photos.json',JSON.stringify(ids))
for(const id of ids)fs.copyFileSync('content/photos/'+id+'.jpg',path.join(out,'photos',id+'.jpg'))
fs.copyFileSync('src/index.html',path.join(out,'index.html'))
const links=Object.values(require('../content/knowledge.json')).map(f=>f.url).filter(Boolean)
fs.writeFileSync(path.join(out,'sources.json'),JSON.stringify([...new Set(links)]))
esbuild.buildSync({entryPoints:['src/main.tsx'],bundle:true,platform:'browser',target:['safari16.4'],jsx:'automatic',minify:true,
  legalComments:'eof',outdir:out,assetNames:'fonts/[name]',loader:{'.woff2':'file','.woff':'file'}})
for (const lib of ['@fontsource/cormorant-garamond','@fontsource/inter','react','lunar-javascript','react-dom','lucide-react']){
 const f=path.resolve('node_modules',lib,'LICENSE')
 if(fs.existsSync(f))fs.copyFileSync(f,path.join(out,lib.split('/').pop()+'.LICENSE'))
}
console.log('Included',ids.length,'offline photos')
