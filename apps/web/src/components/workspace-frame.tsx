"use client";

import { createContext, type ReactNode } from "react";
import "./workspace-frame.css";

export const WorkspaceContext = createContext(false);

export function WorkspaceFrame({ children }: { children: ReactNode }) {
  return (
    <WorkspaceContext value={true}>
      <div className="workspace-shell mx-auto min-h-screen max-w-7xl md:grid md:grid-cols-[13rem_minmax(0,1fr)]">
        {children}
      </div>
    </WorkspaceContext>
  );
}
