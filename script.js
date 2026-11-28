const observeCanvasVisibility = (() => {
    const callbacks = new WeakMap();
    const io = typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                const cb = callbacks.get(entry.target);
                if (cb) cb(entry.isIntersecting);
            });
        }, { rootMargin: '120px 0px' })
        : null;
    return function (el, onChange) {
        if (!io || !el) {
            onChange(true);
            return () => {};
        }
        callbacks.set(el, onChange);
        io.observe(el);
        return () => {
            callbacks.delete(el);
            io.unobserve(el);
        };
    };
})();

function createVisibilityLoop(el, onFrame, onResume) {
    let visible = false;
    let running = false;
    let rafId = 0;

    function tick(ts) {
        rafId = 0;
        if (!visible || !running) return;
        onFrame(ts);
        if (visible && running) {
            rafId = requestAnimationFrame(tick);
        }
    }

    observeCanvasVisibility(el, (nextVisible) => {
        visible = nextVisible;
        if (visible && running && !rafId) {
            if (onResume) onResume();
            rafId = requestAnimationFrame(tick);
        } else if (!visible && rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
    });

    return {
        start() {
            running = true;
            if (visible && !rafId) {
                if (onResume) onResume();
                rafId = requestAnimationFrame(tick);
            }
        },
        stop() {
            running = false;
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            }
        }
    };
}

(function moveStudioFooter() {
    const showcase = document.getElementById('laptop-showcase');
    const studioFooter = document.querySelector('.studio-footer');
    const scene = showcase?.querySelector('.laptop-scene');

    if (!showcase || !studioFooter || !scene) return;

    studioFooter.appendChild(scene);
    showcase.remove();
})();

(function () {
    const feedbackToast = document.getElementById('feedback-toast');
    if (!feedbackToast) return;

    const dismissButton = feedbackToast.querySelector('.feedback-toast-close');
    const feedbackLink = feedbackToast.querySelector('.feedback-toast-copy a');
    if (!dismissButton || !feedbackLink) return;

    const DISPLAY_DURATION = 2000;
    const PROMPT_INTERVAL = 10000;
    let dismissTimer;
    let shownAt;
    let remaining = DISPLAY_DURATION;
    let isPaused = false;

    function dismiss() {
        window.clearTimeout(dismissTimer);
        feedbackToast.classList.remove('is-visible');
        window.setTimeout(() => {
            feedbackToast.hidden = true;
        }, 350);
    }

    function showPrompt() {
        window.setTimeout(showPrompt, PROMPT_INTERVAL);
        if (!feedbackToast.hidden) return;

        feedbackToast.hidden = false;
        requestAnimationFrame(() => {
            feedbackToast.classList.add('is-visible');
            startDismissTimer();
        });
    }

    function startDismissTimer() {
        if (isPaused || feedbackToast.hidden) return;
        shownAt = Date.now();
        dismissTimer = window.setTimeout(dismiss, remaining);
    }

    function pauseDismissTimer() {
        if (isPaused || feedbackToast.hidden) return;
        isPaused = true;
        window.clearTimeout(dismissTimer);
        remaining = Math.max(0, remaining - (Date.now() - shownAt));
    }

    function resumeDismissTimer() {
        if (!isPaused || feedbackToast.matches(':hover') || feedbackToast.contains(document.activeElement)) return;
        isPaused = false;
        startDismissTimer();
    }

    window.setTimeout(showPrompt, PROMPT_INTERVAL);

    dismissButton.addEventListener('click', dismiss);
    feedbackToast.addEventListener('pointerenter', pauseDismissTimer);
    feedbackToast.addEventListener('pointerleave', resumeDismissTimer);
    feedbackToast.addEventListener('focusin', pauseDismissTimer);
    feedbackToast.addEventListener('focusout', resumeDismissTimer);
    feedbackToast.addEventListener('keydown', event => {
        if (event.key === 'Escape') dismiss();
    });
})();

(function () {
    const canvas = document.getElementById('orbit-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const wrapper = canvas.parentElement;

    const TECHS = [
        { name: 'C++',        ring: 0, color: '#1da9c0', img: 'logos/c++.png' },
        { name: 'C',          ring: 0, color: '#1da9c0', img: 'logos/C.png' },
        { name: 'Java',       ring: 0, color: '#1da9c0', img: 'logos/java.png' },
        { name: 'Python',     ring: 0, color: '#1da9c0', img: 'logos/Python.png' },
        { name: 'MySQL',      ring: 1, color: '#a78bfa', img: 'logos/mysql.png' },
        { name: 'RENDER',     ring: 1, color: '#a78bfa', img: 'logos/render.png' },
        { name: 'HTML',       ring: 1, color: '#a78bfa', img: 'logos/HTML.png' },
        { name: 'CSS',        ring: 1, color: '#a78bfa', img: 'logos/CSS.png' },
        { name: 'JavaScript', ring: 1, color: '#a78bfa', img: 'logos/Javascript.png' },
        { name: 'React',      ring: 1, color: '#a78bfa', img: 'logos/Reactjs.png' },
        { name: 'Node.js',    ring: 2, color: '#f97316', img: 'logos/Nodejs.png' },
        { name: 'EmailJS',    ring: 2, color: '#f97316', img: 'logos/emailjs.png' },
        { name: 'Canva',      ring: 2, color: '#f97316', img: 'logos/canva.png' },
        { name: 'Figma',      ring: 2, color: '#f97316', img: 'logos/figma.png' },
        { name: 'VS Code',    ring: 2, color: '#f97316', img: 'logos/vscode.png' },
        { name: 'GitHub',     ring: 2, color: '#f97316', img: 'logos/github.png' },
        { name: 'Postman',    ring: 2, color: '#f97316', img: 'logos/Postman.png' }
    ];

    const RING_FRACS = [0.20, 0.34, 0.48];
    const RING_SPEED = [0.00044, 0.00032, 0.00024];
    const RING_DIR   = [1, -1, 1];
    const ICON_FRAC  = 0.085;

    const groups = [[], [], []];
    TECHS.forEach(t => groups[t.ring].push(t));
    groups.forEach(g => g.forEach((t, i) => { t.angle = (2 * Math.PI / g.length) * i; }));

    TECHS.forEach(t => {
        const img = new Image();
        img.src = t.img;
        img.onload  = () => { t._img = img; };
        img.onerror = () => { t._img = null; };
    });

    let W, H, CX, CY, dpr, minSide;
    let hovered = null;
    let lastTs = null;

    function resize() {
        const rect = wrapper.getBoundingClientRect();
        W = rect.width  || window.innerWidth * 0.65;
        H = rect.height || window.innerHeight * 0.7;
        dpr = window.devicePixelRatio || 1;
        canvas.width  = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width  = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        CX = W / 2; CY = H / 2;
        const iconPad = Math.min(W, H) * ICON_FRAC * 2.2;
        minSide = Math.min(W, H) - iconPad * 2;
    }

    function drawIcon(tech, x, y, scaleMul, isHovered) {
        const iconR = Math.min(minSide * ICON_FRAC * scaleMul, 46);
        ctx.save();
        ctx.translate(x, y);
        if (isHovered) { ctx.shadowColor = tech.color; ctx.shadowBlur = iconR; }
        if (tech._img) {
            ctx.drawImage(tech._img, -iconR, -iconR, iconR * 2, iconR * 2);
        } else {
            ctx.beginPath();
            ctx.arc(0, 0, iconR, 0, Math.PI * 2);
            ctx.fillStyle = tech.color + '28';
            ctx.fill();
            ctx.strokeStyle = tech.color;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.font = `700 ${Math.round(iconR * 0.48)}px 'Poppins'`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(tech.name.slice(0, 3), 0, 0);
        }
        ctx.restore();
    }

    function drawTooltip(tech, x, y) {
        const pad = 10;
        const fSize = Math.max(12, minSide * 0.022);
        ctx.font = `600 ${fSize}px 'Poppins'`;
        const tw = ctx.measureText(tech.name).width;
        const bw = tw + pad * 2, bh = fSize + pad * 1.4;
        let bx = Math.max(6, Math.min(W - bw - 6, x - bw / 2));
        let by = y - 70;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 8);
        ctx.fillStyle = 'rgba(17,17,17,0.92)';
        ctx.fill();
        ctx.strokeStyle = tech.color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(tech.name, bx + bw / 2, by + bh / 2);
        ctx.restore();
    }

    function frame(ts) {
        if (!lastTs) lastTs = ts;
        const dt = Math.min(ts - lastTs, 50);
        lastTs = ts;
        ctx.clearRect(0, 0, W, H);

        groups.forEach((g, ri) => {
            const rad = minSide * RING_FRACS[ri];
            g.forEach(t => {
                t.angle += RING_SPEED[ri] * RING_DIR[ri] * dt;
                t.x = CX + rad * Math.cos(t.angle);
                t.y = CY + rad * Math.sin(t.angle);
            });
        });

        TECHS.forEach(t => {
            if (t === hovered) return;
            ctx.globalAlpha = 0.88;
            drawIcon(t, t.x, t.y, 1.0, false);
            ctx.globalAlpha = 1;
        });

        if (hovered && hovered.x != null) {
            drawIcon(hovered, hovered.x, hovered.y, 1.25, true);
            drawTooltip(hovered, hovered.x, hovered.y);
        }
    }

    canvas.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left, my = e.clientY - rect.top;
        const threshold = minSide * ICON_FRAC * 1.6;
        let found = null;
        for (const t of TECHS) {
            if (t.x == null) continue;
            const dx = t.x - mx, dy = t.y - my;
            if (dx * dx + dy * dy < threshold * threshold) { found = t; break; }
        }
        hovered = found;
        canvas.style.cursor = found ? 'pointer' : 'default';
    });

    canvas.addEventListener('mouseleave', () => { hovered = null; });

    window.addEventListener('resize', () => {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        resize();
    });

    const loop = createVisibilityLoop(wrapper || canvas, frame, () => { lastTs = null; });
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            resize();
            loop.start();
        });
    });
})();


const words = [
    "Creative", "Full Stack", "Frontend", "Backend",
    "Web", "UI/UX", "Visual", "Artistic", "Application", "Innovation"
];
let current = 0;
const changingWord = document.getElementById("changing-word");

setInterval(() => {
    current = (current + 1) % words.length;
    changingWord.style.opacity = 0;
    setTimeout(() => {
        changingWord.textContent = words[current];
        changingWord.style.opacity = 1;
    }, 200);
}, 1000);


(function () {

    const revealObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
            } else {
                entry.target.classList.remove('visible');
            }
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });

    document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));

    const RESUME_TEXT =
         "Explore my technical journey, development experience, projects, and problem-solving expertise in software engineering.";
    const typewriterEl = document.querySelector('.typewriter-text');
    const resumeCard   = document.querySelector('.resume-card');

    if (!typewriterEl || !resumeCard) return;

    let typingTimer   = null;
    let isTyping      = false;

    function startTyping() {
        if (isTyping) return;
        isTyping = true;
        typewriterEl.textContent = '';
        let i = 0;

        function typeChar() {
            if (!isTyping) return;
            if (i < RESUME_TEXT.length) {
                typewriterEl.textContent += RESUME_TEXT[i++];
                typingTimer = setTimeout(typeChar, 28);
            } else {
                typingTimer = setTimeout(() => {
                    typewriterEl.textContent = '';
                    i = 0;
                    typeChar();
                }, 1200);
            }
        }

        typeChar();
    }

    function resetTyping() {
        clearTimeout(typingTimer);
        isTyping = false;
        typewriterEl.textContent = '';
    }

    const typeObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                startTyping();
            } else {
                resetTyping();
            }
        });
    }, { threshold: 0.3 });

    typeObserver.observe(resumeCard);

})();




const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('show');
    }
  });
});

document.querySelectorAll('.hidden').forEach(el => {
  observer.observe(el);
});

(function () {
  emailjs.init("RmnauhFBq3Gxd7Ujo");
})();

window.addEventListener("load", () => {
  const form = document.getElementById("contact-form");

  form.addEventListener("submit", function (event) {
    event.preventDefault();

    const name = document.getElementById("name").value.trim();
    const email = document.getElementById("email").value.trim();
    const message = document.getElementById("message").value.trim();

    const nameRegex = /^[A-Za-z ]{5,}$/;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!nameRegex.test(name)) {
      alert("Name must be at least 5 letters and contain only alphabets.");
      return;
    }

    if (!emailRegex.test(email)) {
      alert("Enter a valid email address.");
      return;
    }

    if (message.length < 5) {
      alert("Question must be at least 5 characters.");
      return;
    }

    emailjs.send("service_jphufyv", "template_yfjshtq", {
      name: name,
      email: email,
      message: message
    })
    .then(() => {
      return emailjs.send("service_jphufyv", "template_768155o", {
        to_email: email,
        to_name: name
      });
    })
    .then(() => {
    alert("Message sent successfully! Please check your inbox for a confirmation email.");
    form.reset();
})
    .catch((error) => {
      console.error(error);
      alert("Failed to send message.");
    });
  });
});

const connectForm = document.getElementById("connect-form");

if (connectForm) {
  connectForm.addEventListener("submit", function (event) {
    event.preventDefault();

    const name = document
      .getElementById("connect-name")
      .value
      .trim();

    const email = document
      .getElementById("connect-email")
      .value
      .trim();

    const message = document
      .getElementById("connect-message")
      .value
      .trim();

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (/\d/.test(name)) {
      alert("Name should not contain digits.");
      return;
    }

    if (!/^[A-Za-z ]+$/.test(name)) {
      alert("Name should only contain alphabets and spaces.");
      return;
    }

    if (name.length < 5) {
      alert("Name must be at least 5 characters long.");
      return;
    }
    if (!emailRegex.test(email)) {
      alert("Please enter a valid email address.");
      return;
    }
    if (message.length < 5) {
      alert("Description must be at least 5 characters long.");
      return;
    }
    emailjs.send("service_jphufyv", "template_yfjshtq", {
      name: name,
      email: email,
      message: message
    })
    .then(() => {
      return emailjs.send(
        "service_jphufyv",
        "template_768155o",
        {
          to_email: email,
          to_name: name
        }
      );
    })
    .then(() => {
      alert(
        "Message sent successfully! Please check your inbox for a confirmation email."
      );

      connectForm.reset();
    })
    .catch((error) => {
      console.error("EmailJS Error:", error);

      alert(
        "Failed to send message. Please try again."
      );
    });
  });
}

function copyEmail(event) {
    event.preventDefault();

    const email = "rupayanchattaraj@gmail.com";

    navigator.clipboard.writeText(email)
        .then(() => {
            alert("Mail copied to clipboard!");
        })
        .catch(err => {
            console.error("Failed to copy email:", err);
        });
}

(function () {
    const container = document.querySelector('.testimonials-container');
    if (!container) return;

    const cards = container.querySelectorAll('.testimonial-card');
    if (cards.length <= 1) return; 

    let currentIndex = 0;
    const totalCards = cards.length;
    const displayDuration = 5500;

    function advanceAutomatedSlide() {
        cards[currentIndex].classList.remove('active');
        currentIndex = (currentIndex + 1) % totalCards;
        cards[currentIndex].classList.add('active');
    }
    setInterval(advanceAutomatedSlide, displayDuration);
})();

document.addEventListener("DOMContentLoaded", () => {
    const aboutTexts = document.querySelectorAll(".about-carousel .about-text");
    const prevBtn = document.querySelector(".carousel-nav.prev");
    const nextBtn = document.querySelector(".carousel-nav.next");
    let currentIndex = 0;
    function updateCarousel(newIndex) {
        if (newIndex === currentIndex) return;
        aboutTexts[currentIndex].classList.remove("active");
        currentIndex = newIndex;
        aboutTexts[currentIndex].classList.add("active");
    }

    if (aboutTexts.length > 1 && prevBtn && nextBtn) {
        nextBtn.addEventListener("click", () => {
            const nextIndex = (currentIndex + 1) % aboutTexts.length;
            updateCarousel(nextIndex);
        });

        prevBtn.addEventListener("click", () => {
            const prevIndex = (currentIndex - 1 + aboutTexts.length) % aboutTexts.length;
            updateCarousel(prevIndex);
        });
    }
});

