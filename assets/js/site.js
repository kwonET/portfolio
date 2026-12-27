(function () {
  "use strict";

  var INFO = "info/";
  var IMAGES = "assets/images/";       // web-optimized copies (scripts/optimize-images.sh)
  var IMAGES_FALLBACK = "info/images/"; // originals, used if an optimized copy is missing

  var page = document.body.dataset.page;
  var main = document.getElementById("main");

  document.querySelectorAll("[data-nav]").forEach(function (a) {
    if (a.dataset.nav === page) a.classList.add("is-active");
  });

  /* ---------- language (KO / EN) ---------- */
  // English texts live in info/en/ with the same file names as the Korean ones in info/.
  // English is the default on every new visit; a KO / EN choice lasts for this visit only
  // (sessionStorage). An older choice kept in localStorage is cleared so it cannot stick.
  var LANG = "en";
  try {
    localStorage.removeItem("lang");
    if (sessionStorage.getItem("lang") === "ko") LANG = "ko";
  } catch (e) {}
  document.documentElement.lang = LANG;

  // Short interface texts (longer texts are the .md files in info/ and info/en/).
  var T = {
    en: {
      readMore: ["Read more", "Close"],
      viewProject: "View project ↗",
      visitWebsite: "Visit Website ↗",
      watchOnYouTube: "Watch on YouTube ↗",
      play: "Play",
      pause: "Pause",
      playLabel: "Play video",
      pauseLabel: "Pause video",
      artistNote: "Artist's Note",
      myRole: "My Role",
      credits: "Credits",
      director: "Director",
      duration: "Duration",
      sections: "Sections",
      allWorks: "All works",
      enlarge: "Enlarge image",
      lightbox: "Image viewer",
      prev: "Previous image",
      next: "Next image",
      close: "Close",
      intro: "Making the overlooked perceptible through technology, bodily movement, and audience participation.",
      privacy: "For visitor statistics, this site collects IP addresses, approximate location and access information, deleted after 30 days. An external service is used to determine location."
    },
    ko: {
      readMore: ["더 보기", "접기"],
      viewProject: "작품 보기 ↗",
      visitWebsite: "웹사이트 방문 ↗",
      watchOnYouTube: "YouTube에서 보기 ↗",
      play: "재생",
      pause: "일시정지",
      playLabel: "영상 재생",
      pauseLabel: "영상 일시정지",
      artistNote: "작가 노트",
      myRole: "역할",
      credits: "크레딧",
      director: "Director",
      duration: "Duration",
      sections: "섹션",
      allWorks: "전체 작품",
      enlarge: "이미지 크게 보기",
      lightbox: "이미지 보기",
      prev: "이전 이미지",
      next: "다음 이미지",
      close: "닫기",
      intro: "기술과 신체의 움직임, 관객의 참여를 통해 쉽게 지나치는 대상과 관계를 감각할 수 있도록 한다.",
      privacy: "방문 통계를 위해 IP와 대략적인 위치, 접속 정보를 수집하며 30일 후 삭제합니다. 위치 확인에 외부 서비스를 이용합니다."
    }
  }[LANG];

  var langSwitch = el("div", { class: "lang" });
  ["ko", "en"].forEach(function (code, i) {
    if (i) langSwitch.appendChild(el("span", { text: "/", "aria-hidden": "true" }));
    var btn = el("button", {
      type: "button",
      text: code.toUpperCase(),
      "aria-pressed": String(code === LANG),
      class: code === LANG ? "is-active" : ""
    });
    btn.addEventListener("click", function () {
      if (code === LANG) return;
      try { sessionStorage.setItem("lang", code); } catch (e) {}
      location.reload();
    });
    langSwitch.appendChild(btn);
  });
  document.querySelector(".nav").appendChild(langSwitch);

  main.after(el("footer", { class: "footer" }, [el("p", { text: T.privacy })]));

  /* ---------- visit log ---------- */
  // One record per page load, on the live site only. Nothing waits for it, and a failure is ignored.
  // Receiver: supabase/functions/visit
  (function () {
    if (["bomikwon.com", "www.bomikwon.com"].indexOf(location.hostname) < 0) return;
    try {
      fetch("https://bclhltmufdryzencbcge.supabase.co/functions/v1/visit", {
        method: "POST",
        mode: "no-cors",
        keepalive: true,
        body: JSON.stringify({
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          path: (location.pathname + location.hash).slice(0, 300),
          referrer: document.referrer.slice(0, 300)
        })
      }).catch(function () {});
    } catch (e) {}
  })();

  /* ---------- helpers ---------- */

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "class") node.className = attrs[k];
      else if (k === "text") node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }

  function getJSON(path) {
    return fetch(path).then(function (r) {
      if (!r.ok) throw new Error(path + " " + r.status);
      return r.json();
    });
  }

  function getText(path) {
    return fetch(path).then(function (r) {
      if (!r.ok) throw new Error(path + " " + r.status);
      return r.text();
    });
  }

  // Text in the current language; falls back to Korean if the English file is missing.
  function getLocalText(file) {
    if (LANG !== "en") return getText(INFO + file);
    return getText(INFO + "en/" + file).catch(function () { return getText(INFO + file); });
  }

  // Blank-line separated paragraphs; single newlines become line breaks.
  function paragraphs(md) {
    return md.trim().split(/\n\s*\n/).map(function (block) {
      var p = el("p");
      block.trim().split("\n").forEach(function (line, i) {
        if (i) p.appendChild(el("br"));
        p.appendChild(document.createTextNode(line.trim()));
      });
      return p;
    });
  }

  // Work text: an optional first block "Summary: …" (or "## Summary : …") is shown on its own;
  // the rest goes in a collapsible "Read more" section. Lines made only of dashes are dropped.
  function workText(md) {
    md = md.trim().split("\n").filter(function (l) { return !/^\s*-{2,}\s*$/.test(l); }).join("\n");
    var m = md.match(/^\s*(?:#+\s*)?(?:summary|요약)\s*:\s*([\s\S]*?)(?:\n\s*\n|$)([\s\S]*)$/i);
    if (!m) return paragraphs(md);

    var summary = el("div", { class: "summary" }, paragraphs(m[1]));
    var rest = m[2].trim();
    if (!rest) return [summary];

    var more = T.readMore;
    var label = el("span", { text: more[0] });
    var details = el("details", { class: "more" }, [
      el("summary", null, [label])
    ].concat(paragraphs(rest)));
    details.addEventListener("toggle", function () {
      label.textContent = more[details.open ? 1 : 0];
    });
    return [summary, details];
  }

  // eager: the image is in the first screen (not lazy, fetched first).
  // size: optional { width, height } of the file, so the box has its real ratio before it loads.
  function image(file, alt, eager, size) {
    var attrs = { src: IMAGES + file, alt: alt || "", loading: eager ? "eager" : "lazy", decoding: "async" };
    if (eager) attrs.fetchpriority = "high";
    if (size && size.width && size.height) { attrs.width = size.width; attrs.height = size.height; }
    var img = el("img", attrs);
    img.addEventListener("error", function onError() {
      img.removeEventListener("error", onError);
      img.src = IMAGES_FALLBACK + file;
    });
    return img;
  }

  function youtubeId(url) {
    var m = url.match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
    return m ? m[1] : null;
  }

  function externalLink(href, text) {
    return el("a", { class: "text-link", href: href, target: "_blank", rel: "noopener noreferrer", text: text });
  }

  // Caption text is left out when it would only repeat the work's title, which is already
  // in the caption line under the top frame.
  function captionText(text, work) {
    return text && text.trim().toLowerCase() !== work.title.toLowerCase() ? text : "";
  }

  // One image with its own caption: { file, alt, caption } (see loadWorks).
  function imageFigure(item, work, eager) {
    var text = captionText(item.caption, work);
    return el("figure", { class: "media" }, [
      el("div", { class: "frame" }, [image(item.file, item.alt || work.title, eager)]),
      text ? el("figcaption", { class: "media__caption", text: text }) : null
    ]);
  }

  // A video entry is { url, caption } (see loadWorks). Returns a figure: the 16:9 frame and,
  // under it, the caption on the left and for YouTube a "Watch on YouTube" link on the right.
  // eager: the video is in the first screen, so it is not lazy-loaded.
  function videoBlock(video, work, eager) {
    var label = captionText(video.caption, work);
    var title = work.title + (label ? " — " + label : "");
    var loading = eager ? "eager" : "lazy";
    var frame = el("div", { class: "frame frame--video" });
    var meta = el("figcaption", { class: "media__caption video-meta" }, [label ? el("span", { text: label }) : null]);

    var id = youtubeId(video.url);
    var vimeo = video.url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (id) {
      // Thumbnail sits under the player until the player has drawn itself.
      frame.appendChild(el("img", {
        class: "frame__thumb",
        src: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg",
        alt: "",
        loading: loading,
        decoding: "async"
      }));
      frame.appendChild(el("iframe", {
        src: "https://www.youtube-nocookie.com/embed/" + id + "?rel=0&playsinline=1",
        title: title + " (YouTube video)",
        // No autoplay parameter: playback starts only when the visitor presses play.
        allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen",
        allowfullscreen: "",
        referrerpolicy: "strict-origin-when-cross-origin",
        loading: loading
      }));
      meta.appendChild(externalLink("https://www.youtube.com/watch?v=" + id, T.watchOnYouTube));
    } else if (vimeo) {
      frame.appendChild(el("iframe", {
        src: "https://player.vimeo.com/video/" + vimeo[1],
        title: title + " (Vimeo video)",
        allow: "fullscreen; picture-in-picture",
        allowfullscreen: "",
        loading: loading
      }));
    } else {
      frame.appendChild(el("video", { src: video.url, controls: "", playsinline: "", preload: "metadata", "aria-label": title }));
    }
    return el("figure", { class: "media media--video" }, [frame, meta.childNodes.length ? meta : null]);
  }

  function caption(work) {
    return work.title + ", " + work.media.join(" / ") + ", " + work.year;
  }

  // A text in the current language: either a plain string or { "en": …, "ko": … }.
  function local(value) {
    if (!value) return "";
    return typeof value === "string" ? value : value[LANG] || value.en || "";
  }

  // works.json + videos.json → each work gets a `videos` list of { url, caption } and an
  // `images` list of { file, alt, caption }. In works.json an image is a file name or
  // { "file": …, "caption": { "en": …, "ko": … }, "alt": { "en": …, "ko": … } }.
  // An image with "enabled": false is left out everywhere (no element, no request), so a file
  // that is not made yet can already have its place in a section.
  // In videos.json a work's entry may be a single link or a list; each item is a link or
  // { "url": …, "caption": { "en": …, "ko": … } }.
  function loadWorks() {
    var vids = getJSON(INFO + "videos.json").catch(function (err) {
      console.warn(err);
      return {};
    });
    return Promise.all([getJSON(INFO + "works.json"), vids]).then(function (r) {
      var data = r[0], v = r[1] || {}, byWork = v.works || {};
      data.works.forEach(function (w) {
        var list = byWork[w.id];
        w.videos = (Array.isArray(list) ? list : list ? [list] : []).filter(Boolean).map(function (item) {
          if (typeof item === "string") return { url: item, caption: "" };
          return { url: item.url, caption: local(item.caption) };
        }).filter(function (item) { return item.url; });
        w.images = (w.images || []).filter(Boolean).map(function (item) {
          if (typeof item === "string") return { file: item, alt: "", caption: "" };
          if (item.enabled === false) return null;
          return { file: item.file, alt: local(item.alt), caption: local(item.caption), width: item.width, height: item.height };
        }).filter(function (item) { return item && item.file; });
      });
      data.featured = data.featured || {};
      data.featured.video = v.featured || null;
      return data;
    });
  }

  function videos(work) {
    return work.videos || [];
  }

  // Top of a work: its first video or else its first image, each with its own caption.
  function hero(work) {
    var first = videos(work)[0];
    if (first) return videoBlock(first, work, true);
    if (work.images.length) return imageFigure(work.images[0], work, true);
    return el("div", { class: "frame" });
  }

  function credits(work) {
    // The artist's own roles on one "Role" row; collaborators keep their own role names.
    var rows = [];
    if (work.myRoles && work.myRoles.length) rows.push(["Role", work.myRoles.join(", ")]);
    (work.collaborators || []).forEach(function (c) { if (c.name) rows.push([c.role, c.name]); });
    if (work.format && work.format.duration) rows.push(["Duration", work.format.duration]);
    return el("dl", { class: "credits" }, rows.map(function (r) {
      return el("div", null, [el("dt", { text: r[0] }), el("dd", { text: r[1] })]);
    }));
  }

  /* ---------- sectioned work pages ---------- */
  // A work with "layout": "sections" and a "sections" list in works.json is shown as numbered
  // sections instead of hero + text + gallery. Each section is { id, title, nav?, blocks }; a
  // block is one of
  //   { type: "video", url }          a video from videos.json (same URL)
  //   { type: "image", file, zoom? }  one full-width image from the work's images;
  //                                   zoom: true opens it in the lightbox
  //   { type: "images", files, cols, colsMobile, newRow? }   a grid; images open in the lightbox;
  //                                   newRow: indexes of images that start a new row (left column)
  //   { type: "text", key }           a "## key" block of the work's description file
  //   { type: "note", key }           the same, folded under "Artist's Note"
  //   { type: "link", field }         an external link to the work's own URL in works.json
  //                                   (e.g. "website"); left out while that URL is empty
  //   { type: "info", text }          one line in the caption style, e.g. an exhibition's
  //                                   title, place and dates above its photos
  //   { type: "compare", groups }     columns side by side, each { label, files }: the label
  //                                   heads its column and the files stack under it, so the
  //                                   images in one row line up; on a phone each column
  //                                   follows the one before, label first
  //   { type: "caption" } | { type: "role" } | { type: "credits", artist }
  // "eager": true on an image or video in the first screen loads it first.
  // "gap": "s" | "m" puts a block closer to the one before it (default: a new group);
  // "l" sets it further apart, between two groups of the same section.
  // The description file is split into blocks by lines of the form "## key".

  function textBlocks(md) {
    var out = {}, key = null, buf = [];
    function flush() { if (key && buf.join("").trim()) out[key] = buf.join("\n"); }
    md.split("\n").forEach(function (line) {
      var m = line.match(/^\s*##\s+([\w-]+)\s*$/);
      if (m) { flush(); key = m[1]; buf = []; }
      else buf.push(line);
    });
    flush();
    return out;
  }

  function findImage(work, file) {
    return work.images.filter(function (i) { return i.file === file; })[0];
  }

  // One image (no title-dedupe of the caption: every image here has its own caption).
  // zoom: a button around the image that opens the lightbox.
  function sectionFigure(item, work, zoom, eager) {
    var img = image(item.file, item.alt || work.title, eager, item);
    var frame = zoom
      ? el("button", { type: "button", class: "frame ws-zoom", "aria-label": T.enlarge + (item.caption ? ": " + item.caption : "") }, [img])
      : el("div", { class: "frame" }, [img]);
    if (zoom) frame.addEventListener("click", zoom);
    return el("figure", { class: "media ws-media" }, [
      frame,
      item.caption ? el("figcaption", { class: "media__caption", text: item.caption }) : null
    ]);
  }

  function textDiv(text, cls) {
    return el("div", { class: "text ws-text" + (cls ? " " + cls : "") }, paragraphs(text));
  }

  function definitionList(rows) {
    return el("dl", { class: "credits" }, rows.map(function (r) {
      return el("div", null, [el("dt", { text: r[0] }), el("dd", { text: r[1] })]);
    }));
  }

  function sectionBlock(b, work, texts) {
    switch (b.type) {
      case "video": {
        var v = videos(work).filter(function (x) { return youtubeId(x.url) && youtubeId(x.url) === youtubeId(b.url) || x.url === b.url; })[0];
        return v ? videoBlock(v, work, b.eager) : null;
      }
      case "caption":
        return el("p", { class: "caption", text: caption(work) });
      case "info":
        return local(b.text) ? el("p", { class: "caption", text: local(b.text) }) : null;
      case "compare": {
        // every image of every column, in reading order, is one lightbox sequence
        var groups = (b.groups || []).map(function (g) {
          return { label: local(g.label), items: (g.files || []).map(function (f) { return findImage(work, f); }).filter(Boolean) };
        }).filter(function (g) { return g.items.length; });
        var all = [].concat.apply([], groups.map(function (g) { return g.items; }));
        if (!all.length) return null;
        var box = el("div", { class: "ws-compare" }, groups.map(function (g) {
          return el("div", { class: "ws-compare__col", role: "group", "aria-label": g.label }, [
            g.label ? el("p", { class: "media__caption ws-compare__label", text: g.label }) : null
          ].concat(g.items.map(function (item) {
            return sectionFigure(item, work, function (e) { lightbox.open(all, all.indexOf(item), e.currentTarget); });
          })));
        }));
        box.style.setProperty("--cols", groups.length);
        return box;
      }
      case "text":
        return texts[b.key] ? textDiv(texts[b.key]) : null;
      case "note": {
        if (!texts[b.key]) return null;
        return el("details", { class: "ws-note text ws-text" }, [
          el("summary", null, [el("span", { text: T.artistNote }), el("span", { class: "ws-note__sign", "aria-hidden": "true" })]),
          el("div", { class: "ws-note__body" }, paragraphs(texts[b.key]))
        ]);
      }
      case "role":
        if (!work.myRoles || !work.myRoles.length) return null;
        return el("div", { class: "text ws-text" }, [definitionList([[T.myRole, work.myRoles.join(", ")]])]);
      case "credits": {
        var rows = [];
        (work.myRoles || []).forEach(function (r) { if (b.artist) rows.push([r, local(b.artist)]); });
        (work.collaborators || []).forEach(function (c) { if (c.name) rows.push([c.role, c.name]); });
        if (work.format && work.format.duration) rows.push([T.duration, work.format.duration]);
        return el("div", { class: "text ws-text" }, [el("h3", { class: "ws-label", text: T.credits }), definitionList(rows)]);
      }
      case "image": {
        var item = findImage(work, b.file);
        if (!item) return null;
        return sectionFigure(item, work, b.zoom ? function (e) { lightbox.open([item], 0, e.currentTarget); } : null, b.eager);
      }
      case "link": {
        var href = work[b.field];
        return href ? el("p", { class: "text ws-text" }, [externalLink(href, T.visitWebsite)]) : null;
      }
      case "images": {
        var items = (b.files || []).map(function (f) { return findImage(work, f); }).filter(Boolean);
        var grid = el("div", { class: "ws-grid" }, items.map(function (item, i) {
          var fig = sectionFigure(item, work, function (e) { lightbox.open(items, i, e.currentTarget); });
          if ((b.newRow || []).indexOf(i) > -1) fig.classList.add("ws-grid__new-row");
          return fig;
        }));
        grid.style.setProperty("--cols", b.cols || 2);
        grid.style.setProperty("--cols-m", b.colsMobile || 1);
        return grid;
      }
    }
    return null;
  }

  // Returns the <article>; `sections` on it lists { id, el } for the section menu.
  function sectionedWork(work, md) {
    var texts = textBlocks(md);
    var used = {};
    var list = work.sections.map(function (s, i) {
      var num = (i + 1 < 10 ? "0" : "") + (i + 1);
      var body = el("div", { class: "ws-body" }, s.blocks.map(function (b) {
        var files = b.files || [b.file];
        (b.groups || []).forEach(function (g) { files = files.concat(g.files || []); });
        files.forEach(function (f) { if (f) used[f] = 1; });
        if (b.url) used[youtubeId(b.url) || b.url] = 1;
        var node = sectionBlock(b, work, texts);
        if (node && b.gap) node.classList.add("gap-" + b.gap);
        return node;
      }));
      var section = el("section", { class: "ws-section", id: work.id + "-" + s.id, "aria-labelledby": work.id + "-" + s.id + "-title", tabindex: "-1" }, [
        el("h2", { class: "text ws-heading", id: work.id + "-" + s.id + "-title" }, [
          el("span", { class: "num", text: num + " /" }),
          el("span", { text: local(s.title) })
        ]),
        body
      ]);
      return { id: s.id, num: num, label: local(s.nav || s.title), el: section };
    });

    // Anything in works.json / videos.json that no section places is reported, not dropped silently.
    work.images.forEach(function (i) { if (!used[i.file]) console.warn("not placed in a section:", i.file); });
    videos(work).forEach(function (v) { if (!used[youtubeId(v.url) || v.url]) console.warn("not placed in a section:", v.url); });

    var article = el("article", { class: "work work--sections", id: "work-" + work.id }, list.map(function (s) { return s.el; }));
    article.sections = list;
    return article;
  }

  // Section menu under the work's title in the left navigation; highlights the section in view.
  // Undoes the current section menu (observer, scroll listener, list); set by sectionMenu.
  var clearSectionMenu = function () {};
  function sectionMenu(work, li, sections) {
    clearSectionMenu();
    var reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var links = {};
    var menu = el("ol", { class: "nav__sections", "aria-label": T.sections }, sections.map(function (s) {
      // href is the work's own hash, so the link never changes the route
      var a = el("a", { href: "#" + work.id, "data-section": s.id }, [
        el("span", { class: "num", text: s.num }), document.createTextNode(" " + s.label)
      ]);
      a.addEventListener("click", function (e) {
        e.preventDefault();
        s.el.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
        s.el.focus({ preventScroll: true });
        setCurrent(s.id);
        // The clicked section stays current while the page scrolls to it, even if the page
        // ends before that section reaches the top (a short section near the end).
        clicked = s.id;
        releaseSoon();
      });
      links[s.id] = a;
      return el("li", null, [a]);
    }));
    li.appendChild(menu);

    function setCurrent(id) {
      Object.keys(links).forEach(function (k) {
        links[k].classList.toggle("is-current", k === id);
        if (k === id) links[k].setAttribute("aria-current", "true");
        else links[k].removeAttribute("aria-current");
      });
    }
    setCurrent(sections[0].id);

    // The current section is the one crossing a line 35% down the window; at the very
    // bottom of the page it is the last one. After a click in the menu the clicked section
    // stays current until that scroll has ended.
    var clicked = null, releaseTimer = 0;
    function releaseSoon() {
      clearTimeout(releaseTimer);
      releaseTimer = setTimeout(function () { clicked = null; }, 200);
    }
    var observer = null;
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(function (entries) {
        if (clicked) return;
        entries.forEach(function (en) {
          if (en.isIntersecting) setCurrent(en.target.id.slice(work.id.length + 1));
        });
        atBottom();
      }, { rootMargin: "-35% 0px -64% 0px" });
      sections.forEach(function (s) { observer.observe(s.el); });
    }
    function atBottom() {
      if (clicked) return;
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
        setCurrent(sections[sections.length - 1].id);
      }
    }
    function onScroll() {
      if (clicked) releaseSoon();
      else atBottom();
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    clearSectionMenu = function () {
      if (observer) observer.disconnect();
      clearTimeout(releaseTimer);
      window.removeEventListener("scroll", onScroll);
      menu.remove();
      clearSectionMenu = function () {};
    };
  }

  /* ---------- lightbox (image grids) ---------- */
  // A modal <dialog>: arrows / ← → keys / swipe move within the same grid; Esc, the close
  // button or a click outside the image close it; focus returns to the image that opened it.
  var lightbox = (function () {
    var dlg, stage, cap, prevBtn, nextBtn, items = [], index = 0, opener = null, touchX = null;

    function build() {
      prevBtn = el("button", { type: "button", class: "lightbox__btn lightbox__prev", "aria-label": T.prev, text: "←" });
      nextBtn = el("button", { type: "button", class: "lightbox__btn lightbox__next", "aria-label": T.next, text: "→" });
      var closeBtn = el("button", { type: "button", class: "lightbox__btn lightbox__close", text: T.close });
      stage = el("div", { class: "lightbox__stage" });
      cap = el("p", { class: "lightbox__caption", "aria-live": "polite" });
      dlg = el("dialog", { class: "lightbox", "aria-label": T.lightbox }, [closeBtn, stage, cap, prevBtn, nextBtn]);

      prevBtn.addEventListener("click", function () { go(-1); });
      nextBtn.addEventListener("click", function () { go(1); });
      closeBtn.addEventListener("click", close);
      dlg.addEventListener("click", function (e) {
        if (e.target === dlg || e.target === stage) close();
      });
      dlg.addEventListener("keydown", function (e) {
        if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
        else if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      });
      dlg.addEventListener("close", function () {
        document.documentElement.classList.remove("has-lightbox");
        if (opener) opener.focus({ preventScroll: true });
      });
      dlg.addEventListener("touchstart", function (e) {
        touchX = e.touches.length === 1 ? e.touches[0].clientX : null;
      }, { passive: true });
      dlg.addEventListener("touchend", function (e) {
        if (touchX === null) return;
        var dx = e.changedTouches[0].clientX - touchX;
        touchX = null;
        if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
      });
      document.body.appendChild(dlg);
    }

    function show(i) {
      index = (i + items.length) % items.length;
      var item = items[index];
      stage.replaceChildren(image(item.file, item.alt, true, item));
      cap.textContent = (item.caption ? item.caption + "  " : "") + (items.length > 1 ? (index + 1) + " / " + items.length : "");
    }
    function go(step) { if (items.length > 1) show(index + step); }

    function open(list, i, from) {
      if (!dlg) build();
      items = list;
      opener = from || null;
      prevBtn.hidden = nextBtn.hidden = list.length < 2;
      show(i);
      document.documentElement.classList.add("has-lightbox");
      dlg.showModal();
    }
    function close() { if (dlg && dlg.open) dlg.close(); }

    return { open: open, close: close };
  })();

  function fail(err) {
    console.error(err);
    main.appendChild(el("p", {
      class: "caption",
      text: "콘텐츠를 불러오지 못했습니다. 로컬에서는 웹 서버로 열어주세요 (예: python3 -m http.server)."
    }));
  }

  /* ---------- pages ---------- */

  // HOME video (markup in index.html): the poster image stays in view until the video has
  // actually drawn a frame. Autoplay is skipped for prefers-reduced-motion; if autoplay is
  // refused or the file fails, the poster stays and the Play button starts it by hand.
  // Returns the Play / Pause button, or null if the page has no such video.
  function homeVideo(onError) {
    var frame = document.querySelector(".home-video");
    var video = frame && frame.querySelector("video");
    if (!video) return null;

    var reduceMotion = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var button = el("button", { type: "button", class: "video-toggle" });
    var failed = false;

    function update() {
      // After a load error `paused` can stay false, so a failed video counts as not playing.
      var playing = !failed && !video.paused && !video.ended;
      button.textContent = playing ? T.pause : T.play;
      button.setAttribute("aria-label", playing ? T.pauseLabel : T.playLabel);
    }

    function reveal() { frame.classList.add("is-playing"); }

    function play() {
      var p = video.play();
      if (p && p.catch) {
        p.catch(function (err) {
          // NotAllowedError: autoplay blocked (e.g. iOS Low Power Mode). Poster stays.
          if (err && err.name !== "AbortError") console.info("home video:", err.name || err);
          update();
        });
      }
    }

    video.muted = true; // required for autoplay; set in JS too in case the attribute is lost

    video.addEventListener("playing", function () {
      // Show the video only once a frame is really painted, so the swap has no blank moment.
      if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(reveal);
      else reveal();
      update();
    });
    video.addEventListener("pause", update);
    function onFail() {
      failed = true;
      frame.classList.remove("is-playing");
      console.warn("home video failed to load:", video.getAttribute("src"));
      update();
      if (onError) onError();
    }
    video.addEventListener("error", onFail);

    button.addEventListener("click", function () {
      if (failed || video.paused || video.ended) {
        if (failed) { failed = false; video.load(); } // try the file again
        play();
      } else {
        video.pause();
      }
    });

    if (video.error) {
      // failed before this script ran
      setTimeout(onFail);
    } else if (!reduceMotion) {
      video.autoplay = true;
      play();
    }
    update();
    return button;
  }

  function renderHome() {
    var fallback = el("span", { class: "video-fallback" });
    var toggle = homeVideo(function () { fallback.hidden = false; });
    fallback.hidden = true;

    loadWorks().then(function (data) {
      var featured = data.featured || {};
      var work = data.works.filter(function (w) { return w.id === featured.workId; })[0] || data.works[0];
      var frame = document.querySelector(".home-video");
      if (frame) frame.querySelector("video").setAttribute("aria-label", work.title);

      // If the local video cannot play, offer the featured YouTube video instead.
      var ytId = featured.video && youtubeId(featured.video);
      if (ytId) fallback.appendChild(externalLink("https://www.youtube.com/watch?v=" + ytId, T.watchOnYouTube));

      // Everything below the video is added at once, so nothing already on screen moves.
      main.appendChild(el("div", { class: "caption-row" }, [
        el("p", { class: "caption", text: caption(work) }),
        toggle
      ]));
      main.appendChild(el("p", { class: "caption home-links" }, [
        el("a", { class: "text-link", href: "work.html#" + work.id, text: T.viewProject }),
        ytId ? fallback : null
      ]));
      main.appendChild(el("div", { class: "text home-intro" }, [el("p", { text: T.intro })]));
    }).catch(function (err) {
      if (toggle) main.appendChild(el("div", { class: "caption-row" }, [el("p", { class: "caption" }), toggle]));
      fail(err);
    });
  }

  // WORK index: every work as a small plate with "[01] / title / medium / year" under it.
  // The thumbnail is works.json "thumbnail": a file name or { "file", "position" } (CSS
  // object-position inside its box, default bottom left); without one the first image is
  // used. "gridMedium" ({ "en", "ko" }) is the short medium shown here; the work page keeps
  // the full "media" list. Numbers follow the order of works.json.
  function thumbnail(work) {
    var t = work.thumbnail;
    if (typeof t === "string") t = { file: t };
    if (!t || !t.file) t = work.images[0] ? { file: work.images[0].file } : null;
    if (!t) return el("div", { class: "work-grid__thumb" });
    var img = image(t.file, "", true);
    if (t.position) img.style.objectPosition = t.position;
    return el("div", { class: "work-grid__thumb" }, [img]);
  }

  function workGrid(works) {
    return el("section", { class: "work-index", "aria-label": T.allWorks }, [
      el("ul", { class: "work-grid" }, works.map(function (w, i) {
        var num = (i + 1 < 10 ? "0" : "") + (i + 1);
        return el("li", null, [
          el("a", { class: "work-grid__item", href: "#" + w.id }, [
            thumbnail(w),
            el("p", { class: "work-grid__caption" }, [
              el("span", { class: "work-grid__index", text: "[" + num + "]" }),
              el("span", { class: "work-grid__title", text: local(w.title) }),
              el("span", { text: local(w.gridMedium) || w.media.map(local).join(", ") }),
              el("span", { text: String(w.year) })
            ])
          ])
        ]);
      }))
    ]);
  }

  // WORK: titles appear under the WORK menu. work.html (no hash) shows the index of all
  // works; work.html#<id> shows one work.
  function renderWork() {
    loadWorks().then(function (data) {
      var works = data.works;
      var texts = {};
      var list = el("ul", { class: "nav__works" }, works.map(function (w) {
        return el("li", null, [el("a", { href: "#" + w.id, "data-work": w.id, text: w.title })]);
      }));
      document.querySelector('[data-nav="work"]').insertAdjacentElement("afterend", list);

      var route = null; // what is on screen: a work id, or "" for the index
      var renders = 0;  // a slower text load must not replace a newer view

      function show() {
        var id = decodeURIComponent(location.hash.slice(1));
        var work = works.filter(function (w) { return w.id === id; })[0];
        var key = work ? work.id : "";
        if (key === route) return; // hashchange and popstate both report one move
        route = key;
        var render = ++renders;

        list.querySelectorAll("a").forEach(function (a) {
          a.classList.toggle("is-active", !!work && a.dataset.work === work.id);
        });
        clearSectionMenu();
        lightbox.close();
        // the list of works is shown on a work's page only; the index already names them all
        list.hidden = !work;
        main.classList.toggle("is-index", !work);

        if (!work) {
          main.replaceChildren(workGrid(works));
          window.scrollTo(0, 0);
          return;
        }

        var load = texts[work.id] || (texts[work.id] = work.description
          ? getLocalText(work.description).catch(function () { return ""; })
          : Promise.resolve(""));

        load.then(function (md) {
          if (render !== renders) return;
          if (work.layout === "sections" && work.sections && work.sections.length) {
            var article = sectionedWork(work, md);
            main.replaceChildren(article);
            var li = list.querySelector('[data-work="' + work.id + '"]').parentNode;
            sectionMenu(work, li, article.sections);
            window.scrollTo(0, 0);
            return;
          }
          // Gallery = remaining videos, then every image not already shown in the top frame.
          var vids = videos(work);
          var rest = vids.length ? work.images : work.images.slice(1);
          main.replaceChildren(el("article", { class: "work", id: "work-" + work.id }, [
            hero(work),
            el("p", { class: "caption", text: caption(work) }),
            el("div", { class: "text" }, workText(md).concat([credits(work)])),
            el("div", { class: "gallery" }, vids.slice(1).map(function (v) {
              return videoBlock(v, work);
            }).concat(rest.map(function (item) {
              return imageFigure(item, work);
            })))
          ]));
          window.scrollTo(0, 0);
        });
      }

      // WORK in the menu goes back to the index without reloading the page.
      document.querySelector('[data-nav="work"]').addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
        e.preventDefault();
        if (location.hash) history.pushState(null, "", location.pathname + location.search);
        show();
        window.scrollTo(0, 0);
      });

      window.addEventListener("hashchange", show);
      window.addEventListener("popstate", show);
      show();
    }).catch(fail);
  }

  /* ABOUT: info/artiststatement.md (KO) or info/en/artiststatement.md (EN), one column.
     The file is split at "## Heading" lines and each part is shown by what it holds:
     - prose (paragraphs): the first one is the bio and shows no heading; later ones
       (the artist statement) show their heading
     - lines that start with a year ("2024 …", "2023–24 …"): a CV list, year | entry
     - lines that are only links ("[Email ↗](mailto:…)"): contact links, no heading
     Nothing here names a section, school or show, so new entries need no code change. */

  var YEAR_LINE = /^(\d{4}(?:\s*[–—-]\s*(?:\d{2,4}|present|현재))?)\s+(.+)$/i;
  var LINK_LINE = /^\[([^\]]+)\]\(([^)\s]*)\)$/;

  function mdSections(md) {
    var out = [], cur = null;
    md.replace(/\r\n?/g, "\n").split("\n").forEach(function (line) {
      var h = line.match(/^\s*#{1,6}\s+(.+?)\s*#*\s*$/);
      if (h) { cur = { title: h[1], lines: [] }; out.push(cur); return; }
      if (!cur) { cur = { title: "", lines: [] }; out.push(cur); }
      cur.lines.push(line);
    });
    return out.filter(function (s) { return s.lines.join("").trim(); });
  }

  // A real link target: a scheme (https:, mailto:, tel:), or a path / file name.
  function linkTarget(href) {
    return /^([a-z][a-z0-9+.-]*:|\/|\.{1,2}\/|#)/i.test(href) || /\.[a-z0-9]{2,5}$/i.test(href);
  }

  function aboutSection(sec, index) {
    var rows = sec.lines.map(function (l) { return l.trim(); }).filter(Boolean);
    var title = el("h2", { class: "about-sec__title", text: sec.title });

    if (rows.every(function (r) { return LINK_LINE.test(r); })) {
      return el("section", { class: "about-sec about-sec--links", "aria-label": sec.title }, rows.map(function (r) {
        var m = r.match(LINK_LINE), href = m[2];
        if (!linkTarget(href)) {
          // e.g. "(@handle)": not an address, so it is shown as text, not as a broken link
          console.warn("ABOUT: link without a usable address:", r);
          return el("p", null, [el("span", { text: m[1], title: href })]);
        }
        var external = /^https?:/i.test(href);
        return el("p", null, [el("a", external
          ? { href: href, target: "_blank", rel: "noopener noreferrer", text: m[1] }
          : { href: href, text: m[1] })]);
      }));
    }

    if (rows.every(function (r) { return YEAR_LINE.test(r); })) {
      return el("section", { class: "about-sec about-sec--cv" }, [
        title,
        el("dl", { class: "cv" }, rows.map(function (r) {
          var m = r.match(YEAR_LINE);
          return el("div", { class: "cv__row" }, [el("dt", { text: m[1] }), el("dd", { text: m[2] })]);
        }))
      ]);
    }

    var bio = index === 0;
    return el("section", { class: "about-sec about-sec--prose" + (bio ? " about-sec--bio" : ""), "aria-label": bio ? sec.title : null }, [
      bio ? null : title
    ].concat(paragraphs(sec.lines.join("\n"))));
  }

  function renderAbout() {
    getLocalText("artiststatement.md").then(function (md) {
      main.appendChild(el("article", { class: "about" }, mdSections(md).map(aboutSection)));
    }).catch(fail);
  }

  ({ home: renderHome, work: renderWork, about: renderAbout })[page]();
})();
