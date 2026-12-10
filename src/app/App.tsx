import { Activity, ArrowLeft, ArrowUpRight, Clock3, Disc3, ExternalLink, Flame, Layers3, Music2, Radio, Sparkles, Users, Video } from "lucide-react";
import { useMemo, useState } from "react";
import { ImportPanel } from "../components/ImportPanel";
import type { ArtistProfile, ArtistTrack, ImportSummary, MusicEvent, MusicAnalysis, RecentTrack, TrackPair } from "../types/analysis";

type Range = "all" | "90d" | "30d" | "7d";
type Page = "overview" | "artists" | "patterns" | "playlists" | "data";

const formatNumber = (value: number) => new Intl.NumberFormat().format(value);
const short = (value: number) => new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 }).format(value);
const dateLabel = (value: string) => new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const gapLabel = (ms: number) => {
  const hours = ms / 3_600_000;
  if (hours < 48) return `${hours.toFixed(1)} hours`;
  const days = hours / 24;
  if (days < 45) return `${days.toFixed(1)} days`;
  const months = days / 30.4375;
  if (months < 24) return `${months.toFixed(1)} months`;
  return `${(days / 365.2425).toFixed(1)} years`;
};
const trackHref = (item: RecentTrack | ArtistTrack) => item.url ?? (item.videoId ? `https://music.youtube.com/watch?v=${encodeURIComponent(item.videoId)}` : null);

function Metric({ label, value, detail, icon: Icon }: { label: string; value: string; detail: string; icon: typeof Music2 }) {
  return <article className="metric"><div className="metric-label"><span>{label}</span><Icon size={15}/></div><strong>{value}</strong><small>{detail}</small></article>;
}

function SectionTitle({ index, eyebrow, title, detail }: { index: string; eyebrow: string; title: string; detail?: string }) {
  return <div className="section-title"><div className="card-kicker">{index} / {eyebrow}</div><h3>{title}</h3>{detail && <p>{detail}</p>}</div>;
}

function BarChart({ values, labels, color = "gold", height = 260 }: { values: readonly number[]; labels: readonly string[]; color?: "gold" | "blue"; height?: number }) {
  const [mode,setMode]=useState<"line"|"bars">("line");
  const [hover,setHover]=useState<number|null>(null);
  const width=900,left=58,right=22,top=22,bottom=42,plotW=width-left-right,plotH=height-top-bottom;
  const max=Math.max(1,...values),step=plotW/Math.max(1,values.length),x=(i:number)=>left+step*(i+.5),y=(v:number)=>top+plotH-(v/max)*plotH;
  const points=values.map((v,i)=>`${x(i)},${y(v)}`).join(" ");
  return <div className="market-chart"><div className="chart-toolbar"><div className="chart-tool-group"><span>STYLE</span><button type="button" className={mode==="line"?"selected":""} onClick={()=>setMode("line")}>Line</button><button type="button" className={mode==="bars"?"selected":""} onClick={()=>setMode("bars")}>Bars</button></div><span className="chart-live-value">{hover===null?"MOVE CROSSHAIR":`${labels[hover]} · ${formatNumber(values[hover]??0)} events`}</span></div>
    <div className="chart-frame"><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Interactive time series chart" onPointerLeave={()=>setHover(null)}>
      {[0,.25,.5,.75,1].map(t=><g key={t}><line x1={left} x2={width-right} y1={top+plotH*(1-t)} y2={top+plotH*(1-t)} className="chart-grid"/><text x={left-12} y={top+plotH*(1-t)+4} textAnchor="end" className="chart-axis">{formatNumber(Math.round(max*t))}</text></g>)}
      {mode==="bars"?values.map((v,i)=><rect key={i} x={left+i*step+step*.22} y={y(v)} width={Math.max(2,step*.56)} height={Math.max(0,top+plotH-y(v))} className={color==="gold"?"chart-bar-gold":"chart-bar-blue"} onPointerEnter={()=>setHover(i)} onPointerMove={()=>setHover(i)}/>):<><polyline points={points} fill="none" stroke={color==="gold"?"#e8bd67":"#53b6e8"} strokeWidth="2.5" strokeLinejoin="round"/>{values.map((v,i)=><circle key={i} cx={x(i)} cy={y(v)} r={hover===i?6:3} fill="#0b111c" stroke={color==="gold"?"#f3c66e":"#67c9f5"} strokeWidth="2" onPointerEnter={()=>setHover(i)} onPointerMove={()=>setHover(i)}/>)}</>}
      {hover!==null&&<g pointerEvents="none"><line x1={x(hover)} x2={x(hover)} y1={top} y2={top+plotH} stroke="#dce6f4" strokeDasharray="4 4"/><rect x={Math.min(width-right-92,Math.max(left,x(hover)-44))} y={Math.max(2,y(values[hover]??0)-31)} width="88" height="23" rx="3" fill="#e8bd67"/><text x={x(hover)} y={Math.max(17,y(values[hover]??0)-16)} textAnchor="middle" fill="#15120b" fontSize="11" fontWeight="700">{formatNumber(values[hover]??0)}</text></g>}
      {labels.map((label,i)=>(values.length<=12||i%Math.ceil(values.length/12)===0)&&<text key={i} x={x(i)} y={height-13} textAnchor="middle" className="chart-axis">{label}</text>)}
    </svg></div><div className="chart-footer"><span>{labels[0]??"—"}</span><span>Recorded events · local device time</span><span>{labels[labels.length-1]??"—"}</span></div></div>;
}
function Heatmap({ values }: { values: readonly (readonly number[])[] }) {
  const max = Math.max(1, ...values.flat());
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return <div className="heatmap-wrap"><div className="heatmap-hours"><span>DAY / HOUR</span>{Array.from({ length: 24 }, (_, i) => <span key={i}>{i % 3 === 0 ? String(i).padStart(2, "0") : ""}</span>)}</div>
    {values.map((row, day) => <div className="heatmap-row" key={days[day]}><span className="heatmap-day">{days[day]}</span>{row.map((count, hour) => <span key={hour} className="heat-cell" title={`${days[day]} ${String(hour).padStart(2,"0")}:00 · ${count} events`} style={{ opacity: count ? .18 + .82 * count/max : .045 }} />)}</div>)}
    <div className="heatmap-scale"><span>Less activity</span><i/><span>More activity</span></div>
  </div>;
}