document.addEventListener("DOMContentLoaded", () => {
    const carousel = document.querySelector(".leetcode-carousel");
    if (!carousel) return;

    const cards = Array.from(carousel.querySelectorAll(".leetcode-card"));
    const dots = Array.from(carousel.querySelectorAll(".leetcode-carousel-dots button"));
    const prevBtn = carousel.querySelector(".leetcode-carousel-nav.prev");
    const nextBtn = carousel.querySelector(".leetcode-carousel-nav.next");
    let currentIndex = cards.findIndex(card => card.classList.contains("is-active"));
    if (currentIndex < 0) currentIndex = 0;
    if (!cards.length || dots.length !== cards.length || !prevBtn || !nextBtn) return;

    function showProfile(index) {
        currentIndex = (index + cards.length) % cards.length;
        cards.forEach((card, i) => {
            const isActive = i === currentIndex;
            card.classList.toggle("is-active", isActive);
            card.setAttribute("aria-hidden", String(!isActive));
            dots[i].classList.toggle("active", isActive);
            dots[i].setAttribute("aria-current", String(isActive));
        });
    }

    prevBtn.addEventListener("click", () => showProfile(currentIndex - 1));
    nextBtn.addEventListener("click", () => showProfile(currentIndex + 1));
    dots.forEach((dot, i) => dot.addEventListener("click", () => showProfile(i)));
    carousel.addEventListener("keydown", event => {
        if (event.target && event.target.closest(".leetcode-heatmap-host, .github-heatmap-host")) return;
        if (event.key === "ArrowLeft") {
            event.preventDefault();
            showProfile(currentIndex - 1);
        }
        if (event.key === "ArrowRight") {
            event.preventDefault();
            showProfile(currentIndex + 1);
        }
    });
    showProfile(currentIndex);
});

(function initLiveLeetCodeDashboard() {
    const dashboard = document.querySelector(".leetcode-dashboard-card");
    if (!dashboard) return;

    const USERNAME = "rupayan18";
    const BASE_URL = `https://leetcode-calander-svg.vercel.app/${USERNAME}`;
    const ENDPOINTS = {
        heatmap: BASE_URL,
        stats: `${BASE_URL}/stats`,
        problems: `${BASE_URL}/problems`
    };
    const FETCH_TIMEOUT_MS = 12000;
    const AUTO_REFRESH_MS = 5 * 60 * 1000;

    const statusPill = document.getElementById("leetcode-sync-status");
    const statusText = statusPill ? statusPill.querySelector(".leetcode-status-text") : null;
    const refreshBtn = document.getElementById("leetcode-refresh-btn");
    const panels = Array.from(dashboard.querySelectorAll("[data-lc-slot]"));
    const tooltipEl = dashboard.querySelector(".leetcode-heatmap-tooltip");
    const heatmapStage = dashboard.querySelector(".leetcode-heatmap-stage");
    const heatmapScroll = dashboard.querySelector(".leetcode-heatmap-scroll");

    const slotState = {
        stats: { status: "idle", controller: null },
        problems: { status: "idle", controller: null },
        heatmap: { status: "idle", controller: null }
    };
    let lastUpdatedAt = 0;

    function setSyncStatus(mode, label) {
        if (!statusPill || !statusText) return;
        statusPill.classList.remove("is-loading", "is-live", "is-error");
        statusPill.classList.add(mode);
        statusText.textContent = label;
    }

    function updateGlobalSyncSummary() {
        const states = Object.values(slotState).map(s => s.status);
        const loading = states.some(s => s === "loading");
        if (loading) {
            setSyncStatus("is-loading", "Syncing live stats");
            if (refreshBtn) refreshBtn.classList.add("is-spinning");
            return;
        }
        if (refreshBtn) refreshBtn.classList.remove("is-spinning");

        const liveCount = states.filter(s => s === "live").length;
        if (liveCount === states.length) {
            const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
            setSyncStatus("is-live", `Live · ${timeStr}`);
            lastUpdatedAt = Date.now();
        } else if (liveCount > 0) {
            setSyncStatus("is-live", "Partial live sync");
            lastUpdatedAt = Date.now();
        } else {
            setSyncStatus("is-error", "Live API unavailable");
        }
    }

    function sanitizeAndAdaptSvg(svgText, slot) {
        const doc = new DOMParser().parseFromString(svgText, "image/svg+xml");
        if (doc.querySelector("parsererror")) {
            throw new Error("Malformed SVG payload");
        }

        const root = doc.documentElement;
        if (!root || root.tagName.toLowerCase() !== "svg") {
            throw new Error("Unexpected response format");
        }

        const rawText = (root.textContent || "").trim();
        if (rawText.includes("⚠ Error")) {
            const cleanMsg = rawText.replace("⚠ Error", "").trim() || "LeetCode API error";
            throw new Error(cleanMsg);
        }

        root.querySelectorAll("script, foreignObject, iframe, object, embed").forEach(el => el.remove());
        root.querySelectorAll("*").forEach(el => {
            Array.from(el.attributes).forEach(attr => {
                const name = attr.name.toLowerCase();
                const val = attr.value.trim().toLowerCase();
                if (name.startsWith("on") || ((name === "href" || name === "xlink:href") && val.startsWith("javascript:"))) {
                    el.removeAttribute(attr.name);
                }
            });
        });

        root.removeAttribute("width");
        root.removeAttribute("height");

        if (slot === "heatmap") {
            // Strip embedded light-mode media query so portfolio dark palette always wins
            root.querySelectorAll("style").forEach(styleEl => styleEl.remove());
            root.querySelectorAll("rect.cursor-pointer").forEach(cell => {
                const titleEl = cell.querySelector("title");
                const tip = titleEl ? titleEl.textContent.trim() : "";
                if (tip) {
                    cell.setAttribute("data-tooltip", tip);
                    cell.setAttribute("aria-label", tip);
                    cell.setAttribute("tabindex", "0");
                }
                if (titleEl) titleEl.remove();
            });
        } else {
            // Blend stats/problems SVGs seamlessly into the portfolio glass panel
            const outerRect = Array.from(root.children).find(
                el => el.tagName.toLowerCase() === "rect" &&
                      el.getAttribute("width") === "380" &&
                      el.getAttribute("height") === "100"
            );
            if (outerRect) {
                outerRect.setAttribute("fill", "transparent");
                outerRect.setAttribute("stroke", "none");
            }
        }

        return document.importNode(root, true);
    }

    function showTooltipForCell(cell) {
        if (!tooltipEl || !heatmapStage) return;
        const raw = cell.getAttribute("data-tooltip");
        if (!raw) return;

        const match = raw.match(/^(\d+\s+submissions?)\s+on\s+(\d{4}-\d{2}-\d{2})$/i);
        if (match) {
            const countStrong = document.createElement("strong");
            countStrong.textContent = match[1];
            const dateObj = new Date(`${match[2]}T00:00:00Z`);
            const formattedDate = Number.isNaN(dateObj.getTime())
                ? match[2]
                : dateObj.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
            const dateSpan = document.createElement("span");
            dateSpan.textContent = ` · ${formattedDate}`;
            tooltipEl.replaceChildren(countStrong, dateSpan);
        } else {
            tooltipEl.textContent = raw;
        }

        tooltipEl.hidden = false;
        const cellRect = cell.getBoundingClientRect();
        const stageRect = heatmapStage.getBoundingClientRect();
        const rawLeft = cellRect.left - stageRect.left + cellRect.width / 2;
        const halfWidth = (tooltipEl.offsetWidth || 130) / 2 + 8;
        const clampedLeft = Math.max(halfWidth, Math.min(stageRect.width - halfWidth, rawLeft));
        const top = Math.max(28, cellRect.top - stageRect.top);

        tooltipEl.style.left = `${clampedLeft}px`;
        tooltipEl.style.top = `${top}px`;
    }

    function hideTooltip() {
        if (tooltipEl) tooltipEl.hidden = true;
    }

    if (heatmapStage) {
        heatmapStage.addEventListener("mouseover", event => {
            const cell = event.target.closest("rect.cursor-pointer");
            if (cell) showTooltipForCell(cell);
        });
        heatmapStage.addEventListener("mouseout", event => {
            if (event.target.closest("rect.cursor-pointer")) hideTooltip();
        });
        heatmapStage.addEventListener("focusin", event => {
            const cell = event.target.closest("rect.cursor-pointer");
            if (cell) showTooltipForCell(cell);
        });
        heatmapStage.addEventListener("focusout", event => {
            if (event.target.closest("rect.cursor-pointer")) hideTooltip();
        });
    }
    if (heatmapScroll) {
        heatmapScroll.addEventListener("scroll", hideTooltip, { passive: true });
    }

    async function loadSlot(panel) {
        const slot = panel.dataset.lcSlot;
        const url = ENDPOINTS[slot];
        if (!slot || !url) return;

        const hostEl = panel.querySelector(".leetcode-svg-host");
        const errorEl = panel.querySelector(".leetcode-error-state");
        const errorMsgEl = panel.querySelector(".leetcode-error-msg");
        if (!hostEl || !errorEl) return;

        if (slotState[slot].controller) {
            slotState[slot].controller.abort();
        }
        const controller = new AbortController();
        slotState[slot].controller = controller;
        slotState[slot].status = "loading";

        panel.classList.add("is-loading");
        panel.classList.remove("has-error");
        errorEl.hidden = true;
        updateGlobalSyncSummary();

        const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

        try {
            const response = await fetch(url, {
                cache: "no-store",
                signal: controller.signal
            });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            const svgText = await response.text();
            const svgNode = sanitizeAndAdaptSvg(svgText, slot);

            if (slotState[slot].controller !== controller) return;
            hostEl.replaceChildren(svgNode);
            panel.classList.remove("is-loading", "has-error");
            slotState[slot].status = "live";
        } catch (err) {
            if (err && err.name === "AbortError" && slotState[slot].controller !== controller) {
                return;
            }
            panel.classList.remove("is-loading");
            panel.classList.add("has-error");
            errorEl.hidden = false;
            if (errorMsgEl) {
                errorMsgEl.textContent = err && err.name === "AbortError"
                    ? "Request timed out while fetching live LeetCode data."
                    : "Unable to load live LeetCode data right now.";
            }
            slotState[slot].status = "error";
        } finally {
            clearTimeout(timeoutId);
            if (slotState[slot].controller === controller) {
                slotState[slot].controller = null;
            }
            updateGlobalSyncSummary();
        }
    }

    function loadAllSlots() {
        hideTooltip();
        return Promise.allSettled(panels.map(panel => loadSlot(panel)));
    }

    panels.forEach(panel => {
        const retryBtn = panel.querySelector("[data-lc-retry]");
        if (retryBtn) {
            retryBtn.addEventListener("click", () => loadSlot(panel));
        }
    });

    if (refreshBtn) {
        refreshBtn.addEventListener("click", () => loadAllSlots());
    }

    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && lastUpdatedAt && Date.now() - lastUpdatedAt > AUTO_REFRESH_MS) {
            loadAllSlots();
        }
    });

    loadAllSlots();
})();

