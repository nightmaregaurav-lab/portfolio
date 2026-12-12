"use client";

import { useEffect, useState } from "react";
import { isChildLockActive, setChildLockActive } from "@/lib/childLock";

export function useChildLock() {
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    function syncFromStorage() {
      setIsActive(isChildLockActive());
    }

    syncFromStorage();
    window.addEventListener("storage", syncFromStorage);
    return () => window.removeEventListener("storage", syncFromStorage);
  }, []);

  function toggle() {
    const nextIsActive = !isChildLockActive();
    setChildLockActive(nextIsActive);
    setIsActive(nextIsActive);
  }

  return { isActive, toggle };
}
