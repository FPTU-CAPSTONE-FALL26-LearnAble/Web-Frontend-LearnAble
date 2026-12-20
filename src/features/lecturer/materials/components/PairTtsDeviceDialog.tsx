import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { getMaterialTtsAgents, getMaterialTtsOptions, registerMaterialTtsAgent, revokeMaterialTtsAgent } from "@/api/materialTts";
import { describeError } from "@/app/providers";
import { getAgentStatus } from "../agentStatus";
import { Button } from "@/shared/ui/primitives/button";
import { Input } from "@/shared/ui/primitives/input";
import { Label } from "@/shared/ui/primitives/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/features/shared/AcademicDialog";
import { toast } from "@/shared/ui/primitives/toast";

export function PairTtsDeviceDialog() {
  const [searchParams, setSearchParams] = useSearchParams();
  const open = searchParams.get("pair") === "1";
  return <Dialog open={open} onOpenChange={(value) => { if (!value) { const next = new URLSearchParams(searchParams); next.delete("pair"); setSearchParams(next, { replace: true }); } }}>
    {open ? <PairTtsDeviceContent /> : null}
  </Dialog>;
}

function PairTtsDeviceContent() {
  const [deviceName, setDeviceName] = useState("");
  const [pairing, setPairing] = useState<{ agentId: string; token: string; expiresAt: string } | null>(null);
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!pairing) return;
    const timeout = window.setTimeout(() => setPairing(null), 120_000);
    return () => window.clearTimeout(timeout);
  }, [pairing]);
  const agents = useQuery({ queryKey: ["material-tts", "agents"], queryFn: getMaterialTtsAgents, meta: { silent: true } });
  const ttsOptions = useQuery({ queryKey: ["material-tts", "options"], queryFn: getMaterialTtsOptions });
  const registerDevice = useMutation({
    mutationFn: () => {
      const modelVersion = ttsOptions.data?.modelVersion;
      if (!modelVersion) throw new Error("The model version could not be loaded. Refresh the page and try again.");
      return registerMaterialTtsAgent(deviceName.trim(), modelVersion);
    },
    onSuccess: (registered) => {
      setPairing(registered);
      void queryClient.invalidateQueries({ queryKey: ["material-tts", "agents"] });
    },
    onError: (error) => toast({ title: "Device could not be registered", description: describeError(error) }),
  });
  const revokeDevice = useMutation({
    mutationFn: revokeMaterialTtsAgent,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["material-tts", "agents"] });
      toast({ title: "Device disconnected", description: "This device can no longer receive new audio jobs." });
    },
    onError: (error) => toast({ title: "Device could not be disconnected", description: describeError(error) }),
  });
  const { registered: activeAgents } = getAgentStatus(agents.data ?? []);
  return (
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle variant="accent">Pair your audio device</DialogTitle>
            <DialogDescription>
              Open LearnAble TTS Agent on your computer and select Pair Device. Pairing details are shown for two minutes.
            </DialogDescription>
          </DialogHeader>
          {pairing ? (
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-2"><Label size="exam" htmlFor="tts-agent-id">Agent ID</Label><Input size="exam" id="tts-agent-id" readOnly value={pairing.agentId} /></div>
              <div className="flex flex-col gap-2"><Label size="exam" htmlFor="tts-agent-expiry">Pairing expires at</Label><Input size="exam" id="tts-agent-expiry" aria-describedby="tts-expiry-help" readOnly value={pairing.expiresAt} /><p id="tts-expiry-help" className="text-xs text-muted-foreground">ISO 8601 timestamp · paste the complete value into the app.</p></div>
              <div className="flex flex-col gap-2"><Label size="exam" htmlFor="tts-device-token">Device token</Label><Input size="exam" id="tts-device-token" type="password" readOnly value={pairing.token} /></div>
              <p className="text-sm text-muted-foreground">Paste all three values into Pair Device. Keep your token private. It will be hidden here after you copy it.</p>
              {pairing.token ? <Button size="exam-compact" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(pairing.token);
                  setPairing({ ...pairing, token: "" });
                  toast({ title: "Token copied", description: "Paste it into LearnAble TTS Agent now." });
                } catch {
                  toast({ title: "Token could not be copied", description: "Allow clipboard access for this page and try again." });
                }
              }}>Copy token once</Button> : <p role="status" className="text-sm text-success-foreground">Token copied. Paste it into the app before closing this dialog.</p>}
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-2"><Label size="exam" htmlFor="tts-device-name">Device name</Label><Input size="exam" id="tts-device-name" maxLength={100} value={deviceName} onChange={(event) => setDeviceName(event.target.value)} placeholder="e.g. Lecturer laptop" /></div>
              <p className="text-sm text-muted-foreground">The Windows app and this website must connect to the same server to use these pairing details.</p>
              <Button size="exam-compact" disabled={!deviceName.trim() || !ttsOptions.data?.modelVersion || registerDevice.isPending} onClick={() => registerDevice.mutate()}>
                {registerDevice.isPending ? "Registering…" : "Register device"}
              </Button>
              {ttsOptions.error ? <p role="alert" className="text-sm text-destructive">TTS settings could not be loaded. Refresh the page and try again.</p> : null}
            </div>
          )}
          {activeAgents.length > 0 ? (
            <section className="space-y-2 border-t pt-4" aria-label="Registered devices">
              <h3 className="font-semibold">Registered devices</h3>
              {activeAgents.map((agent) => (
                <div key={agent.agentId} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
                  <span className="text-sm">{agent.deviceName || "Local TTS device"}</span>
                  <Button size="exam-compact" variant="outline" disabled={revokeDevice.isPending} onClick={() => revokeDevice.mutate(agent.agentId)}>Disconnect</Button>
                </div>
              ))}
            </section>
          ) : null}
        </DialogContent>
  );
}