(function initLiveGitHubDashboard() {
    const section = document.getElementById("github");
    if (!section) return;

    const USERNAME = "sphereofrupayan";
    const REPO_SLUG = `${USERNAME}/Portfolio`;
    const CACHE_KEY = "gh_portfolio_activity_v1";
    const CACHE_TTL_MS = 15 * 60 * 1000;
    const FETCH_TIMEOUT_MS = 12000;

    const CONTRIB_COLORS = [
        "rgba(255, 255, 255, 0.08)",
        "#0e4429",
        "#006d32",
        "#26a641",
        "#39d353"
    ];

    const statusPill = document.getElementById("github-sync-status");
    const statusText = statusPill ? statusPill.querySelector(".leetcode-status-text") : null;
    const refreshBtn = document.getElementById("github-refresh-btn");

    const heatmapPanel = document.getElementById("github-heatmap-panel");
    const heatmapStage = document.getElementById("github-heatmap-stage");
    const heatmapScroll = document.getElementById("github-heatmap-scroll");
    const heatmapHost = document.getElementById("github-heatmap-host");
    const heatmapTooltip = document.getElementById("github-heatmap-tooltip");
    const heatmapError = document.getElementById("github-heatmap-error");
    const heatmapRetryBtn = document.getElementById("github-heatmap-retry");
    const contribSummaryEl = document.getElementById("github-contrib-summary");

    const reposPanel = document.getElementById("github-repos-panel");
    const reposGrid = document.getElementById("github-repos-grid");
    const reposSummaryEl = document.getElementById("github-repos-summary");
    const reposError = document.getElementById("github-repos-error");
    const reposErrorMsg = document.getElementById("github-repos-error-msg");
    const reposRetryBtn = document.getElementById("github-repos-retry");

    let lastUpdatedAt = 0;
    let snapshotPromise = null;

    function setSyncStatus(mode, label) {
        if (!statusPill || !statusText) return;
        statusPill.classList.remove("is-loading", "is-live", "is-error");
        statusPill.classList.add(mode);
        statusText.textContent = label;
    }

    function readCache() {
        try {
            const raw = localStorage.getItem(CACHE_KEY);
            if (!raw) return null;
            return JSON.parse(raw);
        } catch {
            return null;
        }
    }

    function writeCache(patch) {
        try {
            const existing = readCache() || {};
            localStorage.setItem(CACHE_KEY, JSON.stringify({
                ...existing,
                ...patch
            }));
        } catch {
            // Ignore storage quota / privacy mode errors
        }
    }

    async function fetchJsonWithTimeout(url, options = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
        try {
            const res = await fetch(url, {
                ...options,
                signal: controller.signal
            });
            if (!res.ok) {
                const err = new Error(`HTTP ${res.status}`);
                err.status = res.status;
                throw err;
            }
            return await res.json();
        } finally {
            clearTimeout(timer);
        }
    }

    async function loadCommittedSnapshot(forceRefresh = false) {
        if (snapshotPromise && !forceRefresh) return snapshotPromise;
        const cacheOpt = forceRefresh ? "no-store" : "default";
        const urls = [
            "assets/github/activity.json",
            `https://raw.githubusercontent.com/${REPO_SLUG}/main/assets/github/activity.json`
        ];
        snapshotPromise = (async () => {
            for (const url of urls) {
                try {
                    return await fetchJsonWithTimeout(url, { cache: cacheOpt });
                } catch {
                    // Try next fallback URL
                }
            }
            return null;
        })();
        const result = await snapshotPromise;
        if (!result) snapshotPromise = null;
        return result;
    }

    /* ── Interactive GitHub Contribution Heatmap ── */
    function computeCalendarStats(days) {
        let activeDays = 0;
        let longestStreak = 0;
        let run = 0;

        for (const day of days) {
            if (day.count > 0) {
                activeDays++;
                run++;
                if (run > longestStreak) longestStreak = run;
            } else {
                run = 0;
            }
        }
        return { activeDays, longestStreak };
    }

    function renderContributionHeatmap(contribData) {
        if (!heatmapPanel || !heatmapHost) return;
        const rawDays = Array.isArray(contribData?.contributions) ? contribData.contributions : [];
        if (!rawDays.length) {
            throw new Error("No contribution days available");
        }

        const days = [...rawDays].sort((a, b) => a.date.localeCompare(b.date));
        const total = contribData?.total?.lastYear ?? days.reduce((sum, d) => sum + (d.count || 0), 0);
        const { activeDays, longestStreak } = computeCalendarStats(days);

        if (contribSummaryEl) {
            contribSummaryEl.textContent = `${total.toLocaleString()} contributions · ${activeDays} active days · ${longestStreak}-day max streak`;
        }

        const firstDate = new Date(`${days[0].date}T00:00:00Z`);
        const leadingPad = Number.isNaN(firstDate.getTime()) ? 0 : firstDate.getUTCDay();
        const padded = [...Array(leadingPad).fill(null), ...days];
        const weeks = [];
        for (let i = 0; i < padded.length; i += 7) {
            weeks.push(padded.slice(i, i + 7));
        }

        const svgNS = "http://www.w3.org/2000/svg";
        const cellSize = 10.5;
        const cellGap = 3;
        const step = cellSize + cellGap;
        const leftOffset = 28;
        const topOffset = 18;
        const width = leftOffset + weeks.length * step + 2;
        const height = topOffset + 7 * step + 2;

        const svg = document.createElementNS(svgNS, "svg");
        svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
        svg.setAttribute("role", "img");
        svg.setAttribute("aria-label", `GitHub contribution heatmap: ${total} contributions in the past year`);

        const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        let lastMonth = -1;
        let lastLabelX = -40;

        weeks.forEach((week, wIdx) => {
            const firstReal = week.find(Boolean);
            if (firstReal) {
                const d = new Date(`${firstReal.date}T00:00:00Z`);
                const m = d.getUTCMonth();
                const x = leftOffset + wIdx * step;
                if (m !== lastMonth && x - lastLabelX >= 26) {
                    const label = document.createElementNS(svgNS, "text");
                    label.setAttribute("x", String(x));
                    label.setAttribute("y", "11");
                    label.setAttribute("fill", "#94a3b8");
                    label.setAttribute("font-size", "9.5");
                    label.setAttribute("font-family", "Poppins, sans-serif");
                    label.textContent = MONTH_NAMES[m];
                    svg.appendChild(label);
                    lastMonth = m;
                    lastLabelX = x;
                }
            }
        });

        [
            { row: 1, text: "Mon" },
            { row: 3, text: "Wed" },
            { row: 5, text: "Fri" }
        ].forEach(({ row, text }) => {
            const label = document.createElementNS(svgNS, "text");
            label.setAttribute("x", "0");
            label.setAttribute("y", String(topOffset + row * step + 8.5));
            label.setAttribute("fill", "#64748b");
            label.setAttribute("font-size", "9");
            label.setAttribute("font-family", "Poppins, sans-serif");
            label.textContent = text;
            svg.appendChild(label);
        });

        weeks.forEach((week, wIdx) => {
            week.forEach((day, dIdx) => {
                if (!day) return;
                const count = Number(day.count) || 0;
                const level = Math.max(0, Math.min(4, Number(day.level) || 0));
                const rect = document.createElementNS(svgNS, "rect");
                rect.setAttribute("x", String(leftOffset + wIdx * step));
                rect.setAttribute("y", String(topOffset + dIdx * step));
                rect.setAttribute("width", String(cellSize));
                rect.setAttribute("height", String(cellSize));
                rect.setAttribute("rx", "2.2");
                rect.setAttribute("ry", "2.2");
                rect.setAttribute("fill", CONTRIB_COLORS[level]);
                rect.setAttribute("class", "gh-contrib-cell");
                rect.setAttribute("data-date", day.date);
                rect.setAttribute("data-count", String(count));
                rect.setAttribute("tabindex", "0");
                rect.setAttribute(
                    "aria-label",
                    `${count} contribution${count === 1 ? "" : "s"} on ${day.date}`
                );
                svg.appendChild(rect);
            });
        });

        heatmapHost.replaceChildren(svg);
        heatmapPanel.classList.remove("is-loading", "has-error");
        if (heatmapError) heatmapError.hidden = true;
    }

    function showGitHubTooltip(cell) {
        if (!heatmapTooltip || !heatmapStage) return;
        const dateStr = cell.getAttribute("data-date");
        const count = Number(cell.getAttribute("data-count") || 0);
        if (!dateStr) return;

        const dateObj = new Date(`${dateStr}T00:00:00Z`);
        const formattedDate = Number.isNaN(dateObj.getTime())
            ? dateStr
            : dateObj.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

        const countStrong = document.createElement("strong");
        countStrong.textContent = count === 0 ? "No contributions" : `${count} contribution${count === 1 ? "" : "s"}`;
        const dateSpan = document.createElement("span");
        dateSpan.textContent = ` · ${formattedDate}`;
        heatmapTooltip.replaceChildren(countStrong, dateSpan);
        heatmapTooltip.hidden = false;

        const cellRect = cell.getBoundingClientRect();
        const stageRect = heatmapStage.getBoundingClientRect();
        const rawLeft = cellRect.left - stageRect.left + cellRect.width / 2;
        const halfW = (heatmapTooltip.offsetWidth || 140) / 2 + 8;
        const clampedLeft = Math.max(halfW, Math.min(stageRect.width - halfW, rawLeft));
        const top = Math.max(28, cellRect.top - stageRect.top);

        heatmapTooltip.style.left = `${clampedLeft}px`;
        heatmapTooltip.style.top = `${top}px`;
    }

    function hideGitHubTooltip() {
        if (heatmapTooltip) heatmapTooltip.hidden = true;
    }

    if (heatmapStage) {
        heatmapStage.addEventListener("mouseover", event => {
            const cell = event.target.closest(".gh-contrib-cell");
            if (cell) showGitHubTooltip(cell);
        });
        heatmapStage.addEventListener("mouseout", event => {
            if (event.target.closest(".gh-contrib-cell")) hideGitHubTooltip();
        });
        heatmapStage.addEventListener("focusin", event => {
            const cell = event.target.closest(".gh-contrib-cell");
            if (cell) showGitHubTooltip(cell);
        });
        heatmapStage.addEventListener("focusout", event => {
            if (event.target.closest(".gh-contrib-cell")) hideGitHubTooltip();
        });
    }
    if (heatmapScroll) {
        heatmapScroll.addEventListener("scroll", hideGitHubTooltip, { passive: true });
    }

    /* ── Minimal Public Repositories Renderer ── */
    function renderRepositories(repos) {
        if (!reposPanel || !reposGrid) return;
        const owned = (repos || []).filter(r => !r.fork && !r.archived);
        const list = owned.length ? [...owned] : [...(repos || [])];

        list.sort((a, b) => {
            return new Date(b.pushed_at || b.updated_at || 0).getTime() - new Date(a.pushed_at || a.updated_at || 0).getTime();
        });

        const visibleRepos = list.slice(0, 9);
        if (!visibleRepos.length) {
            throw new Error("No public repositories found");
        }

        const cards = visibleRepos.map((repo, idx) => {
            const card = document.createElement("a");
            card.className = "github-repo-card";
            card.href = repo.html_url || `https://github.com/${USERNAME}/${repo.name}`;
            card.target = "_blank";
            card.rel = "noopener noreferrer";
            card.style.animationDelay = `${idx * 40}ms`;

            const nameWrap = document.createElement("div");
            nameWrap.className = "github-repo-name-wrap";

            const svgNS = "http://www.w3.org/2000/svg";
            const repoIcon = document.createElementNS(svgNS, "svg");
            repoIcon.setAttribute("viewBox", "0 0 16 16");
            repoIcon.setAttribute("width", "14");
            repoIcon.setAttribute("height", "14");
            repoIcon.setAttribute("fill", "currentColor");
            repoIcon.setAttribute("class", "github-repo-icon");
            repoIcon.setAttribute("aria-hidden", "true");
            const path = document.createElementNS(svgNS, "path");
            path.setAttribute("d", "M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z");
            repoIcon.appendChild(path);

            const nameSpan = document.createElement("span");
            nameSpan.className = "github-repo-name";
            nameSpan.textContent = repo.name;
            nameWrap.append(repoIcon, nameSpan);

            const arrow = document.createElement("span");
            arrow.className = "github-repo-arrow";
            arrow.setAttribute("aria-hidden", "true");
            arrow.textContent = "↗";

            card.append(nameWrap, arrow);
            return card;
        });

        reposGrid.replaceChildren(...cards);
        reposPanel.classList.remove("is-loading", "has-error");
        if (reposError) reposError.hidden = true;
        if (reposSummaryEl) {
            reposSummaryEl.textContent = `${visibleRepos.length} of ${list.length} public`;
        }
    }

    async function loadHeatmapData(forceRefresh = false) {
        if (!heatmapPanel) return false;
        heatmapPanel.classList.add("is-loading");
        heatmapPanel.classList.remove("has-error");
        if (heatmapError) heatmapError.hidden = true;

        const cached = !forceRefresh ? readCache() : null;
        if (cached?.contributions && cached.contributionsAt && Date.now() - cached.contributionsAt < CACHE_TTL_MS) {
            renderContributionHeatmap(cached.contributions);
            return true;
        }

        try {
            const live = await fetchJsonWithTimeout(
                `https://github-contributions-api.jogruber.de/v4/${USERNAME}?y=last`,
                { cache: forceRefresh ? "no-store" : "default" }
            );
            writeCache({ contributions: live, contributionsAt: Date.now() });
            renderContributionHeatmap(live);
            return true;
        } catch {
            const snapshot = await loadCommittedSnapshot(forceRefresh);
            if (snapshot?.contributions) {
                renderContributionHeatmap(snapshot.contributions);
                return true;
            }
            if (cached?.contributions) {
                renderContributionHeatmap(cached.contributions);
                return true;
            }
            heatmapPanel.classList.remove("is-loading");
            heatmapPanel.classList.add("has-error");
            if (heatmapError) heatmapError.hidden = false;
            return false;
        }
    }

    async function loadRepos(forceRefresh = false) {
        if (!reposPanel) return false;
        reposPanel.classList.add("is-loading");
        reposPanel.classList.remove("has-error");
        if (reposError) reposError.hidden = true;

        const cached = !forceRefresh ? readCache() : null;
        if (Array.isArray(cached?.repos) && cached.reposAt && Date.now() - cached.reposAt < CACHE_TTL_MS) {
            renderRepositories(cached.repos);
            return true;
        }

        try {
            const reposRes = await fetchJsonWithTimeout(
                `https://api.github.com/users/${USERNAME}/repos?per_page=100&type=owner&sort=updated`,
                {
                    headers: { Accept: "application/vnd.github+json" },
                    cache: forceRefresh ? "no-store" : "default"
                }
            );
            const repos = Array.isArray(reposRes) ? reposRes : [];
            writeCache({ repos, reposAt: Date.now() });
            renderRepositories(repos);
            return true;
        } catch (err) {
            const snapshot = await loadCommittedSnapshot(forceRefresh);
            if (Array.isArray(snapshot?.repos)) {
                renderRepositories(snapshot.repos);
                return true;
            }
            if (Array.isArray(cached?.repos)) {
                renderRepositories(cached.repos);
                return true;
            }

            reposPanel.classList.remove("is-loading");
            reposPanel.classList.add("has-error");
            if (reposError) reposError.hidden = false;
            if (reposErrorMsg) {
                reposErrorMsg.textContent = err && err.status === 403
                    ? "GitHub API rate limit reached temporarily. Please try again shortly."
                    : "Unable to load public repositories right now.";
            }
            return false;
        }
    }

    async function loadAllGitHubData(forceRefresh = false) {
        setSyncStatus("is-loading", "Syncing GitHub data");
        if (refreshBtn) refreshBtn.classList.add("is-spinning");
        hideGitHubTooltip();
        if (forceRefresh) snapshotPromise = null;

        const [heatmapOk, reposOk] = await Promise.all([
            loadHeatmapData(forceRefresh),
            loadRepos(forceRefresh)
        ]);

        if (refreshBtn) refreshBtn.classList.remove("is-spinning");

        if (heatmapOk && reposOk) {
            const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
            setSyncStatus("is-live", `Live · ${timeStr}`);
            lastUpdatedAt = Date.now();
        } else if (heatmapOk || reposOk) {
            setSyncStatus("is-live", "Partial live sync");
            lastUpdatedAt = Date.now();
        } else {
            setSyncStatus("is-error", "GitHub API unavailable");
        }
    }

    if (refreshBtn) {
        refreshBtn.addEventListener("click", () => loadAllGitHubData(true));
    }
    if (heatmapRetryBtn) {
        heatmapRetryBtn.addEventListener("click", () => loadHeatmapData(true));
    }
    if (reposRetryBtn) {
        reposRetryBtn.addEventListener("click", () => loadRepos(true));
    }

    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && lastUpdatedAt && Date.now() - lastUpdatedAt > CACHE_TTL_MS) {
            loadAllGitHubData(false);
        }
    });

    loadAllGitHubData(false);
})();

