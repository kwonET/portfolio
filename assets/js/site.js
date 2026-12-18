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
  // English is the default; Korean only once a visitor has picked KO (stored in localStorage).
  var LANG = "en";
  try { if (localStorage.getItem("lang") === "ko") LANG = "ko"; } catch (e) {}
  document.documentElement.lang = LANG;

  // Short interface texts (longer texts are the .md files in info/ and info/en/).
  var T = {
    en: {
      readMore: ["Read more", "Close"],
      viewProject: "View project ↗",
      watchOnYouTube: "Watch on YouTube ↗",
      play: "Play",
      pause: "Pause",
      playLabel: "Play video",
      pauseLabel: "Pause video",
      intro: "Making the overlooked perceptible through technology, bodily movement, and audience participation."
    },
    ko: {
      readMore: ["더 보기", "접기"],
      viewProject: "작품 보기 ↗",
      watchOnYouTube: "YouTube에서 보기 ↗",
      play: "재생",
      pause: "일시정지",
      playLabel: "영상 재생",
      pauseLabel: "영상 일시정지",
      intro: "기술과 신체의 움직임, 관객의 참여를 통해 쉽게 지나치는 대상과 관계를 감각할 수 있도록 한다."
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
  function image(file, alt, eager) {
    var attrs = { src: IMAGES + file, alt: alt || "", loading: eager ? "eager" : "lazy", decoding: "async" };
    if (eager) attrs.fetchpriority = "high";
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
          return { file: item.file, alt: local(item.alt), caption: local(item.caption) };
        }).filter(function (item) { return item.file; });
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
