import {useRef} from 'react'
import {ArrowUpRight, ChevronRight, Lightbulb, X} from 'lucide-react'
import facts from '../content/knowledge.json'
import './daily-fact.css'

type Fact = {topic: string; title: string; detail: string; source: string; url?: string}

export function DailyFact({date}: {date: string}) {
  const dialog = useRef<HTMLDialogElement>(null)
  // Month and day are local calendar values, including a dedicated leap day.
  const fact: Fact = facts[date.slice(5) as keyof typeof facts]
  if (!fact) return null
  const [, month, day] = date.split('-')
  return <>
    <button className="daily-fact" aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}>
      <span className="fact-label"><Lightbulb size={14} aria-hidden="true"/>每日一知</span>
      <span className="fact-line">{fact.title}</span>
      <ChevronRight size={14} aria-hidden="true"/>
    </button>
    <dialog className="fact-reader" aria-labelledby="fact-title" aria-describedby="fact-detail"
      ref={dialog} onKeyDown={e=>e.stopPropagation()}
      onClick={e=>{if (e.target===e.currentTarget) dialog.current?.close()}}>
      <article>
        <header>
          <span className="fact-label"><Lightbulb size={16} aria-hidden="true"/>每日一知</span>
          <span>{fact.topic} · {Number(month)}月{Number(day)}日</span>
          <button type="button" className="icon-btn" aria-label="关闭每日一知" onClick={()=>dialog.current?.close()}><X size={17}/></button>
        </header>
        <h2 id="fact-title">{fact.title}</h2>
        <p id="fact-detail">{fact.detail}</p>
        <footer>{fact.url
          ? <a href={fact.url} target="_blank" rel="noopener noreferrer" title="在浏览器中查看原文">{fact.source}<ArrowUpRight size={14} aria-hidden="true"/></a>
          : fact.source}
        </footer>
      </article>
    </dialog>
  </>
}