(function () {
    const canvas = document.getElementById('bubble-canvas');
    const stage = document.querySelector('.magnetic-art-stage');
    if (!canvas || !stage) return;

    const ctx = canvas.getContext('2d');
    const mirrorCanvas = document.getElementById('bubble-canvas-right');
    const mirrorCard = document.querySelector('.about-card');
    const mirrorCtx = mirrorCanvas ? mirrorCanvas.getContext('2d') : null;
    const offscreen = document.createElement('canvas');
    const offscreenCtx = offscreen.getContext('2d', { willReadFrequently: true });
    const palette = ['#f5f7ff', '#b9fff1', '#8cdcff', '#d4b7ff', '#ffb8c4', '#ffd88a'];
    const sequence = ['RC', 'AI', 'JS', 'PY'];
    let particles = [];
    let width = 0;
    let height = 0;
    let dpr = 1;
    let mirrorWidth = 0;
    let mirrorHeight = 0;
    let lastTime = 0;
    let sequenceIndex = 0;
    const pointer = { x: 0, y: 0, active: false };

function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

function buildTargets(text) {
    const w = Math.round(width), h = Math.round(height);
    offscreen.width = w;
    offscreen.height = h;
    offscreenCtx.clearRect(0, 0, w, h);
    offscreenCtx.fillStyle = '#fff';
    offscreenCtx.textAlign = 'center';
    offscreenCtx.textBaseline = 'alphabetic';

    // fit using the real glyph box, with padding so nothing touches the edge
    let fontSize = Math.min(w * 0.52, h * 0.82);
    offscreenCtx.font = `700 ${fontSize}px Orbitron, sans-serif`;
    let m = offscreenCtx.measureText(text);
    let tw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    let th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const scale = Math.min((w * 0.84) / tw, (h * 0.78) / th, 1);
    fontSize *= scale;

    offscreenCtx.font = `700 ${fontSize}px Orbitron, sans-serif`;
    m = offscreenCtx.measureText(text);
    th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const baselineY = (h - th) / 2 + m.actualBoundingBoxAscent; // true vertical centre
    offscreenCtx.fillText(text, w / 2, baselineY);

    const pixels = offscreenCtx.getImageData(0, 0, w, h).data;
    const targets = [];
    const step = width < 600 ? 3 : 4;
    for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
            if (pixels[(y * w + x) * 4 + 3] > 100) targets.push({ x, y }); // no random drop
        }
    }
    return shuffle(targets); // shuffled, so any leftover is spread evenly, not just the bottom
}
function makeParticle(index, rect) {
    const corner = index % 4;
    return {
        x: (corner % 2 === 0 ? -rect.left : window.innerWidth - rect.left) + (Math.random() - 0.5) * 60,
        y: (corner < 2 ? -rect.top : window.innerHeight - rect.top) + (Math.random() - 0.5) * 60,
        tx: 0, ty: 0, vx: 0, vy: 0,
        size: Math.random() * 1.7 + 0.65,
        color: palette[index % palette.length],
        phase: Math.random() * Math.PI * 2
    };
}

    function resize() {
        const rect = stage.getBoundingClientRect();
        width = rect.width;
        height = rect.height;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = width + 'px';
        canvas.style.height = height + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        if (mirrorCanvas && mirrorCard) {
            const mirrorRect = mirrorCard.getBoundingClientRect();
            mirrorWidth = mirrorRect.width;
            mirrorHeight = mirrorRect.height;
            mirrorCanvas.width = Math.round(mirrorWidth * dpr);
            mirrorCanvas.height = Math.round(mirrorHeight * dpr);
            mirrorCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        particles = buildTargets(sequence[sequenceIndex]).map((target, index) => {
    const corner = index % 4;
    const originX = (corner % 2 === 0 ? -rect.left : window.innerWidth - rect.left) + (Math.random() - 0.5) * 60;
    const originY = (corner < 2 ? -rect.top : window.innerHeight - rect.top) + (Math.random() - 0.5) * 60;
    return {
        x: originX,
        y: originY,
        tx: target.x,
        ty: target.y,
        vx: 0,
        vy: 0,
        size: Math.random() * 1.7 + 0.65,
        color: palette[index % palette.length],
        phase: Math.random() * Math.PI * 2
    };
});
    }

  function startNextShape() {
    sequenceIndex = (sequenceIndex + 1) % sequence.length;
    const targets = buildTargets(sequence[sequenceIndex]);
    const rect = stage.getBoundingClientRect();
    particles.forEach((particle, index) => {
        const corner = index % 4;
        particle.x = (corner % 2 === 0 ? -rect.left : window.innerWidth - rect.left) + (Math.random() - 0.5) * 60;
        particle.y = (corner < 2 ? -rect.top : window.innerHeight - rect.top) + (Math.random() - 0.5) * 60;
        const target = targets[index % targets.length];
        particle.tx = target.x;
        particle.ty = target.y;
        particle.vx = 0;
        particle.vy = 0;
    });
}

    function draw(time) {
        const delta = Math.min((time - lastTime) / 16.67 || 1, 2);
        lastTime = time;
        ctx.clearRect(0, 0, width, height);

        particles.forEach(particle => {
            const dx = particle.tx - particle.x;
            const dy = particle.ty - particle.y;
            const distance = Math.max(16, Math.hypot(dx, dy));
            const pointerDx = pointer.x - particle.x;
            const pointerDy = pointer.y - particle.y;
            const pointerDistance = Math.max(20, Math.hypot(pointerDx, pointerDy));
            const pointerForce = pointer.active ? Math.max(0, 1 - pointerDistance / 150) * 1.8 : 0;

            particle.vx += dx * 0.008 * delta - pointerDx / pointerDistance * pointerForce * delta;
            particle.vy += dy * 0.008 * delta - pointerDy / pointerDistance * pointerForce * delta;
            particle.vx += Math.sin(time * 0.0012 + particle.phase) * 0.018 * delta;
            particle.vy += Math.cos(time * 0.001 + particle.phase) * 0.018 * delta;
            particle.vx *= 0.9;
            particle.vy *= 0.9;
            particle.x += particle.vx * delta;
            particle.y += particle.vy * delta;

            ctx.globalAlpha = Math.min(0.92, 0.3 + 18 / distance);
            ctx.fillStyle = particle.color;
            ctx.beginPath();
            ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
            ctx.fill();
        });
        ctx.globalAlpha = 1;
        if (mirrorCanvas && mirrorCtx && mirrorWidth > 0 && mirrorHeight > 0) {
            mirrorCtx.clearRect(0, 0, mirrorWidth, mirrorHeight);
            mirrorCtx.globalAlpha = 0.8;
            mirrorCtx.drawImage(canvas, 0, 0, width, height, 0, 0, mirrorWidth, mirrorHeight);
            mirrorCtx.globalAlpha = 1;
        }
    }

    stage.addEventListener('pointermove', event => {
        const rect = stage.getBoundingClientRect();
        pointer.x = event.clientX - rect.left;
        pointer.y = event.clientY - rect.top;
        pointer.active = true;
    });
    stage.addEventListener('pointerleave', () => { pointer.active = false; });
    window.addEventListener('resize', resize);
    const loop = createVisibilityLoop(stage, draw, () => { lastTime = performance.now(); });
    resize();
    setInterval(startNextShape, 4200);
    loop.start();
    window.addEventListener('pagehide', () => loop.stop(), { once: true });
})();


document.addEventListener("DOMContentLoaded", () => {
    const skillsSection = document.querySelector('.ProfessionalSkills');
    
    const observerOptions = {
        root: null,
        rootMargin: '0px',
        threshold: 0.15 
    };

    const observer = new IntersectionObserver((entries, observer) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('revealed');
                observer.unobserve(entry.target); 
            }
        });
    }, observerOptions);

    if (skillsSection) {
        observer.observe(skillsSection);
    }
});

const toggleBtn = document.getElementById("toggleSkills");
const skillsContent = document.getElementById("skillsContent");

toggleBtn.addEventListener("click", () => {

    skillsContent.classList.toggle("active");

    if(skillsContent.classList.contains("active")){
        toggleBtn.innerHTML = "Hide My Tech Stack ▲";

        skillsContent.scrollIntoView({
            behavior:"smooth",
            block:"start"
        });

    }else{
        toggleBtn.innerHTML = "View My Tech Stack ▼";
    }

});
function escapeHtml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function formatBotText(text) {
    // Keep the response readable even if a model returns Markdown intended for
    // a document rather than a compact chat message.
    const cleaned = String(text)
        .replace(/\r\n?/g, "\n")
        .replace(/[-\u2014_]{3,}(?:\s*\|\s*[-\u2014_]{3,})+/g, "")
        .replace(/(?:^|\n)[-\u2014_]{4,}(?=\n|$)/g, "")
        .replace(/([^\n])\s+(#{1,3}\s+)/g, "$1\n\n$2")
        .replace(/\n{3,}/g, "\n\n")
        .trim();

    const formatInline = (value) => {
        const escaped = escapeHtml(value);
        const withCode = escaped.replace(/`([^`]+)`/g, '<code>$1</code>');
        const withBold = withCode.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        const withItalic = withBold.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
        return makeLinksClickable(withItalic);
    };

    const blocks = [];
    let listItems = [];
    let listType = "ul";
    const flushList = () => {
        if (!listItems.length) return;
        blocks.push(`<${listType}>${listItems.map(item => `<li>${formatInline(item)}</li>`).join("")}</${listType}>`);
        listItems = [];
    };

    cleaned.split("\n").forEach((rawLine) => {
        const line = rawLine.trim();
        if (!line) {
            flushList();
            return;
        }

        const heading = line.match(/^#{1,3}\s+(.+)$/);
        const bullet = line.match(/^[-*\u2022]\s+(.+)$/);
        const ordered = line.match(/^\d+[.)]\s+(.+)$/);

        if (heading) {
            flushList();
            blocks.push(`<h3>${formatInline(heading[1].replace(/\s*\|\s*/g, " / "))}</h3>`);
        } else if (bullet || ordered) {
            const nextType = ordered ? "ol" : "ul";
            if (listItems.length && listType !== nextType) flushList();
            listType = nextType;
            listItems.push((bullet || ordered)[1]);
        } else {
            flushList();
            blocks.push(`<p>${formatInline(line)}</p>`);
        }
    });
    flushList();

    return blocks.join("") || "<p>I don't have that information yet.</p>";
}

function makeLinksClickable(text) {
    const urlRegex = /(https?:\/\/[^\s]+)/g;

    return text.replace(urlRegex, (url) => {
        return `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
    });
}

/* =========================================================================
   AyronAI assistant: one question at a time, no conversation history.
   Flow: question fades in large -> docks into a compact card -> thinking
   -> answer fades in. A new question fades the previous one out first.
   ========================================================================= */
