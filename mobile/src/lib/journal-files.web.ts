export async function printJournal(html: string) {
  // Keep private exports in this page. Blank pop-ups can be blocked or handed
  // to a different tab by an embedded browser, instead of showing the export.
  document.getElementById("grace-print-export")?.remove();
  const frame = document.createElement("iframe");
  frame.id = "grace-print-export";
  frame.title = "Grace & Gather — print export";
  frame.setAttribute("aria-hidden", "true");
  frame.setAttribute("sandbox", "allow-same-origin allow-modals");
  frame.style.cssText =
    "position:fixed;left:-10000px;top:0;width:800px;height:600px;border:0;pointer-events:none";
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(
        () => reject(Error("Print document did not load.")),
        10000,
      );
      frame.onload = () => {
        window.clearTimeout(timer);
        resolve();
      };
      frame.onerror = () => {
        window.clearTimeout(timer);
        reject(Error("Could not load the print document."));
      };
      frame.srcdoc = html;
      document.body.appendChild(frame);
    });
    const preview = frame.contentWindow;
    if (!preview || typeof preview.print !== "function")
      throw Error("Printing is not available in this browser.");
    preview.addEventListener("afterprint", () => frame.remove(), {
      once: true,
    });
    preview.focus();
    preview.print();
  } catch (error) {
    frame.remove();
    throw error;
  }
}
export async function shareJournalBackup(uri: string) {
  const link = document.createElement("a");
  link.href = uri;
  link.download = "grace-and-gather-backup.bin";
  document.body.appendChild(link);
  link.click();
  link.remove();
}
