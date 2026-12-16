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
  //   - 12/11(목): 홍길동
  //   - 12/14(월): 미배정      ← skipped
  const parse = (text: string) => {
    const head = text.match(/(\d{4})\s*년\s*(\d{1,2})\s*월/);
    const year = head ? Number(head[1]) : new Date().getFullYear();
    const out: { date: string; name: string }[] = [];
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*[-•*]?\s*(\d{1,2})\/(\d{1,2})\s*(?:\([^)]*\))?\s*[:：]\s*(.+?)\s*$/);
      if (!m) continue;
      const month = Number(m[1]);
      const day = Number(m[2]);
      const name = m[3];
      if (!name || name === "미배정") continue;
      const d = new Date(year, month - 1, day);
      if (d.getMonth() !== month - 1 || d.getDate() !== day) continue;
      const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const at = out.findIndex((e) => e.date === date);
      if (at >= 0) out[at] = { date, name };
      else out.push({ date, name });
    }
    return out;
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
  const waitStable = async () => {
    await sleep(250);
    let last = nameInput.value;
    for (let i = 0; i < 20; i++) {
      await sleep(250);
      if (nameInput.value === last) return;
      last = nameInput.value;
    }
  };

  // Rows of the page's "저장된 스케줄" list: <span>M/D (요일)</span><span>이름</span>.
  const savedNames = () => {
    const map: Record<string, string> = {};
    const heading = Array.from(document.querySelectorAll("h2")).find((h) => (h.textContent || "").includes("저장된 스케줄"));
    heading?.parentElement?.querySelectorAll("div > div").forEach((row) => {
      const spans = row.querySelectorAll("span");
      const m = (spans[0]?.textContent || "").match(/(\d{1,2})\/(\d{1,2})/);
      const name = (spans[1]?.textContent || "").trim();
      if (m && name) map[`${Number(m[1])}/${Number(m[2])}`] = name;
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
  area.placeholder = "🏢 2026년 12월 오피스 호스트\n- 12/11(목): 홍길동\n- 12/14(월): 김철수";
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
    entries = parse(area.value);
    const saved = savedNames();
    list.textContent = "";
    if (!area.value.trim()) {
      list.textContent = "";
    } else if (entries.length === 0) {
      list.append(el("div", "color:#b91c1c", "날짜: 이름 형식의 줄을 찾지 못했어요. (미배정 날짜는 건너뛰어요)"));
    } else {
      list.append(el("div", "font-weight:700;margin-bottom:4px", `${entries.length}건 등록 예정`));
      for (const e of entries) {
        const [, mm, dd] = e.date.split("-");
        const before = saved[`${Number(mm)}/${Number(dd)}`];
        const note = before && before !== e.name ? ` (지금: ${before} → 바뀜)` : before === e.name ? " (이미 같음)" : "";
        list.append(el("div", "", `• ${e.date}  ${e.name}${note}`));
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
      let result = "";
      try {
        setValue(dateInput, e.date);
        await waitFor(() => dateInput.value === e.date, 2000);
        await waitStable();
        setValue(nameInput, e.name);
        await waitFor(() => nameInput.value === e.name, 2000);
        if (dateInput.value !== e.date || nameInput.value !== e.name) throw new Error("입력칸에 값을 넣지 못했어요");
        const msgEl = () => saveBtn.nextElementSibling as HTMLElement | null;
        saveBtn.click();
        // 저장 중… → button enabled again, and a result message appears under it.
        await waitFor(() => saveBtn.disabled || (saveBtn.textContent || "").includes("중"), 1500);
        await waitFor(() => !saveBtn.disabled && !(saveBtn.textContent || "").includes("중"), 20000);
        await waitFor(() => Boolean(msgEl()?.textContent), 2000);
        result = msgEl()?.textContent?.trim() || "";
        if (!result.includes("저장되었습니다")) throw new Error(result || "저장 결과를 확인하지 못했어요");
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
        if (!area.value && parse(t).length > 0) {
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
