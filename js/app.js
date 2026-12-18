/* ==========================================================================
   App: hash router + page renderers. All content comes from window.SITE.
   Routes:
     #/                 intro (full-bleed video + name)
     #/menu             menu (links left, video right)
     #/resume[/<id>]    resume viewer with variant dropdown
     #/projects         projects strip (?skill=X filters)
     #/projects/<slug>  project detail
     #/writing[/<slug>] blog list / post
     #/contact
   ========================================================================== */
(function () {
  const S = window.SITE;
  const { esc, render: md } = window.MD;
  const $ = (sel, el = document) => el.querySelector(sel);

  const stage = $("#stage"), page = $("#page"), goBack = $("#goBack");
  const video = $("#heroVideo"), menu = $("#menu");

  /* ---------- helpers ---------- */
  const urlFor = {
    github: (u) => `https://github.com/${u}`,
    linkedin: (u) => `https://www.linkedin.com/in/${u}`,
  };
  const ext = (u) => (/^https?:/.test(u) ? ' target="_blank" rel="noopener"' : "");
  const posts = () => (S.posts || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const writingOn = () => S.showWriting !== false && (S.posts || []).length > 0;
  const fmtDate = (d) => {
    const t = new Date(d + "T00:00:00");
    return isNaN(t) ? esc(d) : t.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
  };

  // Auto cover for projects without an image: dark field + tracker-style boxes.
  function cover(p) {
    if (p.image) return p.image;
    let h = 0;
    for (const c of p.slug) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const rnd = () => ((h = (h * 1664525 + 1013904223) >>> 0) / 2 ** 32);
    let boxes = "";
    for (let i = 0; i < 5; i++) {
      const x = 20 + rnd() * 300, y = 30 + rnd() * 170, w = 20 + rnd() * 70, hh = 16 + rnd() * 50;
      boxes += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${w.toFixed(0)}" height="${hh.toFixed(0)}" fill="none" stroke="white" stroke-opacity="${(0.35 + rnd() * 0.5).toFixed(2)}"/>`;
      boxes += `<text x="${x.toFixed(0)}" y="${(y - 4).toFixed(0)}" fill="white" fill-opacity=".6" font-family="monospace" font-size="8">#${String(i + 1).padStart(3, "0")}</text>`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#141414"/><g stroke="#ffffff" stroke-opacity=".06">${Array.from({ length: 9 }, (_, i) => `<line x1="${i * 50}" y1="0" x2="${i * 50}" y2="300"/>`).join("")}${Array.from({ length: 7 }, (_, i) => `<line x1="0" y1="${i * 50}" x2="400" y2="${i * 50}"/>`).join("")}</g>${boxes}<text x="20" y="282" fill="white" fill-opacity=".85" font-family="sans-serif" font-size="14" letter-spacing="4">${esc(p.title).toLowerCase()}</text></svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  /* ---------- home stage ---------- */
  const nameLines = S.name.toUpperCase().split(" ");
  $("#bigName").innerHTML = nameLines.map((w) => `<span>${esc(w)}</span>`).join("");
  $("#credit").innerHTML = S.hero.credit || "";

  const menuItems = [
    ["Resume", "#/resume"],
    ["Portfolio", "#/projects"],
    ...(writingOn() ? [["Writing", "#/writing"]] : []),
    ["Contact", "#/contact"],
  ];
  menu.innerHTML =
    `<ul>${menuItems.map(([t, h]) => `<li><a class="hl bar" href="${h}">${esc(t)}</a></li>`).join("")}</ul>` +
    `<div class="menu-about"><p class="menu-name">${esc(S.name)}</p><p class="menu-tagline">${esc(S.tagline || "")}</p><div class="menu-blurb">${md(S.about)}</div></div>`;

  /* ---------- hero video ---------- */
  const frame = $("#videoFrame"), hud = $("#hud"), notice = $("#videoNotice");
  const showNotice = (html) => { notice.innerHTML = html; notice.hidden = !html; };
  video.muted = true;            // must be set as a property, not just the attribute,
  video.defaultMuted = true;     // or some browsers refuse to autoplay
  video.playsInline = true;
  video.setAttribute("webkit-playsinline", "");
  video.addEventListener("error", () =>
    showNotice(`couldn't load <code>${esc(S.hero.video)}</code>.<br>Put your clip there (mp4 / H.264 plays everywhere) or change <code>hero.video</code> in content.js.`)
  );
  video.addEventListener("playing", () => showNotice(""));
  video.src = S.hero.video;

  // Autoplay: try now, try again when data arrives, and if the browser still
  // blocks it, start on the visitor's first click / key / touch / scroll.
  const tryPlay = () => (stage.hidden ? Promise.resolve() : video.play().catch(() => {}));
  video.addEventListener("loadeddata", tryPlay);
  const kick = () => { if (video.paused && !stage.hidden) tryPlay(); };
  ["pointerdown", "keydown", "touchstart", "wheel"].forEach((ev) => window.addEventListener(ev, kick, { passive: true }));
  document.addEventListener("visibilitychange", kick);

  let tracker = null;
  if (S.hero.tracker !== false && window.BlobTracker) {
    tracker = new BlobTracker(video, $("#trackerCanvas"), hud);
    window.__tracker = tracker; // handy for tuning in devtools: __tracker.o.threshold = 30
    tracker.onFail = () => {
      $("#trackerToggle").hidden = true;
      showNotice(location.protocol === "file:"
        ? "the blob tracker can't read video pixels when the page is opened as a file.<br>Run <code>python3 -m http.server</code> in the site folder and open <code>localhost:8000</code>."
        : "the blob tracker can't read this video's pixels (it's on another site without CORS).<br>Host the clip with the site, e.g. <code>assets/hero.mp4</code>.");
    };
  } else {
    $("#trackerToggle").hidden = true;
  }
  $("#trackerToggle").addEventListener("click", (e) => {
    tracker.setEnabled(!tracker.enabled);
    e.currentTarget.textContent = `tracker: ${tracker.enabled ? "on" : "off"}`;
  });

  /* ---------- menu: opens while hovering the name (or the menu itself) ---------- */
  const bigName = $("#bigName");
  let closeTimer = 0;
  const openMenu = () => { clearTimeout(closeTimer); stage.classList.add("menu-open"); };
  const closeSoon = () => { clearTimeout(closeTimer); closeTimer = setTimeout(() => stage.classList.remove("menu-open"), 350); };
  const hoverCapable = window.matchMedia("(hover: hover)").matches;
  if (hoverCapable) {
    [bigName, menu].forEach((el) => {
      el.addEventListener("mouseenter", openMenu);
      el.addEventListener("mouseleave", closeSoon);
    });
  }
  // touch screens (and keyboard): tap / Enter on the name toggles, tap elsewhere closes
  bigName.addEventListener("click", () => {
    if (hoverCapable) return openMenu();
    stage.classList.toggle("menu-open");
  });
  bigName.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openMenu(); } });
  menu.addEventListener("focusin", openMenu);
  menu.addEventListener("focusout", (e) => { if (!menu.contains(e.relatedTarget)) closeSoon(); });
  stage.addEventListener("click", (e) => {
    if (!hoverCapable && !e.target.closest("#bigName, #menu, button")) stage.classList.remove("menu-open");
  });
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && !stage.hidden) stage.classList.remove("menu-open"); });

  /* ---------- pages ---------- */
  const pages = {
    resume(id) {
      const list = S.resumes || [];
      const cur = list.find((r) => r.id === id) || list[0];
      if (!cur) return `<section class="center-page"><h1 class="title">Resume</h1><p>No resumes yet — add one in content.js.</p></section>`;
      const opts = list.map((r) => `<option value="${esc(r.id)}"${r === cur ? " selected" : ""}>${esc(r.label)}</option>`).join("");
      return `
        <section class="resume-page">
          <h1 class="title">Resume</h1>
          <label class="select-bar">
            <span class="sr-only">resume version</span>
            <select id="resumeSelect">${opts}</select>
            <span class="caret" aria-hidden="true">▼</span>
          </label>
          <p class="resume-meta">${cur.updated ? `updated ${esc(cur.updated)} · ` : ""}<a class="hl" href="${esc(cur.file)}" download>download pdf</a> · <a class="hl" href="${esc(cur.file)}" target="_blank" rel="noopener">open in new tab</a></p>
          <div class="paper">
            <object data="${esc(cur.file)}#view=FitH&toolbar=0" type="application/pdf">
              <div class="pdf-missing">
                <p>Can't show <code>${esc(cur.file)}</code> here.</p>
                <p>If the file exists, <a class="hl" href="${esc(cur.file)}" target="_blank" rel="noopener">open it directly</a>. Otherwise drop the PDF at that path.</p>
              </div>
            </object>
          </div>
        </section>`;
    },

    projects(_, q) {
      const skill = q.get("skill");
      const all = S.projects || [];
      const shown = skill ? all.filter((p) => [...(p.skills?.used || []), ...(p.skills?.learned || [])].some((s) => s.toLowerCase() === skill.toLowerCase())) : all;
      const skills = [...new Set(all.flatMap((p) => [...(p.skills?.used || []), ...(p.skills?.learned || [])]))].sort((a, b) => a.localeCompare(b));
      const chips = skills.map((s) => {
        const on = skill && s.toLowerCase() === skill.toLowerCase();
        return `<a class="chip${on ? " on" : ""}" href="#/projects${on ? "" : "?skill=" + encodeURIComponent(s)}">${esc(s)}</a>`;
      }).join("");
      const cards = shown.map((p) => `
        <a class="card" href="#/projects/${esc(p.slug)}">
          <span class="card-title">${esc(p.title)}</span>
          <span class="card-img"><img src="${esc(cover(p))}" alt="" loading="lazy"></span>
          <span class="card-foot"><span class="card-summary">${esc(p.summary || "")}</span><span class="card-arrow" aria-hidden="true">⟶</span></span>
        </a>`).join("");
      return `
        <section class="projects-page">
          <div class="filter" aria-label="filter by skill">
            <span class="filter-label">filter by skill</span>
            <a class="chip${skill ? "" : " on"}" href="#/projects">all</a>${chips}
          </div>
          <div class="band">
            <h1 class="vertical">projects</h1>
            <div class="strip" id="strip">
              ${cards || `<p class="empty">nothing tagged “${esc(skill)}” yet.</p>`}
              ${S.moreProjectsUrl ? `<a class="want-more" href="${esc(S.moreProjectsUrl)}"${ext(S.moreProjectsUrl)}><span class="hl inv">want more?</span><small>github →</small></a>` : ""}
            </div>
          </div>
          <p class="strip-hint">scroll sideways · ${shown.length} project${shown.length === 1 ? "" : "s"}</p>
        </section>`;
    },

    project(slug) {
      const all = S.projects || [];
      const i = all.findIndex((p) => p.slug === slug);
      if (i < 0) return notFound();
      const p = all[i];
      const used = p.skills?.used || [], learned = p.skills?.learned || [];
      const chip = (s) => `<a class="chip" href="#/projects?skill=${encodeURIComponent(s)}">${esc(s)}</a>`;
      const L = p.links || {};
      const links = [
        L.repo && `<a class="hl bar-r" href="${esc(L.repo)}"${ext(L.repo)}>repo</a>`,
        L.live && `<a class="hl bar-r" href="${esc(L.live)}"${ext(L.live)}>live link</a>`,
        L.more ? `<a class="hl bar-r" href="${esc(L.more)}"${ext(L.more)}>more</a>` : p.body ? `<a class="hl bar-r" href="#writeup" data-scroll>more</a>` : "",
      ].filter(Boolean).join("");
      const prev = all[(i - 1 + all.length) % all.length], next = all[(i + 1) % all.length];
      return `
        <article class="project-page">
          <div class="project-hero">
            <div class="project-img"><img src="${esc(cover(p))}" alt="${esc(p.title)}"></div>
            <div class="project-info">
              <h1 class="title">${esc(p.title)}</h1>
              ${p.year || p.role ? `<p class="meta">${[p.year, p.role].filter(Boolean).map(esc).join(" · ")}</p>` : ""}
              <div class="desc">${md(p.description)}</div>
              ${used.length || learned.length ? `
              <dl class="skills">
                ${used.length ? `<dt>built with</dt><dd>${used.map(chip).join("")}</dd>` : ""}
                ${learned.length ? `<dt>learned</dt><dd>${learned.map(chip).join("")}</dd>` : ""}
              </dl>` : ""}
              <nav class="project-links">${links}</nav>
            </div>
          </div>
          ${p.body ? `<section class="prose" id="writeup">${md(p.body)}</section>` : ""}
          ${all.length > 1 ? `<nav class="pager"><a class="hl" href="#/projects/${esc(prev.slug)}">⟵ ${esc(prev.title)}</a><a class="hl" href="#/projects/${esc(next.slug)}">${esc(next.title)} ⟶</a></nav>` : ""}
        </article>`;
    },

    writing() {
      const list = posts();
      return `
        <section class="writing-page">
          <h1 class="title">Writing</h1>
          <ul class="post-list">
            ${list.map((p) => `
              <li><a href="#/writing/${esc(p.slug)}">
                <span class="post-date">${fmtDate(p.date)}</span>
                <span class="post-title">${esc(p.title)}</span>
                <span class="post-summary">${esc(p.summary || "")}</span>
                ${(p.tags || []).length ? `<span class="post-tags">${p.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</span>` : ""}
              </a></li>`).join("")}
          </ul>
        </section>`;
    },

    post(slug) {
      const p = (S.posts || []).find((x) => x.slug === slug);
      if (!p) return notFound();
      const body = p.body ? md(p.body) : p.file ? `<p class="loading" data-md="${esc(p.file)}">loading…</p>` : "";
      return `
        <article class="post-page">
          <p class="post-date">${fmtDate(p.date)}${(p.tags || []).length ? " · " + p.tags.map(esc).join(", ") : ""}</p>
          <h1 class="title">${esc(p.title)}</h1>
          <div class="prose">${body}</div>
        </article>`;
    },

    contact() {
      const c = S.contact || {};
      const rows = [
        c.email && `<a class="hl" href="mailto:${esc(c.email)}">${esc(c.email)}</a>`,
        c.github && `<a class="hl" href="${urlFor.github(c.github)}" target="_blank" rel="noopener">github: ${esc(c.github)}</a>`,
        c.linkedin && `<a class="hl" href="${urlFor.linkedin(c.linkedin)}" target="_blank" rel="noopener">linkedin: ${esc(c.linkedin)}</a>`,
        ...(c.other || []).map((o) => `<a class="hl" href="${esc(o.url)}"${ext(o.url)}>${esc(o.label)}</a>`),
      ].filter(Boolean);
      return `
        <section class="contact-page">
          <h1 class="title contact-bar"><span>Contact</span></h1>
          <div class="contact-list">${rows.join("")}</div>
        </section>`;
    },
  };

  function notFound() {
    return `<section class="center-page"><h1 class="title">not found</h1><p><a class="hl" href="#/">back home</a></p></section>`;
  }

  /* ---------- router ---------- */
  function route() {
    const raw = location.hash.replace(/^#/, "") || "/";
    const [path, qs] = raw.split("?");
    const q = new URLSearchParams(qs || "");
    const parts = path.split("/").filter(Boolean);
    const [root, arg] = parts;

    const isHome = !root || root === "menu";
    stage.hidden = !isHome;
    goBack.hidden = isHome;
    page.hidden = isHome;
    document.body.classList.toggle("on-home", isHome);

    if (isHome) {
      stage.classList.toggle("menu-open", root === "menu"); // #/menu = open on arrival
      document.title = S.name;
      tryPlay();
      tracker && tracker.start();
      return;
    }
    tracker && tracker.stop();
    video.pause();

    let html, title;
    switch (root) {
      case "resume": html = pages.resume(arg); title = "Resume"; goBack.href = "#/"; break;
      case "projects":
        if (arg) { html = pages.project(arg); title = (S.projects.find((p) => p.slug === arg) || {}).title; goBack.href = "#/projects"; }
        else { html = pages.projects(null, q); title = "Projects"; goBack.href = "#/"; }
        break;
      case "writing":
        if (!writingOn()) { html = notFound(); break; }
        if (arg) { html = pages.post(arg); title = (S.posts.find((p) => p.slug === arg) || {}).title; goBack.href = "#/writing"; }
        else { html = pages.writing(); title = "Writing"; goBack.href = "#/"; }
        break;
      case "contact": html = pages.contact(); title = "Contact"; goBack.href = "#/"; break;
      default: html = notFound(); goBack.href = "#/";
    }
    document.title = title ? `${title} — ${S.name}` : S.name;
    page.className = "page enter";
    page.innerHTML = html;
    window.scrollTo(0, 0);
    requestAnimationFrame(() => page.classList.remove("enter"));
    afterRender(root);
  }

  function afterRender(root) {
    const sel = $("#resumeSelect");
    if (sel) sel.addEventListener("change", () => (location.hash = `#/resume/${sel.value}`));
    const obj = $(".paper object");
    if (obj && location.protocol.startsWith("http")) {
      // If the PDF isn't there yet, show the note instead of an empty frame.
      const file = obj.getAttribute("data").split("#")[0];
      fetch(file, { method: "HEAD" }).then((r) => {
        const type = r.headers.get("content-type") || "";
        if (!r.ok || !type.includes("pdf")) obj.replaceWith(...obj.childNodes);
      }).catch(() => {});
    }

    const strip = $("#strip");
    if (strip) {
      // Line the p's stem of the vertical "projects" label up with the summary line under the cards.
      const label = $(".vertical"), band = $(".band");
      const alignLabel = () => {
        const line = $(".card-summary", strip);
        if (!line || !document.body.contains(label)) return;
        // a zero-size marker at the end of the text sits exactly on its baseline
        let mark = $(".baseline-mark", line);
        if (!mark) { mark = document.createElement("span"); mark.className = "baseline-mark"; mark.style.cssText = "display:inline-block;width:0;height:0"; line.append(mark); }
        const gap = band.getBoundingClientRect().bottom - mark.getBoundingClientRect().bottom;
        label.style.marginBottom = `calc(${gap.toFixed(1)}px - 0.065em)`;
      };
      alignLabel();
      window.addEventListener("resize", alignLabel);
      document.fonts && document.fonts.ready.then(alignLabel);
      // vertical wheel scrolls the strip sideways
      strip.addEventListener("wheel", (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && strip.scrollWidth > strip.clientWidth) {
          const atStart = strip.scrollLeft <= 0 && e.deltaY < 0;
          const atEnd = strip.scrollLeft + strip.clientWidth >= strip.scrollWidth - 1 && e.deltaY > 0;
          if (!atStart && !atEnd) { e.preventDefault(); strip.scrollLeft += e.deltaY; }
        }
      }, { passive: false });
    }

    document.querySelectorAll("[data-scroll]").forEach((a) =>
      a.addEventListener("click", (e) => { e.preventDefault(); $(a.getAttribute("href")).scrollIntoView({ behavior: "smooth" }); })
    );

    document.querySelectorAll("[data-md]").forEach(async (el) => {
      try {
        const r = await fetch(el.dataset.md);
        if (!r.ok) throw new Error(r.status);
        el.outerHTML = md(await r.text());
      } catch {
        el.textContent = `couldn't load ${el.dataset.md} (posts in separate files need the site served over http, not opened as a file).`;
      }
    });

    page.focus({ preventScroll: true });
  }

  window.addEventListener("hashchange", route);
  route();
})();
