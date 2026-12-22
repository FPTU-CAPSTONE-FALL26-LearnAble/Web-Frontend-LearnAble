import { afterEach, describe, expect, it } from "vitest";
import { isMarketingPath, isStudentFacingPath, onStudentFacingPage } from "./area";

afterEach(()=>window.history.replaceState({},"","/"));
describe("silent marketing, unchanged student accessibility",()=>{
  it.each(["/","/challenges","/solution","/how-it-works","/accessibility","/register-university","/download"])("silences marketing %s without changing localization",path=>{
    window.history.replaceState({},"",path);
    expect(isMarketingPath(path)).toBe(true);
    expect(isStudentFacingPath(path)).toBe(true);
    expect(onStudentFacingPage()).toBe(false);
  });
  it.each(["/student/login","/schedule","/practice","/learn"])("retains audio eligibility for %s",path=>{
    window.history.replaceState({},"",path);
    expect(onStudentFacingPage()).toBe(true);
  });
});
