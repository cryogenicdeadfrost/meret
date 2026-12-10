import { Activity, ArrowLeft, ArrowUpRight, Clock3, Disc3, ExternalLink, Flame, Layers3, Music2, Radio, Sparkles, Users, Video, TrendingUp, Zap } from "lucide-react";
import { useMemo, useState } from "react";
import { ImportPanel } from "../components/ImportPanel";
import type { ArtistProfile, ArtistTrack, ImportSummary, MusicEvent, MusicAnalysis, RecentTrack, TrackPair } from "../types/analysis";

type Range = "all" | "90d" | "30d" | "7d";
type Page = "overview" | "artists" | "patterns" | "playlists" | "forecast" | "data";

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
  const [hover,setHover]=useState<{day:number;hour:number}|null>(null);
  const max=Math.max(1,...values.flat()),days=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"],active=hover?values[hover.day]?.[hover.hour]??0:null;
  return <div className="heatmap-wrap"><div className="heatmap-readout" aria-live="polite">
    {hover&&active!==null?<><strong>{days[hover.day]} · {String(hover.hour).padStart(2,"0")}:00–{String((hover.hour+1)%24).padStart(2,"0")}:00</strong><span>{formatNumber(active)} recorded events</span><small>{((active/max)*100).toFixed(1)}% of peak cell intensity</small></>:<><strong>Inspect an hour</strong><span>Hover, focus or tap a cell for its exact count.</span></>}
  </div><div className="heatmap-scroll"><div className="heatmap-grid">
    <div className="heatmap-corner">DAY / HOUR</div>{Array.from({length:24},(_,h)=><span className="heatmap-hour" key={h}>{h%3===0?String(h).padStart(2,"0"):""}</span>)}
    {values.map((row,day)=><div className="heatmap-row-fragment" key={days[day]}><span className="heatmap-day">{days[day]}</span>{row.map((count,hour)=><button type="button" key={hour} className={hover?.day===day&&hover.hour===hour?"heat-cell active":"heat-cell"} aria-label={`${days[day]} ${String(hour).padStart(2,"0")}:00, ${count} recorded events`} title={`${days[day]} ${String(hour).padStart(2,"0")}:00 · ${count} events`} style={{"--heat":count?(.12+.88*count/max):.035} as React.CSSProperties} onPointerEnter={()=>setHover({day,hour})} onFocus={()=>setHover({day,hour})} onClick={()=>setHover({day,hour})}/>)}</div>)}
  </div></div><div className="heatmap-scale"><span>Less activity</span><i/><span>More activity</span></div></div>;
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
    counts.set(key, { track: { key, title: previous?.track.title ?? event.track, videoId: previous?.track.videoId ?? event.videoId, url: previous?.track.url ?? event.url, count: 0, firstHeard: previous?.track.firstHeard ?? event.timestamp, lastHeard: event.timestamp }, count: (previous?.count ?? 0) + 1 });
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


