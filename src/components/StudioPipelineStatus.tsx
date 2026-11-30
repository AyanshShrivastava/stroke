import React, { useState } from 'react';
import { CheckCircle2, Eye, MonitorCheck, Wrench } from 'lucide-react';
import type { StudioPipelineStage, StudioVerificationReport } from '../types/mist';

const STAGES: Array<{ id: StudioPipelineStage; label: string }> = [
  { id: 'sketch', label: 'Sketch' },
  { id: 'compile', label: 'Compile' },
  { id: 'inspect', label: 'Chrome Run' },
  { id: 'polish', label: 'Polish' },
  { id: 'verified', label: 'Verify' },
];

export function inferStudioStageFromPhase(phase?: string): StudioPipelineStage | undefined {
  if (!phase) return undefined;
  const p = phase.toLowerCase();
  if (p.includes('final') || p.includes('verified') || p.includes('re-verif')) return 'verified';
  if (p.includes('polish') || p.includes('fixing') || p.includes('inspecting rendered')) return 'polish';
  if (p.includes('headless') || p.includes('browser') || p.includes('screenshot')) return 'inspect';
  if (p.includes('validat') || p.includes('verifying build') || p.includes('repair') || p.includes('compil')) {
    return 'compile';
  }
  return 'sketch';
}

export function StudioPipelineSteps({
  stage,
  phase,
  previewImage,
}: {
  stage?: StudioPipelineStage;
  phase?: string;
  previewImage?: string | null;
}) {
  const activeStage = stage || inferStudioStageFromPhase(phase) || 'sketch';
  const activeIdx = Math.max(0, STAGES.findIndex((s) => s.id === activeStage));

  return (
    <div className="mt-2.5 space-y-2">
      <div className="flex flex-wrap items-center gap-1 text-[10px]">
        {STAGES.map((step, idx) => {
          const isDone = idx < activeIdx;
          const isCurrent = idx === activeIdx;
          return (
            <span
              key={step.id}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium transition-colors ${
                isDone
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : isCurrent
                    ? 'bg-blue-500/20 text-blue-700 ring-1 ring-blue-500/35 dark:text-blue-300'
                    : 'bg-zinc-200/60 text-zinc-500 dark:bg-zinc-800/70 dark:text-zinc-500'
              }`}
            >
              {isDone && <CheckCircle2 className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />}
              <span>{step.label}</span>
            </span>
          );
        })}
      </div>

      {previewImage && (
        <div className="overflow-hidden rounded-lg border border-zinc-200/80 bg-zinc-950/90 dark:border-zinc-800">
          <div className="flex items-center justify-between px-2 py-1 text-[10px] text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3 w-3 text-blue-400" aria-hidden="true" />
              Live Chrome render inspected
            </span>
          </div>
          <img
            src={previewImage}
            alt="Headless Chrome captured preview"
            className="h-28 w-full object-cover object-top"
          />
        </div>
      )}
    </div>
  );
}

export function StudioReportBadge({ report }: { report: StudioVerificationReport }) {
  const [showShot, setShowShot] = useState(false);
  const totalErrors = report.runtimeErrorCount + report.consoleErrorCount;

  return (
    <div className="mt-2 rounded-lg border border-zinc-200/80 bg-zinc-50/80 px-2.5 py-2 text-[10px] dark:border-zinc-800 dark:bg-zinc-950/60">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 font-medium ${
              totalErrors === 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-300'
            }`}
          >
            <MonitorCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>
              {report.chromeAvailable
                ? totalErrors === 0
                  ? 'Chrome Verified · 0 errors'
                  : `Chrome check · ${totalErrors} issue${totalErrors === 1 ? '' : 's'}`
                : 'Build Verified'}
            </span>
          </span>

          {report.polished && (
            <span className="inline-flex items-center gap-1 rounded bg-blue-500/10 px-1.5 py-0.5 font-medium text-blue-700 dark:text-blue-300">
              <Wrench className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
              <span>
                {report.toolCallsUsed && report.toolCallsUsed > 0
                  ? `${report.toolCallsUsed} Studio tool call${report.toolCallsUsed === 1 ? '' : 's'}`
                  : 'Visual polish applied'}
              </span>
            </span>
          )}
        </div>

        {report.screenshotDataUrl && (
          <button
            type="button"
            onClick={() => setShowShot((s) => !s)}
            className="inline-flex items-center gap-1 rounded border border-zinc-300/80 bg-white px-1.5 py-0.5 font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Eye className="h-2.5 w-2.5" aria-hidden="true" />
            <span>{showShot ? 'Hide screenshot' : 'View screenshot'}</span>
          </button>
        )}
      </div>

      {report.polishSummary && (
        <p className="mt-1 text-[10px] text-zinc-500 dark:text-zinc-400 line-clamp-2">
          {report.polishSummary}
        </p>
      )}

      {showShot && report.screenshotDataUrl && (
        <div className="mt-2 overflow-hidden rounded-md border border-zinc-200 dark:border-zinc-800">
          <img
            src={report.screenshotDataUrl}
            alt="Verified Chrome screenshot"
            className="w-full max-h-52 object-cover object-top"
          />
        </div>
      )}
    </div>
  );
}
