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

(function trackStudioEyes() {
    const character = document.getElementById('deskCharacter');
    const pupils = character ? character.querySelectorAll('.character-pupil') : [];
    if (!character || !pupils.length) return;

    let eyeFrame = 0;
    let pointerX = 0;
    let pointerY = 0;

    function updateCharacterEyes() {
        eyeFrame = 0;
        const bounds = character.getBoundingClientRect();
        const deltaX = pointerX - (bounds.left + bounds.width / 2);
        const deltaY = pointerY - (bounds.top + bounds.height * 0.39);
        const distance = Math.hypot(deltaX, deltaY);
        const travel = Math.min(3.5, distance);
        const x = distance ? deltaX / distance * travel : 0;
        const y = distance ? deltaY / distance * travel : 0;

        pupils.forEach(pupil => {
            pupil.style.transform = `translate(${x}px, ${y}px)`;
        });
    }

    function queueEyeUpdate(event) {
        pointerX = event.clientX;
        pointerY = event.clientY;
        if (!eyeFrame) eyeFrame = requestAnimationFrame(updateCharacterEyes);
    }

    function resetCharacterEyes() {
        pupils.forEach(pupil => {
            pupil.style.transform = '';
        });
    }

    window.addEventListener('pointermove', queueEyeUpdate, { passive: true });
    window.addEventListener('blur', resetCharacterEyes);
    document.addEventListener('pointerleave', resetCharacterEyes);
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
const toggle = document.getElementById("bot-toggle");
const windowBox = document.getElementById("bot-window");
const closeBtn = document.getElementById("bot-close");
const minimizeBtn = document.getElementById("bot-minimize");
const userInput = document.getElementById("user-input");
const suggestionChips = document.querySelectorAll(".suggestion-chip");

function openBot() {
    windowBox.style.display = "flex";
    windowBox.setAttribute("aria-hidden", "false");
    requestAnimationFrame(() => windowBox.classList.add("open"));
}
function closeBot() {
    windowBox.classList.remove("open");
    windowBox.setAttribute("aria-hidden", "true");
    setTimeout(() => { windowBox.style.display = "none"; }, 200);
}
function minimizeBot() {
    if (!windowBox.classList.contains("open")) return;
    windowBox.classList.remove("open");
    windowBox.setAttribute("aria-hidden", "true");
    setTimeout(() => { windowBox.style.display = "none"; }, 200);
}

toggle.onclick = () => {
    windowBox.classList.contains("open") ? closeBot() : openBot();
};
closeBtn.onclick = closeBot;
minimizeBtn.onclick = minimizeBot;

suggestionChips.forEach(chip => {
    chip.addEventListener("click", () => {
        userInput.value = chip.textContent.trim();
        userInput.dispatchEvent(new Event("input", { bubbles: true }));
        userInput.focus();
    });
});

userInput.addEventListener("input", () => {
    userInput.style.height = "auto";
    userInput.style.height = Math.min(userInput.scrollHeight, 100) + "px";
});


userInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        document.getElementById("send-btn").click();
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

function appendMessage(text, sender = "bot") {
    const chatBox = document.getElementById("chat-box");
    const msg = document.createElement("div");

    msg.className = `msg ${sender}`;

    const content = sender === "bot" ? formatBotText(text) : escapeHtml(text);

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";
    bubble.innerHTML = `<span class="message-copy">${content}</span>`;

    if (sender === "bot") {
        const canvas = document.createElement("canvas");
        canvas.className = "msg-canvas";
        bubble.prepend(canvas);

        const ctx = canvas.getContext("2d");
        const renderBubbleCanvas = () => {
            const rect = bubble.getBoundingClientRect();
            const dpr = window.devicePixelRatio || 1;
            canvas.width = Math.max(160, rect.width) * dpr;
            canvas.height = 92 * dpr;
            canvas.style.width = `${Math.max(160, rect.width)}px`;
            canvas.style.height = "92px";
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            const w = rect.width;
            const h = 92;
            const t = performance.now() * 0.001;

            for (let i = 0; i < 18; i++) {
                const x = ((i * 31 + (t * 24)) % (w + 40)) - 20;
                const y = 18 + (i % 5) * 14 + Math.sin(t * 1.6 + i) * 12;
                const radius = 2 + ((i % 3) * 1.2);
                ctx.beginPath();
                ctx.arc(x, y, radius, 0, Math.PI * 2);
                ctx.fillStyle = i % 2 === 0 ? "rgba(255, 214, 102, 0.9)" : "rgba(111, 183, 255, 0.9)";
                ctx.fill();
            }

            ctx.beginPath();
            ctx.moveTo(0, h * 0.8);
            for (let x = 0; x <= w; x += 20) {
                const y = h * 0.72 + Math.sin(x * 0.07 + t * 2.2) * 12;
                ctx.lineTo(x, y);
            }
            ctx.strokeStyle = "rgba(127, 214, 255, 0.42)";
            ctx.lineWidth = 1.1;
            ctx.stroke();
        };

        renderBubbleCanvas();
        window.addEventListener("resize", renderBubbleCanvas, { passive: true });
        bubble._bubbleCanvasRender = renderBubbleCanvas;
    }

    const avatar = document.createElement("span");
    avatar.className = "msg-avatar";
    avatar.textContent = sender === "bot" ? "AI" : "🧑";

    msg.appendChild(avatar);
    msg.appendChild(bubble);
    chatBox.appendChild(msg);
    chatBox.scrollTop = chatBox.scrollHeight;

    if (bubble._bubbleCanvasRender) {
        requestAnimationFrame(() => {
            const animate = () => {
                if (!document.body.contains(bubble)) return;
                bubble._bubbleCanvasRender();
                requestAnimationFrame(animate);
            };
            requestAnimationFrame(animate);
        });
    }
}
const sendBtn = document.getElementById("send-btn");

function updateSendButtonState() {
    const hasText = userInput.value.trim().length > 0;
    sendBtn.disabled = !hasText;
}


userInput.addEventListener("input", () => {
    userInput.style.height = "auto";
    userInput.style.height = Math.min(userInput.scrollHeight, 100) + "px";
    updateSendButtonState();
});


updateSendButtonState();


function resetInputAfterSend() {
    userInput.value = "";
    userInput.style.height = "auto";
    updateSendButtonState();
    userInput.focus();
}

async function sendMessage() {
    const message = userInput.value.trim();

    if (!message) return;

    appendMessage(message, "user");
    resetInputAfterSend();

    try {

        const response = await fetch("/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: message,
                model: document.getElementById("ai-model").value
            })
        });

        const data = await response.json();

        appendMessage(data.reply || "No response", "bot");

    } catch (err) {

        console.error(err);

        appendMessage(
            "⚠ Unable to connect to AyronAI.",
            "bot"
        );

    }
}

