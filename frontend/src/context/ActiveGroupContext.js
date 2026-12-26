import { createContext, useContext } from "react";

export const ActiveGroupContext = createContext(null);

export function useActiveGroup() {
  const ctx = useContext(ActiveGroupContext);
  if (!ctx)
    throw new Error("useActiveGroup must be used inside ActiveGroupProvider");
  return ctx;
}
