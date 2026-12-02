"use strict";

async function showMathProgress() {
  const entry = document.querySelector("[data-math-entry]");
  const [page, questions] = await Promise.all([
    fetch(entry.href, {cache:"no-store"}),
    fetch(new URL("questions.json", entry.href), {cache:"no-store"}),
  ]);
  if (!page.ok || !questions.ok) return;
  const html = new DOMParser().parseFromString(await page.text(), "text/html");
  const version = html.getElementById("public-release")?.textContent.trim();
  const data = await questions.json();
  const original = data.questions.filter(q => /^paper-(?:[\w]+-)?q\d+$/.test(q.id));
  const paperCount = new Set(original.map(q => q.paperId || "first")).size;
  if (version) document.getElementById("math-version").textContent = "网页版本 " + version;
  if (original.length) document.getElementById("math-progress").textContent = paperCount + " 套试卷 · " + original.length + " 道原题";
}
showMathProgress().catch(() => {
  // The link remains usable when the progress request is unavailable.
});
