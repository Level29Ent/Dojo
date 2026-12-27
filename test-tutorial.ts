import { act } from "react";

export async function finishTutorialIfOpen() {
  if (!document.querySelector('[aria-label="How to play"]')) return;
  const press = async (label: string) => {
    const b = [...document.querySelectorAll<HTMLButtonElement>("button")].find(b => b.textContent === label || b.getAttribute("aria-label") === label);
    if (b) await act(() => b.click());
  };
  await press("Tutorial paper");
  await press("GOT IT");
  await press("START FIRST FIGHT");
}