(function initAyronAssistant() {
    "use strict";

    const toggle = document.getElementById("bot-toggle");
    const win = document.getElementById("ayx-window");
    if (!toggle || !win) return;

    const $ = id => document.getElementById(id);
    const stage = $("ayx-stage");
    const closeBtn = $("ayx-close");
    const resetBtn = $("ayx-reset");
    const input = $("ayx-input");
    const sendBtn = $("ayx-send");
    const modelSel = $("ayx-model");
    const hero = $("ayx-hero-q");
    const heroText = $("ayx-hero-text");
    const heroGlow = hero.querySelector(".ayx-hero-glow");
    const dock = $("ayx-question");
    const dockText = $("ayx-q-text");
    const thinking = $("ayx-thinking");
    const thinkText = $("ayx-think-text");
    const answer = $("ayx-answer");
    const answerBody = $("ayx-answer-body");
    const copyBtn = $("ayx-copy");
    const newBtn = $("ayx-new");
    const views = {
        welcome: win.querySelector('[data-view="welcome"]'),
        qa: win.querySelector('[data-view="qa"]')
    };

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
    const THINK_LINES = ["Reading the portfolio…", "Connecting the dots…", "Composing your answer…"];
    const MAX_LEN = 500;

    const state = {
        open: false,
        run: 0,
        view: "welcome",
        controller: null,
        thinkTimer: 0,
        resetTimer: 0,
        lastQuestion: "",
        lastReply: ""
    };

    const reduced = () => motionQuery.matches;
    const wait = ms => new Promise(resolve => setTimeout(resolve, reduced() ? Math.min(ms, 24) : ms));

    function animate(el, frames, options) {
        if (!el || typeof el.animate !== "function" || reduced()) return null;
        return el.animate(frames, Object.assign({ easing: EASE, fill: "both" }, options));
    }

    const finished = anim => (anim ? anim.finished.catch(() => {}) : Promise.resolve());

    function cancelAnims() {
        for (let i = 0; i < arguments.length; i++) {
            const el = arguments[i];
            if (el && typeof el.getAnimations === "function") {
                el.getAnimations().forEach(a => a.cancel());
            }
        }
    }

    /* ---------- views ---------- */

    async function fadeOutView(view) {
        if (!view || view.hidden) return;
        const a = animate(
            view,
            [
                { opacity: 1, transform: "none", filter: "blur(0px)" },
                { opacity: 0, transform: "translateY(-12px) scale(0.985)", filter: "blur(6px)" }
            ],
            { duration: 300, easing: "cubic-bezier(0.4, 0, 0.2, 1)" }
        );
        await finished(a);
        view.hidden = true;
        view.classList.remove("is-active");
        if (a) a.cancel();
    }

    function revealView(name) {
        Object.keys(views).forEach(key => {
            if (key !== name) {
                views[key].hidden = true;
                views[key].classList.remove("is-active");
            }
        });
        const view = views[name];
        view.hidden = false;
        void view.offsetWidth;
        view.classList.add("is-active");
        state.view = name;
        stage.scrollTop = 0;
        if (name === "qa") {
            const a = animate(view, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
            if (a) a.finished.then(() => a.cancel()).catch(() => {});
        }
    }

    function hardReset() {
        state.run++;
        if (state.controller) {
            state.controller.abort();
            state.controller = null;
        }
        clearInterval(state.thinkTimer);
        cancelAnims(views.qa, views.welcome, hero, heroText, heroGlow, dock, thinking, answer);
        hero.hidden = true;
        thinking.hidden = true;
        thinking.classList.remove("is-on");
        answer.hidden = true;
        answer.classList.remove("is-in");
        answerBody.textContent = "";
        dock.classList.add("is-pending");
        revealView("welcome");
        input.value = "";
        autosize();
    }

    async function resetToWelcome() {
        if (state.view === "welcome" && !views.welcome.hidden) {
            input.focus({ preventScroll: true });
            return;
        }
        const run = ++state.run;
        if (state.controller) {
            state.controller.abort();
            state.controller = null;
        }
        clearInterval(state.thinkTimer);
        await fadeOutView(views[state.view]);
        if (run !== state.run) return;
        cancelAnims(views.qa, hero, heroText, heroGlow, dock, thinking, answer);
        hero.hidden = true;
        thinking.hidden = true;
        answer.hidden = true;
        revealView("welcome");
        input.focus({ preventScroll: true });
    }

    /* ---------- the question -> answer sequence ---------- */

    function prepareQuestion(q) {
        cancelAnims(views.qa, hero, heroText, heroGlow, dock, thinking, answer);
        const words = q.split(" ");
        heroText.innerHTML = words
            .map((w, i) => `<span class="w" style="--i:${Math.min(i, 28)}">${escapeHtml(w)}</span>`)
            .join(" ");
        heroText.style.fontSize =
            q.length > 150 ? "1.02rem" : q.length > 90 ? "1.2rem" : q.length > 45 ? "1.38rem" : "";
        hero.hidden = false;
        dockText.textContent = q;
        dock.classList.add("is-pending");
        thinking.hidden = true;
        thinking.classList.remove("is-on");
        answer.hidden = true;
        answer.classList.remove("is-in");
        answerBody.textContent = "";
        thinkText.textContent = THINK_LINES[0];
    }

    async function dockQuestion() {
        const h = heroText.getBoundingClientRect();
        const d = dock.getBoundingClientRect();
        const dx = d.left + d.width / 2 - (h.left + h.width / 2);
        const dy = d.top + d.height / 2 - (h.top + h.height / 2);

        const aText = animate(
            heroText,
            [
                { opacity: 1, transform: "translate(0px, 0px) scale(1)", filter: "blur(0px)" },
                { opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(0.5)`, filter: "blur(3px)" }
            ],
            { duration: 780 }
        );
        const aGlow = animate(heroGlow, [{ opacity: 1 }, { opacity: 0 }], { duration: 600 });

        dock.classList.remove("is-pending");
        const aDock = animate(
            dock,
            [
                { opacity: 0, transform: "translateY(12px) scale(0.97)" },
                { opacity: 1, transform: "none" }
            ],
            { duration: 560, delay: 320, fill: "backwards" }
        );

        await Promise.all([finished(aText), finished(aGlow), finished(aDock)]);
        hero.hidden = true;
        cancelAnims(heroText, heroGlow, dock);
    }

    function startThinking() {
        thinking.hidden = false;
        void thinking.offsetWidth;
        thinking.classList.add("is-on");
        let i = 0;
        clearInterval(state.thinkTimer);
        state.thinkTimer = setInterval(() => {
            i = (i + 1) % THINK_LINES.length;
            thinkText.classList.add("is-swap");
            setTimeout(() => {
                thinkText.textContent = THINK_LINES[i];
                thinkText.classList.remove("is-swap");
            }, 240);
        }, 1700);
    }

    async function stopThinking() {
        clearInterval(state.thinkTimer);
        if (thinking.hidden) return;
        thinking.classList.remove("is-on");
        await wait(320);
        thinking.hidden = true;
    }

    function renderAnswer(result) {
        const html = result.ok ? formatBotText(result.text) : `<p>${escapeHtml(result.text)}</p>`;
        const tpl = document.createElement("template");
        tpl.innerHTML = html;
        const blocks = Array.from(tpl.content.children);
        blocks.forEach((el, i) => {
            el.classList.add("ayx-blk");
            el.style.setProperty("--d", String(Math.min(i, 12)));
        });
        answerBody.replaceChildren(tpl.content);
        answer.classList.toggle("is-error", !result.ok);
        answer.style.setProperty("--actions-delay", (0.45 + Math.min(blocks.length, 12) * 0.07).toFixed(2) + "s");
        state.lastReply = result.text;
        copyBtn.textContent = "Copy";
        answer.hidden = false;
        answer.classList.remove("is-in");
        void answer.offsetWidth;
        answer.classList.add("is-in");
        stage.scrollTo({ top: 0 });
    }

    async function fetchReply(message, signal) {
        try {
            const res = await fetch("/chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message, model: modelSel.value }),
                signal
            });
            const data = await res.json().catch(() => null);
            if (data && data.reply) return { ok: true, text: String(data.reply) };
            throw new Error("Empty reply (HTTP " + res.status + ")");
        } catch (err) {
            if (err && err.name === "AbortError") return { aborted: true };
            console.error(err);
            return { ok: false, text: "I couldn’t reach AyronAI just now. Please try again in a moment." };
        }
    }

    async function ask(raw) {
        const q = String(raw || "").replace(/\s+/g, " ").trim().slice(0, MAX_LEN);
        if (!q) return;

        const run = ++state.run;
        const stale = () => run !== state.run;
        if (state.controller) state.controller.abort();
        const controller = (state.controller = new AbortController());
        clearInterval(state.thinkTimer);
        state.lastQuestion = q;

        // The request starts immediately; the animation runs while it is in flight.
        const reply = fetchReply(q, controller.signal);

        // 1. Fade out whatever is on stage (welcome, or the previous question and answer).
        await fadeOutView(views[state.view]);
        if (stale()) return;

        // 2. The question appears large, word by word.
        prepareQuestion(q);
        revealView("qa");
        await wait(Math.min(1500, 700 + q.split(" ").length * 55));
        if (stale()) return;

        // 3. It transforms into a compact, editable card.
        await dockQuestion();
        if (stale()) return;

        // 4. Thinking, then the answer fades in.
        startThinking();
        const result = await reply;
        if (stale() || result.aborted) return;
        await stopThinking();
        if (stale()) return;
        renderAnswer(result);
        if (state.controller === controller) state.controller = null;
    }

    /* ---------- open / close ---------- */

    function openBot() {
        if (state.open) return;
        state.open = true;
        clearTimeout(state.resetTimer);
        win.classList.add("open");
        win.setAttribute("aria-hidden", "false");
        toggle.setAttribute("aria-expanded", "true");
        setTimeout(() => {
            if (state.open) input.focus({ preventScroll: true });
        }, 420);
    }

    function closeBot() {
        if (!state.open) return;
        state.open = false;
        win.classList.remove("open");
        win.setAttribute("aria-hidden", "true");
        toggle.setAttribute("aria-expanded", "false");
        clearTimeout(state.resetTimer);
        // Nothing is kept: the next time it opens it starts clean.
        state.resetTimer = setTimeout(() => {
            if (!state.open) hardReset();
        }, 650);
    }

    toggle.setAttribute("aria-controls", "ayx-window");
    toggle.setAttribute("aria-expanded", "false");
    toggle.addEventListener("click", () => (state.open ? closeBot() : openBot()));
    closeBtn.addEventListener("click", closeBot);
    resetBtn.addEventListener("click", resetToWelcome);
    newBtn.addEventListener("click", resetToWelcome);
    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && state.open) closeBot();
    });

    /* ---------- input ---------- */

    function autosize() {
        input.style.height = "auto";
        input.style.height = Math.min(input.scrollHeight, 96) + "px";
        sendBtn.disabled = !input.value.trim();
    }

    function submit() {
        const value = input.value;
        if (!value.trim()) return;
        input.value = "";
        autosize();
        ask(value);
    }

    input.addEventListener("input", autosize);
    input.addEventListener("keydown", e => {
        if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
            e.preventDefault();
            submit();
        }
    });
    sendBtn.addEventListener("click", submit);
    autosize();

    win.querySelectorAll(".ayx-sug").forEach(btn => {
        btn.addEventListener("click", () => ask(btn.dataset.q));
        btn.addEventListener(
            "pointermove",
            e => {
                const r = btn.getBoundingClientRect();
                btn.style.setProperty("--sx", (e.clientX - r.left).toFixed(0) + "px");
            },
            { passive: true }
        );
    });

    // Click the docked question to bring it back into the input and tweak it.
    dock.addEventListener("click", () => {
        input.value = state.lastQuestion;
        autosize();
        input.focus({ preventScroll: true });
        input.setSelectionRange(input.value.length, input.value.length);
    });

    copyBtn.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(state.lastReply);
            copyBtn.textContent = "Copied ✓";
        } catch (err) {
            copyBtn.textContent = "Copy failed";
        }
        setTimeout(() => {
            copyBtn.textContent = "Copy";
        }, 1600);
    });

    /* ---------- pointer spotlight ---------- */

    let spotRaf = 0;
    let spotX = 0;
    let spotY = 0;
    win.addEventListener(
        "pointermove",
        e => {
            spotX = e.clientX;
            spotY = e.clientY;
            if (spotRaf) return;
            spotRaf = requestAnimationFrame(() => {
                spotRaf = 0;
                const r = win.getBoundingClientRect();
                win.style.setProperty("--mx", (spotX - r.left).toFixed(0) + "px");
                win.style.setProperty("--my", (spotY - r.top).toFixed(0) + "px");
            });
        },
        { passive: true }
    );

    window.__AYX__ = { ask, open: openBot, close: closeBot, state };
})();
(function () {
    const canvas = document.getElementById('footer-bubble-canvas');
    if (!canvas) return;
    if (canvas.parentElement?.classList.contains('studio-footer')) return;
    const ctx = canvas.getContext('2d');
    const wrapper = canvas.parentElement;

    let W, H, dpr;
    let particles = [];
    const mouse = { x: -9999, y: -9999, targetX: -9999, targetY: -9999 };
    const REPEL_RADIUS = 160;
    const COLORS = ['rgba(29,169,192,', 'rgba(127,92,255,', 'rgba(255,255,255,'];

    function resize() {
        const rect = wrapper.getBoundingClientRect();
        W = rect.width;
        H = rect.height;
        dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        initParticles();
    }

   function initParticles() {
    particles = [];
    const spacing = 34;
    const pad = 20;
    const cols = Math.ceil((W - pad * 2) / spacing) + 1;    
    const rows = Math.ceil((H - pad * 2) / spacing) + 1;

    for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
            const x = pad + col * spacing + (row % 2 === 0 ? 0 : spacing / 2);
            const y = pad + row * spacing;

            const sizeRoll = Math.random();
            const r = sizeRoll > 0.94
                ? Math.random() * 5 + 6
                : sizeRoll > 0.75
                    ? Math.random() * 2.5 + 3
                    : Math.random() * 1.5 + 1.5;

            particles.push({
                x, y,
                homeX: x, homeY: y,
                dispX: 0, dispY: 0,
                r: r,
                vx: 0,
                vy: 0,
                color: COLORS[Math.floor(Math.random() * COLORS.length)],
                alpha: Math.random() * 0.25 + 0.12
            });
        }
    }
}

    function frame() {
        ctx.clearRect(0, 0, W, H);

        mouse.x += (mouse.targetX - mouse.x) * 0.35; 
mouse.y += (mouse.targetY - mouse.y) * 0.35;

        particles.forEach(p => {
    const dx = p.homeX - mouse.x;
            const dy = p.homeY - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            let targetDispX = 0;
            let targetDispY = 0;

            if (dist < REPEL_RADIUS) {
                const force = Math.pow(1 - dist / REPEL_RADIUS, 2);
                const angle = Math.atan2(dy, dx);
                const push = force * (REPEL_RADIUS * 0.55 + p.r * 1.5);
                targetDispX = Math.cos(angle) * push;
                targetDispY = Math.sin(angle) * push;
            }

            p.dispX += (targetDispX - p.dispX) * 0.35; 
p.dispY += (targetDispY - p.dispY) * 0.35; 

            const drawX = p.homeX + p.dispX;
            const drawY = p.homeY + p.dispY;

            ctx.beginPath();
            ctx.arc(drawX, drawY, p.r, 0, Math.PI * 2);
            ctx.fillStyle = p.color + p.alpha + ')';
            ctx.fill();
        });
    }

    wrapper.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        mouse.targetX = e.clientX - rect.left;
        mouse.targetY = e.clientY - rect.top;
    });

    wrapper.addEventListener('mouseleave', () => {
        mouse.targetX = -9999;
        mouse.targetY = -9999;
    });

    window.addEventListener('resize', resize);

    resize();
    createVisibilityLoop(wrapper || canvas, frame).start();
})();
(function () {
    const canvas = document.getElementById('projects-bubble-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const wrapper = canvas.parentElement;

    const BUFFER = 100;
    const TAU = Math.PI * 2;
    const BUCKET_STYLES = [
        'rgba(255,255,255,0.18)',
        'rgba(255,255,255,0.26)',
        'rgba(255,255,255,0.34)',
        'rgba(255,255,255,0.42)'
    ];
    let W, H, dpr;
    let particles = [];
    const mouse = { x: -9999, y: -9999, targetX: -9999, targetY: -9999 };
    const REPEL_RADIUS = 170;
    const REPEL_RADIUS_SQ = REPEL_RADIUS * REPEL_RADIUS;
    let dirty = true;
    let resizeTimer = 0;

    function resize() {
        const rect = wrapper.getBoundingClientRect();
        W = rect.width + BUFFER * 2;
        H = rect.height + BUFFER * 2;
        dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        initParticles(rect.width, rect.height);
        dirty = true;
    }

    function initParticles(baseW, baseH) {
        particles = [];
        const spacing = 34;
        const cols = Math.ceil(baseW / spacing) + 1;
        const rows = Math.ceil(baseH / spacing) + 1;

        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                const x = BUFFER + col * spacing + (row % 2 === 0 ? 0 : spacing / 2);
                const y = BUFFER + row * spacing;

                const sizeRoll = Math.random();
                const r = sizeRoll > 0.9
                    ? Math.random() * 2 + 3
                    : Math.random() * 1.3 + 1.3;

                particles.push({
                    x, y,
                    homeX: x, homeY: y,
                    dispX: 0, dispY: 0,
                    r: r,
                    bucket: Math.min(3, Math.floor(Math.random() * 4))
                });
            }
        }
    }

    function frame() {
        mouse.x += (mouse.targetX - mouse.x) * 0.35;
        mouse.y += (mouse.targetY - mouse.y) * 0.35;

        const mouseOff = mouse.targetX < -1000;
        let anyActive = false;

        for (let i = 0; i < particles.length; i++) {
            const p = particles[i];
            const dx = p.homeX - mouse.x;
            const dy = p.homeY - mouse.y;
            const distSq = dx * dx + dy * dy;
            let tx = 0, ty = 0;

            if (distSq < REPEL_RADIUS_SQ) {
                const dist = Math.sqrt(distSq);
                const force = Math.pow(1 - dist / REPEL_RADIUS, 2);
                const angle = Math.atan2(dy, dx);
                const push = force * (REPEL_RADIUS * 0.6 + p.r * 2);
                tx = Math.cos(angle) * push;
                ty = Math.sin(angle) * push;
            }

            p.dispX += (tx - p.dispX) * 0.35;
            p.dispY += (ty - p.dispY) * 0.35;

            if (Math.abs(p.dispX) >= 0.05 || Math.abs(p.dispY) >= 0.05) {
                anyActive = true;
            }
        }

        if (!dirty && !anyActive && mouseOff) {
            return;
        }

        ctx.clearRect(0, 0, W, H);
        for (let b = 0; b < 4; b++) {
            ctx.beginPath();
            let hasAny = false;
            for (let i = 0; i < particles.length; i++) {
                const p = particles[i];
                if (p.bucket !== b) continue;
                hasAny = true;
                const px = p.homeX + p.dispX;
                const py = p.homeY + p.dispY;
                ctx.moveTo(px + p.r, py);
                ctx.arc(px, py, p.r, 0, TAU);
            }
            if (hasAny) {
                ctx.fillStyle = BUCKET_STYLES[b];
                ctx.fill();
            }
        }

        dirty = anyActive || !mouseOff;
    }

    wrapper.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        mouse.targetX = e.clientX - rect.left;
        mouse.targetY = e.clientY - rect.top;
        dirty = true;
    }, { passive: true });
    wrapper.addEventListener('mouseleave', () => {
        mouse.targetX = -9999;
        mouse.targetY = -9999;
        dirty = true;
    });

    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(resize, 120);
    }, { passive: true });
    resize();
    createVisibilityLoop(wrapper || canvas, frame).start();
})();

(function () {
    const scrollSection = document.getElementById('carousel3dScroll');
    const stage = document.getElementById('carousel3d');
    if (!scrollSection || !stage) return;

    const cards = Array.from(stage.querySelectorAll('.carousel-3d-card'));
    const prevBtn = document.getElementById('carousel3dPrev');
    const nextBtn = document.getElementById('carousel3dNext');
    const dotsWrap = document.getElementById('carousel3dDots');
    const projectLinksTrack = document.querySelector('.project-links-track');
    const projectLinks = Array.from(document.querySelectorAll('[data-project-link]'));
    const carouselWrapper = stage.parentElement;
    const motionGraphics = carouselWrapper.querySelector('.project-motion-graphics');
    const scrollCue = carouselWrapper.querySelector('.project-scroll-cue');
    const projectCounter = document.getElementById('projectCounterCurrent');
    const total = cards.length;
    const mobileCarousel = window.matchMedia('(max-width: 700px)');
    const motionTarget = motionGraphics || carouselWrapper;
    let linkStep = projectLinksTrack ? projectLinksTrack.clientWidth / (total + 1) : 0;

    function measure() {
        linkStep = projectLinksTrack ? projectLinksTrack.clientWidth / (total + 1) : 0;
    }

    let colorRaf = 0;
    let pendingClientX = 0;
    let pendingClientY = 0;

    function applyColor() {
        colorRaf = 0;
        const rect = carouselWrapper.getBoundingClientRect();
        const x = Math.max(0, Math.min(100, ((pendingClientX - rect.left) / Math.max(1, rect.width)) * 100));
        const y = Math.max(0, Math.min(100, ((pendingClientY - rect.top) / Math.max(1, rect.height)) * 100));
        motionTarget.style.setProperty('--motion-cursor-x', `${x.toFixed(2)}%`);
        motionTarget.style.setProperty('--motion-cursor-y', `${y.toFixed(2)}%`);
    }

    function moveMotionColor(event) {
        pendingClientX = event.clientX;
        pendingClientY = event.clientY;
        if (!colorRaf) colorRaf = requestAnimationFrame(applyColor);
    }

    carouselWrapper.addEventListener('pointermove', moveMotionColor, { passive: true });
    carouselWrapper.addEventListener('pointerleave', () => {
        if (colorRaf) {
            cancelAnimationFrame(colorRaf);
            colorRaf = 0;
        }
        motionTarget.style.removeProperty('--motion-cursor-x');
        motionTarget.style.removeProperty('--motion-cursor-y');
    });

    cards.forEach((_, i) => {
        const dot = document.createElement('span');
        dot.addEventListener('click', () => scrollToIndex(i));
        dotsWrap.appendChild(dot);
    });
    const dots = Array.from(dotsWrap.children);

    let activeFloat = 0;
    let visualFloat = 0;
    let layoutFrame = null;
    let lastTs = 0;
    let ticking = false;
    let dragStartX = null;
    let dragStartY = 0;
    let dragStartScrollY = 0;
    let isHorizontalDrag = false;
    let suppressClick = false;
    const angleStep = 360 / total;

    // Position cards in 3D once; only stage rotation & per-card depth state update on scroll
    cards.forEach((card, i) => {
        card.style.transform = `translateY(-50%) rotateY(${i * angleStep}deg) translateZ(var(--carousel-radius))`;
    });

    const cardState = cards.map(() => ({ z: null, active: null }));
    const linkState = projectLinks.map(link => ({
        index: Number(link.dataset.projectLink),
        z: null,
        active: null
    }));
    let lastNearest = -1;
    let lastMotionProgress = -1;

    function layout(pos) {
        stage.style.transform = `rotateY(${-pos * angleStep}deg)`;
        const motionProgress = Math.max(0, Math.min(1, pos / Math.max(1, total - 1)));
        if (Math.abs(motionProgress - lastMotionProgress) > 0.0005) {
            carouselWrapper.style.setProperty('--motion-progress', motionProgress.toFixed(4));
            lastMotionProgress = motionProgress;
        }
        if (motionGraphics) {
            const ms = motionGraphics.style;
            ms.setProperty('--motion-word-left', `${((0.5 - motionProgress) * 28).toFixed(3)}vw`);
            ms.setProperty('--motion-word-right', `${((motionProgress - 0.5) * 28).toFixed(3)}vw`);
            ms.setProperty('--motion-word-opacity', `${(0.55 + motionProgress * 0.45).toFixed(3)}`);
            ms.setProperty('--motion-frame-scale', `${(0.8 + motionProgress * 0.38).toFixed(4)}`);
            ms.setProperty('--motion-frame-rotate', `${(-12 + motionProgress * 54).toFixed(2)}deg`);
            ms.setProperty('--motion-orbit-one-rotate', `${(24 + motionProgress * 155).toFixed(2)}deg`);
            ms.setProperty('--motion-orbit-one-scale', `${(0.92 + motionProgress * 0.12).toFixed(4)}`);
            ms.setProperty('--motion-orbit-two-rotate', `${(-45 - motionProgress * 115).toFixed(2)}deg`);
            ms.setProperty('--motion-orbit-two-scale', `${(1.08 - motionProgress * 0.14).toFixed(4)}`);
        }
        if (scrollCue) {
            scrollCue.style.setProperty('--motion-line-position', `${(motionProgress * 135).toFixed(2)}%`);
        }

        for (let i = 0; i < cards.length; i++) {
            const card = cards[i];
            const st = cardState[i];
            const rawOffset = i - pos;
            const offset = ((rawOffset + total / 2) % total + total) % total - total / 2;
            const absOffset = Math.abs(offset);
            const zIdx = Math.round(100 - absOffset * 10);
            const isActive = absOffset < 0.5;
            const dimVal = 1 - Math.max(0.58, 1 - absOffset * 0.12);

            card.style.opacity = Math.max(0.42, 1 - absOffset * 0.18).toFixed(3);
            card.style.setProperty('--card-dim', dimVal.toFixed(3));
            card.style.setProperty('--project-parallax', `${(-offset * 24).toFixed(2)}px`);

            if (st.z !== zIdx) {
                card.style.zIndex = zIdx;
                st.z = zIdx;
            }
            if (st.active !== isActive) {
                card.style.pointerEvents = isActive ? 'auto' : 'none';
                card.classList.toggle('is-active', isActive);
                st.active = isActive;
            }
        }

        const nearest = ((Math.round(pos) % total) + total) % total;
        if (nearest !== lastNearest) {
            lastNearest = nearest;
            if (projectCounter) projectCounter.textContent = String(nearest + 1).padStart(2, '0');
            for (let i = 0; i < dots.length; i++) {
                dots[i].classList.toggle('active', i === nearest);
            }
        }

        const isMobile = mobileCarousel.matches;
        for (let i = 0; i < projectLinks.length; i++) {
            const link = projectLinks[i];
            const ls = linkState[i];
            const rawOffset = ls.index - pos;
            const offset = ((rawOffset + total / 2) % total + total) % total - total / 2;
            const absOffset = Math.abs(offset);
            const zIdx = Math.round(100 - absOffset * 10);
            const isActive = ls.index === nearest;

            link.style.transform = isMobile
                ? `translateY(${(offset * 2).toFixed(2)}px) scale(${(1 - absOffset * 0.025).toFixed(4)})`
                : `translate(-50%, -50%) translateX(${(offset * linkStep).toFixed(2)}px) translateZ(${(-absOffset * 18).toFixed(2)}px) rotateY(${(-offset * 9).toFixed(2)}deg)`;
            link.style.opacity = Math.max(0.42, 1 - absOffset * 0.18).toFixed(3);

            if (ls.z !== zIdx) {
                link.style.zIndex = zIdx;
                ls.z = zIdx;
            }
            if (ls.active !== isActive) {
                link.classList.toggle('active', isActive);
                // Link cards overlap while the carousel rotates. Only let the
                // centered project's link receive pointer or keyboard input.
                link.style.pointerEvents = isActive ? 'auto' : 'none';
                link.tabIndex = isActive ? 0 : -1;
                link.setAttribute('aria-hidden', String(!isActive));
                ls.active = isActive;
            }
        }
    }

    function animateLayout(now) {
        const distance = activeFloat - visualFloat;

        if (Math.abs(distance) < 0.001) {
            visualFloat = activeFloat;
            layout(visualFloat);
            layoutFrame = null;
            return;
        }

        const curNow = now || performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (curNow - (lastTs || curNow)) * 0.001));
        lastTs = curNow;

        // Frame-rate-independent critically smooth damping toward target scroll position
        visualFloat += distance * (1 - Math.exp(-dt * 9));
        layout(visualFloat);
        layoutFrame = requestAnimationFrame(animateLayout);
    }

    function requestLayout() {
        if (layoutFrame === null) {
            lastTs = performance.now();
            layoutFrame = requestAnimationFrame(animateLayout);
        }
    }

    function updateFromScroll() {
        const rect = scrollSection.getBoundingClientRect();
        const scrollableDist = scrollSection.offsetHeight - window.innerHeight;
        const scrolled = -rect.top;
        let progress = scrollableDist > 0 ? scrolled / scrollableDist : 0;
        progress = Math.max(0, Math.min(1, progress));

        activeFloat = progress * (total - 1);
        requestLayout();

        if (mobileCarousel.matches) {
            if (rect.top <= 0 && rect.bottom >= window.innerHeight) {
                carouselWrapper.style.position = 'fixed';
                carouselWrapper.style.top = '0';
                carouselWrapper.style.left = `${scrollSection.getBoundingClientRect().left}px`;
                carouselWrapper.style.width = `${scrollSection.getBoundingClientRect().width}px`;
                carouselWrapper.style.zIndex = '10';
            } else if (rect.top > 0) {
                carouselWrapper.style.position = 'relative';
                carouselWrapper.style.top = '';
                carouselWrapper.style.left = '';
                carouselWrapper.style.width = '';
                carouselWrapper.style.zIndex = '';
            } else {
                carouselWrapper.style.position = 'absolute';
                carouselWrapper.style.top = 'auto';
                carouselWrapper.style.left = '0';
                carouselWrapper.style.bottom = '0';
                carouselWrapper.style.width = '100%';
                carouselWrapper.style.zIndex = '10';
            }
        }

        ticking = false;
    }

    window.addEventListener('scroll', () => {
        if (!ticking) {
            requestAnimationFrame(updateFromScroll);
            ticking = true;
        }
    }, { passive: true });

    window.addEventListener('resize', () => {
        measure();
        updateFromScroll();
    });
    mobileCarousel.addEventListener('change', () => {
        measure();
        updateFromScroll();
    });

    function scrollToIndex(index) {
        const scrollableDist = scrollSection.offsetHeight - window.innerHeight;
        const targetProgress = index / (total - 1);
        const sectionTop = scrollSection.getBoundingClientRect().top + window.scrollY;
        window.scrollTo({
            top: sectionTop + targetProgress * scrollableDist,
            behavior: 'smooth'
        });
    }

    cards.forEach((card, i) => {
        card.addEventListener('click', () => {
            if (suppressClick) {
                suppressClick = false;
                return;
            }
            const nearest = Math.round(activeFloat);
            if (i !== nearest) scrollToIndex(i);
        });
    });

    stage.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || event.target.closest('a, button')) return;
        dragStartX = event.clientX;
        dragStartY = event.clientY;
        dragStartScrollY = window.scrollY;
        isHorizontalDrag = false;
        stage.setPointerCapture(event.pointerId);
    });

    stage.addEventListener('pointermove', (event) => {
        if (dragStartX === null) return;
        const dragDistance = dragStartX - event.clientX;
        if (!isHorizontalDrag && Math.abs(dragDistance) > 10 && Math.abs(dragDistance) > Math.abs(dragStartY - event.clientY)) {
            isHorizontalDrag = true;
            stage.classList.add('is-dragging');
        }
        if (!isHorizontalDrag) return;
        const scrollableDist = scrollSection.offsetHeight - window.innerHeight;
        const scrollPerProject = scrollableDist / Math.max(1, total - 1);
        window.scrollTo({
            top: dragStartScrollY + dragDistance * scrollPerProject / 260,
            left: window.scrollX,
            behavior: 'auto'
        });
    });

    function finishDrag() {
        if (dragStartX === null) return;
        dragStartX = null;
        stage.classList.remove('is-dragging');
        if (!isHorizontalDrag) return;
        suppressClick = true;
        isHorizontalDrag = false;
        updateFromScroll();
        scrollToIndex(Math.max(0, Math.min(total - 1, Math.round(activeFloat))));
    }

    stage.addEventListener('pointerup', finishDrag);
    stage.addEventListener('pointercancel', () => {
        dragStartX = null;
        isHorizontalDrag = false;
        stage.classList.remove('is-dragging');
    });

    prevBtn.addEventListener('click', () => scrollToIndex(Math.max(0, Math.round(activeFloat) - 1)));
    nextBtn.addEventListener('click', () => scrollToIndex(Math.min(total - 1, Math.round(activeFloat) + 1)));

    window.addEventListener('keydown', (e) => {
        const rect = scrollSection.getBoundingClientRect();
        const inView = rect.top < window.innerHeight && rect.bottom > 0;
        if (!inView) return;
        if (e.key === 'ArrowLeft') scrollToIndex(Math.max(0, Math.round(activeFloat) - 1));
        if (e.key === 'ArrowRight') scrollToIndex(Math.min(total - 1, Math.round(activeFloat) + 1));
    });

    measure();
    updateFromScroll();
})();

class CardAurora {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.running = false;
        this.blobs = [
            { x: 0.25, y: 0.3, r: 0.55, dx: 0.00018, dy: 0.00013, hue: 'rgba(0,247,255,' },
            { x: 0.75, y: 0.65, r: 0.5,  dx: -0.00015, dy: 0.0002,  hue: 'rgba(138,43,226,' },
            { x: 0.5,  y: 0.85, r: 0.4,  dx: 0.0001,   dy: -0.00016, hue: 'rgba(255,255,255,' }
        ];
        this.t = 0;
        this.resize();
    }

    resize() {
        const rect = this.canvas.parentElement.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        this.W = rect.width;
        this.H = rect.height;
        this.canvas.width = this.W * dpr;
        this.canvas.height = this.H * dpr;
        this.canvas.style.width = this.W + 'px';
        this.canvas.style.height = this.H + 'px';
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    draw() {
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.W, this.H);
        ctx.fillStyle = '#0d0d0d';
        ctx.fillRect(0, 0, this.W, this.H);

        this.blobs.forEach(b => {
            b.x += Math.sin(this.t * b.dx * 500) * 0.0006;
            b.y += Math.cos(this.t * b.dy * 500) * 0.0006;
            const cx = b.x * this.W;
            const cy = b.y * this.H;
            const r = b.r * Math.max(this.W, this.H);

            const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
            grad.addColorStop(0, b.hue + '0.22)');
            grad.addColorStop(1, b.hue + '0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.fill();
        });


        ctx.globalAlpha = 0.035;
        for (let i = 0; i < 60; i++) {
            const x = Math.random() * this.W;
            const y = Math.random() * this.H;
            ctx.fillStyle = '#fff';
            ctx.fillRect(x, y, 1, 1);
        }
        ctx.globalAlpha = 1;

        this.t++;
    }

    loop() {
        if (!this.running) return;
        this.draw();
        requestAnimationFrame(() => this.loop());
    }

    start() {
        if (this.running) return;
        this.running = true;
        this.resize();
        this.loop();
    }

    stop() {
        this.running = false;
    }
}
(function () {
    const cards = document.querySelectorAll('.carousel-3d-card');
    const auroraMap = new WeakMap();

    cards.forEach(card => {
        const canvas = card.querySelector('.card-aurora');
        if (canvas) auroraMap.set(card, new CardAurora(canvas));
    });

    window.addEventListener('resize', () => {
        cards.forEach(card => {
            const aurora = auroraMap.get(card);
            if (aurora) aurora.resize();
        });
    });

    const auroraObserver = new MutationObserver(() => {
        cards.forEach(card => {
            const aurora = auroraMap.get(card);
            if (!aurora) return;
            card.classList.contains('is-active') ? aurora.start() : aurora.stop();
        });
    });
    cards.forEach(card => auroraObserver.observe(card, { attributes: true, attributeFilter: ['class'] }));
})();

(function () {
    const frame    = document.getElementById('portrait-frame');
    const robotImg = document.getElementById('portraitRobot');
    if (!frame || !robotImg) return;

    if (window.matchMedia('(max-width: 900px)').matches) return;

    const TORCH_RADIUS = 60; 

    let autoRafId = null;
    let isHovering = false;
    let resumeTimeout = null;

    function setSpot(x, y) {
        robotImg.style.clipPath = `circle(${TORCH_RADIUS}px at ${x}px ${y}px)`;
    }


    function startAutoAnimation() {
        if (autoRafId) return;

        const rect = frame.getBoundingClientRect();
        const w = rect.width;
        const h = rect.height;
        const pad = TORCH_RADIUS * 0.6;

        const rows = 3;             
        const rowHeight = (h - pad * 2) / (rows - 1 || 1);
        const cycleMs = 5200;       

        const start = performance.now();

        function frameLoop(now) {
            if (!autoRafId) return; 
            const elapsed = (now - start) % cycleMs;
            const t = elapsed / cycleMs;

            const rowProgress = t * rows;
            const row = Math.floor(rowProgress);
            const rowT = rowProgress - row;


            const goingRight = row % 2 === 0;
            const xT = goingRight ? rowT : 1 - rowT;

            const x = pad + xT * (w - pad * 2);
            const y = pad + Math.min(row, rows - 1) * rowHeight;

            setSpot(x, y);
            autoRafId = requestAnimationFrame(frameLoop);
        }

        autoRafId = requestAnimationFrame(frameLoop);
    }

    function stopAutoAnimation() {
        if (autoRafId) {
            cancelAnimationFrame(autoRafId);
            autoRafId = null;
        }
    }


    frame.addEventListener('mouseenter', () => {
        isHovering = true;
        clearTimeout(resumeTimeout);
        stopAutoAnimation();
    });

    frame.addEventListener('mousemove', (e) => {
        const rect = frame.getBoundingClientRect();
        setSpot(e.clientX - rect.left, e.clientY - rect.top);
    });

    frame.addEventListener('mouseleave', () => {
        isHovering = false;
        setSpot(-999, -999);
       
        resumeTimeout = setTimeout(() => {
            if (!isHovering) startAutoAnimation();
        }, 1200);
    });

  
    startAutoAnimation();
})();(function () {
    const canvas = document.getElementById('leetcode-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const wrapper = canvas.parentElement;

    const BUFFER = 80;
    let W, H, dpr;
    let particles = [];
    const mouse = { x: -9999, y: -9999, targetX: -9999, targetY: -9999 };
    const REPEL_RADIUS = 140;

    function resize() {
        const rect = wrapper.getBoundingClientRect();
        W = rect.width + BUFFER * 2;
        H = rect.height + BUFFER * 2;
        dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        initParticles(rect.width, rect.height);
    }

    function initParticles(baseW, baseH) {
        particles = [];
        const spacing = 32;
        const cols = Math.ceil(baseW / spacing) + 1;
        const rows = Math.ceil(baseH / spacing) + 1;

        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < cols; col++) {
                const x = BUFFER + col * spacing + (row % 2 === 0 ? 0 : spacing / 2);
                const y = BUFFER + row * spacing;

                const sizeRoll = Math.random();
                let r;
                if (sizeRoll > 0.96)      r = Math.random() * 4 + 7;
                else if (sizeRoll > 0.82) r = Math.random() * 2 + 4;
                else if (sizeRoll > 0.5)  r = Math.random() * 1.5 + 2.4;
                else                      r = Math.random() * 1.2 + 1.3;

                particles.push({
                    x, y, homeX: x, homeY: y,
                    dispX: 0, dispY: 0,
                    r: r,
                    alpha: Math.random() * 0.25 + 0.15
                });
            }
        }
    }

    function frame() {
        ctx.clearRect(0, 0, W, H);
        mouse.x += (mouse.targetX - mouse.x) * 0.35;
        mouse.y += (mouse.targetY - mouse.y) * 0.35;

        particles.forEach(p => {
            const dx = p.homeX - mouse.x;
            const dy = p.homeY - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            let tx = 0, ty = 0;

            if (dist < REPEL_RADIUS) {
                const force = Math.pow(1 - dist / REPEL_RADIUS, 2);
                const angle = Math.atan2(dy, dx);
                const push = force * (REPEL_RADIUS * 0.75 + p.r * 2.2);
                tx = Math.cos(angle) * push;
                ty = Math.sin(angle) * push;
            }

            p.dispX += (tx - p.dispX) * 0.35;
            p.dispY += (ty - p.dispY) * 0.35;

            ctx.beginPath();
            ctx.arc(p.homeX + p.dispX, p.homeY + p.dispY, p.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255,255,255,${p.alpha})`;
            ctx.fill();
        });
    }

    wrapper.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        mouse.targetX = e.clientX - rect.left;
        mouse.targetY = e.clientY - rect.top;
    });
    wrapper.addEventListener('mouseleave', () => {
        mouse.targetX = -9999;
        mouse.targetY = -9999;
    });

    window.addEventListener('resize', resize);
    if (typeof ResizeObserver !== 'undefined' && wrapper) {
        const ro = new ResizeObserver(() => resize());
        ro.observe(wrapper);
    }
    resize();
    createVisibilityLoop(wrapper || canvas, frame).start();
})();