function pearson(x:number[],y:number[]) {
  if(x.length<2||x.length!==y.length)return null;
  const mx=x.reduce((a,b)=>a+b,0)/x.length,my=y.reduce((a,b)=>a+b,0)/y.length;let n=0,xx=0,yy=0;
  for(let i=0;i<x.length;i++){const dx=(x[i]??0)-mx,dy=(y[i]??0)-my;n+=dx*dy;xx+=dx*dx;yy+=dy*dy;}
  return xx&&yy?n/Math.sqrt(xx*yy):null;
}
function canonicalTrackKey(event:Pick<RecentTrack,"track"|"artist">) {
  const title=event.track.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
  return `${(event.artist??"").normalize("NFKC").toLocaleLowerCase()}\u0000${title}`;
}
function ScatterPlot({ events }: { events: readonly MusicEvent[] }) {
  const [hover,setHover]=useState<number|null>(null);
  const data=useMemo(()=>{const days=new Map<string,{events:number;artists:Set<string>;tracks:Set<string>}>();
    for(const e of events){const d=days.get(e.dayKey)??{events:0,artists:new Set<string>(),tracks:new Set<string>()};d.events++;if(e.artist)d.artists.add(e.artist);d.tracks.add(canonicalTrackKey(e));days.set(e.dayKey,d);}
    return [...days.entries()].map(([date,d])=>({date,x:d.events,y:d.artists.size,tracks:d.tracks.size})).filter(d=>d.y>0).sort((a,b)=>a.date.localeCompare(b.date));
  },[events]);
  const xs=data.map(p=>p.x),ys=data.map(p=>p.y),corr=pearson(xs,ys),mx=xs.reduce((a,b)=>a+b,0)/(xs.length||1),my=ys.reduce((a,b)=>a+b,0)/(ys.length||1);
  const cov=data.reduce((s,p)=>s+(p.x-mx)*(p.y-my),0),variance=data.reduce((s,p)=>s+(p.x-mx)**2,0),slope=variance?cov/variance:0,intercept=my-slope*mx;
  const W=820,H=330,L=62,R=24,T=22,B=48,X=Math.max(1,...xs),Y=Math.max(1,...ys),px=(v:number)=>L+v/X*(W-L-R),py=(v:number)=>T+(H-T-B)*(1-v/Y),selected=hover===null?null:data[hover]??null;
  return <div className="market-chart"><div className="chart-toolbar"><div className="chart-tool-group"><span>DAILY OBSERVATIONS</span><b>{formatNumber(data.length)} days</b></div><div className="chart-stat-strip"><span>Pearson r <b>{corr===null?"—":corr.toFixed(2)}</b></span><span>R² <b>{corr===null?"—":(corr*corr).toFixed(2)}</b></span><span>Fit <b>OLS</b></span></div></div>
    <div className="chart-frame"><svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Daily music events compared with distinct identified artists" onPointerLeave={()=>setHover(null)}><title>Daily event volume versus identified artists</title>
      {[0,.25,.5,.75,1].map(t=><g key={t}><line x1={L} x2={W-R} y1={py(Y*t)} y2={py(Y*t)} className="chart-grid"/><text x={L-12} y={py(Y*t)+4} textAnchor="end" className="chart-axis">{Math.round(Y*t)}</text></g>)}
      <line x1={px(0)} y1={py(intercept)} x2={px(X)} y2={py(intercept+slope*X)} stroke="#e8bd67" strokeWidth="2" strokeDasharray="7 6" opacity=".8"/>
      {data.map((p,i)=><circle key={p.date} cx={px(p.x)} cy={py(p.y)} r={hover===i?7:4} className={hover===i?"scatter-point selected":"scatter-point"} tabIndex={0} onPointerEnter={()=>setHover(i)} onPointerMove={()=>setHover(i)} onPointerDown={()=>setHover(i)} onFocus={()=>setHover(i)} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setHover(i);}}}/>)}
      {selected&&<g pointerEvents="none"><line x1={px(selected.x)} x2={px(selected.x)} y1={T} y2={H-B} className="chart-crosshair"/><rect x={Math.min(W-194,Math.max(L,px(selected.x)+10))} y={Math.max(4,py(selected.y)-58)} width="184" height="50" rx="5" className="chart-tooltip-bg"/><text x={Math.min(W-184,Math.max(L+10,px(selected.x)+20))} y={Math.max(20,py(selected.y)-40)} className="chart-tooltip-text">{selected.date} · {selected.x} events</text><text x={Math.min(W-184,Math.max(L+10,px(selected.x)+20))} y={Math.max(37,py(selected.y)-22)} className="chart-tooltip-text">{selected.y} artists · {selected.tracks} tracks</text></g>}
      <text x={W/2} y={H-9} textAnchor="middle" className="chart-axis">Recorded music events per day →</text><text x="12" y="13" className="chart-axis">IDENTIFIED ARTISTS</text>
    </svg></div><div className="chart-explainer"><strong>What this measures</strong><span>Each dot is one calendar day. Horizontal = recorded music events. Vertical = distinct Topic-channel artist identities. The dashed line is a descriptive linear fit. Days without identified artists are excluded.</span></div>
    <div className="chart-footer"><span>{selected?selected.date:"Select a dot to inspect a day"}</span><span>{selected?`${selected.x} events · ${selected.y} artists`:"Association is not causation"}</span><span>{selected?`${selected.tracks} distinct track titles`:"One dot = one day"}</span></div></div>;
}