function MiniBars({ values }: { values: readonly number[] }) {
  const max = Math.max(1, ...values);
  return <div className="mini-bars">{values.map((value, i) => <span key={i} title={`${String(i).padStart(2,"0")}:00 · ${value} events`} style={{ height: `${Math.max(3, value/max*100)}%` }} />)}</div>;
}

function TrackLink({ item, label }: { item: RecentTrack | ArtistTrack; label: string }) {
  const href = trackHref(item);
  return href ? <a href={href} target="_blank" rel="noreferrer" aria-label={label}><ExternalLink size={13}/></a> : null;
}

function rankTrack(track: ArtistTrack) {
  const href = trackHref(track);
  return <div className="rank-row track-rank" key={track.key}><span>{href ? <a href={href} target="_blank" rel="noreferrer">{track.title}<ExternalLink size={10}/></a> : track.title}</span><strong>{formatNumber(track.count)}×</strong><small>{track.firstHeard ? `first ${dateLabel(track.firstHeard)} · last ${dateLabel(track.lastHeard)}` : "No timestamp metadata"}</small></div>;
}

function ArtistDetail({ artist, events, onBack }: { artist: ArtistProfile; events: readonly MusicEvent[]; onBack: () => void }) {
  const own = events.filter((event) => event.artist === artist.name);
  const counts = new Map<string, { track: ArtistTrack; count: number }>();
  for (const event of own) {
    const key = event.track.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const previous = counts.get(key);
    counts.set(key, { track: { key, title: event.track, videoId: event.videoId, url: event.url, count: 0, firstHeard: event.timestamp, lastHeard: event.timestamp }, count: (previous?.count ?? 0) + 1 });
  }
  const tracks = [...counts.values()].map((item) => ({ ...item.track, count: item.count })).sort((a,b) => b.count-a.count || a.title.localeCompare(b.title));
  const hourly = Array.from({ length: 24 }, (_, hour) => own.filter((event) => event.hour === hour).length);
  return <section className="page-panel">
    <button type="button" className="back-button" onClick={onBack}><ArrowLeft size={15}/> ALL ARTISTS</button>
    <div className="artist-hero"><div><div className="eyebrow">ARTIST FREQUENCY PROFILE</div><h2>{artist.name}<em>.</em></h2><p>{formatNumber(own.length)} recorded events · {formatNumber(tracks.length)} distinct track IDs in selected range</p></div><div className="artist-stat"><strong>{tracks[0]?.count ?? 0}×</strong><span>most-played track</span></div></div>
    <div className="metrics-grid three"><Metric label="TRACKS HEARD" value={formatNumber(tracks.length)} detail="Distinct track identities" icon={Disc3}/><Metric label="MUSIC EVENTS" value={formatNumber(own.length)} detail="Recorded history entries" icon={Activity}/><Metric label="TOP TRACK" value={tracks[0]?.title ?? "—"} detail={tracks[0] ? `${tracks[0].count} recorded events` : "No events in range"} icon={Flame}/></div>
    <div className="analysis-grid"><article className="analysis-card"><SectionTitle index="A1" eyebrow="CATALOGUE" title="Every track, ranked by frequency"/>{tracks.length ? tracks.map(rankTrack) : <p className="empty-state">No tracks for this artist in the selected period.</p>}</article>
      <article className="analysis-card"><SectionTitle index="A2" eyebrow="WHEN YOU RETURN" title="Hourly listening profile"/><BarChart values={hourly} labels={hourly.map((_,i)=>String(i).padStart(2,"0"))} color="blue"/><p className="metric-footnote">Hour labels use the device's local timezone. Counts are history events, not minutes played.</p></article></div>
  </section>;
}