sendBtn.addEventListener("click", sendMessage);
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
    let W, H, dpr;
    let particles = [];
    const mouse = { x: -9999, y: -9999, targetX: -9999, targetY: -9999 };
    const REPEL_RADIUS = 170;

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
                    alpha: Math.random() * 0.3 + 0.15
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
                const push = force * (REPEL_RADIUS * 0.6 + p.r * 2);
                tx = Math.cos(angle) * push;
                ty = Math.sin(angle) * push;
            }

            p.dispX += (tx - p.dispX) * 0.35;   // was 0.35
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
    const projectCounter = document.getElementById('projectCounterCurrent');
    const total = cards.length;
    const mobileCarousel = window.matchMedia('(max-width: 700px)');

    function moveMotionColor(event) {
        const rect = carouselWrapper.getBoundingClientRect();
        const x = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
        const y = Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100));
        carouselWrapper.style.setProperty('--motion-cursor-x', `${x}%`);
        carouselWrapper.style.setProperty('--motion-cursor-y', `${y}%`);
    }

    carouselWrapper.addEventListener('pointermove', moveMotionColor, { passive: true });
    carouselWrapper.addEventListener('pointerleave', () => {
        carouselWrapper.style.removeProperty('--motion-cursor-x');
        carouselWrapper.style.removeProperty('--motion-cursor-y');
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
    let ticking = false;
    let dragStartX = null;
    let dragStartY = 0;
    let dragStartScrollY = 0;
    let isHorizontalDrag = false;
    let suppressClick = false;
    const angleStep = 360 / total;

    function layout(pos) {
        stage.style.transform = `rotateY(${-pos * angleStep}deg)`;
        const motionProgress = Math.max(0, Math.min(1, pos / Math.max(1, total - 1)));
        carouselWrapper.style.setProperty('--motion-progress', motionProgress.toFixed(4));
        carouselWrapper.style.setProperty('--motion-word-left', `${(0.5 - motionProgress) * 28}vw`);
        carouselWrapper.style.setProperty('--motion-word-right', `${(motionProgress - 0.5) * 28}vw`);
        carouselWrapper.style.setProperty('--motion-word-opacity', `${0.55 + motionProgress * 0.45}`);
        carouselWrapper.style.setProperty('--motion-frame-scale', `${0.8 + motionProgress * 0.38}`);
        carouselWrapper.style.setProperty('--motion-frame-rotate', `${-12 + motionProgress * 54}deg`);
        carouselWrapper.style.setProperty('--motion-orbit-one-rotate', `${24 + motionProgress * 155}deg`);
        carouselWrapper.style.setProperty('--motion-orbit-one-scale', `${0.92 + motionProgress * 0.12}`);
        carouselWrapper.style.setProperty('--motion-orbit-two-rotate', `${-45 - motionProgress * 115}deg`);
        carouselWrapper.style.setProperty('--motion-orbit-two-scale', `${1.08 - motionProgress * 0.14}`);
        carouselWrapper.style.setProperty('--motion-line-position', `${motionProgress * 135}%`);
        cards.forEach((card, i) => {
            const rawOffset = i - pos;
            const offset = ((rawOffset + total / 2) % total + total) % total - total / 2;
            const absOffset = Math.abs(offset);
            card.style.transform = `translateY(-50%) rotateY(${i * angleStep}deg) translateZ(var(--carousel-radius))`;
            card.style.opacity = Math.max(0.42, 1 - absOffset * 0.18);
            card.style.zIndex = Math.round(100 - absOffset * 10);
            card.style.filter = `brightness(${Math.max(0.58, 1 - absOffset * 0.12)})`;
            card.style.pointerEvents = absOffset < 0.5 ? 'auto' : 'none';
            card.style.setProperty('--project-parallax', `${-offset * 24}px`);
            card.classList.toggle('is-active', absOffset < 0.5);
        });

        const nearest = ((Math.round(pos) % total) + total) % total;
        if (projectCounter) projectCounter.textContent = String(nearest + 1).padStart(2, '0');
        const linkStep = projectLinksTrack.clientWidth / (total + 1);
        dots.forEach((d, i) => d.classList.toggle('active', i === nearest));
        projectLinks.forEach(link => {
            const index = Number(link.dataset.projectLink);
            const rawOffset = index - pos;
            const offset = ((rawOffset + total / 2) % total + total) % total - total / 2;
            const absOffset = Math.abs(offset);
            link.style.transform = mobileCarousel.matches
                ? `translateY(${offset * 2}px) scale(${1 - absOffset * 0.025})`
                : `translate(-50%, -50%) translateX(${offset * linkStep}px) translateZ(${-absOffset * 18}px) rotateY(${-offset * 9}deg)`;
            link.style.opacity = Math.max(0.42, 1 - absOffset * 0.18);
            link.style.zIndex = Math.round(100 - absOffset * 10);
            link.style.filter = `brightness(${Math.max(0.58, 1 - absOffset * 0.12)})`;
            const isActive = index === nearest;
            link.classList.toggle('active', isActive);
            // Link cards overlap while the carousel rotates. Only let the
            // centered project's link receive pointer or keyboard input.
            link.style.pointerEvents = isActive ? 'auto' : 'none';
            link.tabIndex = isActive ? 0 : -1;
            link.setAttribute('aria-hidden', String(!isActive));
        });
    }

    function animateLayout() {
        const distance = activeFloat - visualFloat;

        if (Math.abs(distance) < 0.001) {
            visualFloat = activeFloat;
            layout(visualFloat);
            layoutFrame = null;
            return;
        }

        // Ease the carousel toward the scroll position instead of snapping
        // its rotation on every scroll event.
        visualFloat += distance * 0.14;
        layout(visualFloat);
        layoutFrame = requestAnimationFrame(animateLayout);
    }

    function requestLayout() {
        if (layoutFrame === null) {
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

    window.addEventListener('resize', updateFromScroll);
    mobileCarousel.addEventListener('change', updateFromScroll);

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
    const card = section ? section.querySelector('.internship-card') : null;
    if (!canvas || !section || !card) return;

    const ctx = canvas.getContext('2d');
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let W = 0, H = 0, dpr = 1;
    let simTime = 0;
    let lastTs = 0;

    // Smooth cursor state inside the Experience/Internship card
    const ptr = { tx: 0.5, ty: 0.5, x: 0.5, y: 0.5, active: 0, tActive: 0 };

    const orbs = [
        { bx: 0.22, by: 0.28, rx: 0.16, ry: 0.14, sx: 0.34, sy: 0.26, rad: 0.62, color: 'rgba(29, 169, 192, 0.24)' },
        { bx: 0.78, by: 0.70, rx: 0.18, ry: 0.15, sx: 0.28, sy: 0.36, rad: 0.58, color: 'rgba(127, 92, 255, 0.22)' },
        { bx: 0.52, by: 0.48, rx: 0.20, ry: 0.12, sx: 0.22, sy: 0.31, rad: 0.52, color: 'rgba(126, 232, 245, 0.14)' }
    ];

    const ribbons = [
        { yFrac: 0.34, amp: 24, freq: 0.0085, speed: 0.85, phase: 0.0, width: 1.8, color: 'rgba(126, 232, 245, 0.28)', fill: 'rgba(29, 169, 192, 0.05)' },
        { yFrac: 0.52, amp: 30, freq: 0.0068, speed: -0.68, phase: 1.8, width: 1.5, color: 'rgba(167, 139, 250, 0.26)', fill: 'rgba(127, 92, 255, 0.05)' },
        { yFrac: 0.68, amp: 20, freq: 0.0105, speed: 1.05, phase: 3.4, width: 1.3, color: 'rgba(0, 229, 255, 0.20)', fill: 'rgba(0, 229, 255, 0.035)' }
    ];

    function resize() {
        const rect = section.getBoundingClientRect();
        W = Math.max(1, rect.width);
        H = Math.max(1, rect.height);
        dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
        canvas.style.width = W + 'px';
        canvas.style.height = H + 'px';
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawFluid(ts) {
        if (!lastTs) lastTs = ts;
        const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) * 0.001));
        lastTs = ts;
        if (!reducedMotion) simTime += dt;

        const damp = 1 - Math.exp(-dt * 5.5);
        ptr.x += (ptr.tx - ptr.x) * damp;
        ptr.y += (ptr.ty - ptr.y) * damp;
        ptr.active += (ptr.tActive - ptr.active) * damp;

        ctx.clearRect(0, 0, W, H);

        // Soft drifting volumetric aurora mesh
        const maxDim = Math.max(W, H);
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < orbs.length; i++) {
            const o = orbs[i];
            const ox = (o.bx + Math.sin(simTime * o.sx + i * 1.4) * o.rx + (ptr.x - 0.5) * 0.14 * ptr.active) * W;
            const oy = (o.by + Math.cos(simTime * o.sy + i * 2.1) * o.ry + (ptr.y - 0.5) * 0.14 * ptr.active) * H;
            const r = o.rad * maxDim;
            const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, r);
            g.addColorStop(0, o.color);
            g.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(ox, oy, r, 0, Math.PI * 2);
            ctx.fill();
        }

        // Interactive cursor luminous aura
        if (ptr.active > 0.01) {
            const cx = ptr.x * W;
            const cy = ptr.y * H;
            const cr = maxDim * 0.36;
            const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cr);
            cg.addColorStop(0, `rgba(126, 232, 245, ${(0.18 * ptr.active).toFixed(3)})`);
            cg.addColorStop(0.5, `rgba(127, 92, 255, ${(0.08 * ptr.active).toFixed(3)})`);
            cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = cg;
            ctx.beginPath();
            ctx.arc(cx, cy, cr, 0, Math.PI * 2);
            ctx.fill();
        }

        // Flowing silk wave ribbons (smooth continuous strokes, zero dots)
        const px = ptr.x * W;
        const py = ptr.y * H;
        const step = Math.max(10, Math.round(W / 44));
        for (let r = 0; r < ribbons.length; r++) {
            const rb = ribbons[r];
            const baseY = rb.yFrac * H;
            const pts = [];
            for (let x = -step; x <= W + step; x += step) {
                const wave1 = Math.sin(x * rb.freq + simTime * rb.speed + rb.phase) * rb.amp;
                const wave2 = Math.cos(x * rb.freq * 0.55 - simTime * rb.speed * 0.6 + r) * (rb.amp * 0.45);
                let cursorBend = 0;
                if (ptr.active > 0.01) {
                    const dx = x - px;
                    const dy = baseY - py;
                    const dist = Math.hypot(dx, dy);
                    const influence = Math.exp(-(dist * dist) / (2 * 140 * 140));
                    cursorBend = Math.sign(dy || 1) * influence * 26 * ptr.active;
                }
                pts.push({ x, y: baseY + wave1 + wave2 + cursorBend });
            }

            // Translucent ribbon wash underneath curve
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length - 1; i++) {
                const mx = (pts[i].x + pts[i + 1].x) * 0.5;
                const my = (pts[i].y + pts[i + 1].y) * 0.5;
                ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
            }
            ctx.lineTo(W + step, H);
            ctx.lineTo(-step, H);
            ctx.closePath();
            ctx.fillStyle = rb.fill;
            ctx.fill();

            // Luminous silk edge highlight
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length - 1; i++) {
                const mx = (pts[i].x + pts[i + 1].x) * 0.5;
                const my = (pts[i].y + pts[i + 1].y) * 0.5;
                ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
            }
            ctx.lineWidth = rb.width;
            ctx.strokeStyle = rb.color;
            ctx.stroke();
        }
        ctx.globalCompositeOperation = 'source-over';
    }

    section.addEventListener('pointermove', e => {
        const rect = section.getBoundingClientRect();
        ptr.tx = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
        ptr.ty = Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height)));
        ptr.tActive = 1;
    }, { passive: true });

    section.addEventListener('pointerleave', () => {
        ptr.tActive = 0;
        ptr.tx = 0.5;
        ptr.ty = 0.5;
    });

    window.addEventListener('resize', resize);
    if (typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(resize).observe(section);
    }

    resize();
    if (reducedMotion) {
        drawFluid(performance.now());
    } else {
        const loop = createVisibilityLoop(section, drawFluid, () => { lastTs = performance.now(); });
        loop.start();
        window.addEventListener('pagehide', () => loop.stop(), { once: true });
    }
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

    const character = document.getElementById('deskCharacter');
    const pupils = character ? character.querySelectorAll('.character-pupil') : [];
    if (character && pupils.length) {
        let eyeFrame = 0;
        let pointerX = 0;
        let pointerY = 0;

        function updateCharacterEyes() {
            eyeFrame = 0;
            const bounds = character.getBoundingClientRect();
            const deltaX = pointerX - (bounds.left + bounds.width / 2);
            const deltaY = pointerY - (bounds.top + bounds.height * 0.39);
            const distance = Math.hypot(deltaX, deltaY);
            const travel = Math.min(3.5, distance);
            const x = distance ? deltaX / distance * travel : 0;
            const y = distance ? deltaY / distance * travel : 0;

            pupils.forEach(pupil => {
                pupil.style.transform = `translate(${x}px, ${y}px)`;
            });
        }

        function queueEyeUpdate(event) {
            pointerX = event.clientX;
            pointerY = event.clientY;
            if (!eyeFrame) eyeFrame = requestAnimationFrame(updateCharacterEyes);
        }

        function resetCharacterEyes() {
            pupils.forEach(pupil => {
                pupil.style.transform = '';
            });
        }

        window.addEventListener('pointermove', queueEyeUpdate, { passive: true });
        window.addEventListener('blur', resetCharacterEyes);
        document.addEventListener('pointerleave', resetCharacterEyes);
    }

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

