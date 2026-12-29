import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Routes, Route } from "react-router";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { PracticeAttemptRoute } from "./PracticeAttemptRoute";
import { practiceDraftKey } from "@/lib/practiceAnswerDrafts";
import { onAnnounce } from "@/shared/a11y/announcer";
import { vi as copy } from "@/shared/strings/vi";
import type { AnswerOperation } from "@/api/assessmentAttempt";
vi.mock("@/api/shortcuts", () => ({getShortcuts: async () => []}));
vi.mock("@/api/gestureConfig", () => ({getGestureConfig: async () => { throw Error("off"); }}));
const server = setupServer();
beforeAll(() => server.listen({onUnhandledRequest:"error"}));
afterAll(() => server.close());
afterEach(() => { server.resetHandlers(); sessionStorage.clear(); });
const key = practiceDraftKey("student", "attempt")!;
const ok = (data: unknown) => HttpResponse.json({success:true,data,message:null,errors:null});
function setup(conflict:boolean, includeAnswer:boolean, terminal = true, reloadSubmitted = false, deadlineMs = 0) {
  const now = new Date();
  const draft = {questionId:"essay",value:"Last answer before timeout",dirty:true,baseRevision:0,conflicted:conflict};
  const prior = conflict ? [{attemptQuestionId:"essay",revision:1,lastOperationId:"other-tab",answer:{kind:"Essay",text:"Other tab answer"},serverSavedAt:now.toISOString()}] : [];
  sessionStorage.setItem(key,JSON.stringify([draft]));
  const attempt = {attemptId:"attempt",sessionId:"session",status:"Active",startedAt:new Date(now.getTime()-60000).toISOString(),deadlineAt:new Date(now.getTime()+deadlineMs).toISOString(),serverNow:now.toISOString(),submittedAt:null,submissionReason:null,questions:[{attemptQuestionId:"essay",position:1,questionType:"Essay",content:"Essay",maxWords:100,options:[],images:[],audio:null,answerFormat:null}],answers:prior};
  const stored = includeAnswer ? [{attemptQuestionId:"essay",revision:2,lastOperationId:"confirmed",answer:{kind:"Essay",text:"Last answer before timeout"},serverSavedAt:now.toISOString()}] : prior;
  const submitted = {...attempt,status:"Submitted",submittedAt:now.toISOString(),submissionReason:"Deadline",answers:stored};
  const writes: AnswerOperation[][] = [];
  const saves: unknown[] = [];
  server.use(
    http.post("*/me/practice-sessions/:id/attempt",()=>ok(reloadSubmitted ? submitted : attempt)),
    http.get("*/me/practice-sessions/:id/attempt",()=>ok(conflict && terminal ? submitted : attempt)),
    http.put("*/me/practice-sessions/:id/answers",async({request})=>{saves.push(await request.json()); return HttpResponse.json({success:false,message:"Attempt not active",data:null,errors:null},{status:409});}),
    http.post("*/me/practice-sessions/:id/submit",async({request})=>{
      const body = await request.json() as {finalAnswers: AnswerOperation[]};
      writes.push(body.finalAnswers);
      return ok({...submitted,answers:includeAnswer ? body.finalAnswers.map(op=>({attemptQuestionId:op.attemptQuestionId,answer:op.answer,revision:op.revision,lastOperationId:op.operationId,serverSavedAt:now.toISOString()})):prior});
    })
  );

  const messages:string[]=[];
  const stop=onAnnounce(m=>messages.push(m));
  render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter initialEntries={["/practice/session"]}><Routes><Route path="/practice/:sessionId" element={<PracticeAttemptRoute candidate={{id:"student",name:"Student"}}/>}/><Route path="/practice/:sessionId/result" element={<h1>Result</h1>}/></Routes></MemoryRouter></QueryClientProvider>);
  return {writes,saves,messages,stop};
}
it("warns instead of announcing success when the deadline receipt omits the final answer",async()=>{
 const {writes,messages,stop}=setup(false,false);
 try {
  expect(await screen.findByText(/server did not confirm all of your latest answers/)).toBeInTheDocument();
  expect(writes[0][0].answer.text).toBe("Last answer before timeout");
  expect(messages).not.toContain(copy.practice.submitted);
  expect(sessionStorage.getItem(key)).toContain("Last answer before timeout");
  fireEvent.click(screen.getByRole("button",{name:"View result"}));
  expect(await screen.findByRole("heading",{name:"Result"})).toBeInTheDocument();
 } finally {stop();}
});
it("positive control confirms the final answer can be included in the receipt",async()=>{
 const {writes,messages,stop}=setup(false,true);
 try {
  expect(await screen.findByRole("heading",{name:"Result"},{timeout:4000})).toBeInTheDocument();
  expect(writes[0][0].answer.text).toBe("Last answer before timeout");
  expect(messages).toContain(copy.practice.submitted);
 } finally {stop();}
});
it("verifies closed status rather than offering impossible conflict choices after deadline",async()=>{
 const {writes,saves,stop}=setup(true,false);
 try {
  expect(await screen.findByText(/server did not confirm all of your latest answers/)).toBeInTheDocument();
  expect(screen.queryByRole("button",{name:"Keep my answer on this device"})).not.toBeInTheDocument();
  expect(screen.queryByRole("button",{name:"Use the server's saved answer"})).not.toBeInTheDocument();
  expect(writes).toHaveLength(0);
  expect(saves).toHaveLength(0);
  expect(screen.getByRole("button",{name:"View result"})).toBeEnabled();
 } finally {stop();}
});
it("keeps the draft and gives a read-only retry if server status is not yet terminal",async()=>{
 const {writes,saves,stop}=setup(true,false,false);
 try {
  const button=await screen.findByRole("button",{name:"Check submission status"});
  await waitFor(()=>expect(button).toBeEnabled());
  fireEvent.click(button);
  await waitFor(()=>expect(button).toBeEnabled());
  expect(writes).toHaveLength(0);
  expect(saves).toHaveLength(0);
  expect(sessionStorage.getItem(key)).not.toBeNull();
 } finally {stop();}
});