function TrackNetwork({ pairs }: { pairs: readonly TrackPair[] }) {
  const [hover,setHover]=useState<number|null>(null),[focus,setFocus]=useState<string|null>(null);
  const edges=useMemo(()=>pairs.filter(p=>p.count>0).slice(0,18),[pairs]);
  const nodes=useMemo(()=>{const map=new Map<string,{track:RecentTrack;weight:number}>();for(const e of edges){for(const t of [e.first,e.second]){const k=`${(t.artist??"").normalize("NFKC").toLocaleLowerCase()}\u0000${t.track.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim()}`,old=map.get(k);map.set(k,{track:t,weight:(old?.weight??0)+e.count});}}return [...map.entries()].sort((a,b)=>b[1].weight-a[1].weight).slice(0,18).map(([id,v])=>({id,...v}));},[edges]);
  const positions=new Map(nodes.map((n,i)=>[n.id,{x:500+355*Math.cos(-Math.PI/2+i*2*Math.PI/nodes.length),y:260+205*Math.sin(-Math.PI/2+i*2*Math.PI/nodes.length)}]));
  const key=(t:RecentTrack)=>`${(t.artist??"").normalize("NFKC").toLocaleLowerCase()}\u0000${t.track.normalize("NFKC").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim()}`,max=Math.max(1,...edges.map(e=>e.count)),selected=focus?nodes.find(n=>n.id===focus):null;
  return <div className="network-shell"><div className="network-legend"><span><i className="network-dot"/> Track node</span><span><i className="network-line"/> Recorded A → B transition</span><span>Thicker edge = more repeats</span></div>
    <div className="network-scroll"><svg className="track-network" viewBox="0 0 1000 540" role="img" aria-label="Directed network of tracks that followed one another"><title>Track transition network</title><defs><marker id="network-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6" fill="none" stroke="#e8bd67" strokeWidth="1"/></marker></defs>
      {edges.map((edge,i)=>{const a=positions.get(key(edge.first)),b=positions.get(key(edge.second));if(!a||!b)return null;const dy=b.y-a.y,curve=32+(i%4)*12,d=`M ${a.x} ${a.y} Q ${(a.x+b.x)/2-dy*.10} ${(a.y+b.y)/2+curve} ${b.x} ${b.y}`;return <path key={i} d={d} className={hover===i?"network-edge active":"network-edge"} strokeWidth={1+5*edge.count/max} opacity={hover===i?1:.18+.62*edge.count/max} markerEnd="url(#network-arrow)" onPointerEnter={()=>setHover(i)} onPointerLeave={()=>setHover(null)} tabIndex={0} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setHover(i);}}} onPointerDown={()=>setHover(i)}><title>{edge.first.track} → {edge.second.track}: {edge.count} transitions, median gap {gapLabel(edge.medianGapMs)}</title></path>;})}
      {nodes.map(n=>{const p=positions.get(n.id);if(!p)return null;const r=8+Math.min(11,n.weight/max*11);return <g key={n.id} className={focus===n.id?"network-node selected":"network-node"} transform={`translate(${p.x} ${p.y})`} onPointerEnter={()=>setFocus(n.id)} onPointerLeave={()=>setFocus(null)} tabIndex={0} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();setFocus(focus===n.id?null:n.id);}}} onPointerDown={()=>setFocus(focus===n.id?null:n.id)}><circle r={r}/><text y={r+15} textAnchor="middle">{n.track.track.length>22?`${n.track.track.slice(0,20)}…`:n.track.track}</text><title>{n.track.track} · {n.track.artist??"Artist unresolved"} · connection weight {n.weight}</title></g>;})}
    </svg></div>
    <div className="network-inspector" aria-live="polite">{hover!==null&&edges[hover]?<><strong>{edges[hover].first.track} <span>→</span> {edges[hover].second.track}</strong><small>{edges[hover].count} adjacent-event transitions · median interval {gapLabel(edges[hover].medianGapMs)}</small></>:selected?<><strong>{selected.track.track}</strong><small>{selected.track.artist??"Artist unresolved"} · connection weight {selected.weight}. Select an edge to inspect a transition.</small></>:<><strong>Follow the arrows</strong><small>Hover an edge to inspect how often one track was followed by another. Node size reflects total connected transition counts.</small></>}</div>
  </div>;
}

