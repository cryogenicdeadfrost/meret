// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildResearchSnapshot, researchTrackKey } from "./research";
import type { MusicEvent } from "../types/analysis";

function event(track:string, day:number, minute=0):MusicEvent {
  const timestampMs=Date.UTC(2025,0,1)+day*86_400_000+minute*60_000;
  const date=new Date(timestampMs);
  return {track,artist:"Artist",timestamp:date.toISOString(),timestampMs,videoId:track,url:null,hour:date.getUTCHours(),weekday:date.getUTCDay(),dayKey:date.toISOString().slice(0,10)};
}

describe("research experiment snapshot",()=>{
  it("preserves the newest ten events in reverse chronological order",()=>{
    const result=buildResearchSnapshot(Array.from({length:14},(_,i)=>event(`Track ${i}`,i)));
    expect(result.recentTen).toHaveLength(10);
    expect(result.recentTen[0]?.track).toBe("Track 13");
    expect(result.recentTen[9]?.track).toBe("Track 4");\n    expect(result.recentTenUniqueTracks).toBe(10);\n    expect(result.recentTenRepeatEvents).toBe(0);
  });
  it("aggregates repeat-aware activation and consecutive return gaps",()=>{
    const result=buildResearchSnapshot([event("A",0),event("B",1),event("A",2),event("A",3)]);
    expect(result.activationTop[0]?.title).toBe("A");
    expect(result.returnGapsMs).toEqual([2*86_400_000,86_400_000]);\n    expect(result.recentTenUniqueTracks).toBe(3);
  });
  it("counts directed transitions only within the same day and 90-minute window",()=>{
    const result=buildResearchSnapshot([event("A",0),event("B",0,10),event("A",1),event("B",1,120)]);
    expect(result.transitions[0]).toMatchObject({from:"A",to:"B",count:1});
  });
  it("normalizes artist/title identity and keeps entropy bounded",()=>{
    expect(researchTrackKey(event("Song!",0))).toBe(researchTrackKey(event("Song",1)));
    const result=buildResearchSnapshot([event("A",0),event("B",1),event("C",2)]);
    expect(result.hourlyEntropyNormalized).toBeGreaterThanOrEqual(0);
    expect(result.hourlyEntropyNormalized).toBeLessThanOrEqual(1);
  });
  it("returns null drift when adjacent windows are unavailable",()=>{
    expect(buildResearchSnapshot([event("A",0),event("B",1)]).artistDriftJs).toBeNull();
  });
});