function derivePairs(events: readonly MusicEvent[]): { transitions: TrackPair[]; playlists: TrackPair[] } {
  const transitionMap = new Map<string, { a: MusicEvent; b: MusicEvent; gaps: number[]; sameHour: number }>();
  const coMap = new Map<string, { a: MusicEvent; b: MusicEvent; gaps: number[]; sameHour: number }>();
  const add = (map: typeof transitionMap, a: MusicEvent, b: MusicEvent) => {
    const ka = a.videoId ?? a.track, kb = b.videoId ?? b.track, key = `${ka}→${kb}`;
    const item = map.get(key) ?? { a, b, gaps: [], sameHour: 0 };
    item.gaps.push(b.timestampMs-a.timestampMs); if(a.hour===b.hour)item.sameHour++; map.set(key,item);
  };
  for(let i=1;i<events.length;i++){const a=events[i-1],b=events[i];if(a&&b&&a.dayKey===b.dayKey&&b.timestampMs-a.timestampMs>=0&&b.timestampMs-a.timestampMs<=90*60_000)add(transitionMap,a,b);}
  let start=0;
  while(start<events.length){
    const first=events[start]; if(!first){start++;continue;}
    let end=start+1;
    while(end<events.length){const a=events[end-1],b=events[end];if(!a||!b||a.dayKey!==b.dayKey||b.timestampMs-a.timestampMs>90*60_000)break;end++;}
    const unique=new Map<string,MusicEvent>(); for(const e of events.slice(start,end))unique.set(e.videoId??e.track,e);
    const group=[...unique.values()].slice(0,18);
    for(let i=0;i<group.length;i++)for(let j=i+1;j<group.length;j++){const a=group[i],b=group[j];if(a&&b)add(coMap,a,b);}
    start=end;
  }
  const convert=(item:{a:MusicEvent;b:MusicEvent;gaps:number[];sameHour:number}):TrackPair=>({first:item.a,second:item.b,count:item.gaps.length,medianGapMs:[...item.gaps].sort((a,b)=>a-b)[Math.floor(item.gaps.length/2)]??0,sameHourCount:item.sameHour});
  return {transitions:[...transitionMap.values()].map(convert).sort((a,b)=>b.count-a.count).slice(0,50),playlists:[...coMap.values()].map(convert).sort((a,b)=>b.count-a.count).slice(0,60)};
}

function clusterDays(events: readonly MusicEvent[]) {
  const byDay=new Map<string,number[]>();
  for(const e of events){const v=byDay.get(e.dayKey)??Array.from({length:24},()=>0);v[e.hour]=(v[e.hour]??0)+1;byDay.set(e.dayKey,v);}
  const days=[...byDay.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([date,v])=>({date,v,total:v.reduce((a,b)=>a+b,0),x:v.map(n=>n/(v.reduce((a,b)=>a+b,0)||1))}));
  if(days.length<3)return [];
  const centers=[0,Math.floor((days.length-1)/2),days.length-1].map(i=>[...(days[i]?.x??[])]);
  const assignment=days.map(()=>0);
  for(let n=0;n<16;n++){days.forEach((d,i)=>{let best=0,dist=Infinity;centers.forEach((c,k)=>{const x=d.x.reduce((s,v,h)=>s+(v-(c[h]??0))**2,0);if(x<dist){dist=x;best=k;}});assignment[i]=best;});for(let k=0;k<3;k++){const members=days.filter((_,i)=>assignment[i]===k);if(members.length)centers[k]=Array.from({length:24},(_,h)=>members.reduce((s,d)=>s+(d.x[h]??0),0)/members.length);}}
  return centers.map((c,id)=>{const members=days.filter((_,i)=>assignment[i]===id);const peak=c.indexOf(Math.max(...c));return {id,days:members.length,events:members.reduce((s,d)=>s+d.total,0),peak,profile:c,label:peak<6?"Overnight":peak<12?"Morning":peak<17?"Afternoon":peak<22?"Evening":"Late night"};}).filter(x=>x.days).sort((a,b)=>b.days-a.days);
}

function pearson(x:number[],y:number[]) {
  if(x.length<2)return null;const mx=x.reduce((a,b)=>a+b,0)/x.length,my=y.reduce((a,b)=>a+b,0)/y.length;let n=0,xx=0,yy=0;
  for(let i=0;i<x.length;i++){const dx=(x[i]??0)-mx,dy=(y[i]??0)-my;n+=dx*dy;xx+=dx*dx;yy+=dy*dy;}
  return xx&&yy?n/Math.sqrt(xx*yy):null;
}