(function () {
    const canvas = document.getElementById('internship-canvas');
    const section = document.getElementById('internship');
    if (!canvas || !section) return;

    const ctx = canvas.getContext('2d');
    const isMobile = window.innerWidth < 600;
    let W, H, dpr, particles = [];
    let rafId = null;
    let start = null;
    let hasPlayed = false;
    let fontReady = false;
    let pendingPlay = false;

    function resize() {
        const rect = section.getBoundingClientRect();
        W = rect.width;
        H = rect.height;
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }


    function getTextPoints(text, gap) {
        const off = document.createElement('canvas');
        off.width = Math.max(1, Math.round(W));
        off.height = Math.max(1, Math.round(H));
        const octx = off.getContext('2d');

        let fontSize = Math.min(W / 5.5, H * 0.55);
        const maxWidth = W * 0.92;

        for (let i = 0; i < 20; i++) {
            octx.font = `700 ${fontSize}px Orbitron, sans-serif`;
            const w = octx.measureText(text).width;
            if (w <= maxWidth || fontSize < 10) break;
            fontSize *= (maxWidth / w) * 0.98;
        }

        octx.clearRect(0, 0, off.width, off.height);
        octx.fillStyle = '#fff';
        octx.font = `700 ${fontSize}px Orbitron, sans-serif`;
        octx.textAlign = 'center';
        octx.textBaseline = 'middle';
        octx.fillText(text, off.width / 2, off.height / 2);

        const data = octx.getImageData(0, 0, off.width, off.height).data;
        const points = [];
        for (let y = 0; y < off.height; y += gap) {
            for (let x = 0; x < off.width; x += gap) {
                if (data[(y * off.width + x) * 4 + 3] > 128) points.push({ x, y });
            }
        }
        return points;
    }

    const FORM_MS        = 1000;
    const BASE_DELAY     = 30;
    const DIST_FACTOR    = isMobile ? 0.35 : 0.45;
    const MAX_RAND_DELAY = isMobile ? 80 : 130;

    function initParticles() {
        const gap = isMobile ? 4 : 3;
        const points = getTextPoints('EXPERIENCE', gap);

        const cx = W / 2, cy = H / 2;
        particles = points.map(p => {
            const angle = Math.random() * Math.PI * 2;
            const dist  = Math.max(W, H) * (0.4 + Math.random() * 0.3);
            const distFromCenter = Math.hypot(p.x - cx, p.y - cy);
            return {
                x: cx + Math.cos(angle) * dist,
                y: cy + Math.sin(angle) * dist,
                tx: p.x, ty: p.y,
                r: Math.random() * 1.2 + 0.9,
                delay: BASE_DELAY + distFromCenter * DIST_FACTOR + Math.random() * MAX_RAND_DELAY
            };
        });
    }

    function easeOutQuint(t) { return 1 - Math.pow(1 - t, 5); }

    function drawParticleAt(x, y, r, glow) {
        ctx.beginPath();
        ctx.arc(x, y, r * 1.8, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(29,169,192,${glow * 0.22})`;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(230,245,255,${glow})`;
        ctx.fill();
    }

    function drawStatic() {
        ctx.clearRect(0, 0, W, H);
        particles.forEach(p => drawParticleAt(p.tx, p.ty, p.r, 1));
    }

    function animate(ts) {
        if (!start) start = ts;
        const elapsed = ts - start;
        ctx.clearRect(0, 0, W, H);

        let allDone = true;
        particles.forEach(p => {
            const localT = (elapsed - p.delay) / FORM_MS;
            const t = Math.max(0, Math.min(1, localT));
            if (t < 1) allDone = false;
            const eased = easeOutQuint(t);
            const x = p.x + (p.tx - p.x) * eased;
            const y = p.y + (p.ty - p.y) * eased;
            const glow = 0.4 + eased * 0.6;
            drawParticleAt(x, y, p.r, glow);
        });

        if (!allDone) {
            rafId = requestAnimationFrame(animate);
        } else {
            rafId = null;
            hasPlayed = true;
        }
    }

    function playIntro() {
        if (hasPlayed || rafId) return;
        resize();
        initParticles();
        if (!particles.length) return;
        start = null;
        rafId = requestAnimationFrame(animate);
    }

    function tryPlay() {
        if (fontReady) playIntro();
        else pendingPlay = true;
    }

    function isInView() {
        const rect = section.getBoundingClientRect();
        return rect.top < window.innerHeight * 0.9 && rect.bottom > window.innerHeight * 0.1;
    }

    if (document.fonts && document.fonts.ready) {
        document.fonts.load('700 100px Orbitron').then(() => {
            fontReady = true;
            if (pendingPlay) playIntro();
        }).catch(() => {
            fontReady = true;
            if (pendingPlay) playIntro();
        });
        setTimeout(() => {
            if (!fontReady) { fontReady = true; if (pendingPlay) playIntro(); }
        }, 800);
    } else {
        fontReady = true;
    }

    window.addEventListener('resize', () => {
        if (hasPlayed) {
            resize();
            initParticles();
            drawStatic();
        } else if (rafId) {
            resize();
        }
    });

    
    let ticking = false;
    function onScroll() {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
            if (!hasPlayed && isInView()) tryPlay();
            ticking = false;
        });
    }
    window.addEventListener('scroll', onScroll, { passive: true });

    const io = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) tryPlay();
        });
    }, { threshold: 0.05 });
    io.observe(section);

    
    onScroll();
})();
(function initPortfolioCube(){
    const section = document.getElementById('portfolio-cube-section');
    const cube = document.getElementById('portfolio-cube');
    const stage = document.getElementById('cube-stage');

    if (!section || !cube || !stage) return;
    const homeParent = stage.parentNode;
    const homeNextSibling = stage.nextSibling;

    const faces = [...section.querySelectorAll('.cube-face')];
    const rotations = [
        { x: 0, y: 0 },
        { x: 0, y: -90 },
        { x: 0, y: -180 },
        { x: 0, y: 90 },
        { x: -90, y: 0 },
        { x: 90, y: 0 }
    ];
    const initialRotation = { x: -16, y: 24 };
    let rotationX = initialRotation.x;
    let rotationY = initialRotation.y;
    let pointer = null;
    let moved = false;
    let revealed = false;
    let docked = false;
    let spyObserver = null;
let clickedFace = null;
    function render() {
        cube.style.setProperty('--cube-rotate-x', `${rotationX}deg`);
        cube.style.setProperty('--cube-rotate-y', `${rotationY}deg`);
    }

    function angularDistance(a, b) {
        return Math.abs((((a - b) % 360) + 540) % 360 - 180);
    }

    function nearestFaceIndex() {
        let bestIndex = 0;
        let bestDistance = Infinity;
        rotations.forEach((candidate, index) => {
            const distance = angularDistance(rotationX, candidate.x) + angularDistance(rotationY, candidate.y);
            if (distance < bestDistance) {
                bestDistance = distance;
                bestIndex = index;
            }
        });
        return bestIndex;
    }

    function snapToFace() {
        const index = nearestFaceIndex();
        rotationX = rotations[index].x;
        rotationY = rotations[index].y;
        render();
        return index;
    }

    function setupScrollSpy() {
        if (spyObserver) spyObserver.disconnect();

        const targets = faces
            .map((face, i) => ({ index: i, rotation: rotations[i], el: document.querySelector(face.getAttribute('href')) }))
            .filter(t => t.el);

        spyObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                const t = targets.find(x => x.el === entry.target);
                if (!t) return;
                rotationX = t.rotation.x;
                rotationY = t.rotation.y;
                render();
            });
        }, { threshold: 0.4, rootMargin: '-20% 0px -20% 0px' });

        targets.forEach(t => spyObserver.observe(t.el));
    }

    function dockCube() {
    if (docked) return;
    docked = true;
    document.body.appendChild(stage);
    stage.classList.add('cube-docked');
    setupScrollSpy();
}

    function undockCube() {
        docked = false;
        stage.classList.remove('cube-docked');
        if (spyObserver) { spyObserver.disconnect(); spyObserver = null; }
        if (homeNextSibling) {
            homeParent.insertBefore(stage, homeNextSibling);
        } else {
            homeParent.appendChild(stage);
        }

        section.classList.remove('cube-visible', 'cube-intro-faded', 'cube-ready');
        revealed = false;
        // Restore the same angled Education view shown on a fresh visit.
        rotationX = initialRotation.x;
        rotationY = initialRotation.y;
        render();

        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
        revealObserver.observe(section);
    }

 function navigateToFace(face) {
    if (!face) return;
    const targetSelector = face.getAttribute('href');
    const targetEl = targetSelector ? document.querySelector(targetSelector) : null;
    if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}
    stage.addEventListener('click', event => {
    if (!docked) return;
    event.preventDefault();
    undockCube(true);
});

    stage.addEventListener('dragstart', event => event.preventDefault());

    stage.addEventListener('pointerdown', event => {
    if (docked || !revealed) return;
    pointer = { x: event.clientX, y: event.clientY, rotationX, rotationY };
    moved = false;
    clickedFace = event.target.closest('.cube-face'); // NEW
    stage.classList.add('is-dragging');
    cube.classList.add('is-dragging');
    if (stage.setPointerCapture) stage.setPointerCapture(event.pointerId);
});

    stage.addEventListener('pointermove', event => {
        if (!pointer || docked) return;
        const dx = event.clientX - pointer.x;
        const dy = event.clientY - pointer.y;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
        rotationY = pointer.rotationY + dx * .32;
        rotationX = Math.max(-115, Math.min(115, pointer.rotationX - dy * .32));
        render();
    });

    function finishDrag() {
    if (!pointer || docked) { pointer = null; return; }
    const wasMoved = moved;
    pointer = null;
    stage.classList.remove('is-dragging');
    cube.classList.remove('is-dragging');

    if (!wasMoved && clickedFace) {
        const clickedIndex = faces.indexOf(clickedFace);
        if (clickedIndex !== -1) {
            rotationX = rotations[clickedIndex].x;
            rotationY = rotations[clickedIndex].y;
            render();
            navigateToFace(faces[clickedIndex]);
            clickedFace = null;
            return;
        }
    }

    const index = snapToFace();
    if (!wasMoved) {
        navigateToFace(faces[index]);
    }
    clickedFace = null;
}

    stage.addEventListener('pointerup', finishDrag);
    stage.addEventListener('pointercancel', finishDrag);

    faces.forEach(face => {
        face.addEventListener('click', event => {
            if (docked) { event.preventDefault(); return; } 
            if (event.detail === 0) {
                navigateToFace(face); 
                return;
            }
            event.preventDefault(); 
        });
    });

const cubeVisibilityObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
        const scrolledPastTop = entry.boundingClientRect.top < 0;

        if (entry.isIntersecting && entry.intersectionRatio > 0.3) {
            
            if (docked) undockCube(false);
            if (!revealed) {
                revealed = true;
                section.classList.add('cube-visible', 'cube-ready');
                setTimeout(() => section.classList.add('cube-intro-faded'), 900);
            }
        } else if (!entry.isIntersecting && scrolledPastTop && revealed) {
            
            if (!docked) dockCube();
        }
    });
}, { threshold: [0, 0.3, 0.6] });

cubeVisibilityObserver.observe(section);
})();   

(function () {
    const rig = document.getElementById('laptopRig');
    const wrap = document.getElementById('laptopStageWrap');
    const stage = document.getElementById('laptopStage');
    const showcase = document.getElementById('laptop-showcase');
    const rotateControl = document.getElementById('laptopRotateControl');
    if (!rig || !wrap || !stage) return;
    let yaw = 180, pitch = 13;
    let dragging = false, rotating = false, lastX = 0, lastY = 0, velYaw = 0;

    function applyRig() { rig.style.transform = `rotateX(${pitch}deg) rotateY(${yaw}deg)`; }
    applyRig();

    function down(x, y) {
        if (rotating) return;
        dragging = true;
        lastX = x;
        lastY = y;
        velYaw = 0;
        stage.classList.add('dragging');
    }
    function move(x, y) {
        if (!dragging) return;
        const dx = x - lastX, dy = y - lastY;
        lastX = x; lastY = y;
        yaw += dx * 0.35;
        pitch = Math.max(4, Math.min(45, pitch - dy * 0.25));
        velYaw = dx * 0.35;
        applyRig();
    }
    function up() { dragging = false; stage.classList.remove('dragging'); }

    if (rotateControl) {
        rotateControl.addEventListener('click', () => {
            if (rotating) return;
            rotating = true;
            dragging = false;
            velYaw = 0;
            stage.classList.remove('dragging');
            rotateControl.disabled = true;

            const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            rig.style.transition = reduceMotion ? 'none' : 'transform 2.8s cubic-bezier(.33, 1, .68, 1)';
            yaw += 360;
            applyRig();

            let rotationTimeout;
            function finishRotation() {
                if (!rotating) return;
                rotating = false;
                clearTimeout(rotationTimeout);
                rig.removeEventListener('transitionend', onTransitionEnd);
                yaw = ((yaw % 360) + 360) % 360;
                rig.style.transition = '';
                applyRig();
                rotateControl.disabled = false;
            }
            function onTransitionEnd(event) {
                if (event.target === rig && event.propertyName === 'transform') finishRotation();
            }

            if (reduceMotion) {
                finishRotation();
            } else {
                rig.addEventListener('transitionend', onTransitionEnd);
                rotationTimeout = window.setTimeout(finishRotation, 3200);
            }
        });
    }

    stage.addEventListener('mousedown', e => down(e.clientX, e.clientY));
    window.addEventListener('mousemove', e => move(e.clientX, e.clientY));
    window.addEventListener('mouseup', up);
    stage.addEventListener('touchstart', e => { const t = e.touches[0]; down(t.clientX, t.clientY); }, { passive: true });
    window.addEventListener('touchmove', e => { if (!dragging) return; const t = e.touches[0]; move(t.clientX, t.clientY); }, { passive: true });
    window.addEventListener('touchend', up);

    (function idleLoop() {
        if (!dragging && Math.abs(velYaw) > 0.01) { yaw += velYaw; velYaw *= 0.94; applyRig(); }
        requestAnimationFrame(idleLoop);
    })();

function resizeStage() {
    if (!showcase) return;
    const padding = window.innerWidth <= 600 ? 16 : 40;
    const available = showcase.clientWidth - padding;
    const availableHeight = showcase.clientHeight - 32;
    const maxScale = window.innerWidth <= 600 ? 0.4 : 1;
    const scale = Math.max(0.32, Math.min(maxScale, available / 760, availableHeight / 640));
    wrap.style.setProperty('--laptop-scale', scale);
}
window.addEventListener('resize', resizeStage);
resizeStage();
window.addEventListener('load', resizeStage);

    const clockEl = document.getElementById('laptopClock');
    function tick() { if (clockEl) clockEl.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
    tick(); setInterval(tick, 30000);


    const osWindow = document.getElementById('osWindow');
    const winIcon = document.getElementById('winIcon');
    const winTitle = document.getElementById('winTitle');
    const winAddr = document.getElementById('winAddr');
    const winAddrText = document.getElementById('winAddrText');
    const winBody = document.getElementById('winBody');
    const winMinBtn = document.getElementById('winMinBtn');
    const winCloseBtn = document.getElementById('winCloseBtn');
    const startMenu = document.getElementById('startMenu');
    const startBtn = document.getElementById('startBtn');
    const tbRunning = document.getElementById('tbRunning');
    const shutdownOverlay = document.getElementById('shutdownOverlay');
    const shutdownBtn = document.getElementById('shutdownBtn');
    const powerOnBtn = document.getElementById('powerOnBtn');
    const osDesktop = document.getElementById('osDesktop');

    if (!osWindow || !startMenu || !osDesktop) return;

    const ABOUT_ME_TEXT =
`Rupayan Chattaraj
-----------------
CSE student at Vellore Institute of Technology, Vellore.
Expected graduation: 2028.

Full stack developer - builds web apps, AI/ML tools and
computer-vision projects end to end.

Focus areas:
 - Frontend: HTML, CSS, JavaScript, React
 - Backend: Node.js, Flask, Python
 - Computer Vision: OpenCV, MediaPipe
 - Databases: MySQL, Oracle 21C

Team Leader, CipherSquad - Code2create 7.0 hackathon
(ACM-VIT), building MailMate.

Reach out via the Contact section below, or the socials
in the navigation bar.`;
        const PHOTOS = [
            'me.jpeg',
            'me1.jpeg'
    ];
    let photoIndex = 0;
    function renderPhotoApp() {
        winBody.innerHTML = '';
    const app = document.createElement('div');
    app.className = 'os-photo-app';

    if (!PHOTOS.length) {
        app.innerHTML = `<div class="os-photo-stage"><span class="os-photo-empty">No photos yet.<br>Add file paths to the PHOTOS array.</span></div>`;
        winBody.appendChild(app);
        return;
    }

    photoIndex = Math.max(0, Math.min(photoIndex, PHOTOS.length - 1));

    const stage = document.createElement('div');
    stage.className = 'os-photo-stage';

    const img = document.createElement('img');
    img.src = PHOTOS[photoIndex];
    img.alt = `Photo ${photoIndex + 1}`;
    stage.appendChild(img);

    if (PHOTOS.length > 1) {
        const prevBtn = document.createElement('button');
        prevBtn.className = 'os-photo-nav prev';
        prevBtn.textContent = '‹';
        prevBtn.addEventListener('click', () => { photoIndex = (photoIndex - 1 + PHOTOS.length) % PHOTOS.length; renderPhotoApp(); });

        const nextBtn = document.createElement('button');
        nextBtn.className = 'os-photo-nav next';
        nextBtn.textContent = '›';
        nextBtn.addEventListener('click', () => { photoIndex = (photoIndex + 1) % PHOTOS.length; renderPhotoApp(); });

        stage.appendChild(prevBtn);
        stage.appendChild(nextBtn);
    }

    app.appendChild(stage);

    if (PHOTOS.length > 1) {
        const footer = document.createElement('div');
        footer.className = 'os-photo-footer';
        PHOTOS.forEach((_, i) => {
            const dot = document.createElement('span');
            dot.className = 'os-photo-dot' + (i === photoIndex ? ' active' : '');
            dot.addEventListener('click', () => { photoIndex = i; renderPhotoApp(); });
            footer.appendChild(dot);
        });
        app.appendChild(footer);
    }

    winBody.appendChild(app);
}
    let runningApp = null;

    function closeStartMenu() { startMenu.classList.remove('open'); }
    function toggleStartMenu() { startMenu.classList.toggle('open'); }

    function setRunningIndicator(app) {
        tbRunning.innerHTML = '';
        if (!app) return;
        const icon = document.createElement('div');
        icon.className = 'tb-run-icon active';
        if (app.iconSrc) {
            const img = document.createElement('img');
            img.src = app.iconSrc;
            icon.appendChild(img);
        } else {
            icon.textContent = '📄';
            icon.style.fontSize = '0.55rem';
        }
        icon.addEventListener('click', restoreWindow);
        tbRunning.appendChild(icon);
    }

    function restoreWindow() {
        if (!runningApp) return;
        osWindow.classList.add('open');
    }

    function openApp(app) {
        closeStartMenu();

        if (app.type === 'scroll') {
            const target = document.getElementById('portfolio-cube-section');
            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            return;
        }

        runningApp = app;
        winTitle.textContent = app.name;
        winIcon.innerHTML = app.iconSrc ? `<img src="${app.iconSrc}" alt="">` : '📄';
        winBody.innerHTML = '';

        if (app.type === 'site') {
            winAddr.classList.add('visible');
            winAddrText.textContent = app.url.replace(/^https?:\/\//, '');
            const frame = document.createElement('iframe');
            frame.className = 'os-live-frame';
            frame.src = app.url;
            frame.loading = 'lazy';
            frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups');
            winBody.appendChild(frame);
        } else if (app.type === 'file') {
            winAddr.classList.remove('visible');
            const panel = document.createElement('div');
            panel.className = 'os-file-panel';
            panel.innerHTML = `
                <div class="file-panel-icon"><img src="${app.iconSrc}" alt=""></div>
                <p class="file-panel-name">${app.name}</p>
                <p class="file-panel-note">This project is a downloadable desktop application.</p>
                <a class="file-panel-btn" href="${app.url}" target="_blank" rel="noopener noreferrer">Download</a>`;
            winBody.appendChild(panel);
        } else if (app.type === 'text') {
            winAddr.classList.remove('visible');
            const textApp = document.createElement('div');
            textApp.className = 'os-text-app';
            const safe = ABOUT_ME_TEXT.replace(/&/g, '&amp;').replace(/</g, '&lt;');
            textApp.innerHTML = `<div class="os-text-toolbar">${app.name} - Notepad</div><div class="os-text-content">${safe}</div>`;
            winBody.appendChild(textApp);
        }
         else if (app.type === 'photos') {
            winAddr.classList.remove('visible');
            renderPhotoApp();
        }
        osWindow.classList.add('open');
        setRunningIndicator(app);
    }

    function closeWindow() {
        osWindow.classList.remove('open');
        winBody.innerHTML = '';
        runningApp = null;
        setRunningIndicator(null);
    }

    function minimizeWindow() {
        osWindow.classList.remove('open');
    }

    function readAppFromEl(el) {
        return {
            type: el.dataset.type,
            url: el.dataset.url,
            name: el.dataset.name || el.querySelector('span:last-child')?.textContent || '',
            iconSrc: el.querySelector('img') ? el.querySelector('img').getAttribute('src') : null
        };
    }

    osDesktop.querySelectorAll('.os-icon').forEach(el => {
        el.addEventListener('click', () => openApp(readAppFromEl(el)));
    });
    startMenu.querySelectorAll('.start-app').forEach(el => {
        el.addEventListener('click', () => openApp(readAppFromEl(el)));
    });

    startBtn.addEventListener('click', (e) => { e.stopPropagation(); toggleStartMenu(); });
    osDesktop.addEventListener('click', closeStartMenu);
    document.addEventListener('click', (e) => {
        if (!startMenu.classList.contains('open')) return;
        if (startMenu.contains(e.target) || startBtn.contains(e.target)) return;
        closeStartMenu();
    });

    winCloseBtn.addEventListener('click', closeWindow);
    winMinBtn.addEventListener('click', minimizeWindow);

    shutdownBtn.addEventListener('click', () => {
        closeStartMenu();
        shutdownOverlay.classList.add('visible');
    });
    powerOnBtn.addEventListener('click', () => {
        shutdownOverlay.classList.remove('visible');
    });
})();
(function buildKeyboard() {
    const deck = document.querySelector('.keyboard-keys');
    if (!deck) return;
    const rows = [
        ['1','2','3','4','5','6','7','8','9','0','-','='],
        ['Q','W','E','R','T','Y','U','I','O','P','[',']'],
        ['A','S','D','F','G','H','J','K','L',';',"'",'Enter'],
        ['Z','X','C','V','B','N','M',',','.','/','Shift'],
        [{l:'Ctrl'},{l:'Alt'},{l:'',wide:true},{l:'Alt'},{l:'Ctrl'}]
    ];
    rows.forEach(rowSpec => {
        const row = document.createElement('div');
        row.className = 'kbd-row';
        rowSpec.forEach(item => {
            const label = typeof item === 'string' ? item : item.l;
            const wide = typeof item === 'object' && item.wide;
            const key = document.createElement('div');
            key.className = 'kbd-key' + (wide ? ' wide' : '');
            key.dataset.key = label === '' ? ' ' : label.toLowerCase();
            const span = document.createElement('span');
            span.textContent = label;
            key.appendChild(span);
            row.appendChild(key);
            key.addEventListener('pointerdown', () => key.classList.add('is-pressed'));
            ['pointerup', 'pointerleave', 'pointercancel'].forEach(eventName => {
                key.addEventListener(eventName, () => key.classList.remove('is-pressed'));
            });
        });
        deck.appendChild(row);
    });

    const keyMap = new Map();
    deck.querySelectorAll('.kbd-key[data-key]').forEach(key => {
        const label = key.dataset.key;
        if (label) keyMap.set(label, key);
    });

    function isTypingTarget(target) {
        return target instanceof HTMLElement
            && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
    }

    window.addEventListener('keydown', event => {
        if (event.repeat || isTypingTarget(event.target)) return;
        const key = keyMap.get(event.key.toLowerCase());
        if (key) key.classList.add('is-pressed');
    });

    window.addEventListener('keyup', event => {
        const key = keyMap.get(event.key.toLowerCase());
        if (key) key.classList.remove('is-pressed');
    });
})();

(function certificateBooklet() {
    const booklet = document.querySelector('[data-certificate-booklet]');
    const stage = document.querySelector('[data-certificate-stage]');
    const lightbox = document.querySelector('[data-certificate-lightbox]');
    if (!booklet || !stage || !lightbox) return;

    const pages = Array.from(booklet.querySelectorAll('[data-certificate-page]'));
    const dots = Array.from(booklet.querySelectorAll('[data-certificate-dot]'));
    const counter = booklet.querySelector('.certificate-page-count');
    const prev = booklet.querySelector('[data-certificate-prev]');
    const next = booklet.querySelector('[data-certificate-next]');
    const close = lightbox.querySelector('[data-certificate-lightbox-close]');
    const lightboxImage = lightbox.querySelector('[data-certificate-lightbox-image]');
    let activeIndex = 0;

    function showPage(index, returnFocus) {
        const nextIndex = (index + pages.length) % pages.length;
        if (nextIndex === activeIndex && pages[activeIndex]?.classList.contains('is-active')) return;
        const previousIndex = activeIndex;
        activeIndex = nextIndex;
        booklet.dataset.pageDirection = activeIndex >= previousIndex ? 'forward' : 'backward';
        pages.forEach((page, pageIndex) => {
            const isActive = pageIndex === activeIndex;
            page.hidden = !isActive;
            page.classList.toggle('is-active', isActive);
        });
        dots.forEach((dot, dotIndex) => {
            const isActive = dotIndex === activeIndex;
            dot.classList.toggle('is-active', isActive);
            dot.setAttribute('aria-selected', String(isActive));
        });
        if (counter) counter.textContent = `${String(activeIndex + 1).padStart(2, '0')} / ${String(pages.length).padStart(2, '0')}`;
        if (returnFocus) dots[activeIndex].focus();
    }

    prev.addEventListener('click', () => showPage(activeIndex - 1));
    next.addEventListener('click', () => showPage(activeIndex + 1));
    dots.forEach((dot, index) => dot.addEventListener('click', () => showPage(index, true)));

    booklet.addEventListener('keydown', event => {
        if (event.key === 'ArrowLeft') { event.preventDefault(); showPage(activeIndex - 1, true); }
        if (event.key === 'ArrowRight') { event.preventDefault(); showPage(activeIndex + 1, true); }
    });

    function setBookState(isOpen) {
        booklet.classList.toggle('is-open', isOpen);
        booklet.classList.toggle('is-closed', !isOpen);
        booklet.dataset.scrollState = isOpen ? 'open' : 'closed';
        booklet.inert = !isOpen;
    }

    // Opening is presentation-only. Certificate browsing is intentionally
    // limited to the visible navigation controls, never the page scroll.
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || !('IntersectionObserver' in window)) {
        setBookState(true);
    } else {
        const bookObserver = new IntersectionObserver(entries => {
            const entry = entries[0];
            setBookState(entry.isIntersecting && entry.intersectionRatio >= 0.22);
        }, { threshold: [0, 0.22, 0.45] });
        bookObserver.observe(stage);
    }

    booklet.querySelectorAll('[data-certificate-zoom]').forEach(button => {
        button.addEventListener('click', () => {
            const image = button.closest('.certificate-page').querySelector('img');
            lightboxImage.src = image.currentSrc || image.src;
            lightboxImage.alt = image.alt;
            lightbox.showModal();
            close.focus();
        });
    });

    close.addEventListener('click', () => lightbox.close());
    lightbox.addEventListener('click', event => {
        if (event.target === lightbox) lightbox.close();
    });
})();

(function preloadDeferredAssets() {
    function runWhenIdle(fn) {
        if (typeof requestIdleCallback === 'function') {
            requestIdleCallback(fn, { timeout: 1200 });
        } else {
            setTimeout(fn, 200);
        }
    }

    function startDecoding() {
        const imgs = Array.from(document.images);
        for (let i = 0; i < imgs.length; i++) {
            if (imgs[i].getAttribute('loading') === 'lazy') {
                imgs[i].loading = 'eager';
            }
        }
        let cursor = 0;
        function decodeBatch() {
            const end = Math.min(imgs.length, cursor + 3);
            for (let i = cursor; i < end; i++) {
                const img = imgs[i];
                if (typeof img.decode === 'function') {
                    img.decode().catch(() => {});
                }
            }
            cursor = end;
            if (cursor < imgs.length) {
                runWhenIdle(decodeBatch);
            }
        }
        runWhenIdle(decodeBatch);
    }

    function scheduleStart() {
        if (document.documentElement.classList.contains('intro-active')) {
            window.addEventListener('intro-finished', () => runWhenIdle(startDecoding), { once: true });
        } else {
            runWhenIdle(startDecoding);
        }
    }

    if (document.readyState === 'complete') {
        scheduleStart();
    } else {
        window.addEventListener('load', scheduleStart, { once: true });
    }
})();
