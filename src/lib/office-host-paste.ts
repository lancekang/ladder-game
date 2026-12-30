/**
 * Bookmarklet that pastes a copied host schedule into the office host
 * schedule site ("데일리 호스트 스케줄 관리").
 *
 * That site only accepts saves from its own page, so ladder-game cannot
 * register hosts directly. Instead the person copies the schedule here
 * ("📋 당번표 복사"), opens the office host schedule page, and runs this
 * bookmarklet. It reads the copied text, shows a preview, and then, for each
 * date, fills the page's own "날짜 직접 선택" form and presses its 저장 button:
 * the same steps a person would do by hand, with the same access.
 *
 * The site's address is deliberately not written anywhere in ladder-game.
 *
 * `pasteIntoOfficeHost` runs inside that page, so it must stay self-contained:
 * no imports and no references to anything outside its own body.
 */

/** Runs on the office host schedule page. Self-contained: see the file comment. */
export function pasteIntoOfficeHost() {
  const PANEL_ID = "ladder-office-host-paste";
  const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  document.getElementById(PANEL_ID)?.remove();

  // The page's "날짜 직접 선택" form: a date input, a name input and a 저장 button.
  const dateInput = document.querySelector<HTMLInputElement>('input[type="date"]');
  const form = dateInput?.closest("div.bg-slate-900") ?? null;
  const nameInput = form?.querySelector<HTMLInputElement>('input[type="text"]') ?? null;
  const saveBtn = form
    ? Array.from(form.querySelectorAll("button")).find((b) => (b.textContent || "").includes("저장")) ?? null
    : null;
  if (!dateInput || !nameInput || !saveBtn) {
    alert("호스트 입력칸(날짜 직접 선택)을 찾지 못했어요. 오피스 호스트 스케줄 화면에서 실행해 주세요.");
    return;
  }

  // Parses what 「📋 당번표 복사」 (hostScheduleText) copies:
  //   🏢 2026년 12월 오피스 호스트
  //   - 12/11(금): 참가자 1
  //   - 12/14(월): 미배정      ← skipped
  // A copied line whose weekday does not match the date (wrong year) is reported, not registered.
  const DOW = "일월화수목금토";
  const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const label = (date: string) => {
    const [y, m, d] = date.split("-").map(Number);
    return `${m}/${d}(${DOW[new Date(y, m - 1, d).getDay()]})`;
  };
  const parse = (text: string) => {
    const head = text.match(/(\d{4})\s*년\s*(\d{1,2})\s*월/);
    const year = head ? Number(head[1]) : new Date().getFullYear();
    const out: { date: string; name: string }[] = [];
    const bad: string[] = [];
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*[-•*]?\s*(\d{1,2})\/(\d{1,2})\s*(?:\(\s*([일월화수목금토])?[^)]*\))?\s*[:：]\s*(.+?)\s*$/);
      if (!m) continue;
      const month = Number(m[1]);
      const day = Number(m[2]);
      const name = m[4];
      if (!name || name === "미배정") continue;
      const d = new Date(year, month - 1, day);
      if (d.getMonth() !== month - 1 || d.getDate() !== day || (m[3] && DOW[d.getDay()] !== m[3])) {
        bad.push(line.trim());
        continue;
      }
      const date = ymd(year, month, day);
      const at = out.findIndex((e) => e.date === date);
      if (at >= 0) out[at] = { date, name };
      else out.push({ date, name });
    }
    return { year, entries: out, bad };
  };

  // React-controlled inputs ignore plain `.value =`; go through the native setter.
  const setValue = (el: HTMLInputElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    if (setter) setter.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const waitFor = async (check: () => boolean, timeout: number) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      if (check()) return true;
      await sleep(100);
    }
    return check();
  };
  // Picking a date makes the page load that date's saved host into the name box.
  // Wait until the box has stayed the same for a while (or give up after ~6s).
  const waitStable = async () => {
    await sleep(400);
    let last = nameInput.value;
    let quiet = 0;
    for (let i = 0; i < 30 && quiet < 3; i++) {
      await sleep(200);
      if (nameInput.value === last) quiet++;
      else {
        last = nameInput.value;
        quiet = 0;
      }
    }
  };

  // The page's "저장된 스케줄" list shows rows as <span>M/D (요일)</span><span>이름</span>,
  // without a year, and keeps past years too. The weekday tells the years apart:
  // pick the year near today in which that date falls on that weekday.
  const savedByDate = () => {
    const map: Record<string, string> = {};
    const heading = Array.from(document.querySelectorAll("h2")).find((h) => (h.textContent || "").includes("저장된 스케줄"));
    const now = new Date();
    heading?.parentElement?.querySelectorAll("span").forEach((span) => {
      const m = (span.textContent || "").trim().match(/^(\d{1,2})\/(\d{1,2})\s*\(\s*([일월화수목금토])\s*\)$/);
      const name = (span.nextElementSibling?.textContent || "").trim();
      if (!m || !name) return;
      const month = Number(m[1]);
      const day = Number(m[2]);
      let best: { y: number; gap: number } | null = null;
      for (let y = now.getFullYear() + 1; y >= now.getFullYear() - 6; y--) {
        const d = new Date(y, month - 1, day);
        if (d.getMonth() !== month - 1 || DOW[d.getDay()] !== m[3]) continue;
        const gap = Math.abs(d.getTime() - now.getTime());
        if (!best || gap < best.gap) best = { y, gap };
      }
      if (best) map[ymd(best.y, month, day)] ??= name;
    });
    return map;
  };

  /* ---------- panel ---------- */
  const panel = document.createElement("div");
  panel.id = PANEL_ID;
  panel.setAttribute(
    "style",
    "position:fixed;top:16px;right:16px;z-index:2147483647;width:min(420px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;" +
      "background:#fff;color:#111;border:2px solid #111;border-radius:14px;padding:14px;font:14px/1.5 system-ui,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.4)",
  );
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, style: string, text?: string) => {
    const n = document.createElement(tag);
    n.setAttribute("style", style);
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const btnStyle = (bg: string, fg: string) =>
    `padding:8px 12px;border-radius:10px;border:1.5px solid #111;background:${bg};color:${fg};font-weight:700;cursor:pointer`;

  const title = el("div", "font-weight:800;font-size:15px;margin-bottom:6px", "🏢 ladder-game 당번표 붙여넣기");
  const help = el(
    "div",
    "font-size:12px;color:#555;margin-bottom:8px",
    "ladder-game에서 「📋 당번표 복사」한 내용을 붙여 넣으세요. 미리보기를 확인한 뒤 등록하면 날짜마다 이 화면의 저장 버튼을 눌러 줘요.",
  );
  const area = el(
    "textarea",
    "width:100%;min-height:120px;box-sizing:border-box;border:1.5px solid #999;border-radius:10px;padding:8px;font:13px/1.4 ui-monospace,monospace;color:#111;background:#fafafa",
  ) as HTMLTextAreaElement;
  area.placeholder = "🏢 2026년 12월 오피스 호스트\n- 12/11(금): 참가자 1\n- 12/14(월): 참가자 2";
  const list = el("div", "margin:10px 0;font-size:13px");
  const row = el("div", "display:flex;gap:8px;flex-wrap:wrap");
  const run = el("button", btnStyle("#2563eb", "#fff"), "등록") as HTMLButtonElement;
  const close = el("button", btnStyle("#fff", "#111"), "닫기") as HTMLButtonElement;
  const log = el("div", "margin-top:10px;font-size:12px;white-space:pre-wrap");
  row.append(run, close);
  panel.append(title, help, area, list, row, log);
  document.body.append(panel);

  let entries: { date: string; name: string }[] = [];
  let busy = false;
  const render = () => {
    const parsed = parse(area.value);
    entries = parsed.entries;
    const saved = savedByDate();
    list.textContent = "";
    if (!area.value.trim()) {
      list.textContent = "";
    } else if (entries.length === 0 && parsed.bad.length === 0) {
      list.append(el("div", "color:#b91c1c", "날짜: 이름 형식의 줄을 찾지 못했어요. (미배정 날짜는 건너뛰어요)"));
    } else {
      list.append(el("div", "font-weight:700;margin-bottom:4px", `${parsed.year}년 · ${entries.length}건 등록 예정`));
      for (const e of entries) {
        const before = saved[e.date];
        const note = before && before !== e.name ? ` (지금: ${before} → 바뀜)` : before === e.name ? " (이미 같음)" : " (새로 등록)";
        list.append(el("div", "", `• ${e.date} ${label(e.date)}  ${e.name}${note}`));
      }
      for (const line of parsed.bad) {
        list.append(el("div", "color:#b91c1c", `✕ 날짜와 요일이 맞지 않아 건너뛰어요: ${line}`));
      }
    }
    run.disabled = busy || entries.length === 0;
    run.style.opacity = run.disabled ? "0.5" : "1";
  };
  area.addEventListener("input", render);
  close.addEventListener("click", () => panel.remove());

  run.addEventListener("click", async () => {
    if (busy || entries.length === 0) return;
    busy = true;
    area.disabled = true;
    render();
    let ok = 0;
    const lines: string[] = [];
    const show = () => (log.textContent = lines.join("\n"));
    for (const e of entries) {
      lines.push(`⏳ ${e.date} ${e.name} …`);
      show();
      try {
        setValue(dateInput, e.date);
        await waitFor(() => dateInput.value === e.date, 2000);
        await waitStable();
        setValue(nameInput, e.name);
        await waitFor(() => nameInput.value === e.name, 2000);
        await sleep(150);
        if (dateInput.value !== e.date || nameInput.value !== e.name) throw new Error("입력칸에 값을 넣지 못했어요");
        const msgEl = () => saveBtn.nextElementSibling as HTMLElement | null;
        saveBtn.click();
        // Success means the page's own saved list now shows this name on this date.
        // (Its message line is not enough: it can still hold the previous date's result.)
        const saved = await waitFor(() => savedByDate()[e.date] === e.name, 20000);
        if (!saved) {
          const msg = msgEl()?.textContent?.trim();
          throw new Error(msg && !msg.includes("저장되었습니다") ? msg : "저장된 목록에서 확인하지 못했어요");
        }
        ok++;
        lines[lines.length - 1] = `✅ ${e.date} ${e.name}`;
      } catch (err) {
        lines[lines.length - 1] = `❌ ${e.date} ${e.name}: ${err instanceof Error ? err.message : String(err)}`;
      }
      show();
      await sleep(300);
    }
    lines.push(`\n${entries.length}건 중 ${ok}건 등록했어요.`);
    show();
    busy = false;
    area.disabled = false;
    render();
  });

  render();
  area.focus();
  // Prefill from the clipboard when the browser allows it; otherwise the person pastes.
  if (navigator.clipboard?.readText) {
    navigator.clipboard
      .readText()
      .then((t) => {
        if (!area.value && parse(t).entries.length > 0) {
          area.value = t;
          render();
        }
      })
      .catch(() => {});
  }
}

/** `javascript:` URL for the bookmarks bar. */
export function officeHostBookmarkletHref(): string {
  return "javascript:" + encodeURIComponent(`(${pasteIntoOfficeHost.toString()})();void 0`);
}
