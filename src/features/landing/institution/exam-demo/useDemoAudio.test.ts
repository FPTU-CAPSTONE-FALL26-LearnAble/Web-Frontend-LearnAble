import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MCQ_ID } from "./data";
import { useDemoAudio } from "./useDemoAudio";

class Recording {
  static instances: Recording[]=[];
  onended: (()=>void)|null=null;
  onerror: (()=>void)|null=null;
  pause=vi.fn();
  play=vi.fn(async()=>{});
  constructor(public src:string){Recording.instances.push(this);}
}
afterEach(()=>{cleanup();vi.unstubAllGlobals();Recording.instances=[];});
describe("recorded desktop demo audio",()=>{
  it("reads the bundled question/options in order and cancels the queue on navigation",()=>{
    vi.stubGlobal("Audio",Recording);
    const {result,rerender}=renderHook(({id})=>useDemoAudio(id,true,false),{initialProps:{id:MCQ_ID}});
    expect(Recording.instances).toHaveLength(0);
    act(()=>result.current.play("all"));
    expect(Recording.instances[0].src).toMatch(/stack-question.wav$/);
    act(()=>Recording.instances[0].onended?.());
    expect(Recording.instances[1].src).toMatch(/stack-option-a.wav$/);
    const staleEnd=Recording.instances[1].onended;
    rerender({id:"coding-sum-even"});
    expect(Recording.instances[1].pause).toHaveBeenCalled();
    act(()=>staleEnd?.());
    expect(Recording.instances).toHaveLength(2);
    expect(result.current.playing).toBeNull();
  });
  it("only auto-reads after opt-in and stops while a blocking dialog is open",()=>{
    vi.stubGlobal("Audio",Recording);
    const {result,rerender}=renderHook(({enabled,read})=>useDemoAudio(MCQ_ID,enabled,read),{initialProps:{enabled:true,read:false}});
    expect(Recording.instances).toHaveLength(0);
    rerender({enabled:true,read:true});expect(Recording.instances).toHaveLength(1);
    rerender({enabled:false,read:true});expect(result.current.playing).toBeNull();expect(Recording.instances[0].pause).toHaveBeenCalled();
  });
});