function Overview({ events, music }: { events: readonly MusicEvent[]; music: MusicAnalysis }) {
  const pairs=music.transitions;
  const firstMs=events[0]?.timestampMs??Number.POSITIVE_INFINITY,lastMs=events[events.length-1]?.timestampMs??Number.NEGATIVE_INFINITY;
  const activeSessions=music.sessions.filter(session=>session.endMs>=firstMs&&session.startMs<=lastMs);
  const longestSession=activeSessions.slice().sort((a,b)=>b.observedSpanMs-a.observedSpanMs)[0]??null;
  const hours=Array.from({length:24},()=>0),heat=Array.from({length:7},()=>Array.from({length:24},()=>0)),artistStats=new Map<string,{tracks:Set<string>;events:number;trackCounts:Map<string,{title:string;count:number}>}>(),trackCounts=new Map<string,number>();
  for(const e of events){hours[e.hour]=(hours[e.hour]??0)+1;const cell=heat[e.weekday]?.[e.hour];if(cell!==undefined){const row=heat[e.weekday];if(row)row[e.hour]=cell+1;}const key=canonicalTrackKey(e);trackCounts.set(key,(trackCounts.get(key)??0)+1);if(e.artist){const item=artistStats.get(e.artist)??{tracks:new Set<string>(),events:0,trackCounts:new Map<string,{title:string;count:number}>()};item.events++;item.tracks.add(key);const oldTrack=item.trackCounts.get(key);item.trackCounts.set(key,{title:oldTrack?.title??e.track,count:(oldTrack?.count??0)+1});artistStats.set(e.artist,item);}}
  
  const repeatEventCount=[...trackCounts.values()].reduce((sum,count)=>sum+(count>1?count:0),0);
  const artistsRank=[...artistStats.entries()].sort((a,b)=>b[1].tracks.size-a[1].tracks.size||b[1].events-a[1].events).slice(0,8);
  const singleRank=[...artistStats.entries()].map(([name,value])=>{const best=[...value.trackCounts.values()].sort((a,b)=>b.count-a.count)[0]??{title:"—",count:0};return [name,{...value,best}] as const;}).sort((a,b)=>b[1].best.count-a[1].best.count).slice(0,8);
  const medianSpan=[...activeSessions].map(s=>s.observedSpanMs).sort((a,b)=>a-b),mid=Math.floor(medianSpan.length/2),medianActive=medianSpan.length?(medianSpan.length%2?medianSpan[mid]??0:((medianSpan[mid-1]??0)+(medianSpan[mid]??0))/2):null;
  return <>
    <div className="metrics-grid">
      <Metric label="MUSIC EVENTS" value={formatNumber(events.length)} detail="Recorded YouTube Music entries" icon={Music2}/>
      <Metric label="TRACK IDENTITIES" value={formatNumber(new Set(events.map(e=>e.videoId??e.track)).size)} detail="Distinct video IDs / title fallbacks" icon={Disc3}/>
      <Metric label="ARTISTS" value={formatNumber(new Set(events.map(e=>e.artist).filter(Boolean)).size)} detail="Explicit Topic-channel metadata" icon={Users}/>
      <Metric label="RETURN RATE" value={`${events.length?(repeatEventCount/events.length*100).toFixed(1):"0.0"}%`} detail="Events on tracks with another appearance" icon={Radio}/>
    </div>
    <div className="analysis-grid">
      <article className="analysis-card"><SectionTitle index="01" eyebrow="ARTIST DEPTH" title="Artists with the widest catalogue" detail="Ranked by distinct track identities, not raw event count."/>
        {artistsRank.map(([name,value])=><div className="rank-row" key={name}><span>{name}</span><strong>{value.tracks.size} tracks</strong></div>)}
      </article>
      <article className="analysis-card"><SectionTitle index="02" eyebrow="ONE-TRACK OBSESSION" title="Artist with the most replayed single track" detail="The strongest single-song repeat count inside each artist's catalogue."/>
        {singleRank.map(([name,value])=><div className="rank-row" key={name}><span>{name}<small className="subrank">{value.best.title}</small></span><strong>{value.best.count}×</strong></div>)}
      </article>
    </div>
    <article className="analysis-card wide-card"><SectionTitle index="03" eyebrow="CIRCADIAN FINGERPRINT" title="When music enters the day" detail="Hourly event counts in your device's local timezone. Hover bars for exact counts."/><BarChart values={hours} labels={hours.map((_,i)=>String(i).padStart(2,"0"))}/></article>
    <article className="analysis-card wide-card"><SectionTitle index="04" eyebrow="WEEKDAY × HOUR" title="Your listening heatmap" detail="A brighter cell means more history events at that weekday and hour."/><Heatmap values={heat}/></article>
    <div className="analysis-grid">
      <article className="analysis-card"><SectionTitle index="05" eyebrow="REPEATING ORDER" title="Tracks that follow each other" detail="Adjacent recorded events on the same local date, no more than 90 minutes apart."/>
        {pairs.slice(0,10).map((p,i)=><div className="pattern-row" key={i}><span>{p.first.track}</span><b>→</b><span>{p.second.track}</span><strong>{p.count}×</strong></div>)}
      </article>
      <article className="analysis-card"><SectionTitle index="06" eyebrow="PATTERN CLUSTERS" title="Three recurring day shapes" detail="K-means over 24-hour event-share vectors. Clusters describe timing across the full imported history, not genre or taste."/>
        {music.patternClusters.map(c=><div className="cluster-row" key={c.id}><div><strong>{c.label}</strong><small>{c.days} days · {formatNumber(c.events)} events · peak {String(c.peakHour).padStart(2,"0")}:00</small></div><MiniBars values={c.hourlyProfile}/></div>)}
        {!music.patternClusters.length&&<p className="empty-state">At least three distinct dates are needed for clustering.</p>}
      </article>
    </div>
    <div className='analysis-grid'>
      <article className='analysis-card'><SectionTitle index='08' eyebrow='SESSION DETECTION' title='Longest observed music stretch' detail='A session ends after 45 minutes without a recorded event. Span is first-to-last event, not verified playback time.'/>
        <div className='session-highlight'><strong>{longestSession?gapLabel(longestSession.observedSpanMs):'—'}</strong><span>Longest observed session span</span><small>{longestSession?`${formatNumber(longestSession.eventCount)} events · ${longestSession.dayKey}`:'No sessions'}</small></div>
        <div className='rank-row'><span>Detected sessions</span><strong>{formatNumber(activeSessions.length)}</strong></div><div className='rank-row'><span>Median observed span</span><strong>{medianActive===null?'—':gapLabel(medianActive)}</strong></div>
        {activeSessions.slice().sort((a,b)=>b.observedSpanMs-a.observedSpanMs).slice(0,5).map((s,i)=><div className='session-row' key={s.id}><span>#{i+1} · {s.dayKey} · {s.eventCount} events</span><strong>{gapLabel(s.observedSpanMs)}</strong></div>)}
      </article><article className='analysis-card'><SectionTitle index='09' eyebrow='DAYPART SIGNATURE' title='When sessions begin' detail='Sessions are grouped by their local start hour.'/>
        {music.daypartActivity.map(p=><div className='rank-row' key={p.label}><span>{p.label}<small className='subrank'>{p.events} events</small></span><strong>{p.sessions} sessions</strong></div>)}
      </article></div>
    <article className='analysis-card wide-card'><SectionTitle index='10' eyebrow='SCATTER / CORRELATION' title='Daily volume against artist breadth' detail='Each dot is one day. Compare recorded event volume with the number of identified Topic artists.'/><ScatterPlot events={events}/></article>
  </>;
}


function ForecastPage({ events }: { events: readonly MusicEvent[] }) {
  const model=useMemo(()=>{
    if(!events.length)return null;
    const sorted=[...events].sort((a,b)=>a.timestampMs-b.timestampMs),latest=sorted[sorted.length-1]?.timestampMs??0,day=86_400_000,cut24=latest-day,cut7=latest-7*day,cut30=latest-30*day,cut90=latest-90*day;
    const map=new Map<string,{track:RecentTrack;all:number;baselineAll:number;d7:number;d30:number;d90:number;recent:number;last:number;comebackGap:number|null;comebackAt:number|null}>();
    for(const e of sorted){const k=canonicalTrackKey(e),v=map.get(k)??{track:e,all:0,baselineAll:0,d7:0,d30:0,d90:0,recent:0,last:0,comebackGap:null,comebackAt:null};v.all++;if(e.timestampMs<cut24)v.baselineAll++;if(e.timestampMs>=cut90&&e.timestampMs<cut24)v.d90++;if(e.timestampMs>=cut30&&e.timestampMs<cut24)v.d30++;if(e.timestampMs>=cut7&&e.timestampMs<cut24)v.d7++;if(e.timestampMs>=cut24)v.recent++;if(v.last&&e.timestampMs-v.last>=14*day){v.comebackGap=e.timestampMs-v.last;v.comebackAt=e.timestampMs;}v.last=e.timestampMs;map.set(k,v);}
    const rows=[...map.values()],max7=Math.max(1,...rows.map(x=>x.d7)),max30=Math.max(1,...rows.map(x=>x.d30)),max90=Math.max(1,...rows.map(x=>x.d90)),maxAll=Math.max(1,...rows.map(x=>x.baselineAll));
    const scored=rows.map(v=>({...v,score:100*(.42*Math.log1p(v.d7)/Math.log1p(max7)+.30*Math.log1p(v.d30)/Math.log1p(max30)+.18*Math.log1p(v.d90)/Math.log1p(max90)+.10*Math.log1p(v.baselineAll)/Math.log1p(maxAll))})).sort((a,b)=>b.score-a.score);
    const daily=Array.from({length:7},(_,i)=>{const date=new Date(latest-(6-i)*day),key=date.toLocaleDateString("en-CA");return {date:key,count:sorted.filter(e=>e.dayKey===key).length};});
    const pulse=sorted.filter(e=>e.timestampMs>=cut24),comeback=scored.filter(v=>v.comebackGap!==null&&v.comebackAt!==null&&v.comebackAt>=cut7).sort((a,b)=>(b.comebackGap??0)-(a.comebackGap??0)).slice(0,5);
    return {latest,scored:scored.slice(0,10),goat:[...rows].sort((a,b)=>b.all-a.all).slice(0,5),comeback,daily,pulse,last:pulse[pulse.length-1]??sorted[sorted.length-1]??null,maxScore:Math.max(1,...scored.map(x=>x.score))};
  },[events]);
  if(!model)return <section className="page-panel"><p className="empty-state">No timestamped music events in this range.</p></section>;
  return <section className="page-panel forecast-page">
    <div className="forecast-hero"><div><div className="card-kicker">SIGNAL LAB / NEXT 7 DAYS</div><h2>Your next <em>earworm.</em></h2><p>A momentum-based forecast from your imported history. It ranks candidates, not certainties.</p></div><div className="forecast-stamp"><Zap size={18}/><strong>WEEK AHEAD</strong><small>Snapshot · {new Date(model.latest).toLocaleDateString()}</small></div></div>
    <div className="forecast-grid">
      <article className="forecast-card pulse-card"><div className="card-kicker">LATEST 24H / HELD OUT OF SCORE</div><div className="pulse-number">{formatNumber(model.pulse.length)}</div><strong>Recorded music events</strong><p>Most recent activity: <b>{model.last?.track??"No recent track"}</b>{model.last?.artist?` · ${model.last.artist}`:""}.</p></article>
      <article className="forecast-card"><div className="card-kicker">RECENT RHYTHM / LAST 7 DAYS</div><div className="daily-spark">{model.daily.map(d=><div key={d.date} title={`${d.date} · ${d.count} events`}><i style={{height:`${Math.max(3,d.count/Math.max(1,...model.daily.map(x=>x.count))*100)}%`}}/><small>{new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined,{weekday:"short"})}</small></div>)}</div><p>Daily event volume relative to the newest timestamp in this imported history.</p></article>
    </div>
    <article className="analysis-card wide-card forecast-ranking"><SectionTitle index="F1" eyebrow="MOMENTUM MODEL" title="Top 10 likely next go-to tracks" detail="Score blends 7-, 30- and 90-day event counts with a smaller lifetime-history prior. Latest 24 hours are held out to reduce current-session bias."/>
      {model.scored.map((v,i)=>{const href=trackHref(v.track);return <div className="forecast-track" key={canonicalTrackKey(v.track)}><span className="forecast-rank">{String(i+1).padStart(2,"0")}</span><div className="forecast-track-main"><strong>{href?<a href={href} target="_blank" rel="noreferrer">{v.track.track} <ExternalLink size={11}/></a>:v.track.track}</strong><small>{v.track.artist??"Artist unresolved"} · {v.d7} events / 7d · {v.d30} / 30d</small><div className="forecast-meter"><i style={{width:`${(v.score/model.maxScore*100)}%`}}/></div></div><b className="forecast-score">{v.score.toFixed(0)}</b></div>;})}
    </article>
    <div className="analysis-grid"><article className="analysis-card"><SectionTitle index="F2" eyebrow="COMEBACK WATCH" title="The return arc" detail="Tracks heard again after at least a 14-day gap, with the latest return in the last seven days."/>
      {model.comeback.length?model.comeback.map(v=><div className="rank-row" key={canonicalTrackKey(v.track)}><span>{v.track.track}<small className="subrank">{v.track.artist??"Artist unresolved"}</small></span><strong>{gapLabel(v.comebackGap??0)} gap</strong></div>):<p className="empty-state">No qualifying comeback in this selected history window.</p>}
    </article><article className="analysis-card"><SectionTitle index="F3" eyebrow="THE GOAT TABLE" title="Lifetime repeat royalty" detail="Ranked by total recorded events in the selected history. Your history, not a quality judgement."/>
      {model.goat.map((v,i)=><div className="rank-row" key={canonicalTrackKey(v.track)}><span>{i===0?"♛ ":""}{v.track.track}<small className="subrank">{v.track.artist??"Artist unresolved"}</small></span><strong>{v.all} events</strong></div>)}
    </article></div>
    <p className="metric-footnote">Forecast score is a relative momentum index, not a calibrated probability. Windows are anchored to the latest timestamp in the selected imported data, not today's clock. No completion, duration, skip, mood or audio-feature labels are present.</p>
  </section>;
}

function ArtistsPage({ events, onSelect }: { events: readonly MusicEvent[]; onSelect: (name:string)=>void }) {
  const ranked=useMemo(()=>{const map=new Map<string,{events:number;tracks:Map<string,{title:string;count:number}>}>();for(const e of events){if(!e.artist)continue;const item=map.get(e.artist)??{events:0,tracks:new Map<string,{title:string;count:number}>()};item.events++;const key=canonicalTrackKey(e),old=item.tracks.get(key);item.tracks.set(key,{title:old?.title??e.track,count:(old?.count??0)+1});map.set(e.artist,item);}return [...map.entries()].map(([name,v])=>{const top=[...v.tracks.values()].sort((a,b)=>b.count-a.count)[0];return {name,events:v.events,songs:v.tracks.size,top};}).sort((a,b)=>b.songs-a.songs||b.events-a.events);},[events]);
  const single=ranked.slice().sort((a,b)=>(b.top?.count??0)-(a.top?.count??0));
  return <section className="page-panel"><SectionTitle index="ARTIST INDEX" eyebrow="CLICK THROUGH" title="Every identified artist" detail="Artist identity comes from explicit YouTube Music Topic channels. Select any row to inspect their catalogue and hourly fingerprint."/>
    <div className="metrics-grid three"><Metric label="ARTISTS IN RANGE" value={formatNumber(ranked.length)} detail="Distinct Topic channel identities" icon={Users}/><Metric label="MOST SONGS" value={ranked[0]?.name??"—"} detail={ranked[0]?`${ranked[0].songs} distinct tracks`:"No artist data"} icon={Disc3}/><Metric label="MOST REPLAYED TRACK" value={single[0]?.top?.title??"—"} detail={single[0]?`${single[0].name} · ${single[0].top?.count} events`:"No artist data"} icon={Flame}/></div>
    <div className="analysis-grid"><article className="analysis-card"><SectionTitle index="A" eyebrow="CATALOGUE BREADTH" title="Most distinct songs"/>{ranked.map((a,i)=><button type="button" className="artist-row" key={a.name} onClick={()=>onSelect(a.name)}><span className="artist-rank">{String(i+1).padStart(2,"0")}</span><span className="artist-name">{a.name}<small>{formatNumber(a.events)} events</small></span><strong>{a.songs} songs</strong><ArrowUpRight size={14}/></button>)}</article>
      <article className="analysis-card"><SectionTitle index="B" eyebrow="REPLAY INTENSITY" title="Most replayed single song per artist"/>{single.map((a,i)=><button type="button" className="artist-row" key={a.name} onClick={()=>onSelect(a.name)}><span className="artist-rank">{String(i+1).padStart(2,"0")}</span><span className="artist-name">{a.name}<small>{a.top?.title??"No track data"}</small></span><strong>{a.top?.count??0}×</strong><ArrowUpRight size={14}/></button>)}</article></div>
  </section>;
}

function PatternsPage({ music, events }: { music: MusicAnalysis; events: readonly MusicEvent[] }) {
  const pairs=useMemo(()=>{
    const map=new Map<string,{first:RecentTrack;second:RecentTrack;gaps:number[]}>();
    for(let i=1;i<events.length;i++){const a=events[i-1],b=events[i];if(!a||!b||a.dayKey!==b.dayKey)continue;const gap=b.timestampMs-a.timestampMs;if(gap<0||gap>90*60_000)continue;const ka=canonicalTrackKey(a),kb=canonicalTrackKey(b),key=`${ka}→${kb}`,old=map.get(key)??{first:a,second:b,gaps:[]};old.gaps.push(gap);map.set(key,old);}
    return [...map.values()].map(v=>({first:v.first,second:v.second,count:v.gaps.length,medianGapMs:[...v.gaps].sort((a,b)=>a-b)[Math.floor(v.gaps.length/2)]??0,sameHourCount:0})).sort((a,b)=>b.count-a.count).slice(0,30);
  },[events]);
  const clusters=music.patternClusters;

  return <section className="page-panel"><SectionTitle index="SEQUENCE LAB" eyebrow="TEMPORAL STRUCTURE" title="How one track leads to another" detail="The source is an event log, so these are recorded transitions and co-occurrences, not proof of uninterrupted playback."/>
    <article className="analysis-card wide-card"><SectionTitle index="P1" eyebrow="DIRECTED TRACK GRAPH" title="The songs that lead into other songs" detail="Each arrow is a repeated adjacent-event transition on the same date, with no more than 90 minutes between recorded events. Edge thickness represents frequency."/><TrackNetwork pairs={pairs}/></article>
    <div className="analysis-grid"><article className="analysis-card"><SectionTitle index="P2" eyebrow="ORDERED TRANSITIONS" title="Top A → B sequences"/>{pairs.slice(0,15).map((p,i)=><div className="transition-card" key={i}><div><strong>{p.first.track}</strong><span>{p.second.track}</span></div><div className="transition-meta"><b>{p.count}×</b><small>median gap {gapLabel(p.medianGapMs)}</small></div></div>)}</article>
      <article className="analysis-card"><SectionTitle index="P3" eyebrow="UNSUPERVISED" title="Recurring day profiles"/>{clusters.map(c=><div className="cluster-row" key={c.id}><div><strong>{c.label}</strong><small>{c.days} days · {c.events} events</small></div><MiniBars values={c.hourlyProfile}/></div>)}<p className="metric-footnote">K-means uses hourly event proportions. These are timing clusters across the full imported history, not mood or genre labels.</p></article></div>
    <article className="analysis-card wide-card"><SectionTitle index="P4" eyebrow="MODEL NOTES" title="How to read this graph"/><p className="metric-footnote">Nodes represent track identities. A → B means B was the next recorded music event after A under the 90-minute same-day rule. It does not prove that A finished before B started. Repeated edges are stronger historical associations, not causal influence.</p></article>
  </section>;
}

function PlaylistsPage({ music }: { music: MusicAnalysis }) {
  const pairs=music.playlists;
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
  const nav: {id:Page;label:string;icon:typeof Music2}[]=[{id:"overview",label:"Overview",icon:Activity},{id:"artists",label:"Artists",icon:Users},{id:"patterns",label:"Patterns",icon:Layers3},{id:"playlists",label:"Session playlists",icon:Disc3},{id:"forecast",label:"Next up",icon:TrendingUp},{id:"data",label:"Raw events",icon:Radio}];
  return <section className="dashboard">
    <div className="dashboard-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> HISTORY ANALYSED / {rangeLabel}</div><h2>Your music,<br/><em>under the microscope.</em></h2></div><p className="file-label">{fileName} · {formatNumber(summary.totalRecords)} source records</p></div>
    <div className="dashboard-controls"><div className="dataset-tabs" role="tablist" aria-label="Analysis section">{nav.map(item=>{const Icon=item.icon;return <button type="button" key={item.id} className={page===item.id?"active":""} onClick={()=>{setPage(item.id);setSelectedArtist(null);}}><Icon size={14}/>{item.label}</button>;})}</div><div className="range-switch" aria-label="Analysis date range">{(["all","90d","30d","7d"] as const).map(v=><button type="button" key={v} className={range===v?"active":""} onClick={()=>{setRange(v);setCustomFrom("");setCustomTo("");setSelectedArtist(null);}}>{v==="all"?"All time":v==="90d"?"90 days":v==="30d"?"30 days":"7 days"}</button>)}<label className="date-filter">FROM <input type="datetime-local" value={customFrom} onChange={e=>{setCustomFrom(e.target.value);setRange("all");}}/></label><label className="date-filter">TO <input type="datetime-local" value={customTo} onChange={e=>{setCustomTo(e.target.value);setRange("all");}}/></label></div></div>
    {selected&&page==="artists"?<ArtistDetail artist={selected} events={events} onBack={()=>setSelectedArtist(null)}/>:page==="overview"?<Overview events={events} music={summary.music}/>:page==="artists"?<ArtistsPage events={events} onSelect={setSelectedArtist}/>:page==="patterns"?<PatternsPage music={summary.music} events={events}/>:page==="playlists"?<PlaylistsPage music={summary.music}/>:page==="forecast"?<ForecastPage events={events}/>:<DataPage events={events}/>}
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
