import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Narrator, type NarrationPage } from "@/features/learn/narration/narrator";
import { FakeAudio, installSpeech } from "@/features/learn/testing/fakes";

const page = (over: Partial<NarrationPage> = {}): NarrationPage => ({
  key: "m:1",
  slideId: "slide-1",
  recorded: true,
  sentences: ["One.", "Two.", "Three."],
  language: "en-US",
  ...over,
});
const unrecorded = (over: Partial<NarrationPage> = {}) => page({ slideId: null, recorded: false, ...over });

describe("Narrator", () => {
  let speech: ReturnType<typeof installSpeech>;
  beforeEach(() => {
    FakeAudio.instances = [];
    vi.stubGlobal("Audio", FakeAudio);
    speech = installSpeech();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("plays the lecturer's recording and reports the end of the page", async () => {
    const narrator = new Narrator(async () => "https://cdn.example.com/slide-1.wav");
    const ended = vi.fn(() => false);
    narrator.onEnded = ended;
    narrator.update(page());
    narrator.play();
    expect(narrator.getState().status).toBe("loading");
    await vi.waitFor(() => expect(narrator.getState().status).toBe("playing"));
    expect(FakeAudio.instances[0].src).toBe("https://cdn.example.com/slide-1.wav");
    expect(speech.spoken).toHaveLength(0);

    FakeAudio.instances[0].end();
    expect(ended).toHaveBeenCalledTimes(1);
    expect(narrator.getState().status).toBe("idle");
  });

  it("pauses a recording, continues it, moves by 10 seconds and follows the speed", async () => {
    const narrator = new Narrator(async () => "https://cdn.example.com/slide-1.wav");
    narrator.update(page());
    narrator.setSpeed(1.5);
    narrator.play();
    await vi.waitFor(() => expect(narrator.getState().status).toBe("playing"));
    const audio = FakeAudio.instances[0];
    expect(audio.playbackRate).toBe(1.5);

    audio.currentTime = 25;
    expect(narrator.seek(-1)).toBe(true);
    expect(audio.currentTime).toBe(15);
    expect(narrator.getState().time).toEqual({ at: 15, total: 60 });
    audio.currentTime = 55;
    narrator.seek(1);
    expect(audio.currentTime).toBe(60);

    narrator.pause();
    expect(audio.pause).toHaveBeenCalled();
    expect(narrator.getState().status).toBe("paused");
    narrator.play();
    expect(FakeAudio.instances).toHaveLength(1);
    expect(audio.play).toHaveBeenCalledTimes(2);
    narrator.setSpeed(2);
    expect(audio.playbackRate).toBe(2);

    narrator.stop();
    expect(audio.currentTime).toBe(0);
    expect(narrator.getState().status).toBe("idle");
  });

  it("reads a page without a recording with the device voice, one sentence after another", () => {
    const narrator = new Narrator(async () => null);
    const ended = vi.fn(() => false);
    narrator.onEnded = ended;
    narrator.update(unrecorded({ language: "vi-VN" }));
    narrator.setSpeed(1.25);
    narrator.play();
    expect(speech.spoken[0]).toMatchObject({ text: "One.", lang: "vi-VN", rate: 1.25 });
    expect(narrator.getState()).toMatchObject({ status: "playing", sentence: 0 });
    speech.spoken[0].onend?.();
    expect(speech.spoken[1].text).toBe("Two.");
    expect(narrator.getState().sentence).toBe(1);
    speech.spoken[1].onend?.();
    speech.spoken[2].onend?.();
    expect(ended).toHaveBeenCalledTimes(1);
    expect(narrator.getState()).toMatchObject({ status: "idle", sentence: 0 });
    expect(FakeAudio.instances).toHaveLength(0);
  });

  it("continues from the sentence it was paused on, and steps a sentence back or forward", () => {
    const narrator = new Narrator(async () => null);
    narrator.update(unrecorded());
    narrator.play();
    speech.spoken[0].onend?.();
    narrator.pause();
    expect(speech.synthesis.cancel).toHaveBeenCalledTimes(1);
    // The sentence that was cut off ends late: it must not start the next one.
    speech.spoken[1].onend?.();
    expect(speech.spoken).toHaveLength(2);

    narrator.play();
    expect(speech.spoken[2].text).toBe("Two.");
    narrator.seek(1);
    expect(speech.spoken[3].text).toBe("Three.");
    narrator.seek(1);
    expect(speech.spoken[4].text).toBe("Three.");
    narrator.pause();
    narrator.seek(-1);
    expect(narrator.getState().sentence).toBe(1);
    expect(speech.spoken).toHaveLength(5);
  });

  it("counts being silenced by another part of LearnAble as a pause", () => {
    const narrator = new Narrator(async () => null);
    narrator.update(unrecorded());
    narrator.play();
    speech.spoken[0].onerror?.({ error: "interrupted" });
    expect(narrator.getState().status).toBe("paused");
    expect(narrator.wantsToPlay).toBe(false);
    narrator.play();
    expect(speech.spoken[1].text).toBe("One.");
  });

  it("lets the device voice take over when the recording cannot be played", async () => {
    const narrator = new Narrator(async () => "https://cdn.example.com/broken.wav");
    narrator.update(page());
    narrator.play();
    await vi.waitFor(() => expect(FakeAudio.instances).toHaveLength(1));
    FakeAudio.instances[0].fail();
    expect(narrator.getState()).toMatchObject({ recordingFailed: true, status: "playing" });
    expect(speech.spoken[0].text).toBe("One.");

    const silent = new Narrator(async () => null);
    silent.update(page({ sentences: [] }));
    silent.play();
    await vi.waitFor(() => expect(silent.getState()).toMatchObject({ recordingFailed: true, status: "error" }));
  });

  it("waits for the text of a page that is still being read from the file", () => {
    const narrator = new Narrator(async () => null);
    narrator.update(unrecorded({ sentences: null }));
    narrator.play();
    expect(narrator.getState().status).toBe("loading");
    expect(speech.spoken).toHaveLength(0);
    narrator.update(unrecorded());
    expect(speech.spoken[0].text).toBe("One.");
  });

  it("keeps playing on the next page, and stays quiet on a page opened while paused", async () => {
    const narrator = new Narrator(async () => null);
    narrator.onEnded = () => true;
    narrator.update(unrecorded({ sentences: ["Only."] }));
    narrator.play();
    speech.spoken[0].onend?.();
    expect(narrator.getState().status).toBe("loading");
    narrator.update(unrecorded({ key: "m:2", sentences: ["Next page."] }));
    await vi.waitFor(() => expect(speech.spoken[1]?.text).toBe("Next page."));

    narrator.pause();
    narrator.update(unrecorded({ key: "m:3", sentences: ["Third page."] }));
    expect(narrator.getState()).toMatchObject({ status: "idle", sentence: 0 });
    expect(speech.spoken).toHaveLength(2);

    // A page the student opens by hand while listening starts after a pause for its heading.
    narrator.keepPlaying(20);
    narrator.update(unrecorded({ key: "m:4", sentences: ["Fourth page."] }));
    expect(speech.spoken).toHaveLength(2);
    await vi.waitFor(() => expect(speech.spoken[2]?.text).toBe("Fourth page."));
  });

  it("says nothing for a page with no recording and no text", () => {
    const narrator = new Narrator(async () => null);
    narrator.update(unrecorded({ sentences: [] }));
    narrator.play();
    expect(narrator.getState().status).toBe("idle");
    expect(narrator.wantsToPlay).toBe(false);
  });
});
