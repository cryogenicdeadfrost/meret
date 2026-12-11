import { Activity, ArrowLeft, ArrowUpRight, Clock3, Disc3, ExternalLink, Flame, Layers3, Music2, Radio, Sparkles, Users, Video, TrendingUp, Zap } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ImportPanel } from "../components/ImportPanel";
import { buildResearchSnapshot } from "../ingestion/research";
import { buildForecast } from "../ingestion/recommendation";
import { findStoreMetadata, storeSearchLinks } from "../ingestion/music-catalogue";
import type { StoreMetadata } from "../ingestion/music-catalogue";
import { buildCustomPlaylist, playlistCsv, playlistM3u } from "../ingestion/playlist-builder";
import type { PlaylistStrategy } from "../ingestion/playlist-builder";
import { extractYouTubeVideoId, prepareGoogleIdentity, publishYouTubePlaylist, requestYouTubeAccessToken } from "../ingestion/youtube-playlists";
import type { YouTubePublishResult } from "../ingestion/youtube-playlists";
import type { ArtistProfile, ArtistTrack, ImportSummary, MusicEvent, MusicAnalysis, RecentTrack, TrackPair } from "../types/analysis";

type Range = "all" | "90d" | "30d" | "7d";
type Page = "overview" | "tracks" | "artists" | "patterns" | "playlists" | "forecast" | "research" | "data";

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
    <div className="artist-provider-links"><span>ARTIST CATALOGUE</span>{Object.entries(storeSearchLinks(artist.name,null)).map(([provider,url])=><a href={url} key={provider} target="_blank" rel="noreferrer">{provider==="youtubeMusic"?"YouTube Music":provider==="appleMusic"?"Apple Music":provider==="spotify"?"Spotify":"Deezer"} <ExternalLink size={11}/></a>)}</div>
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
  const model=useMemo(()=>buildForecast(events),[events]);
  const latest=events.reduce<MusicEvent|null>((best,event)=>!best||event.timestampMs>best.timestampMs?event:best,null);
  if(!model)return <section className="page-panel"><p className="empty-state">No timestamped music events in this range.</p></section>;
  const evaluation=model.backtest;
  const percent=(value:number)=>`${(value*100).toFixed(1)}%`;
  return <section className="page-panel forecast-page">
    <div className="forecast-hero"><div><div className="card-kicker">SIGNAL LAB / NEXT 7 DAYS</div><h2>Your next <em>earworm.</em></h2><p>Momentum ranking from earlier history, evaluated against chronological holdouts. It is a ranking, not a promise.</p></div><div className="forecast-stamp"><Zap size={18}/><strong>WEEK AHEAD</strong><small>Anchor · {new Date(model.anchorMs).toLocaleString()}</small></div></div>
    <div className="forecast-grid">
      <article className="forecast-card pulse-card"><div className="card-kicker">LATEST 24H / EXCLUDED FROM SCORE</div><div className="pulse-number">{formatNumber(model.dailyPulse[6]?.count??0)}</div><strong>Recorded events today</strong><p>Most recent event: <b>{latest?.track??"No recent track"}</b>{latest?.artist? ` · ${latest.artist}`:""}.</p></article>
      <article className="forecast-card"><div className="card-kicker">RECENT RHYTHM / LAST 7 DAYS</div><div className="daily-spark">{model.dailyPulse.map(d=><div key={d.date} title={`${d.date} · ${d.count} events`}><i style={{height:`${Math.max(3,d.count/Math.max(1,...model.dailyPulse.map(x=>x.count))*100)}%`}}/><small>{new Date(`${d.date}T12:00:00`).toLocaleDateString(undefined,{weekday:"short"})}</small></div>)}</div><p>Recorded events per calendar day, anchored to the latest event in this import.</p></article>
    </div>
    <article className="analysis-card wide-card forecast-ranking"><SectionTitle index="F1" eyebrow="MOMENTUM MODEL" title="Top 10 candidates for the next week" detail="Score combines 7-, 30- and 90-day frequency, lifetime support and recency decay. The newest 24 hours are held out to reduce current-session bias."/>
      {model.top.map((row,index)=>{const href=trackHref(row.track);return <div className="forecast-track" key={row.key}><span className="forecast-rank">{String(index+1).padStart(2,"0")}</span><div className="forecast-track-main"><strong>{href?<a href={href} target="_blank" rel="noreferrer">{row.track.track} <ExternalLink size={11}/></a>:row.track.track}</strong><small>{row.track.artist??"Artist unresolved"} · {row.counts.d7} events / 7d · {row.counts.d30} / 30d · {row.counts.d90} / 90d</small><div className="forecast-meter"><i style={{width:`${row.score}%`}}/></div></div><b className="forecast-score">{row.score.toFixed(1)}</b></div>;})}
      {!model.top.length&&<p className="empty-state">Not enough pre-holdout history to rank candidates.</p>}
    </article>
    <article className="analysis-card wide-card"><SectionTitle index="F2" eyebrow="WALK-FORWARD BACKTEST" title="Does the ranking predict anything?" detail="Historical weekly forecasts are generated using only events available before each test window. Hit rate is the fraction of distinct tracks in the following week that appeared in the model's Top 10. This is retrospective, not a guarantee."/>
      {evaluation?<><div className="metrics-grid three"><Metric label="MODEL HIT RATE @10" value={percent(evaluation.modelHitRate)} detail={`${evaluation.folds} chronological folds · ${evaluation.testedDays} test days`} icon={TrendingUp}/><Metric label="RECENT-POPULARITY BASELINE" value={percent(evaluation.recentBaselineHitRate)} detail="Top 10 by prior 7-day event count" icon={Activity}/><Metric label="LIFETIME-POPULARITY BASELINE" value={percent(evaluation.lifetimeBaselineHitRate)} detail="Top 10 by prior event count" icon={Flame}/></div><div className="backtest-detail"><span>Model NDCG@10 <b>{evaluation.modelNdcg.toFixed(3)}</b></span><span>Higher is better · ideal ranking = 1.000</span><span>Evaluation uses rolling 7-day holdouts with a 24-hour embargo.</span></div></>:<p className="empty-state">Insufficient history for a chronological backtest. At least about 37 days of timestamped events are needed.</p>}
    </article>
    <div className="analysis-grid"><article className="analysis-card"><SectionTitle index="F3" eyebrow="COMEBACK WATCH" title="The return arc" detail="Tracks whose latest pre-holdout appearance followed a gap of at least 14 days, with the return inside the prior seven days."/>
      {model.comeback.length?model.comeback.map(row=><div className="rank-row" key={row.key}><span>{row.track.track}<small className="subrank">{row.track.artist??"Artist unresolved"}</small></span><strong>{gapLabel(row.comebackGapMs??0)} gap</strong></div>):<p className="empty-state">No qualifying comeback in this selected history window.</p>}
    </article><article className="analysis-card"><SectionTitle index="F4" eyebrow="THE GOAT TABLE" title="Lifetime repeat royalty" detail="Top tracks by recorded event count before the 24-hour holdout. This is your personal history, not a quality judgement."/>
      {model.goat.map((row,index)=><div className="rank-row" key={row.key}><span>{index===0?"♛ ":""}{row.track.track}<small className="subrank">{row.track.artist??"Artist unresolved"}</small></span><strong>{formatNumber(row.counts.lifetime)} events</strong></div>)}
    </article></div>
    <p className="metric-footnote">Score is a relative momentum index, not a calibrated probability. Backtest results measure historical ranking coverage, not whether a track was actually played next. Takeout has no completion, duration, skip, mood or audio-feature labels.</p>
  </section>;
}