it("shows the warning on reload if an already submitted receipt omits a local draft", async () => {
  const {writes,saves,stop}=setup(false,false,true,true);
  try {
    expect(await screen.findByText(/server did not confirm all of your latest answers/)).toBeInTheDocument();
    expect(writes).toHaveLength(0);
    expect(saves).toHaveLength(0);
    expect(sessionStorage.getItem(key)).toContain("Last answer before timeout");
    fireEvent.click(screen.getByRole("link",{name:"View result"}));
    expect(await screen.findByRole("heading",{name:"Result"})).toBeInTheDocument();
  } finally {stop();}
});
it("does not warn on reload if the already submitted receipt contains the local answer", async () => {
  const {writes,saves,stop}=setup(false,true,true,true);
  try {
    expect(await screen.findByRole("heading",{name:"Result"})).toBeInTheDocument();
    expect(writes).toHaveLength(0);
    expect(saves).toHaveLength(0);
    expect(sessionStorage.getItem(key)).toBeNull();
  } finally {stop();}
});
it("uses the read-only matching receipt when the other tab already submitted the desired answer", async () => {
  const {writes,saves,messages,stop}=setup(true,true);
  try {
    expect(await screen.findByRole("heading",{name:"Result"})).toBeInTheDocument();
    expect(messages).toContain(copy.practice.submitted);
    expect(writes).toHaveLength(0);
    expect(saves).toHaveLength(0);
  } finally {stop();}
});

it("switches active conflict controls to a read-only deadline check as the clock expires", async () => {
  const {writes,saves,stop}=setup(true,false,false,false,2200);
  try {
    expect(await screen.findByRole("button",{name:"Keep my answer on this device"})).toBeEnabled();
    expect(await screen.findByRole("button",{name:"Check submission status"},{timeout:4000})).toBeInTheDocument();
    expect(screen.queryByRole("button",{name:"Keep my answer on this device"})).not.toBeInTheDocument();
    expect(writes).toHaveLength(0);
    expect(saves).toHaveLength(0);
    expect(sessionStorage.getItem(key)).not.toBeNull();
  } finally {stop();}
}, 6000);
