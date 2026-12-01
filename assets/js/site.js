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
  var LANG = "ko";
  try { if (localStorage.getItem("lang") === "en") LANG = "en"; } catch (e) {}
  document.documentElement.lang = LANG;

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
      try { localStorage.setItem("lang", code); } catch (e) {}
      location.reload();
    });
    langSwitch.appendChild(btn);
  });
  document.querySelector(".nav").appendChild(langSwitch);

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

    var more = LANG === "en" ? ["Read more", "Close"] : ["더 보기", "접기"];
    var label = el("span", { text: more[0] });
    var details = el("details", { class: "more" }, [
      el("summary", null, [label])
    ].concat(paragraphs(rest)));
    details.addEventListener("toggle", function () {
      label.textContent = more[details.open ? 1 : 0];
    });
    return [summary, details];
  }

  function image(file, alt, eager) {
    var img = el("img", { src: IMAGES + file, alt: alt || "", loading: eager ? "eager" : "lazy", decoding: "async" });
    img.addEventListener("error", function onError() {
      img.removeEventListener("error", onError);
      img.src = IMAGES_FALLBACK + file;
    });
    return img;
  }

  // Accepts a YouTube / Vimeo link, or a path to a video file (mp4, webm…).
  // ambient: muted autoplay loop (used on HOME).
  function videoEmbed(url, title, ambient) {
    var yt = url.match(/(?:youtube\.com\/(?:watch\?.*v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
    if (yt) {
      var params = ambient
        ? "?autoplay=1&mute=1&loop=1&playlist=" + yt[1] + "&controls=0&playsinline=1&rel=0"
        : "?rel=0";
      return el("iframe", {
        src: "https://www.youtube-nocookie.com/embed/" + yt[1] + params,
        title: title || "video",
        allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share",
        allowfullscreen: "",
        loading: "lazy"
      });
    }
    var vimeo = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vimeo) {
      return el("iframe", {
        src: "https://player.vimeo.com/video/" + vimeo[1],
        title: title || "video",
        allow: "autoplay; fullscreen; picture-in-picture",
        allowfullscreen: "",
        loading: "lazy"
      });
    }
    return el("video", { src: url, controls: "", playsinline: "", preload: "metadata" });
  }

  function caption(work) {
    return work.title + ", " + work.media.join(" / ") + ", " + work.year;
  }

  // works.json + videos.json → each work gets a `videos` list; featured gets `video`.
  // In videos.json a work's entry may be a single link or a list of links.
  function loadWorks() {
    var vids = getJSON(INFO + "videos.json").catch(function (err) {
      console.warn(err);
      return {};
    });
    return Promise.all([getJSON(INFO + "works.json"), vids]).then(function (r) {
      var data = r[0], v = r[1] || {}, byWork = v.works || {};
      data.works.forEach(function (w) {
        var list = byWork[w.id];
        w.videos = (Array.isArray(list) ? list : list ? [list] : []).filter(Boolean);
      });
      data.featured = data.featured || {};
      data.featured.video = v.featured || null;
      return data;
    });
  }

  function videos(work) {
    return work.videos || [];
  }

  // Top frame: first video when there is one, otherwise the first image.
  function heroFrame(work, video, ambient) {
    var src = video || videos(work)[0];
    if (src) return el("div", { class: "frame" }, [videoEmbed(src, work.title, ambient)]);
    if (work.images && work.images.length) {
      return el("div", { class: "frame" }, [image(work.images[0], work.title, true)]);
    }
    return el("div", { class: "frame" });
  }

  function credits(work) {
    var rows = [];
    (work.myRoles || []).forEach(function (role) { rows.push([role, "Bomi Kwon"]); });
    (work.collaborators || []).forEach(function (c) { if (c.name) rows.push([c.role, c.name]); });
    if (work.format && work.format.duration) rows.push(["Duration", work.format.duration]);
    return el("dl", { class: "credits" }, rows.map(function (r) {
      return el("div", null, [el("dt", { text: r[0] }), el("dd", { text: r[1] })]);
    }));
  }

  function fail(err) {
    console.error(err);
    main.appendChild(el("p", {
      class: "caption",
      text: "콘텐츠를 불러오지 못했습니다. 로컬에서는 웹 서버로 열어주세요 (예: python3 -m http.server)."
    }));
  }

  /* ---------- pages ---------- */

  function renderHome() {
    loadWorks().then(function (data) {
      var featured = data.featured || {};
      var work = data.works.filter(function (w) { return w.id === featured.workId; })[0] || data.works[0];
      main.appendChild(el("a", { href: "work.html#" + work.id, "aria-label": work.title }, [
        heroFrame(work, featured.video, true)
      ]));
      // A playable video should not be wrapped in a link.
      if (featured.video || videos(work).length) {
        var link = main.firstChild;
        main.replaceChild(link.firstChild, link);
      }
      main.appendChild(el("p", { class: "caption", text: caption(work) }));
    }).catch(fail);
  }

  // WORK: titles appear under the WORK menu; one work is shown at a time (work.html#<id>).
  function renderWork() {
    loadWorks().then(function (data) {
      var works = data.works;
      var texts = {};
      var list = el("ul", { class: "nav__works" }, works.map(function (w) {
        return el("li", null, [el("a", { href: "#" + w.id, "data-work": w.id, text: w.title })]);
      }));
      document.querySelector('[data-nav="work"]').insertAdjacentElement("afterend", list);

      function show() {
        var id = decodeURIComponent(location.hash.slice(1));
        var work = works.filter(function (w) { return w.id === id; })[0] || works[0];

        list.querySelectorAll("a").forEach(function (a) {
          a.classList.toggle("is-active", a.dataset.work === work.id);
        });

        var load = texts[work.id] || (texts[work.id] = work.description
          ? getLocalText(work.description).catch(function () { return ""; })
          : Promise.resolve(""));

        load.then(function (md) {
          // Gallery = remaining videos, then every image not already shown in the top frame.
          var vids = videos(work);
          var rest = vids.length ? work.images : work.images.slice(1);
          main.replaceChildren(el("article", { class: "work", id: "work-" + work.id }, [
            heroFrame(work),
            el("p", { class: "caption", text: caption(work) }),
            el("div", { class: "text" }, workText(md).concat([credits(work)])),
            el("div", { class: "gallery" }, vids.slice(1).map(function (v) {
              return el("div", { class: "frame frame--video" }, [videoEmbed(v, work.title)]);
            }).concat(rest.map(function (f) {
              return el("div", { class: "frame" }, [image(f, work.title)]);
            })))
          ]));
          window.scrollTo(0, 0);
        });
      }

      window.addEventListener("hashchange", show);
      show();
    }).catch(fail);
  }

  /* ABOUT diagram: one empty cell → one filled cell → a row → a full grid */
  function marker(cols, rows, pattern, kind) {
    var m = el("div", { class: "marker" + (kind ? " marker--" + kind : ""), "aria-hidden": "true" });
    m.style.setProperty("--cols", cols);
    for (var i = 0; i < cols * rows; i++) {
      var on = typeof pattern === "function" ? pattern(i) : pattern[i];
      m.appendChild(el("i", { class: on ? "on" : "" }));
    }
    if (kind === "grid") {
      m.addEventListener("mouseover", function (e) {
        if (e.target.tagName === "I") e.target.classList.toggle("on");
      });
    }
    return m;
  }

  function renderAbout() {
    getLocalText("artiststatement.md").then(function (md) {
      var blocks = md.trim().split(/\n\s*\n/);
      var about = el("section", { class: "about" });

      var markers = [
        marker(9, 1, [0, 1, 1, 0, 1, 0, 0, 0, 1]),
        marker(9, 8, function () { return Math.random() < 0.38; }, "grid")
      ];
      var singles = [marker(1, 1, [0]), marker(1, 1, [1])];

      about.appendChild(el("div", { class: "about__row" }, [
        el("div", { class: "text about__intro" }, paragraphs(blocks[0])),
        singles[0]
      ]));

      blocks.slice(1).forEach(function (block, i) {
        var idx = block.indexOf(":");
        var title = idx > -1 ? block.slice(0, idx).trim() : "";
        var body = idx > -1 ? block.slice(idx + 1).trim() : block.trim();
        var m = i === 0 ? singles[1] : markers[i - 1] || null;

        about.appendChild(el("h2", { class: "text about__heading" }, [
          el("span", { class: "num", text: (i + 1) + "." }),
          el("span", { text: title })
        ]));
        about.appendChild(el("div", { class: "about__row" }, [
          el("div", { class: "text about__body" }, paragraphs(body)),
          m
        ]));
      });

      main.appendChild(about);
    }).catch(fail);
  }

  ({ home: renderHome, work: renderWork, about: renderAbout })[page]();
})();
