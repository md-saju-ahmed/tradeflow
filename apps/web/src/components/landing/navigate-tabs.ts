import type { KeyboardEvent } from "react";

export function navigateTabs(event: KeyboardEvent<HTMLDivElement>) {
  const tabs = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
  );
  let index = tabs.indexOf(event.target as HTMLButtonElement);
  if (index < 0) return;
  if (["ArrowRight", "ArrowDown"].includes(event.key))
    index = (index + 1) % tabs.length;
  else if (["ArrowLeft", "ArrowUp"].includes(event.key))
    index = (index - 1 + tabs.length) % tabs.length;
  else if (event.key === "Home") index = 0;
  else if (event.key === "End") index = tabs.length - 1;
  else return;
  event.preventDefault();
  tabs[index].focus();
  tabs[index].click();
}
