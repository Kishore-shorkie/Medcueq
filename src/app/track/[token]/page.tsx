"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQueueStream } from "@/hooks/useQueueStream";
import { LiveQueueView } from "@/components/patient/LiveQueueView";
import type { LiveQueueStage } from "@/components/patient/JourneyStepper";

export default function TrackTokenPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const tokenParam = decodeURIComponent(params?.token || "D-025").toUpperCase();
  const { snapshot } = useQueueStream();
  const [previewStage, setPreviewStage] = useState<LiveQueueStage>("waiting");

  const token = snapshot?.tokens.find(
    (t) => t.tokenNumber.toUpperCase() === tokenParam
  );
  const waitingMatch = snapshot?.waitingTokens.find(
    (t) => t.tokenNumber.toUpperCase() === tokenParam
  );

  const isLive = Boolean(token);
  const derivedStage: LiveQueueStage = !isLive
    ? previewStage
    : token?.status === "completed"
    ? "completed"
    : token?.status === "calling" || token?.status === "serving"
    ? "turn"
    : (waitingMatch?.patientsAhead ?? 6) <= 1
    ? "next"
    : "waiting";

  const nowServing =
    snapshot?.activeCalls[0]?.tokenNumber ||
    (derivedStage === "next" ? "D-024" : "D-018");

  return (
    <div className="medicueq-backdrop min-h-dvh">
      <div className="medicueq-shell flex flex-col">
        <LiveQueueView
          tokenNumber={tokenParam}
          doctorName={token?.doctorName || "Dr. Kumar"}
          cabin={token?.cabin || "Cabin 2"}
          departmentName={token?.departmentName || "General OPD"}
          patientsAhead={
            isLive
              ? waitingMatch?.patientsAhead ?? 0
              : derivedStage === "next"
              ? 1
              : derivedStage === "turn"
              ? 0
              : 6
          }
          nowServing={nowServing}
          etaMinutes={
            isLive
              ? waitingMatch?.estimatedWaitMin ?? 15
              : derivedStage === "next"
              ? 4
              : 23
          }
          stage={derivedStage}
          completedAtLabel={
            token?.completedAt
              ? new Date(token.completedAt).toLocaleTimeString([], {
                  hour: "numeric",
                  minute: "2-digit",
                })
              : undefined
          }
          onBack={() => router.push("/track")}
          onDone={() => router.push("/")}
          onBookAnother={() => router.push("/")}
          onStagePreview={setPreviewStage}
          showPreviewSwitcher={!isLive}
        />
      </div>
    </div>
  );
}