function TracksPage({ events }: { events: readonly MusicEvent[] }) {
  const [query,setQuery]=useState("");
  const [artist,setArtist]=useState("all");
  const [sort,setSort]=useState<"events"|"recent"|"title">("events");
  const [selectedKey,setSelectedKey]=useState<string|null>(null);
  const [catalogue,setCatalogue]=useState<Record<string,StoreMetadata>>({});
  const [lookupLoading,setLookupLoading]=useState(false);
  const [lookupError,setLookupError]=useState<string|null>(null);
  const tracks=useMemo(()=>{const map=new Map<string,{track:string;artist:string|null;count:number;latest:number;videoId:string|null;url:string|null}>();for(const event of events){const key=canonicalTrackKey(event),old=map.get(key);map.set(key,{track:old?.track??event.track,artist:old?.artist??event.artist,count:(old?.count??0)+1,latest:Math.max(old?.latest??0,event.timestampMs),videoId:old?.videoId??event.videoId,url:old?.url??event.url});}return [...map.entries()].map(([key,value])=>({key,...value}));},[events]);
  const artists=useMemo(()=>[...new Set(tracks.map(track=>track.artist).filter((value):value is string=>Boolean(value)))].sort((a,b)=>a.localeCompare(b)),[tracks]);
  const visible=useMemo(()=>tracks.filter(track=>(artist==="all"||track.artist===artist)&&(`${track.track} ${track.artist??""}`).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).sort((a,b)=>sort==="title"?a.track.localeCompare(b.track):sort==="recent"?b.latest-a.latest||b.count-a.count:b.count-a.count||a.track.localeCompare(b.track)),[tracks,artist,query,sort]);
  const totalEvents=visible.reduce((sum,track)=>sum+track.count,0);
  const selectedTrack=tracks.find(track=>track.key===selectedKey)??null;
  const selectedEvents=selectedTrack?events.filter(event=>canonicalTrackKey(event)===selectedTrack.key).sort((a,b)=>a.timestampMs-b.timestampMs):[];
  const returnGaps=selectedEvents.slice(1).flatMap((event,index)=>{const previous=selectedEvents[index];return previous?[event.timestampMs-previous.timestampMs]:[];}).filter(gap=>gap>=0).sort((a,b)=>a-b);
  const middle=Math.floor(returnGaps.length/2);
  const medianGap=returnGaps.length===0?null:returnGaps.length%2===1?(returnGaps[middle]??null):((returnGaps[middle-1]??0)+(returnGaps[middle]??0))/2;
  const latestSelectedEvent=selectedEvents.at(-1);
  const selectedMetadata=selectedTrack?catalogue[selectedTrack.key]??null:null;
  const providerLinks=selectedTrack?storeSearchLinks(selectedTrack.track,selectedTrack.artist):null;
  const lookupArtwork=async()=>{
    if(!selectedTrack)return;
    setLookupLoading(true);setLookupError(null);
    try{
      const metadata=await findStoreMetadata(selectedTrack.track,selectedTrack.artist);
      if(metadata)setCatalogue(previous=>({...previous,[selectedTrack.key]:metadata}));
      else setLookupError("No exact catalogue match was found. Try the provider search links instead.");
    }catch(error){
      setLookupError(error instanceof Error?error.message:"Catalogue lookup failed.");
    }finally{setLookupLoading(false);}
  };
  const formatGap=(ms:number)=>{const hours=ms/3600000;if(hours<1)return `${Math.round(ms/60000)} min`;if(hours<48)return `${hours.toFixed(1)} h`;return `${(hours/24).toFixed(1)} days`;};
  return <section className="page-panel"><SectionTitle index="TRACK LIBRARY" eyebrow="BROWSE YOUR HISTORY" title="Every track in the record" detail="A searchable catalogue built from canonical artist + title pairs. Repeated events stay counted, while alternate uploads are grouped when their normalized identity matches."/>
    <div className="metrics-grid three"><Metric label="TRACK IDENTITIES" value={formatNumber(tracks.length)} detail="Canonical artist + title pairs" icon={Disc3}/><Metric label="RECORDED EVENTS" value={formatNumber(events.length)} detail="Within the selected date range" icon={Activity}/><Metric label="IDENTIFIED ARTISTS" value={formatNumber(artists.length)} detail="Topic-channel artist signals" icon={Users}/></div>
    <div className="library-toolbar"><label className="library-search"><span>SEARCH TRACKS OR ARTISTS</span><input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Track, artist…" aria-label="Search tracks and artists"/></label><label><span>ARTIST</span><select value={artist} onChange={event=>setArtist(event.target.value)}><option value="all">All identified artists</option>{artists.map(name=><option key={name} value={name}>{name}</option>)}</select></label><label><span>SORT BY</span><select value={sort} onChange={event=>setSort(event.target.value as typeof sort)}><option value="events">Most recorded</option><option value="recent">Most recent</option><option value="title">Title A–Z</option></select></label></div>
    <div className="library-summary"><span>SHOWING <b>{formatNumber(visible.length)}</b> OF {formatNumber(tracks.length)} TRACKS</span><span>{formatNumber(totalEvents)} RECORDED EVENTS IN VIEW</span></div>
    {visible.length?<div className="track-library">{visible.map((track,index)=>{const href=trackHref({track:track.track,artist:track.artist,videoId:track.videoId,url:track.url,timestamp:""});return <article className="library-track" key={track.key}><span className="library-track-index">{String(index+1).padStart(3,"0")}</span><div className="library-track-copy"><strong>{track.track}</strong><small>{track.artist??"Artist unresolved"}</small></div><div className="library-track-meta"><b>{formatNumber(track.count)}×</b><small>{new Date(track.latest).toLocaleDateString(undefined,{dateStyle:"medium"})}</small></div><button type="button" className="library-details" onClick={()=>setSelectedKey(selectedKey===track.key?null:track.key)} aria-expanded={selectedKey===track.key}>{selectedKey===track.key?"Close":"Details"}</button>{href?<a className="library-open" href={href} target="_blank" rel="noreferrer" aria-label={`Open ${track.track} on YouTube Music`}><ExternalLink size={14}/></a>:<span className="library-open unavailable" aria-label="No YouTube Music link"><ExternalLink size={14}/></span>}</article>;})}</div>:<div className="artist-empty">No tracks match the current search and filters.</div>}
    {selectedTrack&&<section className="track-detail" aria-label={`Event history for ${selectedTrack.track}`}><div className="track-detail-heading"><div><span className="eyebrow">TRACK RECORD / EVENT HISTORY</span><h3>{selectedTrack.track}</h3><p>{selectedTrack.artist??"Artist unresolved"}</p></div><button type="button" className="library-details" onClick={()=>setSelectedKey(null)}>Close details</button></div>
      <div className="track-catalogue-tools">
        <div className="catalogue-artwork">
          {selectedMetadata?.artworkUrl?<img src={selectedMetadata.artworkUrl} alt={`Cover artwork for ${selectedMetadata.collectionName??selectedMetadata.trackName}`} loading="lazy"/>:<div className="artwork-placeholder"><Disc3 size={34}/><span>NO ARTWORK LOADED</span></div>}
        </div>
        <div className="catalogue-copy">
          <span className="eyebrow">EXTERNAL MUSIC CATALOGUE</span>
          {selectedMetadata?<><h4>{selectedMetadata.collectionName??selectedMetadata.trackName}</h4><p>{selectedMetadata.artistName}{selectedMetadata.genre? ` · ${selectedMetadata.genre}`:""}{selectedMetadata.releaseDate? ` · ${new Date(selectedMetadata.releaseDate).getFullYear()}`:""}</p><small className="catalogue-match">{selectedMetadata.match==="artist-and-title"?"Exact artist + title match":"Title-only match · verify artist"}</small></>:<><h4>Find artwork and release metadata</h4><p>Optional lookup against Apple's public music catalogue. Your search sends this track title and artist to Apple.</p></>}
          <div className="catalogue-actions">
            {!selectedMetadata&&<button type="button" className="library-details" onClick={lookupArtwork} disabled={lookupLoading}>{lookupLoading?"Searching…":"Find cover art & album"}</button>}
            {selectedMetadata?.trackUrl&&<a href={selectedMetadata.trackUrl} target="_blank" rel="noreferrer">Apple Music track <ExternalLink size={11}/></a>}
            {selectedMetadata?.collectionUrl&&<a href={selectedMetadata.collectionUrl} target="_blank" rel="noreferrer">Open album <ExternalLink size={11}/></a>}
            {selectedMetadata?.artistUrl&&<a href={selectedMetadata.artistUrl} target="_blank" rel="noreferrer">Apple artist page <ExternalLink size={11}/></a>}
          </div>
          {lookupError&&<output className="catalogue-error">{lookupError}</output>}
        </div>
      </div>
      <div className="provider-links">
        <span>FIND THIS TRACK ELSEWHERE</span>
        {providerLinks&&<><a href={providerLinks.youtubeMusic} target="_blank" rel="noreferrer">YouTube Music <ExternalLink size={11}/></a><a href={selectedMetadata?.trackUrl??providerLinks.appleMusic} target="_blank" rel="noreferrer">Apple Music <ExternalLink size={11}/></a><a href={providerLinks.spotify} target="_blank" rel="noreferrer">Spotify <ExternalLink size={11}/></a><a href={providerLinks.deezer} target="_blank" rel="noreferrer">Deezer <ExternalLink size={11}/></a></>}
      </div><div className="track-detail-stats"><div><small>RECORDED EVENTS</small><strong>{formatNumber(selectedEvents.length)}</strong></div><div><small>FIRST APPEARANCE</small><strong>{selectedEvents[0]?new Date(selectedEvents[0].timestampMs).toLocaleDateString(undefined,{dateStyle:"medium"}):"—"}</strong></div><div><small>LATEST APPEARANCE</small><strong>{latestSelectedEvent?new Date(latestSelectedEvent.timestampMs).toLocaleDateString(undefined,{dateStyle:"medium"}):"—"}</strong></div><div><small>MEDIAN RETURN GAP</small><strong>{medianGap===null?"—":formatGap(medianGap)}</strong></div></div><div className="track-event-list">{selectedEvents.slice().reverse().map((event,index)=><div className="track-event" key={`${event.timestamp}-${index}`}><span>{String(selectedEvents.length-index).padStart(3,"0")}</span><strong>{new Date(event.timestampMs).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"})}</strong><small>{index<selectedEvents.length-1&&selectedEvents[selectedEvents.length-index-2]?`${formatGap(event.timestampMs-(selectedEvents[selectedEvents.length-index-2]?.timestampMs??event.timestampMs))} since previous event`:"Earliest recorded event"}</small></div>)}</div><p className="metric-footnote">These are timestamped Takeout records. Return gaps measure time between recorded events, not continuous listening or completed plays.</p></section>}
    <p className="metric-footnote">This catalogue groups normalized artist + title identities. It does not claim that separate versions or uploads are the same recording. Counts are recorded history events, not verified completed plays.</p>
  </section>;
}
function ArtistsPage({ events, onSelect }: { events: readonly MusicEvent[]; onSelect: (name:string)=>void }) {
  const [query,setQuery]=useState("");
  const [sort,setSort]=useState<"songs"|"events"|"name">("songs");
  const ranked=useMemo(()=>{const map=new Map<string,{events:number;tracks:Map<string,{title:string;count:number}>}>();for(const e of events){if(!e.artist)continue;const item=map.get(e.artist)??{events:0,tracks:new Map<string,{title:string;count:number}>()};item.events++;const key=canonicalTrackKey(e),old=item.tracks.get(key);item.tracks.set(key,{title:old?.title??e.track,count:(old?.count??0)+1});map.set(e.artist,item);}return [...map.entries()].map(([name,v])=>{const top=[...v.tracks.values()].sort((a,b)=>b.count-a.count)[0];return {name,events:v.events,songs:v.tracks.size,top};}).sort((a,b)=>b.songs-a.songs||b.events-a.events);},[events]);
  const visible=useMemo(()=>ranked.filter(a=>(`${a.name} ${a.top?.title??""}`).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).sort((a,b)=>sort==="name"?a.name.localeCompare(b.name):sort==="events"?b.events-a.events||a.name.localeCompare(b.name):b.songs-a.songs||b.events-a.events),[ranked,query,sort]);
  const single=visible.slice().sort((a,b)=>(b.top?.count??0)-(a.top?.count??0));
  const mostPlayed=ranked.slice().sort((a,b)=>(b.top?.count??0)-(a.top?.count??0))[0];
  return <section className="page-panel"><SectionTitle index="ARTIST INDEX" eyebrow="CLICK THROUGH" title="Every identified artist" detail="Artist identity comes from explicit YouTube Music Topic channels. Search by artist or top track, change the ranking, then open a profile."/>
    <div className="metrics-grid three"><Metric label="ARTISTS IN RANGE" value={formatNumber(ranked.length)} detail="Distinct Topic channel identities" icon={Users}/><Metric label="MOST SONGS" value={ranked[0]?.name??"—"} detail={ranked[0]?`${ranked[0].songs} distinct tracks`:"No artist data"} icon={Disc3}/><Metric label="MOST REPLAYED TRACK" value={mostPlayed?.top?.title??"—"} detail={mostPlayed?`${mostPlayed.name} · ${mostPlayed.top?.count} events`:"No artist data"} icon={Flame}/></div>
    <div className="artist-tools"><label className="artist-search"><span>FIND AN ARTIST OR TRACK</span><input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="Search catalogue…" aria-label="Search artists and top tracks"/></label><label className="artist-sort"><span>SORT CATALOGUE</span><select value={sort} onChange={event=>setSort(event.target.value as typeof sort)}><option value="songs">Distinct songs</option><option value="events">Recorded events</option><option value="name">Artist name</option></select></label><span className="artist-result-count">{visible.length} / {ranked.length} artists</span></div>
    {visible.length?<div className="analysis-grid"><article className="analysis-card"><SectionTitle index="A" eyebrow="CATALOGUE BREADTH" title="Most distinct songs"/>{visible.map((a,i)=><button type="button" className="artist-row" key={a.name} onClick={()=>onSelect(a.name)}><span className="artist-rank">{String(i+1).padStart(2,"0")}</span><span className="artist-name">{a.name}<small>{formatNumber(a.events)} events</small></span><strong>{a.songs} songs</strong><ArrowUpRight size={14}/></button>)}</article>
      <article className="analysis-card"><SectionTitle index="B" eyebrow="REPLAY INTENSITY" title="Most replayed single song per artist"/>{single.map((a,i)=><button type="button" className="artist-row" key={a.name} onClick={()=>onSelect(a.name)}><span className="artist-rank">{String(i+1).padStart(2,"0")}</span><span className="artist-name">{a.name}<small>{a.top?.title??"No track data"}</small></span><strong>{a.top?.count??0}×</strong><ArrowUpRight size={14}/></button>)}</article></div>:<div className="artist-empty">No artists match “{query}”. Try a shorter search.</div>}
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

function PlaylistsPage({ music, events }: { music: MusicAnalysis; events: readonly MusicEvent[] }) {
  const pairs=music.playlists;
  const [strategy,setStrategy]=useState<PlaylistStrategy>("discovery");
  const [limit,setLimit]=useState(20);
  const [title,setTitle]=useState("MERET / Custom Mix");
  const [googleClientId,setGoogleClientId]=useState("");
  const [manualVideoIds,setManualVideoIds]=useState<Record<string,string>>({});
  const [googleToken,setGoogleToken]=useState<string|null>(null);
  const [googleBusy,setGoogleBusy]=useState(false);
  const [publishBusy,setPublishBusy]=useState(false);
  const [publishProgress,setPublishProgress]=useState(0);
  const [publishResult,setPublishResult]=useState<YouTubePublishResult|null>(null);
  const [youtubeError,setYoutubeError]=useState<string|null>(null);
  const [identityReady,setIdentityReady]=useState(false);
  useEffect(()=>{prepareGoogleIdentity().then(()=>setIdentityReady(true)).catch(error=>{setIdentityReady(false);setYoutubeError(error instanceof Error?error.message:"Google authorization library could not be loaded.");});},[]);
  const connectGoogle=async()=>{
    setGoogleBusy(true);setYoutubeError(null);setPublishResult(null);
    try{const token=await requestYouTubeAccessToken(googleClientId);setGoogleToken(token);}
    catch(error){setYoutubeError(error instanceof Error?error.message:"Google authorization failed.");}
    finally{setGoogleBusy(false);}
  };
  const generated=useMemo(()=>buildCustomPlaylist(events,strategy,limit,music.transitions),[events,strategy,limit,music.transitions]);
  const publishTracks=useMemo(()=>generated.map(item=>{
    const manualId=extractYouTubeVideoId(manualVideoIds[item.key]??"");
    return manualId?{...item,track:{...item.track,videoId:manualId,url:`https://music.youtube.com/watch?v=${manualId}`}}:item;
  }),[generated,manualVideoIds]);
  const unresolvedTracks=generated.filter(item=>!item.track.videoId&&!extractYouTubeVideoId(manualVideoIds[item.key]??""));
  const publishToYouTube=async()=>{
    if(!googleToken)return;
    setPublishBusy(true);setPublishProgress(0);setYoutubeError(null);setPublishResult(null);
    try{
      const result=await publishYouTubePlaylist(title,`Generated by MERET. Strategy: ${strategy}. Based on ${events.length} recorded Takeout events. Event counts are not verified completed plays.`,publishTracks,googleToken,(added,total)=>setPublishProgress(total?added/total*100:0));
      setPublishResult(result);
    }catch(error){setYoutubeError(error instanceof Error?error.message:"Playlist publishing failed.");}
    finally{setPublishBusy(false);}
  };

  const download=(format:"m3u"|"csv"|"json")=>{
    const content=format==="m3u"?playlistM3u(title,publishTracks):format==="csv"?playlistCsv(publishTracks):JSON.stringify({name:title,strategy,tracks:publishTracks.map((item,index)=>({position:index+1,title:item.track.track,artist:item.track.artist,recordedEvents:item.count,latestEvent:new Date(item.latestMs).toISOString(),youtubeMusicUrl:item.track.url}))},null,2);
    const blob=new Blob([content],{type:format==="m3u"?"audio/x-mpegurl":format==="csv"?"text/csv":"application/json"});
    const url=URL.createObjectURL(blob);const anchor=document.createElement("a");anchor.href=url;anchor.download=`${title.toLocaleLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"meret-playlist"}.${format}`;document.body.append(anchor);anchor.click();anchor.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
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
  return <section className="page-panel">
    <div className="playlist-builder-hero"><div><span className="card-kicker">MERET / PLAYLIST STUDIO</span><h2>Build a mix from <em>your history.</em></h2><p>Choose the signal that shapes the sequence. Every generated list is reproducible from the selected event range.</p></div><div className="playlist-builder-stamp"><Disc3 size={24}/><strong>{generated.length} TRACKS</strong><small>{formatNumber(generated.reduce((sum,item)=>sum+item.count,0))} recorded events represented</small></div></div>
    <div className="playlist-builder-controls">
      <label><span>PLAYLIST NAME</span><input value={title} onChange={event=>setTitle(event.target.value)} maxLength={64}/></label>
      <label><span>BUILD STRATEGY</span><select value={strategy} onChange={event=>setStrategy(event.target.value as PlaylistStrategy)}><option value="discovery">Discovery · low-frequency tracks + artist variety</option><option value="recent">Recent · latest appearances first</option><option value="repeats">Familiar · most recorded tracks first</option><option value="sequence">Sequence · follow observed transitions</option></select></label>
      <label><span>TRACK LIMIT · {limit}</span><input type="range" min="5" max="50" step="5" value={limit} onChange={event=>setLimit(Number(event.target.value))}/></label>
    </div>
    <div className="playlist-preview">
      <div className="playlist-cover"><span>MERET / MIXTAPE</span><Disc3 size={62}/><strong>{title||"Untitled mix"}</strong><small>{strategy.toUpperCase()} · {generated.length} TRACKS</small></div>
      <div className="playlist-preview-list"><div className="playlist-preview-head"><div><span className="card-kicker">GENERATED SEQUENCE</span><h3>{title||"Untitled mix"}</h3></div><div className="playlist-export"><button type="button" onClick={()=>download("m3u")} disabled={!generated.length}>Export M3U</button><button type="button" onClick={()=>download("csv")} disabled={!generated.length}>CSV</button><button type="button" onClick={()=>download("json")} disabled={!generated.length}>JSON</button></div></div>
        {publishTracks.map((item,index)=><div className="playlist-track generated-track" key={item.key}><span className="playlist-index">{String(index+1).padStart(2,"0")}</span><div><strong>{item.track.track}</strong><small>{item.track.artist??"Artist unresolved"} · {item.count} recorded events</small></div><span className="generated-date">{new Date(item.latestMs).toLocaleDateString(undefined,{dateStyle:"medium"})}</span><TrackLink item={item.track} label="Open track on YouTube Music"/></div>)}
        {!generated.length&&<p className="empty-state">No tracks are available for this strategy in the selected range. Sequence mode needs matching observed transitions.</p>}
      </div>
    </div>
    {unresolvedTracks.length>0&&<section className="video-id-resolver">
      <div><span className="card-kicker">TRACK MATCHING / MANUAL REVIEW</span><h3>{unresolvedTracks.length} tracks need a YouTube video ID</h3><p>Search YouTube Music, verify the exact recording, then paste its video URL or 11-character ID. MERET will not guess between remixes, covers or live versions.</p></div>
      {unresolvedTracks.map(item=><label className="video-id-row" key={item.key}><span><strong>{item.track.track}</strong><small>{item.track.artist??"Artist unresolved"}</small></span><a href={storeSearchLinks(item.track.track,item.track.artist).youtubeMusic} target="_blank" rel="noreferrer">Search YouTube Music <ExternalLink size={11}/></a><input value={manualVideoIds[item.key]??""} onChange={event=>setManualVideoIds(previous=>({...previous,[item.key]:event.target.value}))} placeholder="Paste video URL or ID" aria-label={`YouTube video ID for ${item.track.track}`}/><small>{extractYouTubeVideoId(manualVideoIds[item.key]??"")?"Verified ID format · included in publish preview":"No valid ID · will be skipped"}</small></label>)}
    </section>}
    <section className="youtube-publish-panel">
      <div className="youtube-publish-heading"><div><span className="card-kicker">YOUTUBE MUSIC / PUBLISHER</span><h3>Put this mix in your library.</h3><p>Connect your Google account to create a private YouTube playlist. It should appear in YouTube Music under the same account. MERET never sees your Google password.</p></div><div className="youtube-publish-mark"><Radio size={25}/><span>OFFICIAL API</span></div></div>
      <details className="youtube-oauth-setup"><summary>How to configure Google OAuth (one-time)</summary><ol><li>Create a project in <a href="https://console.cloud.google.com/" target="_blank" rel="noreferrer">Google Cloud Console</a> and enable YouTube Data API v3.</li><li>Configure the OAuth consent screen and add your account as a test user while the app is in Testing.</li><li>Create a Web application OAuth client ID.</li><li>Add authorised JavaScript origins: https://cryogenicdeadfrost.github.io and http://localhost:5173.</li><li>Paste the client ID below. Never paste a client secret into MERET.</li></ol><a href="https://github.com/cryogenicdeadfrost/meret/blob/main/docs/YOUTUBE_PUBLISHING.md" target="_blank" rel="noreferrer">Full setup and limitations <ExternalLink size={11}/></a></details>
      <label className="google-client-field"><span>GOOGLE OAUTH WEB CLIENT ID</span><input value={googleClientId} onChange={event=>{setGoogleClientId(event.target.value);setGoogleToken(null);}} placeholder="123456789-….apps.googleusercontent.com" autoComplete="off" spellCheck={false}/></label>
      <div className="youtube-publish-actions">
        <button type="button" className="library-details" onClick={connectGoogle} disabled={googleBusy||!identityReady||!googleClientId.trim()}>{googleBusy?"Waiting for Google…":googleToken?"Reconnect Google account":"Connect Google account"}</button>
        <span className={googleToken?"google-connected":"google-disconnected"}>{googleToken?"Authorised for this tab only":"No Google account connected"}</span>
        <button type="button" className="youtube-publish-button" onClick={publishToYouTube} disabled={!googleToken||!publishTracks.some(item=>item.track.videoId)||publishBusy}>{publishBusy?"Publishing…":"Create private YouTube playlist"}</button>
      </div>
      <p className="youtube-publish-note">Publishing uses the original video IDs in Takeout. Tracks without an original or manually reviewed ID are skipped. Duplicate video IDs are added once. A successful YouTube playlist is accessible in YouTube Music when the video is available there. This is not a private YouTube Music-only API.</p>
      {publishBusy&&<div className="progress-wrap"><div className="progress-track"><div className="progress-fill" style={{width:`${publishProgress}%`}}/></div><div className="progress-meta"><span>Sending playlist items</span><span>{publishProgress.toFixed(0)}%</span></div></div>}
      {youtubeError&&<output className="catalogue-error">{youtubeError}</output>}
      {publishResult&&<div className="youtube-publish-result"><strong>{publishResult.added} tracks added to your playlist</strong><a href={publishResult.playlistUrl} target="_blank" rel="noreferrer">Open in YouTube Music <ExternalLink size={12}/></a><small>{publishResult.skippedWithoutVideoId} without original video IDs · {publishResult.skippedDuplicateVideoId} duplicate video IDs · {publishResult.failed.length} failed inserts</small>{publishResult.failed.map((item,index)=><small key={index}>{item.title}: {item.reason}</small>)}</div>}
    </section>
    <p className="playlist-export-note">Exports are local files. M3U entries use available YouTube Music URLs. Spotify, Apple Music and Deezer still require their own authorised publishing adapters.</p>
    <div className="session-mixes-heading"><SectionTitle index="SESSION MIXTAPE" eyebrow="CO-OCCURRENCE PLAYLISTS" title="Tracks that repeatedly share a session" detail="These existing mixes are built from repeated same-session co-occurrence, not album or genre metadata."/></div>
    <div className="playlist-note"><Sparkles size={16}/><span>The export has no album IDs, genre tags or audio embeddings. These mixes represent temporal co-occurrence, not confirmed album/theme similarity.</span></div>
    <div className="playlist-grid">{groups.map((group,i)=><article className="playlist-card" key={group.anchor.videoId??group.anchor.track}><div className="playlist-number">SESSION MIX / {String(i+1).padStart(2,"0")} · {group.support} CO-OCCURRENCE COUNTS</div>
      {[group.anchor,...group.tracks.map(item=>item.track)].map((track,index)=><div className="playlist-track" key={track.videoId??track.track}><span className="playlist-index">{String(index+1).padStart(2,"0")}</span><div><strong>{track.track}</strong><small>{track.artist??"Artist unavailable"}{index>0? ` · ${group.tracks[index-1]?.count??0} shared sessions`:" · anchor track"}</small></div><TrackLink item={track} label="Open track on YouTube Music"/></div>)}
      <div className="playlist-footer"><strong>{group.tracks.length+1} tracks</strong><span>Built from repeated same-session appearances</span></div></article>)}</div>
    {!groups.length&&<p className="empty-state">No repeated session groups with at least three distinct tracks in this time range.</p>}
  </section>;
}


type Experiment = { id:string; title:string; area:string; status:"LIVE PROBE"|"PROTOTYPE"|"DATA REQUIRED"; question:string; logic:string; equation:string; data:string; evaluation:string; caveat:string; paper:string; paperUrl:string; year:string };
const experiments: Experiment[] = [
  {id:"memory",title:"Repeat-aware memory activation",area:"Cognitive recommendation",status:"LIVE PROBE",question:"Which tracks remain salient after accounting for both repetition and forgetting?",logic:"Every appearance leaves a memory trace. Recent appearances contribute more than old ones, while repeated appearances accumulate. The score is a simple ACT-R-inspired probe, not a reproduction of PISA.",equation:"A(i) = log( Σⱼ (ageⱼ + 1)⁻ᵈ )",data:"Timestamped repeated events and normalized artist/title identities.",evaluation:"Chronological Recall@10, NDCG@10, repeat-vs-novel coverage; compare against most-popular and recency-only baselines.",caveat:"Takeout logs are noisy interaction events, not verified plays. This is an ACT-R-inspired proxy, not a fitted cognitive model.",paper:"Transformers Meet ACT-R: Repeat-Aware and Sequential Listening Session Recommendation (PISA)",paperUrl:"https://arxiv.org/abs/2408.16578",year:"2024"},
  {id:"novelty",title:"Novelty–familiarity frontier",area:"Exposure and feedback loops",status:"LIVE PROBE",question:"Does optimizing for likely repeats collapse discovery?",logic:"Separate tracks already present in the history from tracks not yet observed. Measure how a ranking changes as we reward familiarity versus novelty. With Takeout alone, novelty means unseen in this export, not newly released.",equation:"Novelty@K = |TopK ∩ unseen| / K",data:"Track identities, event counts, timestamps; release dates would improve freshness analysis.",evaluation:"Novelty@10, catalogue coverage, repeat coverage and a Pareto curve against the popularity baseline.",caveat:"No recommendation impressions or exposure logs. We can study historical catalogue novelty, not prove an algorithmic feedback loop caused the behaviour.",paper:"Breaking the Loop: An Empirical Comparison of Strategies for Novelty and Freshness in YouTube Music",paperUrl:"https://doi.org/10.1145/3773078.3831876",year:"2026"},
  {id:"transition",title:"Temporal transition graph",area:"Sequence modelling",status:"LIVE PROBE",question:"Are some tracks reliable predecessors or successors of others?",logic:"Treat each normalized track as a node. Add a directed edge when B follows A on the same local date within 90 minutes. Compare raw edge counts with conditional transition probabilities and shuffled-sequence null models.",equation:"P(B | A) = count(A → B) / count(A)",data:"Ordered timestamped events and a session-gap rule.",evaluation:"Next-item Recall@K, MRR, NDCG; edge lift over the global popularity baseline; permutation significance.",caveat:"An adjacent event does not prove continuous playback or causality. Time-of-day and popularity can create spurious edges.",paper:"Distribution-guided Graph Learning for Sequential Recommendation",paperUrl:"https://doi.org/10.1016/j.ipm.2025.104119",year:"2025"},
  {id:"survival",title:"Return-time survival analysis",area:"Recurrent event statistics",status:"PROTOTYPE",question:"How long does it take before a previously heard track appears again?",logic:"For each track, compute gaps between consecutive recorded appearances. Treat tracks that do not return before the export ends as right-censored rather than pretending their return interval is known. Estimate a Kaplan–Meier survival curve.",equation:"S(t) = Πₜⱼ≤t (1 − dⱼ / nⱼ)",data:"Repeated timestamped events plus a defensible observation-window end.",evaluation:"Median time-to-return when estimable, survival curves by artist or frequency bucket, bootstrap confidence intervals.",caveat:"The export's observation start/end may not equal the true start/end of listening behaviour. Missing history creates left truncation and censoring concerns.",paper:"Time-dependent sequential association rule-based survival analysis",paperUrl:"https://doi.org/10.1016/j.mex.2023.102535",year:"2024"},
  {id:"hawkes",title:"Self-exciting event process",area:"Temporal point processes",status:"PROTOTYPE",question:"Does hearing a track temporarily increase the short-term rate of hearing it again?",logic:"A Hawkes process models event intensity as a baseline rate plus decaying contributions from earlier events. Estimate whether a track has short-lived bursts beyond its long-run frequency.",equation:"λ(t) = μ + Σₜᵢ<t α exp(−β(t − tᵢ))",data:"Accurate event timestamps, enough repeated events per track, and a defined exposure window.",evaluation:"Held-out log-likelihood, time-rescaling residual checks, parameter stability and comparison with Poisson baselines.",caveat:"A fitted self-excitation parameter is not psychological causation. Sparse tracks and incomplete logs can make parameters unidentifiable.",paper:"An explainable machine learning framework for recurrent event data analysis",paperUrl:"https://doi.org/10.1016/j.ejor.2025.09.005",year:"2026"},
  {id:"periodicity",title:"Periodic and multi-scale behaviour",area:"Temporal signal analysis",status:"PROTOTYPE",question:"Do listening events have stable daily or weekly rhythms, or are peaks irregular?",logic:"Aggregate event counts into equal time bins, remove the mean, then inspect spectral power at daily and weekly frequencies. Compare observed peaks with time-shuffled histories.",equation:"P(f) = | Σₜ xₜ exp(−2πift) |²",data:"Timestamped events with consistent timezone handling and enough calendar coverage.",evaluation:"Peak-to-background spectral power, permutation p-values, stability across rolling windows.",caveat:"A spectral peak can reflect routine, platform autoplay, or missing logging. It does not reveal why a person listened.",paper:"CTF4Rec: A cross-view enhanced time-frequency hybrid network for sequential recommendation",paperUrl:"https://doi.org/10.1016/j.knosys.2025.114837",year:"2026"},
  {id:"drift",title:"Preference drift and change points",area:"Non-stationary behaviour",status:"LIVE PROBE",question:"Does the distribution of artist or track events change materially over time?",logic:"Compare artist distributions across adjacent time windows using Jensen–Shannon divergence. Then test candidate change points against a block-permutation null so ordinary short-term noise is not mistaken for a taste shift.",equation:"JSD(P,Q) = ½ KL(P‖M) + ½ KL(Q‖M)",data:"Timestamped artist signals; longer history gives more stable estimates.",evaluation:"Windowed JSD, bootstrap intervals, change-point precision on synthetic injected shifts.",caveat:"Topic-channel attribution is incomplete. A shift in the observed distribution is not necessarily a change in underlying taste.",paper:"Sequential recommender systems: A methodological taxonomy and research frontiers",paperUrl:"https://doi.org/10.1016/j.cosrev.2025.100818",year:"2026"},
  {id:"graph",title:"Higher-order sequence motifs",area:"Graph mining",status:"PROTOTYPE",question:"Do short track sequences recur more often than chance would predict?",logic:"Mine length-3 and length-4 motifs from session sequences. Compare their observed counts with shuffled sessions that preserve each track's frequency but destroy local order.",equation:"Lift(m) = P(m observed) / P(m under null)",data:"Sessionized ordered events; enough repeated sessions to support motifs.",evaluation:"Motif lift, permutation p-values with multiple-testing correction, held-out motif recurrence.",caveat:"A repeated motif may be driven by one unusually dense period. Session boundaries and the null model must be stress-tested.",paper:"Exploiting global and local item transition patterns for sequential recommendation",paperUrl:"https://doi.org/10.1016/j.datak.2026.102606",year:"2026"},
  {id:"audio",title:"Content-aware retrieval",area:"Audio representation learning",status:"DATA REQUIRED",question:"Can audio similarity explain transitions that metadata-only models miss?",logic:"Represent tracks with audio embeddings, retrieve representative historical tracks, then combine semantic similarity with temporal context. This is the direction of FactUBR-style retrieval, not something the Takeout JSON can supply by itself.",equation:"score(i) = w₁·similarity(zᵢ,zₕ) + w₂·temporal relevance",data:"Licensed audio features or embeddings, stable track matching and provenance.",evaluation:"Ablate content vs temporal retrieval; Recall@K, NDCG@K, catalogue coverage and cold-start performance.",caveat:"No audio, genre, mood or acoustic features are present in this export. Do not fabricate them from titles.",paper:"Improving Music Recommendation With Fine-Grained Content-Based Behavior Retrieval (FactUBR)",paperUrl:"https://doi.org/10.1109/TCYB.2026.3651813",year:"2026"},
  {id:"multimodal",title:"Multi-view interest disentanglement",area:"Causal and multimodal modelling",status:"DATA REQUIRED",question:"Can stable taste, context, popularity and external exposure be separated?",logic:"A causal or multi-view model would separate user preference from time context, item popularity and exposure. A single Takeout history only shows selected events, so the confounders needed for causal identification are absent.",equation:"Observed event = preference + context + exposure + noise",data:"Multiple users, catalogue metadata, recommendation impressions and ideally controlled exposure.",evaluation:"Cross-user temporal holdout, counterfactual or randomized evaluation, subgroup calibration and ablation.",caveat:"This is a research direction, not identifiable from one user's event log. Correlation is not causal effect.",paper:"Multi-Modal Causal Disentanglement for Multi-Domain Sequential Audio Recommendation",paperUrl:"https://arxiv.org/abs/2611.33628",year:"2026"}
];

function ResearchPage({ events }: { events: readonly MusicEvent[] }) {
  const snapshot=useMemo(()=>buildResearchSnapshot(events),[events]);
  const [selected,setSelected]=useState("memory");
  const [paperMode,setPaperMode]=useState(false);
  const active=experiments.find(item=>item.id===selected)??experiments[0];
  if(!active)return <section className="page-panel"><p className="empty-state">No research experiments configured.</p></section>;
  const recent=snapshot.recentTen;
  const papers=[
    {date:"25 Nov 2026",title:"Multi-Modal Causal Disentanglement for Multi-Domain Sequential Audio Recommendation",venue:"arXiv:2611.33628",url:"https://arxiv.org/abs/2611.33628",focus:"Separating behavioural domains and confounding signals."},
    {date:"27 Sep 2026",title:"Breaking the Loop: An Empirical Comparison of Strategies for Novelty and Freshness in YouTube Music",venue:"ACM RecSys 2026",url:"https://doi.org/10.1145/3773078.3831876",focus:"Novelty, freshness and recommender feedback loops."},
    {date:"Jul 2026",title:"Exploiting global and local item transition patterns for sequential recommendation",venue:"Data & Knowledge Engineering",url:"https://doi.org/10.1016/j.datak.2026.102606",focus:"Combining local sequence transitions with global item patterns."},
    {date:"May 2026",title:"Improving Music Recommendation With Fine-Grained Content-Based Behavior Retrieval",venue:"IEEE Transactions on Cybernetics",url:"https://doi.org/10.1109/TCYB.2026.3651813",focus:"Fine-grained temporal retrieval of representative listening history."},
    {date:"Mar 2026",title:"PHDEA4SR: Enhancing sequential recommendation with periodicity and high-order dependencies",venue:"Information Fusion",url:"https://doi.org/10.1016/j.inffus.2025.103862",focus:"Periodic dependencies and higher-order sequence structure."},
    {date:"Feb 2026",title:"Sequential recommender systems: A methodological taxonomy and research frontiers",venue:"Computer Science Review",url:"https://doi.org/10.1016/j.cosrev.2025.100818",focus:"Survey of sequential, temporal, graph and representation methods."},
    {date:"16 Jan 2026",title:"An explainable machine learning framework for recurrent event data analysis",venue:"European Journal of Operational Research",url:"https://doi.org/10.1016/j.ejor.2025.09.005",focus:"Interpretable point-process decomposition for recurrent events."},
    {date:"03 Jan 2026",title:"CTF4Rec: A cross-view enhanced time-frequency hybrid network for sequential recommendation",venue:"Knowledge-Based Systems",url:"https://doi.org/10.1016/j.knosys.2025.114837",focus:"Frequency-domain and temporal patterns in sequences."},
    {date:"NeurIPS 2025",title:"TV-Rec: Time-Variant Convolutional Filter for Sequential Recommendation",venue:"NeurIPS 2025",url:"https://papers.nips.cc/paper_files/paper/2025/hash/ed31c00af5238b649171d64718c92cb2-Abstract-Conference.html",focus:"Position-dependent temporal filters for sequence modelling."},
    {date:"23 Jul 2025",title:"Beyond the past: Leveraging Audio and Human Memory for Sequential Music Recommendation",venue:"arXiv:2507.17356",url:"https://arxiv.org/abs/2507.17356",focus:"Combining memory-inspired recommendation with audio content."}
  ];
  const activation=snapshot.activationTop.slice(0,5);
  const statValue=active.id==="memory"?`${activation.length} ranked`:active.id==="novelty"?`${snapshot.recentTenUniqueTracks} distinct / 10`:active.id==="transition"?`${snapshot.transitions.length} edges`:active.id==="survival"?`${snapshot.returnGapsMs.length} return gaps`:active.id==="hawkes"?snapshot.burstiness===null?"Insufficient data":snapshot.burstiness.toFixed(3):active.id==="periodicity"?`${(snapshot.hourlyEntropyNormalized*100).toFixed(1)}% entropy`:active.id==="drift"?snapshot.artistDriftJs===null?"Needs 60d history":snapshot.artistDriftJs.toFixed(3):active.id==="graph"?`${snapshot.transitions.length} candidate edges`:"External data required";
  return <section className="page-panel research-page">
    <div className="research-hero"><div><div className="card-kicker">MERET / RESEARCH STUDIO · EXPERIMENTAL</div><h2>Not another <em>Wrapped.</em></h2><p>Ten research directions. Explicit hypotheses. Baselines, null models and uncomfortable limitations. Select a method to inspect its logic.</p></div><div className="research-stamp"><span>LAB NOTE</span><strong>R·01</strong><small>Single-user observational study</small></div></div>
    <div className="research-warning"><strong>Research boundary</strong><span>Takeout is an observational event log. It does not contain verified plays, duration, skips, impressions, audio features or other listeners. A result is a measurable association unless a valid design supports a stronger claim.</span></div>
    <div className="research-toolbar"><div><span className="card-kicker">EXPERIMENT CATALOGUE</span><h3>Choose a hypothesis</h3></div><div className="chart-tool-group"><button type="button" className={!paperMode?"selected":""} onClick={()=>setPaperMode(false)}>Methods</button><button type="button" className={paperMode?"selected":""} onClick={()=>setPaperMode(true)}>Recent papers · 10</button></div></div>
    {!paperMode?<><div className="experiment-layout"><div className="experiment-list">{experiments.map((item,index)=><button type="button" key={item.id} className={selected===item.id?"experiment-option active": "experiment-option"} onClick={()=>setSelected(item.id)}><span className="experiment-number">{String(index+1).padStart(2,"0")}</span><span className="experiment-option-main"><strong>{item.title}</strong><small>{item.area}</small></span><span className={item.status==="LIVE PROBE"?"experiment-status live":item.status==="PROTOTYPE"?"experiment-status prototype":"experiment-status blocked"}>{item.status}</span></button>)}</div>
      <article className="experiment-detail"><div className="experiment-detail-head"><div><span className="card-kicker">{active.area} / EXPERIMENT {String(experiments.indexOf(active)+1).padStart(2,"0")}</span><h3>{active.title}</h3></div><span className={active.status==="LIVE PROBE"?"experiment-status live":active.status==="PROTOTYPE"?"experiment-status prototype":"experiment-status blocked"}>{active.status}</span></div>
        <div className="experiment-question"><span>RESEARCH QUESTION</span><p>{active.question}</p></div>
        <div className="experiment-block"><h4>In plain English</h4><p>{active.logic}</p></div>
        <div className="experiment-equation"><span>MODEL / QUANTITY</span><code>{active.equation}</code></div>
        <div className="experiment-two-col"><div className="experiment-block"><h4>What data does it need?</h4><p>{active.data}</p></div><div className="experiment-block"><h4>How do we test it?</h4><p>{active.evaluation}</p></div></div>
        <div className="experiment-caveat"><strong>Failure mode / limitation</strong><p>{active.caveat}</p></div>
        <div className="experiment-paper"><span>RELATED PAPER · {active.year}</span><a href={active.paperUrl} target="_blank" rel="noreferrer">{active.paper} <ExternalLink size={12}/></a></div>
        <div className="experiment-live"><span>AVAILABLE IN THIS DATASET</span><strong>{statValue}</strong><small>{active.id==="memory"?"A recency-weighted memory proxy is computed from all events in the selected range.":active.id==="novelty"?`The ten newest events are shown below; ${snapshot.recentTenUniqueTracks} are distinct track identities within that window.`:active.id==="transition"?"Existing adjacent-event transitions are summarized in the Patterns view.":active.id==="survival"?"Observed consecutive return gaps are available; a censor-aware Kaplan–Meier estimator is still under implementation.":active.id==="hawkes"?"Burstiness is a descriptive diagnostic, not a fitted Hawkes process.":active.id==="periodicity"?"Normalized hourly entropy is a descriptive baseline; spectral significance tests are not yet run.":active.id==="drift"?"Jensen–Shannon divergence compares two adjacent 30-day artist windows when both contain data.":active.id==="graph"?"Candidate one-step edges exist; motif null-model testing remains future work.":"This needs external or multi-user data and is deliberately not simulated."}</small></div>
      </article></div>
      <div className="research-lower-grid"><article className="analysis-card"><SectionTitle index="R1" eyebrow="RECENT EVENT WINDOW" title="The ten newest recorded events" detail="These are the most recent ten events in the selected date range, not the ten most popular tracks."/>
        {recent.length?recent.map((event,index)=><div className="recent-event" key={`${event.timestamp}-${index}`}><span>{String(index+1).padStart(2,"0")}</span><div><strong>{event.track}</strong><small>{event.artist??"Artist unresolved"} · {dateLabel(event.timestamp)}</small></div><TrackLink item={event} label="Open track"/></div>):<p className="empty-state">No timestamped events in this range.</p>}
      </article><article className="analysis-card"><SectionTitle index="R2" eyebrow="MEMORY PROBE" title="Top five activation scores" detail="ACT-R-inspired recency/frequency proxy. Not a cognitive parameter fit."/>
        {activation.map((track)=><div className="rank-row" key={track.key}><span>{track.title}<small className="subrank">{track.artist??"Artist unresolved"} · {track.count} events</small></span><strong>{track.activation.toFixed(3)}</strong></div>)}
        {!activation.length&&<p className="empty-state">Import music history to calculate activation.</p>}
      </article></div>
    </>:<div className="paper-list">{papers.map((paper,index)=><article className="paper-card" key={paper.title}><span className="paper-index">{String(index+1).padStart(2,"0")}</span><div><div className="paper-meta">{paper.date} · {paper.venue}</div><h4>{paper.title}</h4><p>{paper.focus}</p><a href={paper.url} target="_blank" rel="noreferrer">Read paper <ExternalLink size={12}/></a></div></article>)}</div>}
    <div className="research-method-note"><strong>Protocol, not theatre.</strong><span>Every predictive experiment should use chronological train/test splits, simple baselines, an explicit null model where possible, and uncertainty estimates. We do not report accuracy until the evaluation protocol is actually run.</span></div>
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
  const nav: {id:Page;label:string;icon:typeof Music2}[]=[{id:"overview",label:"Overview",icon:Activity},{id:"tracks",label:"Tracks",icon:Disc3},{id:"artists",label:"Artists",icon:Users},{id:"patterns",label:"Patterns",icon:Layers3},{id:"playlists",label:"Session playlists",icon:Disc3},{id:"forecast",label:"Next up",icon:TrendingUp},{id:"research",label:"Research lab",icon:Sparkles},{id:"data",label:"Raw events",icon:Radio}];
  return <section className="dashboard">
    <div className="dashboard-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> HISTORY ANALYSED / {rangeLabel}</div><h2>Your music,<br/><em>under the microscope.</em></h2></div><p className="file-label">{fileName} · {formatNumber(summary.totalRecords)} source records</p></div>
    <div className="dashboard-controls"><div className="dataset-tabs" role="tablist" aria-label="Analysis section">{nav.map(item=>{const Icon=item.icon;return <button type="button" key={item.id} className={page===item.id?"active":""} onClick={()=>{setPage(item.id);setSelectedArtist(null);}}><Icon size={14}/>{item.label}</button>;})}</div><div className="range-switch" aria-label="Analysis date range">{(["all","90d","30d","7d"] as const).map(v=><button type="button" key={v} className={range===v?"active":""} onClick={()=>{setRange(v);setCustomFrom("");setCustomTo("");setSelectedArtist(null);}}>{v==="all"?"All time":v==="90d"?"90 days":v==="30d"?"30 days":"7 days"}</button>)}<label className="date-filter">FROM <input type="datetime-local" value={customFrom} onChange={e=>{setCustomFrom(e.target.value);setRange("all");}}/></label><label className="date-filter">TO <input type="datetime-local" value={customTo} onChange={e=>{setCustomTo(e.target.value);setRange("all");}}/></label></div></div>
    {selected&&page==="artists"?<ArtistDetail artist={selected} events={events} onBack={()=>setSelectedArtist(null)}/>:page==="overview"?<Overview events={events} music={summary.music}/>:page==="tracks"?<TracksPage events={events}/>:page==="artists"?<ArtistsPage events={events} onSelect={setSelectedArtist}/>:page==="patterns"?<PatternsPage music={summary.music} events={events}/>:page==="playlists"?<PlaylistsPage music={summary.music} events={events}/>:page==="forecast"?<ForecastPage events={events}/>:page==="research"?<ResearchPage events={events}/>:<DataPage events={events}/>}
    <div className="diagnostics"><span><strong>{formatNumber(summary.diagnostics.missingTimestamp)}</strong> missing timestamps</span><span><strong>{formatNumber(summary.diagnostics.missingTitle)}</strong> missing titles</span><span><strong>{formatNumber(summary.diagnostics.excludedCommunityPosts)}</strong> community posts excluded</span><span>Time zone: device local</span></div>
    <p className="caveat"><Activity size={13}/> Takeout records events, not verified full plays. No listening minutes or causal claims are inferred. Track links open YouTube Music or provider search pages. Catalogue enrichment is optional and sends only the selected track query to Apple.</p>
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
    <nav className="topbar"><a className="wordmark" href="/" aria-label="MERET home">MERET<span>✳</span></a><div className="nav-meta"><span className="version-tag">V6 / MUSIC INTELLIGENCE</span></div></nav>
    <section className="hero"><div className="eyebrow"><span className="eyebrow-line"/> PERSONAL MUSIC INTELLIGENCE</div><h1>Your listening.<br/><em>Decoded in detail.</em></h1><p className="hero-copy">Artist catalogues, replay behaviour, temporal patterns and session-built mixes. Less vanity metrics. More actual forensic listening analysis.</p><ImportPanel onImported={(summary,name)=>setAnalysis({summary,name})}/></section>
    {analysis&&<><div className="dataset-tabs source-tabs"><button type="button" className={dataset==="music"?"active":""} onClick={()=>setDataset("music")}><Music2 size={14}/> YouTube Music <span>{short(analysis.summary.music.events)}</span></button><button type="button" className={dataset==="youtube"?"active":""} onClick={()=>setDataset("youtube")}><Video size={14}/> YouTube <span>{short(analysis.summary.youtube.events)}</span></button></div>{dataset==="music"?<MusicDashboard summary={analysis.summary} fileName={analysis.name}/>:<YoutubeDashboard summary={analysis.summary}/>}</>}
    <footer className="footer"><span>MERET / YOUR HISTORY, WITHOUT THE GUESSWORK</span><span><Clock3 size={13}/> EVENT-BASED · LOCAL TIMEZONE</span></footer>
  </main>;
}
