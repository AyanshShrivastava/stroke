import React, { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import type { AiStreamProgress, MistProject } from '../../types/mist';
import SearchSourcesCard from '../SearchSourcesCard';
import { StudioReportBadge } from '../StudioPipelineStatus';
import WorkspaceStreamCard from './WorkspaceStreamCard';

interface WorkspaceChatHistoryProps {
  project: MistProject;
  isRefining: boolean;
  streamProgress: AiStreamProgress | null;
  refineElapsed: number;
  onCancelRefine: () => void;
  onOpenFile?: (filePath: string) => void;
}

export default function WorkspaceChatHistory({
  project,
  isRefining,
  streamProgress,
  refineElapsed,
  onCancelRefine,
  onOpenFile,
}: WorkspaceChatHistoryProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [project.chatHistory.length, isRefining]);

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-3 mist-scrollbar">
      {project.chatHistory.map((msg) => (
        <motion.div
          key={msg.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className={`rounded-xl p-3 text-xs leading-relaxed ${
            msg.role === 'user'
              ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800/90 dark:text-zinc-100'
              : 'border border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
          }`}
        >
          <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1">
            {msg.role === 'user' ? 'You' : 'Mist'}
          </p>
          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
          {msg.role === 'assistant' && msg.searchOutcome && (
            <SearchSourcesCard outcome={msg.searchOutcome} compact />
          )}
          {msg.role === 'assistant' && msg.studioReport && (
            <StudioReportBadge report={msg.studioReport} />
          )}
          {msg.changedFiles && msg.changedFiles.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1 font-mono text-[10px]">
              <span className="text-zinc-400 mr-0.5">Updated:</span>
              {msg.changedFiles.map((filePath) =>
                onOpenFile ? (
                  <button
                    key={filePath}
                    type="button"
                    onClick={() => onOpenFile(filePath)}
                    className="rounded border border-blue-200 bg-blue-50/70 px-1.5 py-0.5 text-(--mist-c2) hover:bg-blue-100 dark:border-blue-900/50 dark:bg-blue-950/40 dark:hover:bg-blue-900/60 transition-colors cursor-pointer"
                  >
                    {filePath}
                  </button>
                ) : (
                  <span key={filePath} className="text-(--mist-c2)">
                    {filePath}
                  </span>
                ),
              )}
            </div>
          )}
        </motion.div>
      ))}

      {isRefining && streamProgress && (
        <WorkspaceStreamCard
          streamProgress={streamProgress}
          refineElapsed={refineElapsed}
          onCancelRefine={onCancelRefine}
        />
      )}
      <div ref={bottomRef} />
    </div>
  );
}