function ScatterPlot({ events }: { events: readonly MusicEvent[] }) {
  const [hover,setHover]=useState<number|null>(null);
  const days=new Map<string,MusicEvent[]>(); for(const e of events){const a=days.get(e.dayKey)??[];a.push(e);days.set(e.dayKey,a);}
  const data=[...days.entries()].map(([date,a])=>({date,x:a.length,y:new Set(a.map(e=>e.videoId??e.track)).size}));
  const mx=data.reduce((s,p)=>s+p.x,0)/(data.length||1),my=data.reduce((s,p)=>s+p.y,0)/(data.length||1),cov=data.reduce((s,p)=>s+(p.x-mx)*(p.y-my),0),v=data.reduce((s,p)=>s+(p.x-mx)**2,0),slope=v?cov/v:0,intercept=my-slope*mx;
  const corr=pearson(data.map(p=>p.x),data.map(p=>p.y)),W=760,H=280,L=55,R=20,T=18,B=38,X=Math.max(1,...data.map(p=>p.x)),Y=Math.max(1,...data.map(p=>p.y));
  const px=(n:number)=>L+n/X*(W-L-R),py=(n:number)=>T+(H-T-B)*(1-n/Y);
  return <div className='market-chart'><div className='chart-toolbar'><span className='chart-live-value'>OLS trendline · Pearson r = {corr===null?'—':corr.toFixed(3)} · {data.length} days</span></div><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Daily event volume versus distinct tracks scatter plot" onPointerLeave={()=>setHover(null)}>
    {[0,.25,.5,.75,1].map(t=><line key={t} x1={L} x2={W-R} y1={py(Y*t)} y2={py(Y*t)} className='chart-grid'/>)}
    <line x1={px(0)} y1={py(intercept)} x2={px(X)} y2={py(intercept+slope*X)} stroke='#e8bd67' strokeWidth='2' strokeDasharray='6 5'/>
    {data.map((p,i)=><circle key={p.date} cx={px(p.x)} cy={py(p.y)} r={hover===i?7:4} fill={hover===i?'#f5d48e':'#53b6e8'} onPointerEnter={()=>setHover(i)} onPointerMove={()=>setHover(i)}/>)}
    {hover!==null&&data[hover]&&<g pointerEvents='none'><rect x={Math.min(W-175,px(data[hover].x)+8)} y={Math.max(3,py(data[hover].y)-40)} width='165' height='34' rx='3' fill='#e8bd67'/><text x={Math.min(W-167,px(data[hover].x)+16)} y={Math.max(16,py(data[hover].y)-25)} fill='#15120b' fontSize='10'>{data[hover].date} · {data[hover].x} events</text><text x={Math.min(W-167,px(data[hover].x)+16)} y={Math.max(29,py(data[hover].y)-11)} fill='#15120b' fontSize='10'>{data[hover].y} distinct tracks</text></g>}
  </svg><div className='chart-footer'><span>One point = one date</span><span>Events vs distinct track IDs</span></div></div>;
}

