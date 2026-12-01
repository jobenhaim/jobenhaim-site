(() => {
  const projects = window.PROJECTS || [];
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (s, el = document) => el.querySelector(s);

  /* ---------- Work grid ---------- */
  const grid = $(".grid");
  grid.innerHTML = projects
    .map(
      (p, i) => `
    <button class="card reveal" data-index="${i}" aria-label="Play ${p.title}">
      <div class="card__media">
        <img src="${p.thumb || ""}" data-vimeo="${p.vimeo}" alt=""${p.focus ? ` style="object-position:${p.focus}"` : ""} loading="${i < 2 ? "eager" : "lazy"}" />
        <span class="card__play">Play</span>
      </div>
      <div class="card__meta">
        <span class="card__title">${p.title}</span>
        <span class="card__type">${p.type || ""}${p.duration ? " · " + p.duration : ""}</span>
      </div>
    </button>`
    )
    .join("");

  // Fill thumbnails for entries added without one
  projects.forEach((p) => {
    if (p.thumb) return;
    fetch(`https://vimeo.com/api/oembed.json?url=https://vimeo.com/${p.vimeo}&width=1280`)
      .then((r) => r.json())
      .then((j) => {
        p.thumb = j.thumbnail_url;
        document.querySelectorAll(`img[data-vimeo="${p.vimeo}"]`).forEach((img) => (img.src = p.thumb));
      })
      .catch(() => {});
  });

  /* ---------- Footer ---------- */
  $(".year").textContent = new Date().getFullYear();
  const clock = $(".clock");
  const tick = () => (clock.textContent = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit" }).format(new Date()));
  tick();
  setInterval(tick, 15000);

  /* ---------- Copy email ---------- */
  document.querySelectorAll(".copy").forEach((btn) => {
    btn.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        btn.textContent = "Copied";
      } catch (err) {
        location.href = "mailto:" + btn.dataset.copy; // clipboard blocked: open mail app instead
        return;
      }
      setTimeout(() => (btn.textContent = "Copy"), 1600);
    });
  });

  /* ---------- Smooth scroll ---------- */
  let lenis = null;
  if (!reduced && window.Lenis) {
    lenis = new Lenis({ lerp: 0.1 });
    window.__lenis = lenis;
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }
  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const target = document.querySelector(a.getAttribute("href"));
      if (!target) return;
      e.preventDefault();
      lenis ? lenis.scrollTo(target, { duration: 1.4 }) : target.scrollIntoView({ behavior: "smooth" });
    });
  });

  /* ---------- Reveals ---------- */
  const ready = () => document.body.classList.add("is-ready");
  requestAnimationFrame(ready);
  setTimeout(ready, 300);
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } }),
    { rootMargin: "0px 0px -8% 0px" }
  );
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));

  /* ---------- Lightbox ---------- */
  const box = $(".lightbox");
  const frame = $(".lightbox__frame");
  let idx = 0, lastFocus = null;
  const load = (i) => {
    idx = (i + projects.length) % projects.length;
    const p = projects[idx];
    frame.classList.toggle("is-vertical", !!p.vertical);
    frame.innerHTML = `<iframe src="https://player.vimeo.com/video/${p.vimeo}?autoplay=1&title=0&byline=0&portrait=0&dnt=1" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="${p.title}"></iframe>`;
    $(".lightbox__title").textContent = p.title;
    $(".lightbox__desc").textContent = p.desc || "";
  };
  const open = (i) => {
    lastFocus = document.activeElement;
    load(i);
    box.hidden = false;
    document.documentElement.style.overflow = "hidden";
    lenis?.stop();
    $(".lightbox__close").focus();
  };
  const close = () => {
    box.hidden = true;
    frame.innerHTML = "";
    document.documentElement.style.overflow = "";
    lenis?.start();
    lastFocus?.focus?.();
  };
  // Inside a claude.ai preview, other sites can't be embedded, so videos open on Vimeo instead
  const linkOut = /claude/.test(location.hostname);
  grid.addEventListener("click", (e) => {
    const c = e.target.closest(".card");
    if (!c) return;
    if (linkOut) {
      const a = document.createElement("a");
      a.href = `https://vimeo.com/${projects[+c.dataset.index].vimeo}`;
      a.target = "_blank";
      a.rel = "noopener";
      a.click();
      return;
    }
    open(+c.dataset.index);
  });
  $(".lightbox__close").addEventListener("click", close);
  $(".lightbox__next").addEventListener("click", () => load(idx + 1));
  $(".lightbox__prev").addEventListener("click", () => load(idx - 1));
  box.addEventListener("click", (e) => { if (e.target === box || e.target.classList.contains("lightbox__stage")) close(); });
  document.addEventListener("keydown", (e) => {
    if (box.hidden) return;
    if (e.key === "Escape") close();
    if (e.key === "ArrowRight") load(idx + 1);
    if (e.key === "ArrowLeft") load(idx - 1);
  });
})();