/* =========================================================================
   Agentic Interactive Motion, Spring Cursor, Spotlight, Magnetic & Tilt UI
   ========================================================================= */
(function initAgenticMotionSystem() {
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    const diag = {
        cursorEnabled: false,
        cursorState: 'idle',
        scrollProgress: 0,
        spotlightCards: 0,
        magneticTargets: 0,
        tiltCards: 0,
        swarmAgents: 0,
        blueprintCards: 0
    };
    window.__AGENTIC_UI__ = diag;

    const userPointer = { x: -999, y: -999, active: false };
    if (!reducedMotion && finePointer) {
        window.addEventListener('pointermove', e => {
            userPointer.x = e.clientX;
            userPointer.y = e.clientY;
            userPointer.active = true;
        }, { passive: true });
        document.addEventListener('pointerleave', () => {
            userPointer.active = false;
        });
    }

    // 1. Top Luminous Scroll Progress Hairline
    const progressBar = document.createElement('div');
    progressBar.id = 'agentic-scroll-progress';
    progressBar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(progressBar);

    let targetScrollProg = 0;
    let smoothScrollProg = 0;
    let progRaf = 0;

    function updateProgressTarget() {
        const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        targetScrollProg = Math.min(1, Math.max(0, window.scrollY / max));
        if (!progRaf) progRaf = requestAnimationFrame(tickProgress);
    }

    function tickProgress() {
        if (reducedMotion) {
            smoothScrollProg = targetScrollProg;
        } else {
            smoothScrollProg += (targetScrollProg - smoothScrollProg) * 0.22;
        }
        progressBar.style.transform = `scaleX(${smoothScrollProg.toFixed(4)})`;
        diag.scrollProgress = Number(smoothScrollProg.toFixed(3));
        if (!reducedMotion && Math.abs(targetScrollProg - smoothScrollProg) > 0.0004) {
            progRaf = requestAnimationFrame(tickProgress);
        } else {
            smoothScrollProg = targetScrollProg;
            progressBar.style.transform = `scaleX(${smoothScrollProg.toFixed(4)})`;
            progRaf = 0;
        }
    }

    window.addEventListener('scroll', updateProgressTarget, { passive: true });
    window.addEventListener('resize', updateProgressTarget, { passive: true });
    updateProgressTarget();

    // 2. Smooth Stat Counter Animation on #experience (.resume-stat .stat-number)
    if (!reducedMotion) {
        const statEls = document.querySelectorAll('.resume-stat .stat-number');
        const statObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                const el = entry.target;
                if (el.dataset.counted) return;
                el.dataset.counted = '1';
                const raw = (el.textContent || '').trim();
                const match = raw.match(/^(\d+)(.*)$/);
                if (!match) return;
                const targetVal = parseInt(match[1], 10);
                const suffix = match[2] || '';
                const start = performance.now();
                const dur = 850;
                function step(now) {
                    const t = Math.min(1, (now - start) / dur);
                    const eased = 1 - Math.pow(1 - t, 3);
                    el.textContent = Math.max(1, Math.round(targetVal * eased)) + suffix;
                    if (t < 1) requestAnimationFrame(step);
                    else el.textContent = raw;
                }
                requestAnimationFrame(step);
                statObserver.unobserve(el);
            });
        }, { threshold: 0.45 });
        statEls.forEach(el => statObserver.observe(el));
    }

    // 2B. Blueprint Corner Selection Frames & Reveal Assembly Flash
    const BLUEPRINT_SEL = '.resume-card, .internship-card, .offer-letter-card, .college, .school, .leetcode-dashboard-card, .github-dashboard-card, .hackathon-card';
    const blueprintEls = [];
    const bpFocusTimers = new WeakMap();

    function attachBlueprint(el) {
        if (!el || el.classList.contains('agentic-blueprint-host')) return;
        el.classList.add('agentic-blueprint-host');
        if (!el.querySelector(':scope > .agentic-blueprint')) {
            const frame = document.createElement('span');
            frame.className = 'agentic-blueprint';
            frame.setAttribute('aria-hidden', 'true');
            frame.innerHTML = '<i></i><i></i><i></i><i></i>';
            el.appendChild(frame);
        }
        blueprintEls.push(el);
        diag.blueprintCards++;
    }

    document.querySelectorAll(BLUEPRINT_SEL).forEach(attachBlueprint);

    if (!reducedMotion && blueprintEls.length) {
        const bpObserver = new IntersectionObserver(entries => {
            entries.forEach(entry => {
                if (!entry.isIntersecting) return;
                const el = entry.target;
                if (el.dataset.bpRevealed) return;
                el.dataset.bpRevealed = '1';
                el.classList.add('is-assembling');
                setTimeout(() => el.classList.remove('is-assembling'), 1150);
                bpObserver.unobserve(el);
            });
        }, { threshold: 0.14 });
        blueprintEls.forEach(el => bpObserver.observe(el));
    }

    function pulseBlueprintFocus(el, durationMs) {
        if (!el) return;
        const prev = bpFocusTimers.get(el);
        if (prev) clearTimeout(prev);
        el.classList.add('is-agent-focus');
        const tid = setTimeout(() => {
            el.classList.remove('is-agent-focus');
            bpFocusTimers.delete(el);
        }, durationMs);
        bpFocusTimers.set(el, tid);
    }

    // 2C. Autonomous Multi-Agent Cursor Swarm (Ambient AI Builder Presence)
    if (!reducedMotion) {
        const AGENT_DEFS = [
            { color: '#1da9c0', glow: 'rgba(29, 169, 192, 0.45)', role: 'layout' },
            { color: '#7ee8f5', glow: 'rgba(126, 232, 245, 0.40)', role: 'motion' },
            { color: '#7f5cff', glow: 'rgba(127, 92, 255, 0.45)', role: 'sync' },
            { color: '#34d399', glow: 'rgba(52, 211, 153, 0.40)', role: 'audit' },
            { color: '#f472b6', glow: 'rgba(244, 114, 182, 0.40)', role: 'render' },
            { color: '#fbbf24', glow: 'rgba(251, 191, 36, 0.38)', role: 'shader' },
            { color: '#60a5fa', glow: 'rgba(96, 165, 250, 0.42)', role: 'build' },
            { color: '#c084fc', glow: 'rgba(192, 132, 252, 0.42)', role: 'ui' }
        ];

        const swarmCanvas = document.createElement('canvas');
        swarmCanvas.id = 'agentic-swarm-canvas';
        swarmCanvas.setAttribute('aria-hidden', 'true');
        document.body.appendChild(swarmCanvas);
        const sCtx = swarmCanvas.getContext('2d');

        let swW = 0, swH = 0, swDpr = 1;
        function resizeSwarmCanvas() {
            swW = window.innerWidth;
            swH = window.innerHeight;
            swDpr = Math.min(window.devicePixelRatio || 1, 1.5);
            swarmCanvas.width = Math.round(swW * swDpr);
            swarmCanvas.height = Math.round(swH * swDpr);
        }
        resizeSwarmCanvas();

        let visibleCardRects = [];
        let targetRefreshTimer = 0;
        function refreshSwarmTargets() {
            visibleCardRects = [];
            for (let i = 0; i < blueprintEls.length; i++) {
                const el = blueprintEls[i];
                const r = el.getBoundingClientRect();
                if (r.width > 40 && r.height > 40 && r.bottom > 40 && r.top < swH - 40) {
                    visibleCardRects.push({
                        el,
                        left: r.left,
                        top: r.top,
                        width: r.width,
                        height: r.height
                    });
                }
            }
        }
        function scheduleTargetRefresh() {
            if (targetRefreshTimer) return;
            targetRefreshTimer = setTimeout(() => {
                targetRefreshTimer = 0;
                refreshSwarmTargets();
            }, 180);
        }
        window.addEventListener('scroll', scheduleTargetRefresh, { passive: true });
        window.addEventListener('resize', () => {
            resizeSwarmCanvas();
            scheduleTargetRefresh();
        }, { passive: true });
        refreshSwarmTargets();

        function pickAgentDestination(agentIndex) {
            if (visibleCardRects.length > 0 && Math.random() < 0.68) {
                const pick = visibleCardRects[(agentIndex + Math.floor(Math.random() * visibleCardRects.length)) % visibleCardRects.length];
                // Aim at one of the 4 card corners or top/bottom borders so content stays clear
                const corner = Math.floor(Math.random() * 4);
                const padX = (corner === 0 || corner === 2) ? 14 : pick.width - 14;
                const padY = (corner === 0 || corner === 1) ? 14 : pick.height - 14;
                const jitterX = (Math.random() - 0.5) * 32;
                const jitterY = (Math.random() - 0.5) * 18;
                return {
                    x: Math.max(24, Math.min(swW - 36, pick.left + padX + jitterX)),
                    y: Math.max(24, Math.min(swH - 36, pick.top + padY + jitterY)),
                    card: pick.el
                };
            }
            // Peripheral roam keeping center hero text/cube clean
            const onSide = Math.random() < 0.72;
            const x = onSide
                ? (Math.random() < 0.5 ? swW * (0.05 + Math.random() * 0.22) : swW * (0.73 + Math.random() * 0.22))
                : swW * (0.12 + Math.random() * 0.76);
            const y = swH * (0.1 + Math.random() * 0.8);
            return { x, y, card: null };
        }

        const agents = AGENT_DEFS.map((def, idx) => {
            const angle = (idx / AGENT_DEFS.length) * Math.PI * 2;
            const orbitR = 72;
            const startX = swW * 0.5 + Math.cos(angle) * orbitR;
            const startY = swH * 0.45 + Math.sin(angle) * orbitR;
            const dest = pickAgentDestination(idx);
            return {
                ...def,
                idx,
                x: startX,
                y: startY,
                vx: Math.cos(angle + Math.PI * 0.5) * 2.2,
                vy: Math.sin(angle + Math.PI * 0.5) * 2.2,
                tx: dest.x,
                ty: dest.y,
                targetCard: dest.card,
                state: 'swirl',
                stateTimer: 0.75 + idx * 0.08,
                orbitAngle: angle,
                labelAlpha: 0,
                seed: idx * 1.91 + 0.5,
                trail: []
            };
        });
        diag.swarmAgents = agents.length;

        function triggerSwarmBootSwirl() {
            refreshSwarmTargets();
            agents.forEach((ag, idx) => {
                const angle = (idx / agents.length) * Math.PI * 2;
                ag.x = swW * 0.5 + Math.cos(angle) * 58;
                ag.y = swH * 0.45 + Math.sin(angle) * 58;
                ag.orbitAngle = angle;
                ag.state = 'swirl';
                ag.stateTimer = 0.85 + idx * 0.07;
                ag.trail.length = 0;
                const dest = pickAgentDestination(idx);
                ag.tx = dest.x;
                ag.ty = dest.y;
                ag.targetCard = dest.card;
            });
        }
        window.addEventListener('intro-finished', triggerSwarmBootSwirl);

        function drawAgentCursorShape(ctx, x, y, color, glow, role, labelAlpha) {
            ctx.save();
            ctx.translate(x, y);

            // Soft glow halo
            ctx.shadowColor = glow;
            ctx.shadowBlur = 10;

            // Sleek dark-filled vector pointer polygon angled top-left
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(0, 14.5);
            ctx.lineTo(3.8, 11.2);
            ctx.lineTo(6.6, 16.5);
            ctx.lineTo(8.9, 15.3);
            ctx.lineTo(6.1, 10.1);
            ctx.lineTo(10.8, 9.6);
            ctx.closePath();

            ctx.fillStyle = '#070c14';
            ctx.fill();
            ctx.lineWidth = 1.55;
            ctx.strokeStyle = color;
            ctx.lineJoin = 'round';
            ctx.stroke();

            ctx.shadowBlur = 0;

            if (labelAlpha > 0.04) {
                ctx.globalAlpha = labelAlpha;
                ctx.font = '600 10px "Rajdhani", "Poppins", sans-serif';
                const textW = Math.ceil(ctx.measureText(role).width);
                const pillW = textW + 12;
                const pillH = 16;
                const px = 12;
                const py = 12;

                ctx.fillStyle = 'rgba(7, 13, 22, 0.86)';
                ctx.strokeStyle = color;
                ctx.lineWidth = 1;
                ctx.beginPath();
                if (typeof ctx.roundRect === 'function') {
                    ctx.roundRect(px, py, pillW, pillH, 99);
                } else {
                    ctx.rect(px, py, pillW, pillH);
                }
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = '#eaf6ff';
                ctx.textBaseline = 'middle';
                ctx.fillText(role, px + 6, py + pillH * 0.5 + 0.5);
            }
            ctx.restore();
        }

        let swarmLastTs = performance.now();
        let swarmRaf = 0;

        function tickSwarm(now) {
            swarmRaf = 0;
            if (document.hidden) return;
            swarmRaf = requestAnimationFrame(tickSwarm);

            const dt = Math.min(0.05, Math.max(0.008, (now - swarmLastTs) * 0.001));
            swarmLastTs = now;

            if (document.documentElement.classList.contains('intro-active')) {
                sCtx.clearRect(0, 0, swarmCanvas.width, swarmCanvas.height);
                return;
            }

            sCtx.setTransform(swDpr, 0, 0, swDpr, 0, 0);
            sCtx.clearRect(0, 0, swW, swH);

            const tSec = now * 0.001;
            const dt60 = dt * 60;

            for (let i = 0; i < agents.length; i++) {
                const ag = agents[i];

                if (ag.state === 'swirl') {
                    ag.stateTimer -= dt;
                    ag.orbitAngle += dt * 4.2;
                    const progress = Math.max(0, 1 - ag.stateTimer / 1.4);
                    const radius = 54 + progress * Math.min(swW, swH) * 0.24;
                    const desiredX = swW * 0.5 + Math.cos(ag.orbitAngle) * radius;
                    const desiredY = swH * 0.45 + Math.sin(ag.orbitAngle) * radius;
                    ag.vx = (desiredX - ag.x) * 0.18;
                    ag.vy = (desiredY - ag.y) * 0.18;
                    ag.x += ag.vx;
                    ag.y += ag.vy;
                    ag.labelAlpha += (0.85 - ag.labelAlpha) * 0.1;
                    if (ag.stateTimer <= 0) {
                        ag.state = 'glide';
                    }
                } else if (ag.state === 'glide') {
                    const dx = ag.tx - ag.x;
                    const dy = ag.ty - ag.y;
                    const dist = Math.hypot(dx, dy);

                    // Subtle organic wave drift + steering
                    const driftX = Math.cos(tSec * 1.4 + ag.seed) * 0.28;
                    const driftY = Math.sin(tSec * 1.7 + ag.seed) * 0.28;
                    const accel = dist > 160 ? 0.036 : 0.048;
                    ag.vx = (ag.vx + dx * accel * dt + driftX * dt60 * 0.12) * Math.pow(0.89, dt60);
                    ag.vy = (ag.vy + dy * accel * dt + driftY * dt60 * 0.12) * Math.pow(0.89, dt60);

                    // Repel gently away from the user's active pointer
                    if (userPointer.active) {
                        const ux = ag.x - userPointer.x;
                        const uy = ag.y - userPointer.y;
                        const uDist = Math.hypot(ux, uy);
                        if (uDist > 1 && uDist < 120) {
                            const push = ((120 - uDist) / 120) * 1.45 * dt60;
                            ag.vx += (ux / uDist) * push;
                            ag.vy += (uy / uDist) * push;
                        }
                    }

                    ag.x += ag.vx * dt60;
                    ag.y += ag.vy * dt60;
                    ag.labelAlpha += (0.28 - ag.labelAlpha) * 0.08;

                    if (dist < 15) {
                        ag.state = 'dwell';
                        ag.stateTimer = 0.7 + Math.random() * 0.85;
                        if (ag.targetCard) {
                            pulseBlueprintFocus(ag.targetCard, Math.round(ag.stateTimer * 1000) + 180);
                        }
                    }
                } else {
                    // Dwell / inspect card corner
                    ag.stateTimer -= dt;
                    ag.vx *= Math.pow(0.75, dt60);
                    ag.vy *= Math.pow(0.75, dt60);
                    ag.x += Math.sin(tSec * 2.5 + ag.seed) * 0.18;
                    ag.y += Math.cos(tSec * 2.2 + ag.seed) * 0.18;
                    ag.labelAlpha += (0.94 - ag.labelAlpha) * 0.14;

                    if (userPointer.active) {
                        const ux = ag.x - userPointer.x;
                        const uy = ag.y - userPointer.y;
                        const uDist = Math.hypot(ux, uy);
                        if (uDist < 95) {
                            ag.stateTimer = 0; // scatter immediately if user approaches
                        }
                    }

                    if (ag.stateTimer <= 0) {
                        const dest = pickAgentDestination(ag.idx);
                        ag.tx = dest.x;
                        ag.ty = dest.y;
                        ag.targetCard = dest.card;
                        ag.state = 'glide';
                    }
                }

                ag.trail.push({ x: ag.x, y: ag.y });
                if (ag.trail.length > 9) ag.trail.shift();

                // Draw smooth tapered motion ribbon trail
                if (ag.trail.length > 2) {
                    for (let p = 1; p < ag.trail.length; p++) {
                        const tFrac = p / ag.trail.length;
                        sCtx.beginPath();
                        sCtx.moveTo(ag.trail[p - 1].x, ag.trail[p - 1].y);
                        sCtx.lineTo(ag.trail[p].x, ag.trail[p].y);
                        sCtx.strokeStyle = ag.color;
                        sCtx.globalAlpha = tFrac * 0.34;
                        sCtx.lineWidth = tFrac * 2.1;
                        sCtx.lineCap = 'round';
                        sCtx.stroke();
                    }
                    sCtx.globalAlpha = 1;
                }

                drawAgentCursorShape(sCtx, ag.x, ag.y, ag.color, ag.glow, ag.role, ag.labelAlpha);
            }
        }

        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && !swarmRaf) {
                swarmLastTs = performance.now();
                swarmRaf = requestAnimationFrame(tickSwarm);
            }
        });
        swarmRaf = requestAnimationFrame(tickSwarm);
    }

    if (!finePointer || reducedMotion) return;

    // 3. Spring-Physics Custom Cursor with Contextual Morphing
    const cursorRoot = document.createElement('div');
    cursorRoot.id = 'agentic-cursor';
    cursorRoot.setAttribute('aria-hidden', 'true');
    cursorRoot.innerHTML =
        '<div class="agentic-cursor-ring"><span class="agentic-cursor-label"></span></div>' +
        '<div class="agentic-cursor-dot"></div>';
    document.body.appendChild(cursorRoot);

    const ringEl = cursorRoot.querySelector('.agentic-cursor-ring');
    const dotEl = cursorRoot.querySelector('.agentic-cursor-dot');
    const labelEl = cursorRoot.querySelector('.agentic-cursor-label');

    document.documentElement.classList.add('has-agentic-cursor');
    diag.cursorEnabled = true;

    const cState = {
        tx: -200, ty: -200,
        dx: -200, dy: -200,
        rx: -200, ry: -200,
        vx: 0, vy: 0,
        visible: false,
        pressed: false,
        mode: 'default',
        label: '',
        raf: 0
    };

    const INTERACTIVE_SEL = 'a, button, [role="button"], .cube-face, .offer-letter-card, .github-repo-card, .leetcode-panel, .chip, .os-icon, .start-app, .carousel-3d-nav, .certificate-zoom, #bot-toggle';
    const DRAG_SEL = '.cube-stage, #laptopStage, #carousel3d';
    const NATIVE_SEL = 'input, textarea, select, iframe, [contenteditable="true"]';

    function setCursorMode(mode, label) {
        if (cState.mode === mode && cState.label === label) return;
        cState.mode = mode;
        cState.label = label;
        diag.cursorState = mode;
        cursorRoot.dataset.mode = mode;
        labelEl.textContent = label || '';
    }

    function detectTargetMode(target) {
        if (!(target instanceof Element)) return ['default', ''];
        if (target.closest(NATIVE_SEL)) return ['native', ''];
        const dragEl = target.closest(DRAG_SEL);
        if (dragEl && !target.closest('a, button')) return ['drag', 'DRAG'];
        const interactive = target.closest(INTERACTIVE_SEL);
        if (interactive) {
            if (interactive.matches('.offer-letter-link, .github-repo-card, a[target="_blank"]')) {
                return ['action', 'OPEN ↗'];
            }
            if (interactive.matches('.certificate-zoom')) return ['action', 'ZOOM'];
            if (interactive.matches('.cube-face')) return ['action', 'VIEW'];
            return ['hover', ''];
        }
        return ['default', ''];
    }

    function scheduleCursorTick() {
        if (!cState.raf) {
            cState.lastNow = performance.now();
            cState.raf = requestAnimationFrame(tickCursor);
        }
    }

    function tickCursor(now) {
        cState.raf = 0;
        const dt = Math.min(0.05, Math.max(0.001, ((now || performance.now()) - (cState.lastNow || performance.now())) * 0.001));
        cState.lastNow = now || performance.now();
        const prevRx = cState.rx;
        const prevRy = cState.ry;

        const dotAlpha = 1 - Math.exp(-dt * 40);
        const ringAlpha = 1 - Math.exp(-dt * 16);
        cState.dx += (cState.tx - cState.dx) * dotAlpha;
        cState.dy += (cState.ty - cState.dy) * dotAlpha;
        cState.rx += (cState.tx - cState.rx) * ringAlpha;
        cState.ry += (cState.ty - cState.ry) * ringAlpha;

        const vx = cState.rx - prevRx;
        const vy = cState.ry - prevRy;
        const speed = Math.hypot(vx, vy);
        const angle = speed > 0.25 ? Math.atan2(vy, vx) * (180 / Math.PI) : 0;
        const stretch = cState.mode === 'default' ? Math.min(0.24, speed * 0.012) : 0;
        const sx = 1 + stretch;
        const sy = 1 - stretch * 0.55;

        dotEl.style.transform = `translate3d(${cState.dx.toFixed(2)}px, ${cState.dy.toFixed(2)}px, 0) translate(-50%, -50%)`;
        ringEl.style.transform =
            `translate3d(${cState.rx.toFixed(2)}px, ${cState.ry.toFixed(2)}px, 0) translate(-50%, -50%) rotate(${angle.toFixed(1)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;

        const settled =
            Math.abs(cState.tx - cState.dx) < 0.05 &&
            Math.abs(cState.ty - cState.dy) < 0.05 &&
            Math.abs(cState.tx - cState.rx) < 0.08 &&
            Math.abs(cState.ty - cState.ry) < 0.08;

        if (!settled && cState.visible) {
            cState.raf = requestAnimationFrame(tickCursor);
        }
    }

    // Hero intro gentle parallax
    const cubeIntro = document.querySelector('.cube-intro');

    window.addEventListener('pointermove', e => {
        if (e.pointerType === 'touch') {
            document.documentElement.classList.remove('has-agentic-cursor');
            cursorRoot.classList.remove('is-visible');
            diag.cursorEnabled = false;
            return;
        }
        cState.tx = e.clientX;
        cState.ty = e.clientY;
        if (!cState.visible) {
            cState.dx = cState.rx = e.clientX;
            cState.dy = cState.ry = e.clientY;
            cState.visible = true;
            cursorRoot.classList.add('is-visible');
        }
        const [mode, label] = detectTargetMode(e.target);
        setCursorMode(mode, label);
        scheduleCursorTick();

        if (cubeIntro && window.scrollY < window.innerHeight * 0.85) {
            const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * -10;
            const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * -8;
            cubeIntro.style.setProperty('--hero-px', nx.toFixed(2) + 'px');
            cubeIntro.style.setProperty('--hero-py', ny.toFixed(2) + 'px');
        }
    }, { passive: true });

    document.addEventListener('pointerleave', () => {
        cState.visible = false;
        cursorRoot.classList.remove('is-visible');
    });

    window.addEventListener('pointerdown', e => {
        if (e.pointerType === 'touch') return;
        cState.pressed = true;
        cursorRoot.classList.add('is-pressed');
    }, { passive: true });

    window.addEventListener('pointerup', () => {
        cState.pressed = false;
        cursorRoot.classList.remove('is-pressed');
    }, { passive: true });

    // 4. Cursor-Tracked Spotlight Cards (non-invasive overlay span avoids clobbering ::before/::after)
    const SPOTLIGHT_SEL = '.resume-card, .internship-card, .offer-letter-card, .college, .school, .leetcode-panel, .github-panel, .github-metric-tile, .resume-stat, .about-card';
    function attachSpotlight(el) {
        if (!el || el.classList.contains('agentic-spotlight')) return;
        el.classList.add('agentic-spotlight');
        if (!el.querySelector(':scope > .agentic-spot-glow')) {
            const glow = document.createElement('span');
            glow.className = 'agentic-spot-glow';
            glow.setAttribute('aria-hidden', 'true');
            el.insertBefore(glow, el.firstChild);
        }
        diag.spotlightCards++;
    }
    document.querySelectorAll(SPOTLIGHT_SEL).forEach(attachSpotlight);

    document.addEventListener('pointermove', e => {
        const card = e.target instanceof Element ? e.target.closest('.agentic-spotlight, .github-repo-card') : null;
        if (!card) return;
        if (card.classList.contains('github-repo-card') && !card.classList.contains('agentic-spotlight')) {
            attachSpotlight(card);
        }
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--spot-x', (e.clientX - rect.left).toFixed(1) + 'px');
        card.style.setProperty('--spot-y', (e.clientY - rect.top).toFixed(1) + 'px');
        card.style.setProperty('--spot-on', '1');
    }, { passive: true });

    document.addEventListener('pointerout', e => {
        const card = e.target instanceof Element ? e.target.closest('.agentic-spotlight, .github-repo-card') : null;
        if (card && (!e.relatedTarget || !card.contains(e.relatedTarget))) {
            card.style.setProperty('--spot-on', '0');
        }
    }, { passive: true });

    // 5. Magnetic Pull on Primary CTAs & Social Links
    const MAGNETIC_SEL = '.resume-btn, .offer-letter-link, .github-btn, .leetcode-btn, .hackathon-github, .skills-btn, .carousel-3d-nav, .socialmedia a';
    document.querySelectorAll(MAGNETIC_SEL).forEach(el => {
        el.classList.add('agentic-magnetic');
        diag.magneticTargets++;
        el.addEventListener('pointermove', e => {
            const rect = el.getBoundingClientRect();
            const dx = (e.clientX - (rect.left + rect.width / 2)) / Math.max(1, rect.width * 0.5);
            const dy = (e.clientY - (rect.top + rect.height / 2)) / Math.max(1, rect.height * 0.5);
            el.style.setProperty('--mag-x', (dx * 6).toFixed(2) + 'px');
            el.style.setProperty('--mag-y', (dy * 5).toFixed(2) + 'px');
        }, { passive: true });
        el.addEventListener('pointerleave', () => {
            el.style.setProperty('--mag-x', '0px');
            el.style.setProperty('--mag-y', '0px');
        });
    });

    // 6. Subtle 3D Micro-Tilt on Showcase Cards
    const TILT_SEL = '.offer-letter-card, .internship-card, .college, .school, .resume-stat';
    document.querySelectorAll(TILT_SEL).forEach(el => {
        el.classList.add('agentic-tilt');
        diag.tiltCards++;
        el.addEventListener('pointermove', e => {
            const rect = el.getBoundingClientRect();
            const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
            const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
            el.style.setProperty('--tilt-rx', (-ny * 4.2).toFixed(2) + 'deg');
            el.style.setProperty('--tilt-ry', (nx * 4.6).toFixed(2) + 'deg');
        }, { passive: true });
        el.addEventListener('pointerleave', () => {
            el.style.setProperty('--tilt-rx', '0deg');
            el.style.setProperty('--tilt-ry', '0deg');
        });
    });
})();