function Overview({ events, music }: { events: readonly MusicEvent[]; music: MusicAnalysis }) {
  const pairs=useMemo(()=>derivePairs(events),[events]);
  const activeSessions=music.sessions.filter(session=>events.some(event=>event.timestampMs>=session.startMs&&event.timestampMs<=session.endMs));
  const longestSession=activeSessions.slice().sort((a,b)=>b.observedSpanMs-a.observedSpanMs)[0]??null;
  const hours=Array.from({length:24},(_,h)=>events.filter(e=>e.hour===h).length);
  const trackCounts=new Map<string,number>(); for(const e of events){const key=e.videoId??e.track;trackCounts.set(key,(trackCounts.get(key)??0)+1);}
  const repeatEventCount=[...trackCounts.values()].reduce((sum,count)=>sum+(count>1?count:0),0);
  const days=new Map<string,MusicEvent[]>();for(const e of events){const a=days.get(e.dayKey)??[];a.push(e);days.set(e.dayKey,a);}
  const daily=[...days.values()];
  const corr=pearson(daily.map(x=>x.length),daily.map(x=>new Set(x.map(e=>e.videoId??e.track)).size));
  const clusters=useMemo(()=>clusterDays(events),[events]);
  return <>
    <div className="metrics-grid">
      <Metric label="MUSIC EVENTS" value={formatNumber(events.length)} detail="Recorded YouTube Music entries" icon={Music2}/>
      <Metric label="TRACK IDENTITIES" value={formatNumber(new Set(events.map(e=>e.videoId??e.track)).size)} detail="Distinct video IDs / title fallbacks" icon={Disc3}/>
      <Metric label="ARTISTS" value={formatNumber(new Set(events.map(e=>e.artist).filter(Boolean)).size)} detail="Explicit Topic-channel metadata" icon={Users}/>
      <Metric label="RETURN RATE" value={`${events.length?(repeatEventCount/events.length*100).toFixed(1):"0.0"}%`} detail="Events on tracks with another appearance" icon={Radio}/>
    </div>
    <div className="analysis-grid">
      <article className="analysis-card"><SectionTitle index="01" eyebrow="ARTIST DEPTH" title="Artists with the widest catalogue" detail="Ranked by distinct track identities, not raw event count."/>
        {music.artists.filter(a=>events.some(e=>e.artist===a.name)).sort((a,b)=>new Set(events.filter(e=>e.artist===b.name).map(e=>e.videoId??e.track)).size-new Set(events.filter(e=>e.artist===a.name).map(e=>e.videoId??e.track)).size).slice(0,8).map((a)=>{const n=new Set(events.filter(e=>e.artist===a.name).map(e=>e.videoId??e.track)).size;return <div className="rank-row" key={a.name}><span>{a.name}</span><strong>{n} tracks</strong></div>;})}
      </article>
      <article className="analysis-card"><SectionTitle index="02" eyebrow="ONE-TRACK OBSESSION" title="Artist with the most replayed single track" detail="The strongest single-song repeat count inside each artist's catalogue."/>
        {music.artists.map(a=>{const counts=new Map<string,{title:string;count:number}>();for(const e of events.filter(x=>x.artist===a.name)){const k=e.videoId??e.track;const old=counts.get(k);counts.set(k,{title:e.track,count:(old?.count??0)+1});}const best=[...counts.values()].sort((x,y)=>y.count-x.count)[0];return best?{name:a.name,...best}:null;}).filter((x):x is {name:string;title:string;count:number}=>Boolean(x)).sort((a,b)=>b.count-a.count).slice(0,8).map(a=><div className="rank-row" key={a.name}><span>{a.name}<small className="subrank">{a.title}</small></span><strong>{a.count}×</strong></div>)}
      </article>
    </div>
    <article className="analysis-card wide-card"><SectionTitle index="03" eyebrow="CIRCADIAN FINGERPRINT" title="When music enters the day" detail="Hourly event counts in your device's local timezone. Hover bars for exact counts."/><BarChart values={hours} labels={hours.map((_,i)=>String(i).padStart(2,"0"))}/></article>
    <article className="analysis-card wide-card"><SectionTitle index="04" eyebrow="WEEKDAY × HOUR" title="Your listening heatmap" detail="A brighter cell means more history events at that weekday and hour."/><Heatmap values={Array.from({length:7},(_,day)=>Array.from({length:24},(_,hour)=>events.filter(e=>e.weekday===day&&e.hour===hour).length))}/></article>
    <div className="analysis-grid">
      <article className="analysis-card"><SectionTitle index="05" eyebrow="REPEATING ORDER" title="Tracks that follow each other" detail="Adjacent recorded events on the same local date, no more than 90 minutes apart."/>
        {pairs.transitions.slice(0,10).map((p,i)=><div className="pattern-row" key={i}><span>{p.first.track}</span><b>→</b><span>{p.second.track}</span><strong>{p.count}×</strong></div>)}
      </article>
      <article className="analysis-card"><SectionTitle index="06" eyebrow="PATTERN CLUSTERS" title="Three recurring day shapes" detail="K-means over 24-hour event-share vectors. Clusters describe timing, not genre or taste."/>
        {clusters.map(c=><div className="cluster-row" key={c.id}><div><strong>{c.label}</strong><small>{c.days} days · {formatNumber(c.events)} events · peak {String(c.peak).padStart(2,"0")}:00</small></div><MiniBars values={c.profile}/></div>)}
        {!clusters.length&&<p className="empty-state">At least three distinct dates are needed for clustering.</p>}
      </article>
    </div>
    <article className="analysis-card wide-card"><SectionTitle index="07" eyebrow="CORRELATION, NOT CAUSATION" title="Track variety vs event volume" detail="Pearson correlation between daily event count and distinct track identities per day."/>
      <div className="correlation-readout"><strong>{corr===null?"—":corr.toFixed(3)}</strong><span>{corr===null?"Not enough variation":Math.abs(corr)>=.7?"Strong linear association":Math.abs(corr)>=.35?"Moderate linear association":"Weak linear association"}</span></div>
      <p className="metric-footnote">This measures association only. Takeout contains event timestamps but no reliable play duration, completion, pause, or attention signal. It cannot establish that time of day causes a listening choice, or estimate hours heard.</p>
    </article>

    <div className='analysis-grid'>
      <article className='analysis-card'><SectionTitle index='08' eyebrow='SESSION DETECTION' title='Longest observed music stretch' detail='A session ends after 45 minutes without a recorded event. Span is first-to-last event, not verified playback time.'/>
        <div className='session-highlight'><strong>{longestSession?gapLabel(longestSession.observedSpanMs):'—'}</strong><span>Longest observed session span</span><small>{longestSession?`${formatNumber(longestSession.eventCount)} events · ${longestSession.dayKey}`:'No sessions'}</small></div>
        <div className='rank-row'><span>Detected sessions</span><strong>{formatNumber(activeSessions.length)}</strong></div><div className='rank-row'><span>Median observed span</span><strong>{music.medianSessionSpanMs===null?'—':gapLabel(music.medianSessionSpanMs)}</strong></div>
        {activeSessions.slice().sort((a,b)=>b.observedSpanMs-a.observedSpanMs).slice(0,5).map((s,i)=><div className='session-row' key={s.id}><span>#{i+1} · {s.dayKey} · {s.eventCount} events</span><strong>{gapLabel(s.observedSpanMs)}</strong></div>)}
      </article><article className='analysis-card'><SectionTitle index='09' eyebrow='DAYPART SIGNATURE' title='When sessions begin' detail='Sessions are grouped by their local start hour.'/>
        {music.daypartActivity.map(p=><div className='rank-row' key={p.label}><span>{p.label}<small className='subrank'>{p.events} events</small></span><strong>{p.sessions} sessions</strong></div>)}
      </article></div>
    <article className='analysis-card wide-card'><SectionTitle index='10' eyebrow='SCATTER / CORRELATION' title='Daily volume against track variety' detail='Hover a point to inspect its date, event count and distinct track count. Dashed line is a descriptive least-squares fit.'/><ScatterPlot events={events}/></article>
  </>;
}


function ArtistsPage({ artists, events, onSelect }: { artists: readonly ArtistProfile[]; events: readonly MusicEvent[]; onSelect: (name:string)=>void }) {
  const ranked=artists.map(a=>{const own=events.filter(e=>e.artist===a.name);const counts=new Map<string,{title:string;count:number}>();for(const e of own){const k=e.videoId??e.track;const old=counts.get(k);counts.set(k,{title:e.track,count:(old?.count??0)+1});}const top=[...counts.values()].sort((x,y)=>y.count-x.count)[0];return {name:a.name,events:own.length,songs:counts.size,top};}).filter(a=>a.events>0).sort((a,b)=>b.songs-a.songs||b.events-a.events);
  const single=ranked.slice().sort((a,b)=>(b.top?.count??0)-(a.top?.count??0));
  return <section className="page-panel"><SectionTitle index="ARTIST INDEX" eyebrow="CLICK THROUGH" title="Every identified artist" detail="Artist identity comes from explicit YouTube Music Topic channels. Select any row to inspect their catalogue and hourly fingerprint."/>
    <div className="metrics-grid three"><Metric label="ARTISTS IN RANGE" value={formatNumber(ranked.length)} detail="Distinct Topic channel identities" icon={Users}/><Metric label="MOST SONGS" value={ranked[0]?.name??"—"} detail={ranked[0]?`${ranked[0].songs} distinct tracks`:"No artist data"} icon={Disc3}/><Metric label="MOST REPLAYED TRACK" value={single[0]?.top?.title??"—"} detail={single[0]?`${single[0].name} · ${single[0].top?.count} events`:"No artist data"} icon={Flame}/></div>
    <div className="analysis-grid"><article className="analysis-card"><SectionTitle index="A" eyebrow="CATALOGUE BREADTH" title="Most distinct songs"/>{ranked.map((a,i)=><button type="button" className="artist-row" key={a.name} onClick={()=>onSelect(a.name)}><span className="artist-rank">{String(i+1).padStart(2,"0")}</span><span className="artist-name">{a.name}<small>{formatNumber(a.events)} events</small></span><strong>{a.songs} songs</strong><ArrowUpRight size={14}/></button>)}</article>
      <article className="analysis-card"><SectionTitle index="B" eyebrow="REPLAY INTENSITY" title="Most replayed single song per artist"/>{single.map((a,i)=><button type="button" className="artist-row" key={a.name} onClick={()=>onSelect(a.name)}><span className="artist-rank">{String(i+1).padStart(2,"0")}</span><span className="artist-name">{a.name}<small>{a.top?.title??"No track data"}</small></span><strong>{a.top?.count??0}×</strong><ArrowUpRight size={14}/></button>)}</article></div>
  </section>;
}

function PatternsPage({ events }: { events: readonly MusicEvent[] }) {
  const pairs=useMemo(()=>derivePairs(events),[events]);
  const clusters=useMemo(()=>clusterDays(events),[events]);
  const byDay=new Map<string,MusicEvent[]>();for(const e of events){const a=byDay.get(e.dayKey)??[];a.push(e);byDay.set(e.dayKey,a);}
  const daily=[...byDay.values()];
  const corr=pearson(daily.map(x=>x.length),daily.map(x=>new Set(x.map(e=>e.videoId??e.track)).size));
  return <section className="page-panel"><SectionTitle index="SEQUENCE LAB" eyebrow="TEMPORAL STRUCTURE" title="How one track leads to another" detail="The source is an event log, so these are recorded transitions and co-occurrences, not proof of uninterrupted playback."/>
    <div className="analysis-grid"><article className="analysis-card"><SectionTitle index="P1" eyebrow="ORDERED TRANSITIONS" title="A → B, in that order"/>{pairs.transitions.map((p,i)=><div className="transition-card" key={i}><div><strong>{p.first.track}</strong><span>{p.second.track}</span></div><div className="transition-meta"><b>{p.count}×</b><small>median gap {gapLabel(p.medianGapMs)}</small></div></div>)}</article>
      <article className="analysis-card"><SectionTitle index="P2" eyebrow="UNSUPERVISED" title="Recurring day profiles"/>{clusters.map(c=><div className="cluster-row" key={c.id}><div><strong>{c.label}</strong><small>{c.days} days · {c.events} events</small></div><MiniBars values={c.profile}/></div>)}
        <p className="metric-footnote">K-means uses 24 hourly proportions per day, K=3 and deterministic initialization. No genre, mood, audio features or external metadata are fabricated.</p></article></div>
    <article className="analysis-card wide-card"><SectionTitle index="P3" eyebrow="STATISTICAL ASSOCIATION" title="Daily volume vs track variety"/><div className="correlation-readout"><strong>{corr===null?"—":corr.toFixed(3)}</strong><span>Pearson r</span></div><p className="metric-footnote">No causal conclusion. No duration field exists in this Takeout export, so duration-based correlation and listening-hour estimates are unavailable.</p></article>
  </section>;
}

function PlaylistsPage({ events }: { events: readonly MusicEvent[] }) {
  const pairs=useMemo(()=>derivePairs(events).playlists,[events]);
  const groups=useMemo(()=>{
    const map=new Map<string,{anchor:RecentTrack; neighbours:Map<string,{track:RecentTrack;count:number}>}>();
    const add=(anchor:RecentTrack,other:RecentTrack,count:number)=>{
      const key=anchor.videoId??anchor.track;
      const group=map.get(key)??{anchor,neighbours:new Map<string,{track:RecentTrack;count:number}>()};
      const otherKey=other.videoId??other.track;
      const old=group.neighbours.get(otherKey);
      group.neighbours.set(otherKey,{track:other,count:(old?.count??0)+count});
      map.set(key,group);
    };
    for(const pair of pairs){add(pair.first,pair.second,pair.count);add(pair.second,pair.first,pair.count);}
    return [...map.values()].map(group=>({anchor:group.anchor,tracks:[...group.neighbours.values()].sort((a,b)=>b.count-a.count).slice(0,5),support:[...group.neighbours.values()].reduce((sum,item)=>sum+item.count,0)})).filter(group=>group.tracks.length>=2).sort((a,b)=>b.support-a.support).slice(0,12);
  },[pairs]);
  return <section className="page-panel"><SectionTitle index="SESSION MIXTAPE" eyebrow="DATA-DERIVED PLAYLISTS" title="Tracks that repeatedly share a session" detail="Each mix starts with an anchor track and adds tracks most often found in the same short listening sessions. Ordered by repeated co-occurrence support."/>
    <div className="playlist-note"><Sparkles size={16}/><span>Not an album detector. The export has no album IDs, genre tags or audio embeddings. These mixes represent temporal co-occurrence, not confirmed album/theme similarity. Open each track to inspect it on YouTube Music.</span></div>
    <div className="playlist-grid">{groups.map((group,i)=><article className="playlist-card" key={group.anchor.videoId??group.anchor.track}><div className="playlist-number">SESSION MIX / {String(i+1).padStart(2,"0")} · {group.support} CO-OCCURRENCE COUNTS</div>
      {[group.anchor,...group.tracks.map(item=>item.track)].map((track,index)=><div className="playlist-track" key={track.videoId??track.track}><span className="playlist-index">{String(index+1).padStart(2,"0")}</span><div><strong>{track.track}</strong><small>{track.artist??"Artist unavailable"}{index>0? ` · ${group.tracks[index-1]?.count??0} shared sessions`:" · anchor track"}</small></div><TrackLink item={track} label="Open track on YouTube Music"/></div>)}
      <div className="playlist-footer"><strong>{group.tracks.length+1} tracks</strong><span>Built from repeated same-session appearances</span></div></article>)}</div>
    {!groups.length&&<p className="empty-state">No repeated session groups with at least three distinct tracks in this time range.</p>}
  </section>;
}

function DataPage({ events }: { events: readonly MusicEvent[] }) {
  const [limit,setLimit]=useState(50);
  return <section className="page-panel"><SectionTitle index="EVENT LEDGER" eyebrow="TRANSPARENT DATA" title="The records behind the charts" detail="Normalized music events, sorted newest first. Each row links to the original YouTube Music item when a video ID exists."/>
    <div className="data-summary"><strong>{formatNumber(events.length)}</strong><span>timestamped events in selected range</span></div>
    <div className="table-scroll"><table className="event-table"><thead><tr><th>TIME</th><th>TRACK</th><th>ARTIST SIGNAL</th><th>ID</th><th>OPEN</th></tr></thead><tbody>{[...events].reverse().slice(0,limit).map((e,i)=><tr key={`${e.timestamp}-${i}`}><td>{dateLabel(e.timestamp)}</td><td>{e.track}</td><td>{e.artist??"Unresolved"}</td><td><code>{e.videoId??"—"}</code></td><td><TrackLink item={e} label="Open music track"/></td></tr>)}</tbody></table></div>
    {events.length>limit&&<button type="button" className="load-more" onClick={()=>setLimit(n=>n+100)}>LOAD 100 MORE · {formatNumber(events.length-limit)} REMAINING</button>}
  </section>;
}

function MusicDashboard({ summary, fileName }: { summary: ImportSummary; fileName: string }) {
  const [range,setRange]=useState<Range>("all");
  const [customFrom,setCustomFrom]=useState("");
  const [customTo,setCustomTo]=useState("");
  const [page,setPage]=useState<Page>("overview");
  const [selectedArtist,setSelectedArtist]=useState<string|null>(null);
  const timeline=summary.music.timeline;
  const end=timeline[timeline.length-1]?.timestampMs??0;
  const cutoff=range==="7d"?end-7*86400_000:range==="30d"?end-30*86400_000:range==="90d"?end-90*86400_000:Number.NEGATIVE_INFINITY;
  const fromMs=customFrom?new Date(customFrom).getTime():cutoff;
  const toMs=customTo?new Date(customTo).getTime():Number.POSITIVE_INFINITY;
  const events=useMemo(()=>timeline.filter(e=>e.timestampMs>=fromMs&&e.timestampMs<=toMs),[timeline,fromMs,toMs]);
  const selected=selectedArtist?summary.music.artists.find(a=>a.name===selectedArtist):undefined;
  const rangeLabel=customFrom||customTo?"CUSTOM RANGE":range==="all"?"FULL HISTORY":range==="90d"?"LAST 90 DAYS":range==="30d"?"LAST 30 DAYS":"LAST 7 DAYS";
  const nav: {id:Page;label:string;icon:typeof Music2}[]=[{id:"overview",label:"Overview",icon:Activity},{id:"artists",label:"Artists",icon:Users},{id:"patterns",label:"Patterns",icon:Layers3},{id:"playlists",label:"Session playlists",icon:Disc3},{id:"data",label:"Raw events",icon:Radio}];
  return <section className="dashboard">
    <div className="dashboard-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> HISTORY ANALYSED / {rangeLabel}</div><h2>Your music,<br/><em>under the microscope.</em></h2></div><p className="file-label">{fileName} · {formatNumber(summary.totalRecords)} source records</p></div>
    <div className="dashboard-controls"><div className="dataset-tabs" role="tablist" aria-label="Analysis section">{nav.map(item=>{const Icon=item.icon;return <button type="button" key={item.id} className={page===item.id?"active":""} onClick={()=>{setPage(item.id);setSelectedArtist(null);}}><Icon size={14}/>{item.label}</button>;})}</div><div className="range-switch" aria-label="Analysis date range">{(["all","90d","30d","7d"] as const).map(v=><button type="button" key={v} className={range===v?"active":""} onClick={()=>{setRange(v);setCustomFrom("");setCustomTo("");setSelectedArtist(null);}}>{v==="all"?"All time":v==="90d"?"90 days":v==="30d"?"30 days":"7 days"}</button>)}<label className="date-filter">FROM <input type="datetime-local" value={customFrom} onChange={e=>{setCustomFrom(e.target.value);setRange("all");}}/></label><label className="date-filter">TO <input type="datetime-local" value={customTo} onChange={e=>{setCustomTo(e.target.value);setRange("all");}}/></label></div></div>
    {selected&&page==="artists"?<ArtistDetail artist={selected} events={events} onBack={()=>setSelectedArtist(null)}/>:page==="overview"?<Overview events={events} music={summary.music}/>:page==="artists"?<ArtistsPage artists={summary.music.artists} events={events} onSelect={setSelectedArtist}/>:page==="patterns"?<PatternsPage events={events}/>:page==="playlists"?<PlaylistsPage events={events}/>:<DataPage events={events}/>}
    <div className="diagnostics"><span><strong>{formatNumber(summary.diagnostics.missingTimestamp)}</strong> missing timestamps</span><span><strong>{formatNumber(summary.diagnostics.missingTitle)}</strong> missing titles</span><span><strong>{formatNumber(summary.diagnostics.excludedCommunityPosts)}</strong> community posts excluded</span><span>Time zone: device local</span></div>
    <p className="caveat"><Activity size={13}/> Takeout records events, not verified full plays. No listening minutes or causal claims are inferred. All song links open YouTube Music.</p>
  </section>;
}

function YoutubeDashboard({ summary }: { summary: ImportSummary }) {
  const youtube=summary.youtube, max=Math.max(1,...youtube.dailyActivity.map(x=>x.count));
  return <section className="dashboard"><div className="dashboard-heading"><div><div className="eyebrow">SEPARATE DATASET</div><h2>Your viewing,<br/><em>kept out of music.</em></h2></div></div>
    <div className="metrics-grid"><Metric label="YOUTUBE EVENTS" value={formatNumber(youtube.events)} detail="Ordinary YouTube history" icon={Video}/><Metric label="UNIQUE VIDEOS" value={formatNumber(youtube.uniqueVideos)} detail="Distinct video IDs" icon={Disc3}/><Metric label="CHANNELS" value={formatNumber(youtube.uniqueChannels)} detail="Uploaders, not artists" icon={Users}/><Metric label="MUSIC EVENTS" value={formatNumber(summary.music.events)} detail="Analysed separately" icon={Music2}/></div>
    <div className="analysis-grid"><article className="analysis-card"><SectionTitle index="V1" eyebrow="UPLOADERS" title="Most watched channels"/>{youtube.topChannels.slice(0,20).map(x=><div className="rank-row" key={x.name}><span>{x.name}</span><strong>{formatNumber(x.count)}</strong></div>)}</article><article className="analysis-card"><SectionTitle index="V2" eyebrow="TITLES" title="Most watched titles"/>{youtube.topVideos.slice(0,20).map(x=><div className="rank-row" key={x.name}><span>{x.name}</span><strong>{formatNumber(x.count)}</strong></div>)}</article></div>
    <article className="analysis-card wide-card"><SectionTitle index="V3" eyebrow="TIMELINE" title="Daily viewing events"/><div className="activity-chart">{youtube.dailyActivity.slice(-120).map(d=><span key={d.date} title={`${d.date} · ${d.count}`} style={{height:`${Math.max(2,d.count/max*100)}%`}}/>)}</div></article>
  </section>;
}

export function App() {
  const [analysis,setAnalysis]=useState<{summary:ImportSummary;name:string}|null>(null);
  const [dataset,setDataset]=useState<"music"|"youtube">("music");
  return <main className="shell">
    <nav className="topbar"><a className="wordmark" href="/" aria-label="MERET home">MERET<span>✳</span></a><div className="nav-meta"><span className="version-tag">V2 / DEEP CUTS</span></div></nav>
    <section className="hero"><div className="eyebrow"><span className="eyebrow-line"/> PERSONAL MUSIC INTELLIGENCE</div><h1>Your listening.<br/><em>Decoded in detail.</em></h1><p className="hero-copy">Artist catalogues, replay behaviour, temporal patterns and session-built mixes. Less vanity metrics. More actual forensic listening analysis.</p><ImportPanel onImported={(summary,name)=>setAnalysis({summary,name})}/></section>
    {analysis&&<><div className="dataset-tabs source-tabs"><button type="button" className={dataset==="music"?"active":""} onClick={()=>setDataset("music")}><Music2 size={14}/> YouTube Music <span>{short(analysis.summary.music.events)}</span></button><button type="button" className={dataset==="youtube"?"active":""} onClick={()=>setDataset("youtube")}><Video size={14}/> YouTube <span>{short(analysis.summary.youtube.events)}</span></button></div>{dataset==="music"?<MusicDashboard summary={analysis.summary} fileName={analysis.name}/>:<YoutubeDashboard summary={analysis.summary}/>}</>}
    <footer className="footer"><span>MERET / YOUR HISTORY, WITHOUT THE GUESSWORK</span><span><Clock3 size={13}/> EVENT-BASED · LOCAL TIMEZONE</span></footer>
  </main>;
}
